/* LNMusic: video OFFLINE (file dari perangkat) di pemutar layar penuh.
   Elemen pemutar #html5-audio sekarang <video> (tetap HTMLMediaElement, jadi semua kode audio lama jalan).
   Saat lagunya video, elemen dipindah ke #fs-video-container supaya terlihat; saat audio / YouTube, disembunyikan lagi.
   Dipakai juga oleh ln-offline-stream.js untuk menampilkan video siaran dari room. */
(function () {
  'use strict';
  if (window.lnOfflineVideo) return;
  var D = document;
  var st = D.createElement('style');
  st.textContent =
    '.ln-vid-hide{position:fixed!important;left:-9999px;top:0;width:2px;height:2px;opacity:0;pointer-events:none}' +
    '.ln-vid-show{position:absolute!important;inset:0;width:100%;height:100%;object-fit:contain;background:#000;display:block;z-index:2}' +
    '#fs-video-container.ln-has-vid #youtube-player,#fs-video-container.ln-has-vid iframe{display:none!important}';
  D.head.appendChild(st);

  var box = function () { return D.getElementById('fs-video-container'); };

  // pasang / lepas SATU elemen video ke kotak video layar penuh
  function mountEl(el, on) {
    var b = box(); if (!el || !b) return;
    if (on) {
      if (el.parentNode !== b) b.appendChild(el);
      el.className = 'ln-vid-show';
      b.classList.add('ln-has-vid');
    } else {
      if (el.parentNode === b) D.body.appendChild(el);
      el.className = 'ln-vid-hide';
      if (!b.querySelector('.ln-vid-show')) b.classList.remove('ln-has-vid');
    }
  }
  function mount(on) { mountEl(D.getElementById('html5-audio'), !!on); }

  // buka layar penuh + tab video (dipakai saat menerima siaran video)
  function reveal() {
    try { if (typeof openFullscreenPlayer === 'function') openFullscreenPlayer(); } catch (e) {}
    try { if (typeof setFullscreenVisual === 'function') setFullscreenVisual('video'); } catch (e) {}
    try { var v = D.getElementById('btn-vis-video'); if (v) v.classList.remove('hidden'); } catch (e) {}
  }

  window.lnOfflineVideo = { mount: mount, mountEl: mountEl, reveal: reveal };
})();
