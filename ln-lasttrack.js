/* LNMusic — Ingat lagu terakhir.
   Lagu yang terakhir diputar (beserta antrean & posisi detiknya) disimpan di perangkat.
   Setelah halaman di-refresh / aplikasi dibuka lagi, lagu itu langsung tampil di mini player dalam keadaan jeda:
   tinggal tekan Play untuk melanjutkan dari detik terakhir. */
(function () {
  'use strict';
  if (window.__lnLastTrack) return; window.__lnLastTrack = 1;

  var KEY = 'ln_last_track_v1', MAXQ = 60, MAX_AGE = 30 * 24 * 3600 * 1000;
  var pending = null;   // lagu hasil pulihan yang belum diputar

  function $(id) { return document.getElementById(id); }
  function slim(t) {
    if (!t || !t.id) return null;
    var c = {};
    for (var k in t) if (k !== 'blob' && k !== 'qid' && k !== 'by' && typeof t[k] !== 'object' && typeof t[k] !== 'function') c[k] = t[k];
    return c;
  }
  function pos() {
    try {
      if (!currentTrack) return 0;
      if (currentTrack.type === 'offline') return htmlAudio.currentTime || 0;
      if (ytReady && ytPlayer && ytPlayer.getCurrentTime) return ytPlayer.getCurrentTime() || 0;
    } catch (e) {}
    return 0;
  }

  // ---------- simpan ----------
  var lastSig = '';
  function save() {
    try {
      if (pending || !currentTrack || !currentTrack.id || currentTrack.live) return;
      var t = slim(currentTrack); if (!t) return;
      var ci = queue.findIndex(function (x) { return x && x.id === currentTrack.id; });
      var q = (ci >= 0 ? queue.slice(ci, ci + MAXQ) : [currentTrack]).map(slim).filter(Boolean);
      var at = Math.floor(pos());
      var sig = t.id + '|' + at + '|' + q.length;
      if (sig === lastSig) return;
      lastSig = sig;
      localStorage.setItem(KEY, JSON.stringify({ v: 1, t: t, q: q, at: at, ts: Date.now() }));
    } catch (e) {}
  }
  setInterval(save, 4000);
  window.addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') save(); });

  // ---------- pulihkan ----------
  function restore() {
    try {
      if (currentTrack || pending) return;
      if (/[?&](room|join)=/.test(location.search)) return;          // buka lewat undangan room: jangan ganggu
      try { if (isRoomConnected) return; } catch (e) {}
      var d = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (!d || !d.t || !d.t.id || Date.now() - (d.ts || 0) > MAX_AGE) return;
      var t = d.t, q = (Array.isArray(d.q) && d.q.length ? d.q : [t]);
      if (q[0].id !== t.id) q.unshift(t);
      pending = { t: t, q: q, at: d.at || 0 };

      var thumb = t.thumb || (typeof DEFAULT_LOGO !== 'undefined' ? DEFAULT_LOGO : '');
      var set = function (id, v, prop) { var el = $(id); if (el) el[prop || 'textContent'] = v; };
      set('player-title', t.title || '');
      set('player-artist', t.artist || '');
      set('player-thumb', thumb, 'src');
      set('fs-title', t.title || '');
      set('fs-artist', t.artist || '');
      set('fs-cover-img', thumb, 'src');
      set('fs-bg-blur', thumb, 'src');
      var badge = $('player-source-badge');
      if (badge) {
        badge.classList.remove('hidden');
        badge.textContent = t.type === 'offline' ? 'OFFLINE' : (t.isVideo ? 'FILM / VIDEO' : 'YT MUSIC');
      }
      // antrean ikut tampil di drawer
      try { if (!queue.length) { queue = q.slice(); currentIndex = 0; } } catch (e) {}
      try { renderFullscreenQueue(); } catch (e) {}
      try { var mini = $('ln-mini'); if (mini) mini.classList.add('ln-has-track'); } catch (e) {}
    } catch (e) {}
  }

  function resumeAt(id, at, tries) {
    if (!at || at < 3) return;
    try {
      if (!currentTrack || currentTrack.id !== id) return;
      if (currentTrack.type === 'offline') {
        if (htmlAudio.readyState >= 1) { htmlAudio.currentTime = at; return; }
        htmlAudio.addEventListener('loadedmetadata', function f() { htmlAudio.removeEventListener('loadedmetadata', f); try { htmlAudio.currentTime = at; } catch (e) {} });
        return;
      }
      if (ytReady && ytPlayer && ytPlayer.getPlayerState && ytPlayer.getPlayerState() === 1) { ytPlayer.seekTo(at, true); return; }
    } catch (e) {}
    if ((tries || 0) < 20) setTimeout(function () { resumeAt(id, at, (tries || 0) + 1); }, 400);
  }

  function playPending() {
    var p = pending; pending = null;
    if (!p) return false;
    try { playTrackFromList(p.q, 0, false); } catch (e) { return false; }
    resumeAt(p.t.id, p.at, 0);
    return true;
  }

  // Tombol Play (mini player, player penuh, notifikasi) melanjutkan lagu pulihan
  var origToggle = window.togglePlay;
  if (typeof origToggle === 'function') {
    window.togglePlay = function () {
      try { if (!currentTrack && pending) { if (playPending()) return; } } catch (e) {}
      return origToggle.apply(this, arguments);
    };
  }
  // Kalau pengguna memutar lagu lain, lagu pulihan dilupakan
  var origPlay = window.playTrack;
  if (typeof origPlay === 'function') {
    window.playTrack = function () { pending = null; return origPlay.apply(this, arguments); };
  }

  // Pulihkan secepatnya (tidak menunggu semua gambar/iframe selesai dimuat), lalu coba lagi saat 'load' sebagai cadangan
  function soon() { setTimeout(restore, 600); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', soon); else soon();
  window.addEventListener('load', function () { setTimeout(restore, 800); });

  window.lnLastTrack = { save: save, resume: playPending, hasPending: function () { return !!pending; } };
})();
