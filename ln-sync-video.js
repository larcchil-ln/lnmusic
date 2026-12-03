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
  var roomView = function () { try { var t = document.getElementById('tab-together'), a = document.getElementById('room-active-area'); return !!(inRoom() && t && a && !t.classList.contains('hidden') && !a.classList.contains('hidden') && !document.body.classList.contains('ln-room-min')); } catch (e) { return false; } };   // tombol melayang hanya tampil saat layar room sedang dibuka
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
    vid = null; url = ''; pendingPlay = false; buffering = false;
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
    v.addEventListener('play', function () { if (!echo()) bcast('play'); paint(); showUI(); });
    v.addEventListener('pause', function () { if (!echo() && !v.ended) bcast('pause'); paint(); showUI(); });
    v.addEventListener('seeked', function () { buffering = false; if (v._skip && Date.now() - v._skip < 5000) { v._skip = 0; paint(); return; } if (!echo()) bcast('seek'); paint(); });
    v.addEventListener('timeupdate', function () { paintTime(); });
    v.addEventListener('waiting', function () { buffering = true; paint(); });
    v.addEventListener('seeking', function () { buffering = true; paint(); });
    v.addEventListener('playing', function () { buffering = false; paint(); });
    v.addEventListener('canplay', function () { buffering = false; paint(); });
    v.addEventListener('ended', function () { showUI(); paint(); });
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
  var IC = {
    chev: '<path d="M15 18l-6-6 6-6"/>',
    play: '<path class="f" d="M8 5.2v13.6a1 1 0 0 0 1.5.86l11-6.8a1 1 0 0 0 0-1.72l-11-6.8A1 1 0 0 0 8 5.2z"/>',
    pause: '<path class="f" d="M7 5h3.4v14H7zM13.6 5H17v14h-3.4z"/>',
    back: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/><text x="12" y="15.2" text-anchor="middle" font-size="7.6" font-weight="700" stroke="none" fill="currentColor">10</text>',
    fwd: '<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 4v5h-5"/><text x="12" y="15.2" text-anchor="middle" font-size="7.6" font-weight="700" stroke="none" fill="currentColor">10</text>',
    users: '<path d="M17 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M21 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
    swap: '<path d="M17 3l4 4-4 4M3 7h18M7 21l-4-4 4-4M21 17H3"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
    fs: '<path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/>',
    fsx: '<path d="M8 3v3a2 2 0 0 1-2 2H3M21 8h-3a2 2 0 0 1-2-2V3M3 16h3a2 2 0 0 1 2 2v3M16 21v-3a2 2 0 0 1 2-2h3"/>',
    eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    x: '<path d="M18 6L6 18M6 6l12 12"/>',
    check: '<path d="M20 6L9 17l-5-5"/>',
    film: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path class="f" d="M10 9.5v5l4.5-2.5z"/>',
    crown: '<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/>',
    file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>'
  };
  function ic(n, cls) { return '<svg class="lw-ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + IC[n] + '</svg>'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function hue(s) { var h = 0; s = String(s); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360; return h; }
  function avatar(name, sz) { var n = String(name || '?').trim(); return '<span class="lw-av' + (sz ? ' ' + sz : '') + '" style="background:linear-gradient(135deg,hsl(' + hue(n) + ',62%,52%),hsl(' + ((hue(n) + 40) % 360) + ',62%,38%))">' + esc(n.charAt(0).toUpperCase() || '?') + '</span>'; }
  function setT(el, v) { if (el && el.textContent !== v) el.textContent = v; }
  function setH(el, v) { if (el && el._h !== v) { el._h = v; el.innerHTML = v; } }

  function css() {
    var st = D.createElement('style');
    st.textContent = [
      '#lw,#lw-fab{--a:#22d36a;--a2:#16a34a;--tx:#fff;--mu:#a1a1aa;--gl:rgba(18,18,22,.62);--bd:rgba(255,255,255,.12)}',
      /* tombol melayang */
      '#lw-fab{position:fixed;right:12px;bottom:calc(env(safe-area-inset-bottom,0px) + 186px);z-index:9989;width:46px;height:46px;padding:0;border-radius:50%;display:none;place-items:center;color:#e4e4e7;background:var(--gl);border:1px solid var(--bd);-webkit-backdrop-filter:blur(16px) saturate(1.4);backdrop-filter:blur(16px) saturate(1.4);box-shadow:0 6px 20px rgba(0,0,0,.45);transition:transform .15s}',
      '#lw-fab.on{display:grid}#lw-fab:active{transform:scale(.9)}',
      '#lw-fab.live{color:#04130a;border-color:transparent;background:linear-gradient(135deg,var(--a),var(--a2))}',
      '#lw-fab.live::after{content:"";position:absolute;inset:-1px;border-radius:50%;border:2px solid var(--a);animation:lwPulse 1.8s ease-out infinite;pointer-events:none}',
      '@keyframes lwPulse{0%{transform:scale(1);opacity:.7}100%{transform:scale(1.55);opacity:0}}',
      '#lw-fab .lw-ic{width:22px;height:22px}',
      /* root */
      '#lw{position:fixed;inset:0;z-index:10040;display:none;background:#000;color:var(--tx);font-family:inherit;overflow:hidden;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}',
      '#lw.on{display:block;animation:lwIn .22s ease-out}@keyframes lwIn{from{opacity:0;transform:scale(1.015)}to{opacity:1;transform:none}}',
      '#lw *{box-sizing:border-box}',
      '#lw button{font:inherit;color:inherit;border:0;background:none;padding:0;cursor:pointer;-webkit-appearance:none;appearance:none}',
      '.lw-ic{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none}.lw-ic .f{fill:currentColor;stroke:none}',
      /* panggung video */
      '#lw .lw-stage{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:radial-gradient(120% 90% at 50% 0%,#12171a 0%,#000 70%)}',
      '#lw .lw-vid{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#000}',
      '#lw .lw-spin{position:absolute;left:50%;top:50%;width:54px;height:54px;margin:-27px 0 0 -27px;border-radius:50%;border:3px solid rgba(255,255,255,.18);border-top-color:var(--a);animation:lwSpin .8s linear infinite;display:none;pointer-events:none}',
      '#lw .lw-spin.on{display:block}@keyframes lwSpin{to{transform:rotate(360deg)}}',
      '#lw .lw-rip{position:absolute;top:0;bottom:0;width:34%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;font-size:12px;font-weight:700;background:rgba(255,255,255,.14);opacity:0;pointer-events:none}',
      '#lw .lw-rip.l{left:0;border-radius:0 100% 100% 0/0 50% 50% 0}#lw .lw-rip.r{right:0;border-radius:100% 0 0 100%/50% 0 0 50%}',
      '#lw .lw-rip.go{animation:lwRip .55s ease-out}@keyframes lwRip{0%{opacity:0}25%{opacity:1}100%{opacity:0}}',
      /* lobi */
      '#lw .lw-empty{position:relative;z-index:2;width:100%;max-width:420px;padding:calc(env(safe-area-inset-top,0px) + 70px) 20px calc(env(safe-area-inset-bottom,0px) + 24px);display:flex;flex-direction:column;align-items:stretch;gap:16px;max-height:100%;overflow:auto}',
      '#lw .lw-hero{display:flex;flex-direction:column;align-items:center;text-align:center;gap:10px}',
      '#lw .lw-orb{width:84px;height:84px;border-radius:26px;display:grid;place-items:center;color:#04130a;background:linear-gradient(135deg,var(--a),var(--a2));box-shadow:0 14px 40px rgba(34,211,106,.35),inset 0 1px 0 rgba(255,255,255,.4)}',
      '#lw .lw-orb .lw-ic{width:40px;height:40px}',
      '#lw .lw-hero h2{margin:6px 0 0;font-size:22px;line-height:1.2;font-weight:800;letter-spacing:-.01em}',
      '#lw .lw-hero p{margin:0;font-size:13.5px;line-height:1.55;color:var(--mu);max-width:340px}',
      '#lw .lw-card{border:1px solid var(--bd);background:rgba(255,255,255,.05);border-radius:18px;padding:14px;display:flex;flex-direction:column;gap:12px}',
      '#lw .lw-file{display:flex;align-items:center;gap:12px}',
      '#lw .lw-file .ico{width:44px;height:44px;border-radius:12px;display:grid;place-items:center;background:rgba(34,211,106,.14);color:var(--a)}',
      '#lw .lw-file .meta{min-width:0;flex:1}#lw .lw-file b{display:block;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '#lw .lw-file span{display:block;margin-top:2px;font-size:12px;color:var(--mu)}',
      '#lw .lw-steps{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:11px}',
      '#lw .lw-steps li{display:flex;align-items:flex-start;gap:12px;font-size:13px;line-height:1.45;color:#d4d4d8}',
      '#lw .lw-steps i{flex:none;width:24px;height:24px;border-radius:50%;display:grid;place-items:center;font-style:normal;font-size:12px;font-weight:800;background:rgba(255,255,255,.1);color:#fff}',
      '#lw .lw-steps li.cur i{background:var(--a);color:#04130a}',
      '#lw .lw-steps b{color:#fff}',
      '#lw .lw-cta{height:52px;border-radius:16px;display:flex;align-items:center;justify-content:center;gap:10px;font-size:15px;font-weight:800;color:#04130a;background:linear-gradient(135deg,var(--a),var(--a2));box-shadow:0 10px 28px rgba(34,211,106,.3);transition:transform .12s}',
      '#lw .lw-cta:active{transform:scale(.97)}',
      '#lw .lw-note{margin:0;text-align:center;font-size:11.5px;line-height:1.5;color:#71717a}',
      '#lw .lw-mini{display:flex;align-items:center;justify-content:center;gap:8px;font-size:12px;color:var(--mu)}',
      /* tap untuk gabung */
      '#lw .lw-tap{position:absolute;inset:0;z-index:5;display:none;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:rgba(0,0,0,.72);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);text-align:center;padding:24px}',
      '#lw .lw-tap.on{display:flex}#lw .lw-tap p{margin:0;font-size:13px;color:#d4d4d8}',
      '#lw .lw-tap button{width:84px;height:84px;border-radius:50%;display:grid;place-items:center;color:#04130a;background:linear-gradient(135deg,var(--a),var(--a2));box-shadow:0 12px 36px rgba(34,211,106,.4)}',
      '#lw .lw-tap button .lw-ic{width:38px;height:38px}',
      /* lapisan kontrol */
      '#lw .lw-ui{position:absolute;inset:0;z-index:3;pointer-events:none;display:flex;flex-direction:column;justify-content:space-between;transition:opacity .28s}',
      '#lw .lw-ui>*{pointer-events:auto}',
      '#lw.lw-hide .lw-ui{opacity:0}#lw.lw-hide .lw-ui>*{pointer-events:none}#lw.lw-hide{cursor:none}',
      '#lw .lw-top{display:flex;align-items:center;gap:8px;padding:calc(env(safe-area-inset-top,0px) + 10px) calc(env(safe-area-inset-right,0px) + 12px) 26px calc(env(safe-area-inset-left,0px) + 12px);background:linear-gradient(rgba(0,0,0,.78),rgba(0,0,0,0))}',
      '#lw .lw-ib{width:42px;height:42px;border-radius:50%;display:grid;place-items:center;background:var(--gl);border:1px solid var(--bd);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);transition:transform .12s,background .15s;flex:none}',
      '#lw .lw-ib:active{transform:scale(.88)}#lw .lw-ib:disabled{opacity:.35}',
      '#lw .lw-ttl{flex:1;min-width:0;padding:0 4px}#lw .lw-ttl b{display:block;font-size:15px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '#lw .lw-ttl span{display:block;margin-top:1px;font-size:11.5px;color:#d4d4d8;opacity:.8;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '#lw .lw-ppl{height:42px;padding:0 12px 0 6px;border-radius:999px;display:flex;align-items:center;gap:8px;background:var(--gl);border:1px solid var(--bd);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);font-size:13px;font-weight:700;flex:none}',
      '#lw .lw-ppl:active{transform:scale(.95)}',
      '#lw .lw-stack{display:flex}#lw .lw-stack .lw-av+.lw-av{margin-left:-9px}',
      '#lw .lw-av{width:28px;height:28px;border-radius:50%;display:grid;place-items:center;font-size:12px;font-weight:800;color:#fff;border:2px solid #101014;flex:none}',
      '#lw .lw-av.lg{width:40px;height:40px;font-size:16px;border:0}',
      '#lw .lw-mid{position:absolute;left:0;right:0;top:50%;transform:translateY(-50%);display:flex;align-items:center;justify-content:center;gap:clamp(24px,10vw,64px);pointer-events:none!important}',
      '#lw .lw-mid>button{pointer-events:auto}#lw.lw-hide .lw-mid>button{pointer-events:none}',
      '#lw .lw-sk{width:56px;height:56px;border-radius:50%;display:grid;place-items:center;background:rgba(0,0,0,.35);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);transition:transform .12s}',
      '#lw .lw-sk .lw-ic{width:30px;height:30px}#lw .lw-sk:active{transform:scale(.88)}',
      '#lw .lw-pp{width:76px;height:76px;border-radius:50%;display:grid;place-items:center;color:#04130a;background:#fff;box-shadow:0 10px 32px rgba(0,0,0,.5);transition:transform .12s}',
      '#lw .lw-pp .lw-ic{width:34px;height:34px}#lw .lw-pp:active{transform:scale(.9)}#lw .lw-pp:disabled,#lw .lw-sk:disabled{opacity:.4}',
      '#lw.lw-buf .lw-pp{opacity:0;pointer-events:none!important}',
      '#lw .lw-bot{padding:34px calc(env(safe-area-inset-right,0px) + 16px) calc(env(safe-area-inset-bottom,0px) + 14px) calc(env(safe-area-inset-left,0px) + 16px);background:linear-gradient(rgba(0,0,0,0),rgba(0,0,0,.85));display:flex;flex-direction:column;gap:10px}',
      '#lw .lw-pills{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-height:26px}',
      '#lw .lw-pill{display:inline-flex;align-items:center;gap:7px;height:26px;padding:0 11px;border-radius:999px;font-size:11.5px;font-weight:700;background:rgba(255,255,255,.1);border:1px solid var(--bd);color:#e4e4e7;-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px)}',
      '#lw .lw-pill .lw-ic{width:13px;height:13px}',
      '#lw .lw-dot{width:7px;height:7px;border-radius:50%;background:#71717a;flex:none}',
      '#lw .lw-pill.ok{color:#86efac;background:rgba(34,211,106,.12);border-color:rgba(34,211,106,.3)}#lw .lw-pill.ok .lw-dot{background:var(--a);box-shadow:0 0 0 3px rgba(34,211,106,.22)}',
      '#lw .lw-pill.wait{color:#fcd34d;background:rgba(251,191,36,.1);border-color:rgba(251,191,36,.28)}#lw .lw-pill.wait .lw-dot{background:#fbbf24;animation:lwBlink 1.2s ease-in-out infinite}',
      '@keyframes lwBlink{50%{opacity:.3}}',
      '#lw .lw-seekrow{display:flex;align-items:center;gap:12px;font-size:12px;font-weight:600;font-variant-numeric:tabular-nums}',
      '#lw .lw-seekrow>span{min-width:38px;text-align:center;color:#e4e4e7}',
      '#lw .lw-track{position:relative;flex:1;height:30px;display:flex;align-items:center;touch-action:none;cursor:pointer}',
      '#lw .lw-rail{position:relative;width:100%;height:4px;border-radius:4px;background:rgba(255,255,255,.28);transition:height .15s}',
      '#lw .lw-track.drag .lw-rail,#lw .lw-track:hover .lw-rail{height:7px}',
      '#lw .lw-fill{position:absolute;left:0;top:0;bottom:0;width:0;border-radius:4px;background:linear-gradient(90deg,var(--a2),var(--a))}',
      '#lw .lw-thumb{position:absolute;top:50%;left:0;width:16px;height:16px;margin:-8px 0 0 -8px;border-radius:50%;background:#fff;box-shadow:0 2px 8px rgba(0,0,0,.5);transition:transform .15s}',
      '#lw .lw-track.drag .lw-thumb{transform:scale(1.35)}',
      '#lw .lw-track.off{opacity:.55;cursor:not-allowed}',
      /* panel penonton */
      '#lw .lw-scrim{position:absolute;inset:0;z-index:6;background:rgba(0,0,0,.55);opacity:0;pointer-events:none;transition:opacity .25s}#lw .lw-scrim.on{opacity:1;pointer-events:auto}',
      '#lw .lw-sheet{position:absolute;left:0;right:0;bottom:0;z-index:7;max-width:520px;margin:0 auto;max-height:78%;display:flex;flex-direction:column;border-radius:26px 26px 0 0;background:rgba(24,24,28,.96);-webkit-backdrop-filter:blur(24px);backdrop-filter:blur(24px);border:1px solid var(--bd);border-bottom:0;transform:translateY(105%);transition:transform .3s cubic-bezier(.2,.8,.2,1);padding-bottom:calc(env(safe-area-inset-bottom,0px) + 14px)}',
      '#lw .lw-sheet.on{transform:none}',
      '#lw .lw-grab{width:40px;height:4px;border-radius:4px;background:rgba(255,255,255,.25);margin:10px auto 4px}',
      '#lw .lw-sh{display:flex;align-items:center;justify-content:space-between;padding:8px 18px 10px}#lw .lw-sh b{font-size:16px}#lw .lw-sh span{font-size:12px;color:var(--mu)}',
      '#lw .lw-list{overflow:auto;padding:0 12px;display:flex;flex-direction:column;gap:2px}',
      '#lw .lw-row{display:flex;align-items:center;gap:12px;padding:9px 8px;border-radius:14px}',
      '#lw .lw-row .nm{flex:1;min-width:0}#lw .lw-row .nm b{display:flex;align-items:center;gap:6px;font-size:14px;font-weight:700}#lw .lw-row .nm b em{font-style:normal;font-size:10.5px;font-weight:700;color:#a1a1aa;background:rgba(255,255,255,.1);padding:2px 7px;border-radius:99px}',
      '#lw .lw-row .nm b em.h{color:#fcd34d;background:rgba(251,191,36,.14)}#lw .lw-row .nm span{display:block;margin-top:1px;font-size:11.5px;color:var(--mu)}',
      '#lw .lw-row .st{display:flex;align-items:center;gap:6px;font-size:11.5px;font-weight:700}#lw .lw-row .st.ok{color:#86efac}#lw .lw-row .st.no{color:#a1a1aa}',
      '#lw .lw-acts{display:flex;gap:10px;padding:12px 16px 0}',
      '#lw .lw-btn{flex:1;height:46px;border-radius:14px;display:flex;align-items:center;justify-content:center;gap:8px;font-size:13.5px;font-weight:700;background:rgba(255,255,255,.1)}',
      '#lw .lw-btn:active{transform:scale(.97)}#lw .lw-btn.dng{color:#fca5a5;background:rgba(239,68,68,.14)}',
      '@media (orientation:landscape) and (max-height:480px){#lw .lw-top{padding-bottom:14px}#lw .lw-bot{padding-top:18px;gap:4px}#lw .lw-pp{width:62px;height:62px}#lw .lw-sk{width:48px;height:48px}#lw .lw-empty{padding-top:60px;flex-direction:row;flex-wrap:wrap;max-width:760px;align-items:center}#lw .lw-empty>*{flex:1 1 300px}}',
      '@media (prefers-reduced-motion:reduce){#lw *,#lw-fab,#lw-fab::after{animation:none!important;transition:none!important}}'
    ].join('');
    D.head.appendChild(st);
  }

  var tapT = 0, lastTap = 0, hideT = 0, dragging = false, buffering = false, sheetOpen = false, holdUI = false;

  function build() {
    if (ui.root || !D.body) return;
    css();
    ui.fab = D.createElement('button'); ui.fab.id = 'lw-fab'; ui.fab.type = 'button'; ui.fab.setAttribute('aria-label', 'Nonton bareng file sama'); ui.fab.innerHTML = ic('film');
    ui.fab.onclick = function () { openUI = true; paint(); showUI(); };
    D.body.appendChild(ui.fab);

    var r = ui.root = D.createElement('div'); r.id = 'lw'; r.setAttribute('role', 'dialog'); r.setAttribute('aria-label', 'Nonton bareng');
    r.innerHTML =
      '<div class="lw-stage" data-r="stage">' +
        '<div class="lw-rip l" data-r="ripL">' + ic('back') + '<span>10 detik</span></div>' +
        '<div class="lw-rip r" data-r="ripR">' + ic('fwd') + '<span>10 detik</span></div>' +
        '<div class="lw-spin" data-r="spin"></div>' +
        '<div class="lw-empty" data-r="empty">' +
          '<div class="lw-hero"><div class="lw-orb">' + ic('film') + '</div><h2 data-r="hTitle"></h2><p data-r="hint"></p></div>' +
          '<div class="lw-card" data-r="card"></div>' +
          '<button type="button" class="lw-cta" data-a="pick">' + ic('upload') + '<span data-r="ctaT">Pilih file video</span></button>' +
          '<div class="lw-mini" data-r="mini"></div>' +
          '<p class="lw-note">Video tidak dikirim lewat internet. Hanya perintah putar, jeda, dan geser yang disinkronkan, jadi hemat kuota dan aman untuk file besar.</p>' +
        '</div>' +
        '<div class="lw-tap" data-r="tap"><button type="button" data-a="tap" aria-label="Mulai">' + ic('play') + '</button><p data-r="tapT">Ketuk untuk bergabung ke putaran</p></div>' +
      '</div>' +
      '<div class="lw-ui" data-r="ui">' +
        '<div class="lw-top">' +
          '<button type="button" class="lw-ib" data-a="close" aria-label="Tutup">' + ic('chev') + '</button>' +
          '<div class="lw-ttl"><b data-r="title">Nonton bareng</b><span data-r="sub"></span></div>' +
          '<button type="button" class="lw-ppl" data-a="people" data-r="pplBtn" aria-label="Penonton"><span class="lw-stack" data-r="stack"></span><span data-r="pplN">0</span></button>' +
          '<button type="button" class="lw-ib" data-a="fs" data-r="fsBtn" aria-label="Layar penuh">' + ic('fs') + '</button>' +
        '</div>' +
        '<div class="lw-mid" data-r="mid">' +
          '<button type="button" class="lw-sk" data-a="back10" data-r="b10" aria-label="Mundur 10 detik">' + ic('back') + '</button>' +
          '<button type="button" class="lw-pp" data-a="play" data-r="play" aria-label="Putar">' + ic('play') + '</button>' +
          '<button type="button" class="lw-sk" data-a="fwd10" data-r="f10" aria-label="Maju 10 detik">' + ic('fwd') + '</button>' +
        '</div>' +
        '<div class="lw-bot" data-r="bot">' +
          '<div class="lw-pills" data-r="pills"></div>' +
          '<div class="lw-seekrow"><span data-r="cur">0:00</span>' +
            '<div class="lw-track" data-r="track" role="slider" aria-label="Posisi video"><div class="lw-rail"><div class="lw-fill" data-r="fill"></div><div class="lw-thumb" data-r="thumb"></div></div></div>' +
            '<span data-r="dur">0:00</span></div>' +
        '</div>' +
      '</div>' +
      '<div class="lw-scrim" data-a="closesheet" data-r="scrim"></div>' +
      '<div class="lw-sheet" data-r="sheet"><div class="lw-grab"></div>' +
        '<div class="lw-sh"><b>Penonton</b><span data-r="shN"></span></div>' +
        '<div class="lw-list" data-r="list"></div>' +
        '<div class="lw-acts"><button type="button" class="lw-btn" data-a="pick">' + ic('swap') + 'Ganti video</button><button type="button" class="lw-btn dng" data-a="end" data-r="endBtn">' + ic('x') + 'Akhiri sesi</button></div>' +
      '</div>';
    D.body.appendChild(r);
    r.querySelectorAll('[data-r]').forEach(function (e) { ui[e.getAttribute('data-r')] = e; });

    var inp = ui.file = D.createElement('input'); inp.type = 'file'; inp.accept = 'video/*,.mkv'; inp.style.display = 'none';
    inp.onchange = function () { var f = inp.files && inp.files[0]; inp.value = ''; sheetOpen = false; loadFile(f); };
    D.body.appendChild(inp);

    r.addEventListener('click', function (e) {
      var b = e.target.closest('[data-a]'); if (!b) return;
      var a = b.getAttribute('data-a');
      if (a !== 'close' && a !== 'closesheet') showUI();
      if (a === 'close') closeUI();
      else if (a === 'pick') inp.click();
      else if (a === 'play') toggle();
      else if (a === 'back10') seekTo((vid ? vid.currentTime : 0) - 10);
      else if (a === 'fwd10') seekTo((vid ? vid.currentTime : 0) + 10);
      else if (a === 'tap') { pendingPlay = false; if (vid && sess) { var p = vid.play(); if (p && p.catch) p.catch(function () {}); } paint(); }
      else if (a === 'fs') toggleFs();
      else if (a === 'people') { sheetOpen = true; paint(); }
      else if (a === 'closesheet') { sheetOpen = false; paint(); showUI(); }
      else if (a === 'end') endSession();
    });

    // ketuk layar: 1x = tampil/sembunyi kontrol, 2x di sisi kiri/kanan = mundur/maju 10 detik
    ui.stage.addEventListener('click', function (e) {
      if (!vid || e.target.closest('.lw-empty') || e.target.closest('.lw-tap')) return;
      var now = Date.now(), rc = ui.stage.getBoundingClientRect(), x = (e.clientX - rc.left) / rc.width;
      if (now - lastTap < 300 && (x < .36 || x > .64)) {
        clearTimeout(tapT); lastTap = 0;
        var left = x < .5, rip = left ? ui.ripL : ui.ripR;
        seekTo((vid.currentTime || 0) + (left ? -10 : 10));
        rip.classList.remove('go'); void rip.offsetWidth; rip.classList.add('go');
        showUI(); return;
      }
      lastTap = now;
      clearTimeout(tapT);
      tapT = setTimeout(function () {
        if (ui.root.classList.contains('lw-hide')) showUI();
        else if (vid && !vid.paused) hideUI(); else showUI();
      }, 300);
    });
    r.addEventListener('pointermove', function (e) { if (e.pointerType === 'mouse') showUI(); });

    // bilah geser (tarik / ketuk)
    var tr = ui.track;
    function frac(e) { var b = ui.track.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - b.left) / (b.width || 1))); }
    function preview(f) { var d = vid ? vid.duration || 0 : 0; ui.fill.style.width = f * 100 + '%'; ui.thumb.style.left = f * 100 + '%'; setT(ui.cur, fmt(f * d)); }
    tr.addEventListener('pointerdown', function (e) {
      if (!vid || !(vid.duration > 0)) return;
      if (!canCtl()) return toast('Kamu belum punya izin kontrol putar di room ini');
      dragging = true; tr.classList.add('drag'); try { tr.setPointerCapture(e.pointerId); } catch (x) {}
      preview(frac(e)); showUI();
    });
    tr.addEventListener('pointermove', function (e) { if (dragging) preview(frac(e)); });
    function endDrag(e, commit) {
      if (!dragging) return; dragging = false; tr.classList.remove('drag');
      if (commit && vid && vid.duration) seekTo(frac(e) * vid.duration);
      showUI();
    }
    tr.addEventListener('pointerup', function (e) { endDrag(e, true); });
    tr.addEventListener('pointercancel', function (e) { endDrag(e, false); paintTime(); });

    D.addEventListener('fullscreenchange', paint);
    D.addEventListener('webkitfullscreenchange', paint);
    D.addEventListener('keydown', function (e) {
      if (!openUI || !ui.root.classList.contains('on')) return;
      var t = e.target; if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && t !== ui.file) return;
      if (e.key === 'Escape') { if (sheetOpen) { sheetOpen = false; paint(); } else if (!fsEl()) closeUI(); }
      else if (!vid) return;
      else if (e.key === ' ' || e.key === 'k') { e.preventDefault(); toggle(); showUI(); }
      else if (e.key === 'ArrowLeft') { seekTo(vid.currentTime - 10); showUI(); }
      else if (e.key === 'ArrowRight') { seekTo(vid.currentTime + 10); showUI(); }
      else if (e.key === 'f') toggleFs();
    });
  }

  function fsEl() { return D.fullscreenElement || D.webkitFullscreenElement || null; }
  function toggleFs() {
    var el = D.documentElement;   // bukan #lw: elemen di luar #lw (video call, emote, toast) tetap tampil saat layar penuh
    if (fsEl()) {
      var x = D.exitFullscreen || D.webkitExitFullscreen; if (x) try { x.call(D); } catch (e) {}
      g(function () { screen.orientation.unlock(); });
    } else {
      var f = el.requestFullscreen || el.webkitRequestFullscreen;
      if (!f) return toast('Layar penuh tidak didukung di perangkat ini');
      try { var p = f.call(el); if (p && p.then) p.then(function () { g(function () { return screen.orientation.lock('landscape').catch(function () {}); }); }, function () {}); } catch (e) {}
    }
  }
  function closeUI() {
    if (fsEl()) { var x = D.exitFullscreen || D.webkitExitFullscreen; if (x) try { x.call(D); } catch (e) {} g(function () { screen.orientation.unlock(); }); }
    openUI = false; sheetOpen = false; paint();
  }
  function endSession() {
    if (!sess) { sheetOpen = false; return paint(); }
    send({ type: 'LNW_CLOSE', fp: sess.fp });
    closeVideo(); sess = null; ready = {}; sheetOpen = false;
    toast('Sesi nonton bareng diakhiri');
    paint();
  }

  // kontrol otomatis menghilang saat video berjalan
  function showUI() {
    if (!ui.root) return;
    ui.root.classList.remove('lw-hide'); clearTimeout(hideT);
    if (vid && !vid.paused && !sheetOpen && !dragging && !holdUI) hideT = setTimeout(hideUI, 3500);
  }
  function hideUI() { if (vid && !vid.paused && !sheetOpen && !dragging && !holdUI && ui.root) ui.root.classList.add('lw-hide'); }

  function people() {
    var me = myId(), out = [], seen = {};
    Object.keys(ready).forEach(function (k) {
      seen[k] = 1;
      out.push({ id: k, name: ready[k], ready: true, host: !!(sess && (sess.src === k || (k === 'me' && !sess.src))), me: k === me || k === 'me' });
    });
    if (inRoom()) {
      var mem = g(function () { return members; }, {}) || {};
      Object.keys(mem).forEach(function (k) {
        if (seen[k] || !mem[k] || !mem[k].name) return;
        out.push({ id: k, name: String(mem[k].name).slice(0, 24), ready: false, host: !!(sess && sess.src === k), me: k === me });
      });
    }
    out.sort(function (a, b) { return (b.me - a.me) || (b.host - a.host) || (b.ready - a.ready); });
    return out;
  }

  function paintTime() {
    if (!ui.root || !vid || dragging) return;
    var d = vid.duration || 0, c = vid.currentTime || 0, f = d ? Math.min(1, c / d) : 0;
    setT(ui.cur, fmt(c)); setT(ui.dur, fmt(d));
    ui.fill.style.width = f * 100 + '%'; ui.thumb.style.left = f * 100 + '%';
    ui.track.setAttribute('aria-valuenow', Math.round(f * 100));
  }

  function paint() {
    build(); if (!ui.root) return;
    var inR = inRoom(), invited = !!(sess && !vid);
    ui.fab.classList.toggle('on', roomView());
    ui.fab.classList.toggle('live', invited || !!(vid && !vid.paused));
    ui.root.classList.toggle('on', openUI);
    if (!openUI) return;

    var ctl = canCtl(), list = people(), nReady = list.filter(function (p) { return p.ready; }).length;
    var full = !!fsEl();
    ui.root.classList.toggle('lw-novid', !vid);
    ui.root.classList.toggle('lw-buf', !!(vid && buffering));
    ui.spin.classList.toggle('on', !!(vid && buffering));

    // ----- lobi -----
    ui.empty.style.display = vid ? 'none' : 'flex';
    ui.mid.style.display = vid ? '' : 'none';
    ui.bot.style.display = vid ? '' : 'none';
    ui.pplBtn.style.display = (list.length || inR) ? '' : 'none';
    ui.fsBtn.style.display = vid ? '' : 'none';
    if (!vid) {
      ui.root.classList.remove('lw-hide');
      setT(ui.hTitle, sess ? 'Ajakan nonton bareng' : 'Nonton bareng');
      setT(ui.hint, sess
        ? sess.srcName + ' mengajakmu nonton. Pilih file video yang sama dari perangkatmu agar putarannya bisa disinkronkan.'
        : 'Kamu dan teman memilih file video yang sama dari perangkat masing-masing, lalu menonton bersama dengan waktu yang selalu sinkron.');
      setT(ui.ctaT, sess ? 'Pilih file yang sama' : 'Pilih file video');
      setH(ui.card, (sess
        ? '<div class="lw-file"><div class="ico">' + ic('file') + '</div><div class="meta"><b>' + esc(sess.name) + '</b><span>' + esc(mb(sess.size)) + (sess.dur ? ' \u2022 ' + fmt(sess.dur) : '') + ' \u2022 dari ' + esc(sess.srcName) + '</span></div></div>'
        : '') +
        '<ul class="lw-steps">' +
        '<li class="cur"><i>1</i><div><b>Pilih video</b><br>Ambil file dari galeri atau penyimpanan HP kamu.</div></li>' +
        '<li><i>2</i><div><b>Tunggu teman siap</b><br>Semua orang memilih file yang sama persis.</div></li>' +
        '<li><i>3</i><div><b>Putar bareng</b><br>Putar, jeda, dan geser langsung ikut ke semua orang.</div></li></ul>');
      setH(ui.mini, list.length ? '<span class="lw-stack">' + list.slice(0, 4).map(function (p) { return avatar(p.name); }).join('') + '</span><span>' + (nReady ? nReady + ' sudah siap' : 'Belum ada yang siap') + '</span>' : '');
    }

    // ----- pemutar -----
    ui.tap.classList.toggle('on', pendingPlay);
    if (sess) setT(ui.tapT, (sess.srcName || 'Temanmu') + ' sudah memutar. Ketuk untuk bergabung.');
    setT(ui.title, sess ? sess.name : 'Nonton bareng');
    setT(ui.sub, sess ? (inR ? list.length + ' penonton' : 'Mode sendiri') + (sess.size ? ' \u2022 ' + mb(sess.size) : '') + (sess.srcName ? ' \u2022 oleh ' + sess.srcName : '') : (inR ? 'Room aktif' : 'Belum masuk room'));
    var playing = !!(vid && !vid.paused);
    var pl = playing ? 'pause' : 'play';
    if (ui.play._s !== pl) { ui.play._s = pl; ui.play.innerHTML = ic(pl); ui.play.setAttribute('aria-label', playing ? 'Jeda' : 'Putar'); }
    var fsK = full ? 'fsx' : 'fs';
    if (ui.fsBtn._s !== fsK) { ui.fsBtn._s = fsK; ui.fsBtn.innerHTML = ic(fsK); }
    ui.play.disabled = !vid || !ctl; ui.b10.disabled = !vid || !ctl; ui.f10.disabled = !vid || !ctl;
    ui.track.classList.toggle('off', !vid || !ctl);

    // pil status sinkron
    var pills = '';
    if (vid) {
      if (!inR) pills += '<span class="lw-pill"><span class="lw-dot"></span>Mode sendiri</span>';
      else if (nReady < 2) pills += '<span class="lw-pill wait"><span class="lw-dot"></span>Menunggu teman memilih file</span>';
      else if (nReady < list.length) pills += '<span class="lw-pill wait"><span class="lw-dot"></span>' + nReady + ' dari ' + list.length + ' siap</span>';
      else pills += '<span class="lw-pill ok"><span class="lw-dot"></span>Tersinkron \u2022 ' + nReady + ' penonton</span>';
      if (!ctl) pills += '<span class="lw-pill">' + ic('eye') + 'Mode tonton</span>';
    }
    setH(ui.pills, pills);

    // tumpukan avatar + panel penonton
    setH(ui.stack, list.slice(0, 3).map(function (p) { return avatar(p.name); }).join(''));
    setT(ui.pplN, String(list.length));
    ui.scrim.classList.toggle('on', sheetOpen); ui.sheet.classList.toggle('on', sheetOpen);
    setT(ui.shN, nReady + ' dari ' + list.length + ' siap');
    setH(ui.list, list.map(function (p) {
      return '<div class="lw-row">' + avatar(p.name, 'lg') + '<div class="nm"><b>' + esc(p.name) + (p.me ? '<em>Kamu</em>' : '') + (p.host ? '<em class="h">Pemilik sesi</em>' : '') + '</b><span>' + (p.ready ? 'File cocok, siap menonton' : 'Belum memilih file') + '</span></div>' +
        '<div class="st ' + (p.ready ? 'ok' : 'no') + '">' + (p.ready ? ic('check') + 'Siap' : '<span class="lw-dot"></span>Menunggu') + '</div></div>';
    }).join('') || '<div class="lw-row"><div class="nm"><span>Belum ada penonton.</span></div></div>');
    ui.endBtn.style.display = (sess && (!inR || sess.src === myId())) ? '' : 'none';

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
      if (vid && sess && !vid.paused && sess.src === myId() && canCtl() && Date.now() - lastTick > 3000) { lastTick = Date.now(); send(stateMsg('tick')); }
      paint();
    }, 1000);
    return true;
  }
  window.lnSyncVideo = { open: function () { openUI = true; paint(); showUI(); }, _onMsg: onMsg, showUI: showUI, hold: function (b) { holdUI = !!b; showUI(); } };
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', init, { once: true }); else init();
})();
