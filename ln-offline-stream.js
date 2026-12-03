/* LNMusic: siaran lagu OFFLINE ke room.
   Pemutar lagu offline (file lokal / IndexedDB) mengirim file audionya per potongan lewat data channel PeerJS
   yang sudah dipakai room. Peserta lain menyusun potongan itu jadi Blob, lalu memutarnya sinkron
   (play / pause / seek / koreksi geser tiap 3 detik). Lagu yang sudah pernah diterima disimpan di memori
   sementara, jadi putar ulang tidak mengirim ulang file.

   Pesan (semua bertipe OFS_*, di-relay host):
     OFS_STATE {tid, src, meta, kind: start|tick|play|pause|seek, time, playing}
     OFS_NEED  {tid, from, to, start}      peserta minta file ke sumber
     OFS_CHUNK {tid, i, to, d}             potongan file ke satu peserta (d = teks base64, karena koneksi room memakai serialization 'json'
                                           yang tidak bisa membawa data biner)
   Lagu besar (mis. FLAC hi-res) disiarkan MODE LIVE: audio ditangkap dari pemutar dan dikirim sebagai audio WebRTC (Opus 320 kbps),
   tanpa menunggu unduhan. Mode: Auto (>12 MB = live) / Live / File.
   VIDEO offline (mp4/webm/mkv, dari tombol Upload lagu / video) ikut jalur yang sama: meta.vid = true. Video besar otomatis MODE LIVE
   (video + audio ditangkap dari elemen <video> lalu dikirim lewat WebRTC); video kecil (<12 MB) dikirim sebagai file.
   Jalur APK (lagu hasil pindai native / tab Offline) memakai method native readChunk (sudah ada di patch-android.py). */
