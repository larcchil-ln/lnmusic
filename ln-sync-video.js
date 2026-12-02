/* LNMusic: NONTON BARENG FILE SAMA (offline).
   Tiap orang memilih file video yang SAMA dari perangkatnya sendiri. Tidak ada file yang dikirim lewat internet,
   hanya perintah kecil (putar / jeda / geser / koreksi waktu) lewat koneksi room PeerJS yang sudah ada.
   Jadi hemat kuota, tidak patah-patah, dan bisa untuk file berukuran besar (GB).

   Pesan (semua bertipe LNW_*, di-relay host seperti OFS_*):
     LNW_OPEN  {id, fp, name, size, dur, by}            pemilik sesi membuka video
     LNW_JOIN  {id, fp, dur, name, to?}                 peserta sudah memilih file (siap)
     LNW_STATE {fp, kind: play|pause|seek|tick|hello, time, playing, to?}
     LNW_CLOSE {fp}                                 pemilik sesi menutup
   Kecocokan file: ukuran + SHA-256 dari 256 KB awal & 256 KB akhir (nama file boleh beda). */
(function () {
  'use strict';
  if (window.lnSyncVideo) return;
  var D = document, EDGE = 262144;

  function g(fn, d) { try { var v = fn(); return v === undefined ? d : v; } catch (e) { return d; } }
  var $ = function (id) { return D.getElementById(id); };
  var myId = function () { return g(function () { return peer.id; }, ''); };
  var inRoom = function () { return !!(g(function () { return isRoomConnected; }, false) && myId()); };
  var conns = function () { return g(function () { return connections.filter(function (c) { return c && c.open; }); }, []); };
  var canCtl = function () { return !inRoom() || !!g(function () { return canPlayControl(); }, false); };
  var toast = function (m) { try { showToast(m); } catch (e) {} };
  var myName = function () { var n = $('lr-name'); return String((n && n.value) || '').trim().slice(0, 24) || 'Teman'; };
  function fmt(s) { s = Math.max(0, Math.floor(+s || 0)); var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (x < 10 ? '0' : '') + x; }
  function mb(n) { return n >= 1073741824 ? (n / 1073741824).toFixed(2) + ' GB' : (n / 1048576).toFixed(0) + ' MB'; }

  // ---------- state ----------
  var sess = null;            // {fp, name, size, dur, src, srcName}
  var vid = null, url = '', ready = {}, applyUntil = 0, ui = {}, openUI = false, lastTick = 0, pendingPlay = false;

  // ---------- fingerprint file ----------
  function hex(buf) { var u = new Uint8Array(buf), s = ''; for (var i = 0; i < 12; i++) s += (u[i] < 16 ? '0' : '') + u[i].toString(16); return s; }
  function fingerprint(file) {
    var size = file.size;
    if (!(window.crypto && crypto.subtle) || !file.slice || !file.arrayBuffer) return Promise.resolve('s' + size.toString(36) + ':nohash');
    var head = file.slice(0, EDGE).arrayBuffer(), tail = file.slice(Math.max(0, size - EDGE), size).arrayBuffer();
    return Promise.all([head, tail]).then(function (p) {
      var all = new Uint8Array(p[0].byteLength + p[1].byteLength);
      all.set(new Uint8Array(p[0]), 0); all.set(new Uint8Array(p[1]), p[0].byteLength);
      return crypto.subtle.digest('SHA-256', all);
    }).then(function (h) { return 's' + size.toString(36) + ':' + hex(h); })
      .catch(function () { return 's' + size.toString(36) + ':nohash'; });
  }

  // ---------- kirim ----------
  function route(to) {
    var cs = conns(), t = null;
    cs.forEach(function (c) { if (c.peer === to) t = c; });
    if (t) return t;
    return g(function () { return isHost; }, false) ? null : (cs[0] || null);
  }
  function send(m) {
    if (!inRoom()) return;
    if (m.to) { var c = route(m.to); if (c) try { c.send(m); } catch (e) {} return; }
    conns().forEach(function (c) { try { c.send(m); } catch (e) {} });
  }
  function stateMsg(kind, to) {
    var m = { type: 'LNW_STATE', fp: sess.fp, kind: kind, time: vid ? +vid.currentTime || 0 : 0, playing: !!(vid && !vid.paused && !vid.ended) };
    if (to) m.to = to;
    return m;
  }
  function bcast(kind) { if (sess && vid && canCtl()) send(stateMsg(kind)); }

  // ---------- terima ----------
  function onMsg(d, conn) {
    if (!/^LNW_(OPEN|JOIN|STATE|CLOSE)$/.test(d.type) || typeof d.fp !== 'string' || !/^s[a-z0-9]{1,12}:[a-z0-9]{3,30}$/.test(d.fp)) return;
    var me = myId(), host = g(function () { return isHost; }, false);
    if (host && conn) {
      if (d.type !== 'LNW_JOIN') {                          // tamu tanpa izin kontrol tidak boleh mengatur putaran
        var fromGuest = g(function () { return session === 'custom' || !isAdminPeer(conn.peer); }, true);
        var sm = g(function () { return members[conn.peer]; }, null) || {};
        if (fromGuest && !(sm.ctl || sm.role === 'admin')) return;
      }
      if (d.to && d.to !== me) { conns().forEach(function (c) { if (c.peer === d.to) { try { c.send(d); } catch (e) {} } }); return; }
      if (!d.to) conns().forEach(function (c) { if (c !== conn) { try { c.send(d); } catch (e) {} } });
    }
    if (d.to && d.to !== me) return;
    var from = typeof d.id === 'string' && /^[\w-]{1,80}$/.test(d.id) ? d.id : (conn ? conn.peer : '');

    if (d.type === 'LNW_OPEN') {
      var nm = String(d.name || 'video').slice(0, 80), by = String(d.by || 'Teman').slice(0, 24);
      sess = { fp: d.fp, name: nm, size: +d.size || 0, dur: +d.dur || 0, src: from, srcName: by };
      if (vid && vid._fp !== d.fp) closeVideo();            // sesi baru dari orang lain
      toast(by + ' ngajak nonton bareng: ' + nm + '. Buka tombol film, lalu pilih file yang sama.');
      paint(); return;
    }
    if (d.type === 'LNW_CLOSE') {
      if (sess && sess.fp === d.fp) { toast('Sesi nonton bareng ditutup'); closeVideo(); sess = null; ready = {}; paint(); }
      return;
    }
    if (d.type === 'LNW_JOIN') {
      if (!sess || sess.fp !== d.fp) return;
      ready[from || d.name] = String(d.name || 'Teman').slice(0, 24);
      paint();
      if (vid && vid._fp === d.fp && sess.src === me && from) send(stateMsg('hello', from));   // pemilik sesi menyamakan peserta baru
      return;
    }
    if (d.type === 'LNW_STATE') {
      if (!sess || !vid || vid._fp !== d.fp || !Number.isFinite(+d.time)) return;
      applyState(d);
    }
  }

  function applyState(d) {
    var t = Math.max(0, +d.time), dur = vid.duration || 0;
    if (dur && t > dur) t = dur;
    applyUntil = Date.now() + 700;
    var playing = !!d.playing;
    if (d.kind === 'play' || d.kind === 'hello' || d.kind === 'tick') if (playing) t += 0.15;   // kompensasi jeda jaringan
    var drift = vid.currentTime - t;
    if (d.kind === 'seek' || d.kind === 'hello' || d.kind === 'play' || d.kind === 'pause' || Math.abs(drift) > 1.2) {
      if (Math.abs(drift) > 0.25 || d.kind === 'seek') { vid._skip = Date.now(); try { vid.currentTime = t; } catch (e) {} }
      vid.playbackRate = 1;
    } else if (Math.abs(drift) > 0.3) {
      vid.playbackRate = drift > 0 ? 0.95 : 1.05;            // geser pelan-pelan, tidak terasa
    } else vid.playbackRate = 1;
    if (playing && vid.paused) { var p = vid.play(); if (p && p.catch) p.catch(function () { pendingPlay = true; paint(); }); }
    if (!playing && !vid.paused) vid.pause();
    paint();
  }

  // ---------- pemutar ----------
  function closeVideo() {
    if (vid) { try { vid.pause(); } catch (e) {} vid.removeAttribute('src'); try { vid.load(); } catch (e) {} if (vid.parentNode) vid.parentNode.removeChild(vid); }
    if (url) { try { URL.revokeObjectURL(url); } catch (e) {} }
    vid = null; url = ''; pendingPlay = false;
  }

  function loadFile(file) {
    if (!file) return;
    if (!/^video\//.test(file.type || '') && !/\.(mp4|m4v|webm|mkv|mov|avi|3gp)$/i.test(file.name || '')) return toast('Itu bukan file video');
    toast('Memeriksa file...');
    fingerprint(file).then(function (fp) {
      var v = D.createElement('video'); v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'metadata';
      var u = URL.createObjectURL(file);
      v.onloadedmetadata = function () {
        var dur = v.duration || 0;
        if (sess && sess.fp !== fp) {
          var near = sess.dur && dur && Math.abs(sess.dur - dur) < 1;
          if (!near) { URL.revokeObjectURL(u); return toast('File beda dengan punya ' + sess.srcName + ' (' + sess.name + ', ' + mb(sess.size) + '). Pilih file yang sama persis.'); }
          toast('File tidak identik tapi durasinya sama, tetap disinkronkan');
          fp = sess.fp;
        }
        pauseMusic(); closeVideo();
        vid = v; url = u; v._fp = fp; v.className = 'lw-vid'; v.setAttribute('disablepictureinpicture', '');
        bind(v);
        ui.stage.insertBefore(v, ui.stage.firstChild);
        var fresh = !sess || sess.fp !== fp;
        if (fresh) {
          sess = { fp: fp, name: file.name, size: file.size, dur: dur, src: myId(), srcName: myName() };
          ready = {}; ready[myId() || 'me'] = myName();
          send({ type: 'LNW_OPEN', id: myId(), fp: fp, name: file.name.slice(0, 80), size: file.size, dur: dur, by: myName() });
          toast(inRoom() ? 'Video dibuka. Tunggu teman memilih file yang sama, lalu tekan putar.' : 'Video dibuka (belum di room, hanya kamu)');
        } else {
          ready[myId() || 'me'] = myName();
          send({ type: 'LNW_JOIN', id: myId(), fp: fp, dur: dur, name: myName() });
          toast('File cocok. Menunggu perintah putar dari ' + sess.srcName);
        }
        paint();
      };
      v.onerror = function () { URL.revokeObjectURL(u); toast('Video tidak bisa diputar di perangkat ini (format/codec tidak didukung)'); };
      v.src = u;
    });
  }

  function pauseMusic() {
    g(function () { htmlAudio.pause(); }); g(function () { ytPlayer.pauseVideo(); });
  }

  function bind(v) {
    var echo = function () { return Date.now() < applyUntil; };
    v.addEventListener('play', function () { if (!echo()) bcast('play'); paint(); });
    v.addEventListener('pause', function () { if (!echo() && !v.ended) bcast('pause'); paint(); });
    v.addEventListener('seeked', function () { if (v._skip && Date.now() - v._skip < 5000) { v._skip = 0; paint(); return; } if (!echo()) bcast('seek'); paint(); });
    v.addEventListener('timeupdate', function () { paintTime(); });
    v.addEventListener('ended', paint);
    v.addEventListener('click', function () { toggle(); });
  }

  function toggle() {
    if (!vid) return;
    if (!canCtl()) return toast('Kamu belum punya izin kontrol putar di room ini');
    if (vid.paused) { var p = vid.play(); if (p && p.catch) p.catch(function () {}); } else vid.pause();
  }
  function seekTo(t) {
    if (!vid) return;
    if (!canCtl()) { paintTime(); return toast('Kamu belum punya izin kontrol putar di room ini'); }
    vid.currentTime = Math.max(0, Math.min(vid.duration || t, t));
  }

  // ---------- UI ----------
  function css() {
    var st = D.createElement('style');
    st.textContent =
      '#lw-fab{position:fixed;right:12px;bottom:calc(env(safe-area-inset-bottom,0px) + 186px);z-index:9989;width:42px;height:42px;padding:0;border-radius:50%;display:none;place-items:center;color:#d4d4d8;background:rgba(21,21,26,.78);border:1px solid rgba(255,255,255,.12);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);box-shadow:0 4px 14px rgba(0,0,0,.4)}' +
      '#lw-fab.on{display:grid}#lw-fab.live{color:#04130a;border-color:transparent;background:linear-gradient(100deg,#16a34a,#22d36a)}#lw-fab svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}' +
      '#lw-fab:active{transform:scale(.9)}' +
      '#lw{position:fixed;inset:0;z-index:10040;display:none;flex-direction:column;background:#000;color:#fff;font-family:inherit}#lw.on{display:flex}' +
      '#lw .lw-top{display:flex;align-items:center;gap:10px;padding:calc(env(safe-area-inset-top,0px) + 10px) 12px 10px;background:linear-gradient(#000,rgba(0,0,0,0))}' +
      '#lw .lw-top b{flex:1;min-width:0;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '#lw button{font:inherit;color:inherit;background:rgba(255,255,255,.12);border:0;border-radius:999px;padding:8px 14px;font-size:13px;font-weight:600}' +
      '#lw button:active{transform:scale(.95)}#lw button.pri{background:#22d36a;color:#04130a}#lw button:disabled{opacity:.4}' +
      '#lw .lw-stage{position:relative;flex:1;min-height:0;display:flex;align-items:center;justify-content:center}' +
      '#lw .lw-vid{width:100%;height:100%;object-fit:contain;background:#000}' +
      '#lw .lw-empty{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:24px;text-align:center}' +
      '#lw .lw-empty p{margin:0;font-size:13px;color:#a1a1aa;max-width:300px;line-height:1.5}' +
      '#lw .lw-tap{position:absolute;inset:0;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,.6)}' +
      '#lw .lw-bar{padding:10px 14px calc(env(safe-area-inset-bottom,0px) + 12px);background:linear-gradient(rgba(0,0,0,0),#000);display:flex;flex-direction:column;gap:8px}' +
      '#lw .lw-row{display:flex;align-items:center;gap:10px;font-size:12px;font-variant-numeric:tabular-nums}' +
      '#lw input[type=range]{flex:1;accent-color:#22d36a;height:28px}' +
      '#lw .lw-st{font-size:12px;color:#86efac;text-align:center;min-height:16px}';
    D.head.appendChild(st);
  }

  var ICON = '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M10 9.5v5l4.5-2.5z"/></svg>';

  function build() {
    if (ui.root || !D.body) return;
    css();
    ui.fab = D.createElement('button'); ui.fab.id = 'lw-fab'; ui.fab.type = 'button'; ui.fab.setAttribute('aria-label', 'Nonton bareng file sama'); ui.fab.innerHTML = ICON;
    ui.fab.onclick = function () { openUI = true; paint(); };
    D.body.appendChild(ui.fab);

    var r = ui.root = D.createElement('div'); r.id = 'lw';
    r.innerHTML =
      '<div class="lw-top"><button type="button" data-a="close">Tutup</button><b data-r="title">Nonton bareng</b><button type="button" data-a="pick">Pilih video</button></div>' +
      '<div class="lw-stage" data-r="stage"><div class="lw-empty" data-r="empty"><p data-r="hint"></p><button type="button" class="pri" data-a="pick">Pilih file video</button></div>' +
      '<div class="lw-tap" data-r="tap"><button type="button" class="pri" data-a="tap">Ketuk untuk mulai</button></div></div>' +
      '<div class="lw-bar"><div class="lw-st" data-r="st"></div>' +
      '<div class="lw-row"><button type="button" data-a="play" data-r="play">Putar</button><span data-r="cur">0:00</span><input type="range" min="0" max="1000" value="0" data-r="seek"><span data-r="dur">0:00</span><button type="button" data-a="fs">Layar penuh</button></div></div>';
    D.body.appendChild(r);
    r.querySelectorAll('[data-r]').forEach(function (e) { ui[e.getAttribute('data-r')] = e; });

    var inp = ui.file = D.createElement('input'); inp.type = 'file'; inp.accept = 'video/*,.mkv'; inp.style.display = 'none';
    inp.onchange = function () { var f = inp.files && inp.files[0]; inp.value = ''; loadFile(f); };
    D.body.appendChild(inp);

    r.addEventListener('click', function (e) {
      var b = e.target.closest('[data-a]'); if (!b) return;
      var a = b.getAttribute('data-a');
      if (a === 'close') { openUI = false; paint(); }
      else if (a === 'pick') inp.click();
      else if (a === 'play') toggle();
      else if (a === 'tap') { pendingPlay = false; if (vid && sess) { var p = vid.play(); if (p && p.catch) p.catch(function () {}); } paint(); }
      else if (a === 'fs') { var el = ui.stage; var f = el.requestFullscreen || el.webkitRequestFullscreen; if (f) try { f.call(el); } catch (x) {} }
    });
    ui.seek.addEventListener('change', function () { if (vid && vid.duration) seekTo(ui.seek.value / 1000 * vid.duration); });
  }

  function paintTime() {
    if (!ui.root || !vid) return;
    var d = vid.duration || 0, c = vid.currentTime || 0;
    ui.cur.textContent = fmt(c); ui.dur.textContent = fmt(d);
    if (D.activeElement !== ui.seek) ui.seek.value = d ? Math.round(c / d * 1000) : 0;
  }

  function paint() {
    build(); if (!ui.root) return;
    var inR = inRoom(), invited = !!(sess && !vid);
    ui.fab.classList.toggle('on', inR || !!sess || !!vid);
    ui.fab.classList.toggle('live', invited || !!(vid && !vid.paused));
    ui.root.classList.toggle('on', openUI);
    if (!openUI) return;
    var ctl = canCtl();
    ui.title.textContent = sess ? sess.name : 'Nonton bareng (file sama)';
    ui.empty.style.display = vid ? 'none' : 'flex';
    ui.hint.textContent = sess && !vid
      ? sess.srcName + ' mengajak nonton "' + sess.name + '" (' + mb(sess.size) + '). Pilih file video yang sama dari perangkatmu, filenya tidak dikirim, hanya waktu putarnya yang disinkronkan.'
      : 'Kamu dan teman pilih file video yang sama dari perangkat masing-masing. Setelah semua siap, tekan putar dan semuanya jalan bareng, tanpa kuota untuk kirim video.';
    ui.tap.style.display = pendingPlay ? 'flex' : 'none';
    ui.play.textContent = vid && !vid.paused ? 'Jeda' : 'Putar';
    ui.play.disabled = !vid || !ctl; ui.seek.disabled = !vid || !ctl;
    var names = Object.keys(ready).map(function (k) { return ready[k]; });
    ui.st.textContent = !vid ? '' : (!inR ? 'Belum masuk room' : (names.length ? 'Siap: ' + names.join(', ') : '')) + (ctl ? '' : ' • kamu hanya menonton');
    paintTime();
  }

  // ---------- init ----------
  function init() {
    if (!D.body) return false;
    build();
    window.lnWrapOnce && window.lnWrapOnce('handleIncomingSyncData', 'lnw', function (orig) {
      return function (data, conn) {
        if (data && typeof data.type === 'string' && data.type.indexOf('LNW_') === 0) { try { onMsg(data, conn); } catch (e) { console.warn('LNW', e); } return; }
        return orig.apply(this, arguments);
      };
    });
    setInterval(function () {
      if (!inRoom() && vid) { /* keluar room: video tetap bisa ditonton sendiri */ }
      if (vid && sess && !vid.paused && sess.src === myId() && canCtl() && Date.now() - lastTick > 3000) { lastTick = Date.now(); send(stateMsg('tick')); }
      paint();
    }, 1000);
    return true;
  }
  window.lnSyncVideo = { open: function () { openUI = true; paint(); }, _onMsg: onMsg };
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', init, { once: true }); else init();
})();