(function () {
  'use strict';
  if (window.lnOfflineStream) return;
  var D = document, CH = 10800, BLK = CH * 10, MAX = 150 * 1024 * 1024, CACHE_MAX = 200 * 1024 * 1024, LAT = 0.15;
  var K_SEND = 'lnmusic_ofs_send', K_RECV = 'lnmusic_ofs_recv', K_MODE = 'lnmusic_ofs_mode', LIVE_MIN = 12 * 1024 * 1024;
  function ls(k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v === '1'; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v ? '1' : '0'); } catch (e) {} }
  var IS_AND = D.documentElement.classList.contains('ln-android');   // menyiarkan hanya dari APK Android; menerima bisa di web & Android
  var sendOn = IS_AND && ls(K_SEND, true), recvOn = ls(K_RECV, true);
  var mode = (function () { try { var m = localStorage.getItem(K_MODE); return /^(auto|live|file)$/.test(m) ? m : 'auto'; } catch (e) { return 'auto'; } })();
  var liveCalls = {}, liveStream = null, liveSrc = '', liveRx = null, liveEl = null;
  var tx = null, rx = null, cache = {}, cacheOrder = [], muted = {}, applying = 0, applyT = 0, applied = null, nativeBlock = null, txTimer = 0;

  function g(fn, d) { try { var v = fn(); return v === undefined ? d : v; } catch (e) { return d; } }
  var audio = function () { return D.getElementById('html5-audio'); };
  var myId = function () { return g(function () { return peer.id; }, ''); };
  var inRoom = function () { return !!(g(function () { return isRoomConnected; }, false) && myId()); };
  var roomView = function () { try { var t = document.getElementById('tab-together'), a = document.getElementById('room-active-area'); return !!(inRoom() && t && a && !t.classList.contains('hidden') && !a.classList.contains('hidden') && !document.body.classList.contains('ln-room-min')); } catch (e) { return false; } };   // tombol melayang hanya tampil saat layar room sedang dibuka
  var conns = function () { return g(function () { return connections.filter(function (c) { return c && c.open; }); }, []); };
  var canCtl = function () { return !!g(function () { return canPlayControl(); }, false); };
  var toast = function (m) { try { showToast(m); } catch (e) {} };
  var isRemote = function () { return !!g(function () { return isRemoteAction; }, false); };
  var curId = function () { return g(function () { return currentTrack.id; }, ''); };

  function hash(s) { var h = 5381; for (var i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); }
  function mkTid(name, size, extra) { return 'f' + hash(name + '|' + size + '|' + extra) + size.toString(36); }
  function mimeOf(name, t) {
    if (t && /^(audio|video)\//.test(t)) return t;
    var e = (String(name).match(/\.([a-z0-9]{2,5})$/i) || [])[1] || '';
    return ({ mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', flac: 'audio/flac', ogg: 'audio/ogg', opus: 'audio/ogg', wav: 'audio/wav', mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mkv: 'video/x-matroska', mov: 'video/quicktime', '3gp': 'video/3gpp' })[e.toLowerCase()] || 'audio/mpeg';
  }
  function toAB(d) {
    if (d instanceof ArrayBuffer) return d;
    if (d && d.buffer) return d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength);
    return null;
  }
  function b64ToAB(b) { var s = atob(b), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer; }
  function readB64(b, off, len) {                           // potongan Blob -> teks base64
    var sl = b.slice(off, off + len);
    return new Promise(function (res, rej) {
      var r = new FileReader();
      r.onload = function () { var t = String(r.result || ''), k = t.indexOf(','); res(k < 0 ? '' : t.slice(k + 1)); };
      r.onerror = rej; r.readAsDataURL(sl);
    });
  }

  // ---------- kirim ----------
  function route(to) {
    var cs = conns(), t = null;
    cs.forEach(function (c) { if (c.peer === to) t = c; });
    if (t) return t;
    return g(function () { return isHost; }, false) ? null : (cs[0] || null);   // tamu: semua lewat host
  }
  function sendAll(m) { conns().forEach(function (c) { try { c.send(m); } catch (e) {} }); }
  function pace(c) {
    return new Promise(function (res) {
      (function w(n) {
        var dc = c.dataChannel || c._dc, b = (dc && dc.bufferedAmount) || 0;
        if (b < 512 * 1024 || n > 250) res(); else setTimeout(function () { w(n + 1); }, 40);
      })(0);
    });
  }
  function serve(to, start, t) {
    t.serving[to] = (t.serving[to] || 0) + 1;
    var run = t.serving[to], i = Math.max(0, start | 0), n = t.meta.n;
    (function step() {
      if (tx !== t || t.serving[to] !== run || i >= n) return;
      var c = route(to); if (!c) return;
      pace(c).then(function () {
        if (tx !== t || t.serving[to] !== run) return;
        var jobs = [], k;
        for (k = 0; k < 8 && i + k < n; k++) jobs.push(i + k);
        return Promise.all(jobs.map(function (ix) { return t.read(ix * CH, CH); })).then(function (bufs) {
          if (tx !== t || t.serving[to] !== run) return;
          bufs.forEach(function (str, j) { try { c.send({ type: 'OFS_CHUNK', tid: t.tid, i: jobs[j], to: to, d: str }); } catch (e) {} });
          i += jobs.length; step();
        });
      }).catch(function () {});
    })();
  }
  function stateMsg(kind, time, playing) {
    var t = tx || rx; if (!t) return null;
    return { type: 'OFS_STATE', tid: t.tid, src: t.src || myId(), meta: t.meta, kind: kind, time: +time || 0, playing: !!playing };
  }
  function pos() {
    if (tx && tx.native) return tx.nPos + (tx.nPlaying ? (Date.now() - tx.nAt) / 1000 : 0);
    return audio().currentTime || 0;
  }
  function stopTx(keepLive) {
    if (txTimer) { clearInterval(txTimer); txTimer = 0; }
    if (tx && tx.live && !keepLive) { var m = stateMsg('stop', 0, false); if (m) sendAll(m); closeLive(); }
    tx = null; paint();
  }
  function beginTx(t, time, playing) {
    stopTx(t.live); stopLiveRx(); rx = null; tx = t; t.src = myId(); t.serving = {};
    sendAll(stateMsg('start', time, playing));
    txTimer = setInterval(function () {
      if (!tx || !inRoom()) return;
      var m = stateMsg('tick', pos(), tx.native ? tx.nPlaying : !audio().paused); if (m) sendAll(m); liveSync(); paint();
    }, 3000);
    if (t.live) { setTimeout(liveSync, 400); setTimeout(liveSync, 2000); }
    paint();
    toast(t.vid ? (t.live ? '🎬 Siaran video live ke room…' : '🎬 Menyiarkan video ke room…') : (t.live ? '📡 Siaran live ke room (Opus)…' : '📡 Menyiarkan lagu ke room…'));
  }
  function maybeStartBlob(track) {
    if (!sendOn || !inRoom() || !canCtl() || !conns().length) return;
    var blob = track.blob || g(function () { return offlineTracks.filter(function (o) { return o.id === track.id; })[0].blob; }, null);
    if (!blob) return;
    var vid = !!(track.vid || /^video\//.test(blob.type || ''));
    var live = mode === 'live' || (mode === 'auto' && blob.size > LIVE_MIN);
    if (!live && blob.size > MAX) return toast('Lagu terlalu besar untuk mode File (maks 150 MB). Pakai mode Live.');
    var name = String(track.title || 'Lagu').slice(0, 80);
    if (live) {
      return beginTx({ tid: mkTid(name, blob.size, blob.lastModified || 0), localId: track.id, live: true,
        vid: vid, meta: { name: name, artist: String(track.artist || '').slice(0, 40), size: 0, n: 0, mime: 'audio/mpeg', live: true, vid: vid } }, audio().currentTime || 0, !audio().paused);
    }
    var meta = { name: name, artist: String(track.artist || '').slice(0, 40), size: blob.size, mime: mimeOf(track.title, blob.type), n: Math.ceil(blob.size / CH), cs: CH, vid: vid };
    var a = audio();
    beginTx({ tid: mkTid(name, blob.size, blob.lastModified || 0), localId: track.id, meta: meta, read: function (o, l) { return readB64(blob, o, l); } }, a.currentTime || 0, !a.paused);
  }

  // ---------- mode live (audio WebRTC) ----------
  function opusSdp(sdp) {                                   // Opus stereo, bitrate tinggi, mode musik
    try {
      var pts = []; sdp.replace(/a=rtpmap:(\d+) opus\/48000/gi, function (m, pt) { pts.push(pt); return m; });
      var add = ['stereo=1', 'sprop-stereo=1', 'maxaveragebitrate=320000', 'maxplaybackrate=48000', 'useinbandfec=1', 'usedtx=0', 'cbr=0'];
      pts.forEach(function (pt) {
        var re = new RegExp('a=fmtp:' + pt + ' ([^\\r\\n]*)');
        if (re.test(sdp)) sdp = sdp.replace(re, function (m, p) {
          var keep = p.split(';').filter(function (x) { return !/^(stereo|sprop-stereo|maxaveragebitrate|maxplaybackrate|usedtx|cbr|useinbandfec)$/.test(x.split('=')[0].trim()); });
          return 'a=fmtp:' + pt + ' ' + keep.concat(add).join(';');
        });
        else sdp = sdp.replace(new RegExp('(a=rtpmap:' + pt + ' opus/48000[^\\r\\n]*)'), '$1\r\na=fmtp:' + pt + ' ' + add.join(';'));
      });
    } catch (e) {}
    return sdp;
  }
  function getLiveStream() {
    var ctx = g(function () { return vrCtx; }, null), vr = g(function () { return vrNodes; }, null), src = ctx && vr ? 'dest' : 'cap';
    var wantV = !!(tx && tx.vid), key = src + (wantV ? 'v' : '');
    var alive = function (t) { return t.readyState === 'live'; };
    if (liveStream && liveSrc === key && liveStream.getAudioTracks().some(alive) && (!wantV || liveStream.getVideoTracks().some(alive))) return liveStream;
    var s = null, a = audio();
    try {
      var cap = a.captureStream || a.mozCaptureStream, cs = cap ? cap.call(a) : null;
      if (src === 'dest') {
        var dest = ctx.createMediaStreamDestination(); vr.dry.connect(dest); vr.wet.connect(dest); if (ctx.state === 'suspended') ctx.resume(); s = dest.stream;
        if (wantV && cs) cs.getVideoTracks().forEach(function (t) { s.addTrack(t); });   // audio lewat vocal remover, gambar dari elemen video
      } else s = cs;
    } catch (e) { s = null; }
    if (s) {
      s.getAudioTracks().forEach(function (t) { try { t.contentHint = 'music'; } catch (e) {} });
      s.getVideoTracks().forEach(function (t) { try { t.contentHint = 'motion'; } catch (e) {} });
    }
    liveStream = s; liveSrc = key; return s;
  }
  function liveTargets() {
    var m = {}; conns().forEach(function (c) { m[c.peer] = 1; });
    g(function () { Object.keys(members).forEach(function (k) { m[k] = 1; }); });
    delete m[myId()]; return Object.keys(m);
  }
  function closeLive() {
    Object.keys(liveCalls).forEach(function (k) { var e = liveCalls[k]; if (e && e.call) { try { e.call.close(); } catch (x) {} } });
    liveCalls = {};
  }
  function liveSync() {
    if (!tx || !tx.live || !inRoom()) return;
    var s = getLiveStream(), tr = s && s.getAudioTracks()[0]; if (!tr) return;
    var vt = tx.vid ? s.getVideoTracks()[0] : null;
    if (tx.vid && !vt) return;                              // video belum punya gambar (metadata belum dimuat): coba lagi 3 detik lagi
    liveTargets().forEach(function (id) {
      var e = liveCalls[id];
      if (e && e.call && !!e.vid !== !!tx.vid) {            // lagu <-> video berganti: sambungan dibuat ulang karena jumlah track berbeda
        try { e.call.close(); } catch (x) {} delete liveCalls[id]; e = null;
      }
      if (e && e.call) {
        var sds = []; try { sds = e.call.peerConnection.getSenders(); } catch (x) {}
        if (e.track !== tr) { try { var sd = sds.filter(function (x) { return !x.track || x.track.kind === 'audio'; })[0]; if (sd) { sd.replaceTrack(tr); e.track = tr; } } catch (x) {} }
        if (vt && e.vtrack !== vt) { try { var sv = sds.filter(function (x) { return x.track && x.track.kind === 'video'; })[0]; if (sv) { sv.replaceTrack(vt); e.vtrack = vt; } } catch (x) {} }
        return;
      }
      if (e && e.dead && Date.now() - e.dead < 30000) return;
      var c = g(function () { return peer.call(id, s, { metadata: { ofs: 1, tid: tx.tid, vid: tx.vid ? 1 : 0 }, sdpTransform: opusSdp }); }, null);
      if (!c) return;
      var ent = liveCalls[id] = { call: c, track: tr, vtrack: vt, vid: !!tx.vid };
      var dead = function () { if (liveCalls[id] === ent) liveCalls[id] = { dead: Date.now() }; };
      c.on('close', dead); c.on('error', dead);
      setTimeout(function () {
        try {
          c.peerConnection.getSenders().forEach(function (sd) {
            if (!sd.track) return;
            var pr = sd.getParameters(); if (!pr.encodings || !pr.encodings.length) pr.encodings = [{}];
            if (sd.track.kind === 'audio') pr.encodings[0].maxBitrate = 320000;
            else if (sd.track.kind === 'video') pr.encodings[0].maxBitrate = 3000000;   // ~3 Mbps: cukup untuk 720p
            else return;
            sd.setParameters(pr);
          });
        } catch (x) {}
      }, 1500);
      setTimeout(function () { if (liveCalls[id] === ent && !c.open) { try { c.close(); } catch (x) {} } }, 15000);
    });
  }
  function liveVol() { var v = D.getElementById('volume-bar'); return Math.max(0, Math.min(1, (v && +v.value >= 0 ? +v.value : 100) / 100)); }
  function liveElement() {
    if (!liveEl) { liveEl = D.createElement('video'); liveEl.id = 'ofs-live-audio'; liveEl.className = 'ln-vid-hide'; liveEl.autoplay = true; liveEl.playsInline = true; D.body.appendChild(liveEl); }
    return liveEl;
  }
  function vidUI(on) { g(function () { window.lnOfflineVideo.mountEl(liveEl, on); }); }
  function stopLiveRx() { if (liveRx) { try { liveRx.close(); } catch (e) {} liveRx = null; } if (liveEl) { vidUI(false); liveEl.srcObject = null; } }
  function onLiveCall(call) {
    var md = call.metadata || {};
    if (!recvOn || typeof md.tid !== 'string' || muted[md.tid]) { try { call.close(); } catch (e) {} return; }
    if (liveRx && liveRx !== call) { try { liveRx.close(); } catch (e) {} }
    liveRx = call;
    call.answer(undefined, { sdpTransform: opusSdp });
    call.on('stream', function (s) {
      var el = liveElement(); el.srcObject = s; el.volume = liveVol();
      var showV = function () { if (md.vid || s.getVideoTracks().length) { vidUI(true); g(function () { window.lnOfflineVideo.reveal(); }); } };
      showV(); try { s.addEventListener('addtrack', showV); } catch (e) {}
      var p = el.play(); if (p && p.catch) p.catch(function () { toast('Ketuk layar untuk mendengar siaran'); D.addEventListener('click', function () { el.play(); }, { once: true }); });
      paint();
    });
    call.on('close', function () { if (liveRx === call) liveRx = null; paint(); });
    call.on('error', function () {});
  }
  function showLive(d) {
    if (rx && rx.live && rx.tid === d.tid) { rx.meta = d.meta; return; }
    rx = { tid: d.tid, src: d.src, meta: d.meta, live: true, dl: null };
    var a = audio(); try { a.pause(); } catch (e) {}
    pauseNative();
    g(function () { if (ytReady && ytPlayer && ytPlayer.pauseVideo) ytPlayer.pauseVideo(); });
    g(function () { window.lnOfflineVideo.mount(false); });   // video pemutar lokal disembunyikan; gambar siaran dipasang saat stream tiba
    var track = { id: 'ofs-live-' + d.tid, title: d.meta.name, artist: d.meta.artist || 'Siaran Room', type: 'offline', ofs: true, live: true, vid: !!d.meta.vid, thumb: g(function () { return DEFAULT_LOGO; }, '') };
    g(function () { currentTrack = track; });
    g(function () { D.getElementById('player-title').textContent = track.title; D.getElementById('player-artist').textContent = track.artist; });
    g(function () { setPlayingUI(true); }); g(function () { updateMediaSession(track); });
    if (track.vid) { vidUI(!!(liveEl && liveEl.srcObject)); g(function () { window.lnOfflineVideo.reveal(); }); }
    paint();
  }

  // ---------- jalur native APK (lagu tab Offline hasil Pindai Musik) ----------
  function LM() { return g(function () { return window.lnLocal.plugin(); }, null); }
  var nativeBusy = false, nativeSkip = '', nativeHint = '';  // nativeSkip: id lagu yang gagal/ditolak (jangan dicoba tiap detik); nativeHint: id lagu yang sudah diberi tahu "tanpa izin"
  function pauseNative() { var lm = LM(); if (lm && lm.pause) { try { var p = lm.pause(); if (p && p.catch) p.catch(function () {}); } catch (e) {} } }
  function nativeReader(lm, id) {                           // baca blok besar sekali jalan, lalu potong per CH (hemat panggilan jembatan Capacitor)
    var blocks = {}, order = [];
    function block(bi) {
      if (blocks[bi]) return blocks[bi];
      var p = lm.readChunk({ id: id, offset: bi * BLK, length: BLK }).then(function (x) { return String((x && x.data) || ''); });
      blocks[bi] = p; order.push(bi);
      while (order.length > 4) delete blocks[order.shift()];
      p.catch(function () { if (blocks[bi] === p) delete blocks[bi]; });
      return p;
    }
    return function (o, l) {                                // o selalu kelipatan CH (kelipatan 3), jadi potongan base64 tetap rata
      var bi = Math.floor(o / BLK), at = ((o - bi * BLK) / 3) * 4;
      return block(bi).then(function (str) { return str.substr(at, Math.ceil(l / 3) * 4); });
    };
  }
  function nativeBegin(item, st) {
    var lm = LM(); if (!lm || !item || nativeBusy || !sendOn || !inRoom() || !canCtl() || !conns().length) return;
    if (nativeSkip !== '' && String(nativeSkip) === String(item.id)) return;
    nativeBusy = true;
    var fail = function (msg) { nativeSkip = item.id; toast(msg); };
    lm.readChunk({ id: item.id, offset: 0, length: 16 }).then(function (r) {
      var size = +(r && r.size) || 0;
      if (!size) return fail('Ukuran file lagu tidak terbaca');
      if (size > MAX) return fail('Lagu terlalu besar untuk disiarkan (maks 150 MB)');
      var meta = { name: String(item.title || 'Lagu').slice(0, 80), artist: String(item.artist || '').slice(0, 40), size: size, mime: mimeOf(item.title, r.mime), n: Math.ceil(size / CH), cs: CH };
      var t = { tid: mkTid(meta.name, size, item.id), localId: 'native:' + item.id, native: true, nativeId: item.id, meta: meta,
        nPos: (st && st.pos || 0) / 1000, nPlaying: !st || !!st.playing, nAt: Date.now(), read: nativeReader(lm, item.id) };
      beginTx(t, t.nPos, t.nPlaying);
    }).catch(function (e) {
      var m = String((e && e.message) || e);
      fail(/not implemented|unimplemented/i.test(m) ? 'Siaran lagu butuh APK versi terbaru (readChunk belum ada)' : 'Gagal membaca lagu untuk disiarkan: ' + m);
    }).then(function () { nativeBusy = false; });
  }
  function nativeTick() {
    var lm = LM(); if (!lm || !sendOn || !inRoom() || !conns().length) return;
    lm.getState().then(function (s) {
      if (!s || !s.active) return;
      if (nativeSkip !== '' && String(nativeSkip) !== String(s.id)) nativeSkip = '';
      if (String(s.id) === String(nativeBlock)) return; nativeBlock = null;
      if (!canCtl()) {                                      // tamu tanpa izin kontrol: lagunya hanya terdengar di perangkat sendiri
        if (s.playing && String(nativeHint) !== String(s.id)) { nativeHint = s.id; toast('Lagu ini hanya terdengar olehmu. Minta izin kontrol putar ke host supaya bisa disiarkan ke room.'); }
        return;
      }
      if (!tx || !tx.native || String(tx.nativeId) !== String(s.id)) {
        var it = g(function () { return lnLocal.items().filter(function (x) { return String(x.id) === String(s.id); })[0]; }, null);
        if (s.playing && it) nativeBegin(it, s); return;
      }
      var exp = tx.nPos + (tx.nPlaying ? (Date.now() - tx.nAt) / 1000 : 0), now = s.pos / 1000;
      var kind = !!s.playing !== tx.nPlaying ? (s.playing ? 'play' : 'pause') : (Math.abs(now - exp) > 1.5 ? 'seek' : '');
      tx.nPos = now; tx.nPlaying = !!s.playing; tx.nAt = Date.now();
      if (kind) sendAll(stateMsg(kind, now, s.playing));
    }).catch(function () {});
  }

  // ---------- terima ----------
  function hold(ms) { applying++; clearTimeout(applyT); applyT = setTimeout(function () { applying = 0; }, ms); }
  function remember(tid, blob, meta) {
    if (!cache[tid]) cacheOrder.push(tid);
    cache[tid] = { blob: blob, meta: meta };
    var tot = function () { return cacheOrder.reduce(function (a, k) { return a + (cache[k] ? cache[k].blob.size : 0); }, 0); };
    while (cacheOrder.length > 1 && tot() > CACHE_MAX) { var old = cacheOrder.shift(); if (old !== tid) delete cache[old]; else cacheOrder.push(old); }
  }
  function settle(d, atRecv) {
    var a = audio(), t = (+d.time || 0) + (d.playing ? (Date.now() - atRecv) / 1000 + LAT : 0);
    try { if (isFinite(a.duration) && t > a.duration) t = Math.max(0, a.duration - 0.1); } catch (e) {}
    applied = { playing: !!d.playing, time: Math.max(0, t), at: Date.now() }; applying = 0; clearTimeout(applyT);   // sesudah ini hanya event gema yang ditahan (lihat echo)
    try { a.currentTime = Math.max(0, t); } catch (e) {}
    if (d.playing) {
      var p = a.play(); if (p && p.catch) p.catch(function () { toast('Ketuk ▶ untuk mendengarkan siaran'); });
      g(function () { setPlayingUI(true); });
    } else { a.pause(); g(function () { setPlayingUI(false); }); }
  }
  function playRemote(d, c, atRecv) {
    var a = audio(), track = { id: 'ofs-' + d.tid, title: d.meta.name, artist: d.meta.artist || 'Siaran Room', type: 'offline', blob: c.blob, ofs: true, vid: !!d.meta.vid,
      thumb: g(function () { return DEFAULT_LOGO; }, '') };
    stopLiveRx(); rx = { tid: d.tid, src: d.src, meta: d.meta, dl: null, pend: null };
    pauseNative(); hold(2600);
    var done = false, fin = function () { if (done) return; done = true; a.removeEventListener('loadedmetadata', fin); settle(d, atRecv); };
    a.addEventListener('loadedmetadata', fin);
    setTimeout(fin, 2500);
    window.__lnOfsOrigPlay(track, !!d.meta.vid);
    paint();
  }
  function sendNeed(start) {
    if (!rx) return;
    var c = route(rx.src); if (!c) return;
    try { c.send({ type: 'OFS_NEED', tid: rx.tid, from: myId(), to: rx.src, start: start | 0 }); } catch (e) {}
  }
  function startDownload(d) {
    if (rx && rx.tid === d.tid && rx.dl) { rx.pend = d; rx.pendAt = Date.now(); return; }
    stopLiveRx(); rx = { tid: d.tid, src: d.src, meta: d.meta, pend: d, pendAt: Date.now(), dl: { parts: [], got: 0, n: d.meta.n, at: Date.now() } };
    sendNeed(0); toast('📥 Menerima lagu dari room…'); paint();
  }
  function onChunk(d) {
    if (!rx || !rx.dl || rx.tid !== d.tid) return;
    var i = d.i, dl = rx.dl;
    if (typeof d.d !== 'string' || d.d.length > 16000 || !(i >= 0 && i < dl.n) || dl.parts[i]) return;
    var ab; try { ab = b64ToAB(d.d); } catch (e) { return; }
    var want = i === dl.n - 1 ? rx.meta.size - (dl.n - 1) * CH : CH;
    if (ab.byteLength !== want) return;                     // potongan rusak/terpotong: abaikan, nanti diminta ulang oleh rxTick
    dl.parts[i] = ab; dl.got++; dl.at = Date.now();
    if (dl.got % 20 === 0) paint();
    if (dl.got < dl.n) return;
    var blob = new Blob(dl.parts, { type: rx.meta.mime });
    remember(rx.tid, blob, rx.meta);
    var p = rx.pend, at = rx.pendAt; rx.dl = null;
    if (p && !muted[rx.tid]) playRemote(p, cache[rx.tid], at);
    paint();
  }
  function rxTick() {
    if (!rx || !rx.dl || Date.now() - rx.dl.at < 8000) return;
    for (var i = 0; i < rx.dl.n; i++) if (!rx.dl.parts[i]) break;
    rx.dl.at = Date.now(); sendNeed(i);
  }
  function onState(d) {
    if (tx && tx.tid === d.tid) {                           // aku sumbernya: hanya terima kontrol dari peserta berizin
      if (d.kind === 'play' || d.kind === 'pause' || d.kind === 'seek') {
        if (tx.native) {
          var lm = LM(); if (!lm) return;
          if (d.kind === 'seek') lm.seek({ ms: Math.round(d.time * 1000) });
          else if ((d.kind === 'play') !== tx.nPlaying) lm.toggle();
          return;
        }
        settle({ time: d.time, playing: d.kind === 'pause' ? false : (d.kind === 'play' ? true : d.playing) }, Date.now());
      }
      return;
    }
    if (!recvOn) return;
    if (d.kind === 'start') { delete muted[d.tid]; if (tx) stopTx(); } else if (muted[d.tid]) return;
    if (d.meta.live) {
      if (d.kind === 'stop') { stopLiveRx(); if (rx && rx.live) rx = null; paint(); return; }
      return showLive(d);
    }
    var here = curId() === 'ofs-' + d.tid && rx && rx.tid === d.tid && !rx.dl;
    var c = cache[d.tid];
    if (here && d.kind !== 'start') {
      var a = audio(), exp = (+d.time || 0) + (d.playing ? LAT : 0);
      if (d.kind === 'tick') {
        if (!!d.playing === a.paused || Math.abs(a.currentTime - exp) > 0.8) settle(d, Date.now());
      } else settle({ time: d.time, playing: d.kind === 'pause' ? false : (d.kind === 'play' ? true : d.playing) }, Date.now());
      return;
    }
    if (c) return playRemote(d, c, Date.now());
    startDownload(d);
  }
  function validMeta(m) {
    if (!m || typeof m !== 'object') return null;
    if (m.live === true) return { name: String(m.name || 'Lagu').slice(0, 80), artist: String(m.artist || '').slice(0, 40), size: 0, n: 0, mime: 'audio/mpeg', live: true, vid: m.vid === true };
    var size = +m.size, n = +m.n;
    if (+m.cs !== CH || !(size > 0 && size <= MAX) || n !== Math.ceil(size / CH)) return null;
    return { name: String(m.name || 'Lagu').slice(0, 80), artist: String(m.artist || '').slice(0, 40), size: size, n: n, mime: /^(audio|video)\/[\w.+-]+$/.test(m.mime) ? m.mime : 'audio/mpeg', vid: m.vid === true };
  }

  // ---------- penerimaan pesan ----------
  function onOfs(d, conn) {
    if (!/^OFS_(STATE|NEED|CHUNK)$/.test(d.type) || typeof d.tid !== 'string' || !/^[a-z0-9]{3,40}$/.test(d.tid)) return;
    var me = myId(), host = g(function () { return isHost; }, false);
    if (host && conn) {
      if (d.type !== 'OFS_NEED') {                          // tamu tanpa izin kontrol tidak boleh menyiarkan
        var fromGuest = g(function () { return session === 'custom' || !isAdminPeer(conn.peer); }, true);
        var sm = g(function () { return members[conn.peer]; }, null) || {};
        if (fromGuest && !(sm.ctl || sm.role === 'admin')) return;
      }
      if (d.to && d.to !== me) {                            // relay khusus ke satu peserta
        conns().forEach(function (c) { if (c.peer === d.to) { try { c.send(d); } catch (e) {} } });
        return;
      }
      if (!d.to) conns().forEach(function (c) { if (c !== conn) { try { c.send(d); } catch (e) {} } });
    }
    if (d.to && d.to !== me) return;
    if (d.type === 'OFS_NEED') { if (tx && !tx.live && tx.tid === d.tid && d.from) serve(String(d.from), d.start, tx); return; }
    if (d.type === 'OFS_CHUNK') return onChunk(d);
    var m = validMeta(d.meta); if (!m || typeof d.src !== 'string') { warnOld(d); return; }
    d.meta = m; onState(d);
  }
  var oldWarned = 0;
  function warnOld(d) {                                      // pengirim memakai versi lama (tanpa cs) -> beri tahu sekali
    if (oldWarned || !d || !d.meta || d.meta.live || +d.meta.cs === CH || d.type !== 'OFS_STATE') return;
    oldWarned = 1; toast('Ada siaran lagu dari versi aplikasi yang lebih lama. Muat ulang / update LNMusic supaya bisa mendengarnya.');
  }

  // ---------- kontrol dari pemutar lokal ----------
  function streamTid() {
    if (tx && !tx.native && curId() === tx.localId) return tx.tid;
    if (rx && !rx.dl && curId() === 'ofs-' + rx.tid) return rx.tid;
    return null;
  }
  function echo(kind, a) {                                  // apakah event ini hanya gema dari sinkronisasi yang baru diterapkan?
    if (applying) return true;
    var ap = applied; if (!ap || Date.now() - ap.at > 1500) return false;
    if (kind === 'play') return ap.playing;
    if (kind === 'pause') return !ap.playing;
    return Math.abs(a.currentTime - (ap.time + (ap.playing ? (Date.now() - ap.at) / 1000 : 0))) < 1.5;
  }
  function hookAudio() {
    var a = audio(); if (!a || a.__ofs) return; a.__ofs = 1;
    [['play', 'play'], ['pause', 'pause'], ['seeked', 'seek']].forEach(function (p) {
      a.addEventListener(p[0], function () {
        if (a.ended || echo(p[1], a) || !inRoom() || !canCtl() || !streamTid()) return;
        var m = stateMsg(p[1], a.currentTime, !a.paused); if (m) sendAll(m);
      });
    });
    var oe = a.onended;                                     // peserta tidak lompat antrian sendiri; ikut pengirim
    a.onended = function () { if (rx && curId() === 'ofs-' + rx.tid && !(tx)) return; return oe && oe.apply(this, arguments); };
  }
  function hookPlay() {
    if (window.__lnOfsOrigPlay || typeof window.playTrack !== 'function') return false;
    var orig = window.playTrack; window.__lnOfsOrigPlay = orig;
    window.playTrack = function (track) {
      var remote = isRemote(), mine = track && track.ofs;
      if (!mine) {
        if (rx && track && (curId() === 'ofs-' + rx.tid || curId() === 'ofs-live-' + rx.tid)) muted[rx.tid] = true;   // peserta pindah lagu sendiri: jangan dibajak tick berikutnya
        var oldStop = tx && tx.live ? stateMsg('stop', 0, false) : null, keep = !!(track && track.type === 'offline' && !remote);
        if (tx) { if (tx.native) nativeBlock = tx.nativeId; stopTx(keep); }
        stopLiveRx(); rx = null;
      }
      if (!mine) pauseNative();                             // pemutar native tidak boleh jalan bersamaan dengan pemutar web
      var out = orig.apply(this, arguments);
      if (!mine && !remote && track && track.type === 'offline') { try { maybeStartBlob(track); } catch (e) {} }
      if (!mine && !(tx && tx.live) && Object.keys(liveCalls).length) { if (oldStop) sendAll(oldStop); closeLive(); }
      return out;
    };
    return true;
  }
  function hookNative() {
    var L = window.lnLocal; if (!L || L.__ofs || typeof L.play !== 'function') return;
    L.__ofs = 1; var op = L.play;
    L.play = function (items, i) {
      nativeBlock = null; nativeSkip = '';
      if (rx && !tx) {                                      // memilih lagu sendiri berarti berhenti mengikuti siaran room
        muted[rx.tid] = true;
        if (rx.live) stopLiveRx(); else { try { audio().pause(); } catch (e) {} }
        rx = null; paint();
      }
      var r = op.apply(this, arguments);
      var it = items && items[i]; if (it) setTimeout(function () { nativeBegin(it, { pos: 0, playing: true }); }, 400);
      return r;
    };
  }

  // ---------- UI kecil ----------
  var chip = null, stEl = null, fab = null, panel = null, open = false;
  var ICON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="2"/><path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9"/><path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5"/><path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5"/><path d="M19.1 4.9C23 8.8 23 15.2 19.1 19.1"/></svg>';
  function injectCss() {
    if (D.getElementById('ln-ofs-css')) return;
    var st = D.createElement('style'); st.id = 'ln-ofs-css';
    st.textContent =
      '#ln-ofs{position:fixed;right:12px;bottom:calc(env(safe-area-inset-bottom,0px) + 132px);z-index:9990;display:none;flex-direction:column;align-items:flex-end;gap:8px;font-family:inherit}' +
      '#ln-ofs .o-row{display:flex;align-items:center;gap:8px}' +
      '#ln-ofs .o-st{display:none;align-items:center;gap:7px;max-width:200px;padding:7px 12px;border-radius:999px;font-size:12px;font-weight:600;color:#d1fae5;background:rgba(21,21,26,.78);border:1px solid rgba(34,211,106,.22);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px)}' +
      '#ln-ofs .o-st i{flex:none;width:7px;height:7px;border-radius:50%;background:#22d36a;box-shadow:0 0 8px rgba(34,211,106,.9);animation:ofsDot 1.6s ease-in-out infinite}' +
      '#ln-ofs .o-st span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '#ln-ofs .o-fab{width:42px;height:42px;padding:0;border-radius:50%;display:grid;place-items:center;color:#d4d4d8;background:rgba(21,21,26,.78);border:1px solid rgba(255,255,255,.12);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);box-shadow:0 6px 18px rgba(0,0,0,.45);transition:transform .15s,background .2s,color .2s}' +
      '#ln-ofs .o-fab:active{transform:scale(.9)}' +
      '#ln-ofs .o-fab.live{color:#04130a;border-color:transparent;background:linear-gradient(100deg,#16a34a,#22d36a);animation:ofsRing 2.2s ease-out infinite}' +
      '#ln-ofs .o-pan{display:none;width:268px;padding:8px;border-radius:22px;background:rgba(21,21,26,.92);border:1px solid rgba(34,211,106,.16);-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px);box-shadow:0 14px 40px rgba(0,0,0,.55);transform-origin:bottom right;animation:ofsIn .18s ease-out}' +
      '#ln-ofs .o-item{display:flex;align-items:center;gap:12px;width:100%;padding:10px;border:0;border-radius:16px;background:transparent;color:#fafafa;text-align:left;font:inherit}' +
      '#ln-ofs .o-item:active{background:rgba(255,255,255,.06)}' +
      '#ln-ofs .o-tx{flex:1;min-width:0}' +
      '#ln-ofs .o-tx b{display:block;font-size:13px;font-weight:700;line-height:1.25}' +
      '#ln-ofs .o-tx small{display:block;margin-top:2px;font-size:11px;font-weight:500;line-height:1.3;color:#a1a1aa}' +
      '#ln-ofs .o-sw{position:relative;flex:none;width:40px;height:23px;border-radius:999px;background:rgba(255,255,255,.14);transition:background .2s}' +
      '#ln-ofs .o-sw::after{content:"";position:absolute;top:3px;left:3px;width:17px;height:17px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.4);transition:transform .2s}' +
      '#ln-ofs .o-item.on .o-sw{background:linear-gradient(100deg,#16a34a,#22d36a)}' +
      '#ln-ofs .o-item.on .o-sw::after{transform:translateX(17px)}' +
      '@keyframes ofsIn{from{opacity:0;transform:translateY(6px) scale(.97)}to{opacity:1;transform:none}}' +
      '@keyframes ofsDot{0%,100%{opacity:1}50%{opacity:.35}}' +
      '@keyframes ofsRing{0%{box-shadow:0 0 0 0 rgba(34,211,106,.5),0 6px 20px rgba(34,211,106,.35)}70%,100%{box-shadow:0 0 0 12px rgba(34,211,106,0),0 6px 20px rgba(34,211,106,.35)}}';
    D.head.appendChild(st);
  }
  function item(id, title, sub, fn) {
    var b = D.createElement('button'); b.type = 'button'; b.id = id; b.className = 'o-item'; b.onclick = fn;
    b.innerHTML = '<span class="o-tx"><b></b><small></small></span><span class="o-sw"></span>';
    b.querySelector('b').textContent = title; b.querySelector('small').textContent = sub;
    return b;
  }
  function buildChip() {
    if (chip || !D.body) return;
    injectCss();
    chip = D.createElement('div'); chip.id = 'ln-ofs';
    panel = D.createElement('div'); panel.className = 'o-pan';
    if (IS_AND) panel.appendChild(item('ln-ofs-s', 'Siarkan lagu / video saya', 'Lagu & video offline ikut terdengar / terlihat di room', function () {
      sendOn = !sendOn; lsSet(K_SEND, sendOn); if (!sendOn && tx) stopTx(); paint();
      toast(sendOn ? 'Lagu offline kamu akan disiarkan ke room' : 'Siaran lagu offline dimatikan');
    }));
    panel.appendChild(item('ln-ofs-r', 'Terima siaran', 'Putar lagu / video yang disiarkan peserta lain', function () {
      recvOn = !recvOn; lsSet(K_RECV, recvOn); paint();
      toast(recvOn ? 'Siaran lagu dari room diterima' : 'Siaran lagu dari room diabaikan (hemat kuota)');
    }));
    var row = D.createElement('div'); row.className = 'o-row';
    stEl = D.createElement('div'); stEl.className = 'o-st'; stEl.innerHTML = '<i></i><span></span>';
    fab = D.createElement('button'); fab.type = 'button'; fab.className = 'o-fab'; fab.setAttribute('aria-label', 'Siaran lagu'); fab.innerHTML = ICON;
    fab.onclick = function () { open = !open; paint(); };
    row.appendChild(stEl); row.appendChild(fab);
    chip.appendChild(panel); chip.appendChild(row);
    D.body.appendChild(chip);
    D.addEventListener('click', function (e) { if (open && chip && !chip.contains(e.target)) { open = false; paint(); } }, true);
  }
  function pickFiles(files) {
    if (!IS_AND) return toast('Menyiarkan lagu hanya tersedia di aplikasi Android');
    files = files.filter(function (f) { return f.size > 0; });
    if (!files.length) return;
    if (inRoom() && !canCtl()) return toast('Kamu belum punya izin kontrol putar di room ini');
    var isV = function (f) { return /^video\//.test(f.type || ''); };
    var big = files.filter(function (f) { return f.size > MAX && !isV(f); }).length;
    if (big) toast(big + ' file dilewati (maks 150 MB untuk siaran)');
    var tracks = files.filter(function (f) { return f.size <= MAX || isV(f); }).map(function (f, i) {
      return { id: 'loc-' + Date.now() + '-' + i, title: f.name.replace(/\.[^/.]+$/, ''), artist: isV(f) ? 'Video Perangkat' : 'Lagu Perangkat', type: 'offline', vid: isV(f), blob: f, thumb: g(function () { return DEFAULT_LOGO; }, '') };
    });
    if (!tracks.length) return;
    try { playTrackFromList(tracks, 0, true); } catch (e) { window.playTrack(tracks[0], true); }
  }
  function paint() {
    buildChip(); if (!chip) return;
    var show = roomView(); chip.style.display = show ? 'flex' : 'none';
    if (!show) { open = false; return; }
    panel.style.display = open ? 'block' : 'none';
    var txt = '';
    if (tx) txt = (tx.live ? 'Siaran live · ' : 'Menyiarkan · ') + conns().length + ' peserta';
    else if (rx && rx.live) txt = 'Mendengar siaran live';
    else if (rx && rx.dl) txt = 'Menerima lagu ' + Math.round(rx.dl.got / rx.dl.n * 100) + '%';
    else if (rx && curId() === 'ofs-' + rx.tid) txt = 'Mendengar siaran room';
    stEl.lastChild.textContent = txt; stEl.style.display = txt ? 'flex' : 'none';
    fab.classList.toggle('live', !!txt);
    var bs = D.getElementById('ln-ofs-s'), br = D.getElementById('ln-ofs-r');
    if (bs) bs.classList.toggle('on', !!sendOn);
    if (br) br.classList.toggle('on', !!recvOn);
  }

  // ---------- init ----------
  function init() {
    if (!D.body) return false;
    var ok = hookPlay(); hookAudio(); hookNative(); buildChip();
    window.lnWrapOnce && window.lnWrapOnce('handleIncomingSyncData', 'ofs', function (orig) {
      return function (data, conn) {
        if (data && typeof data.type === 'string' && data.type.indexOf('OFS_') === 0) { try { onOfs(data, conn); } catch (e) { console.warn('OFS', e); } return; }
        return orig.apply(this, arguments);
      };
    });
    setInterval(function () { if (!inRoom()) { if (tx) stopTx(); stopLiveRx(); } paint(); rxTick(); hookNative(); }, 1000);
    var vb = D.getElementById('volume-bar'); if (vb) vb.addEventListener('input', function () { if (liveEl) liveEl.volume = liveVol(); });
    setInterval(nativeTick, 1000);
    return ok;
  }
  window.lnOfsOnCall = onLiveCall;
  window.lnOfflineStream = { _onOfs: onOfs, _state: function () { return { tx: tx, rx: rx, cache: Object.keys(cache), liveCalls: liveCalls }; }, _opusSdp: opusSdp, pick: pickFiles };
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', init, { once: true }); else init();
})();
