/* LNMusic — Saat masuk room, tampilan selalu mulai dari ATAS: kartu header room + tab "Chat | Semua game".
   Sebelumnya posisi gulir halaman tidak dikembalikan, jadi yang terlihat pertama malah Voice Room di tengah.
   Gulir diulang beberapa kali (layout room masih bergeser saat kartu game & ikon dimuat), dan langsung berhenti
   begitu pengguna menyentuh / menggulir sendiri. Berlaku untuk masuk lewat Buat Room, Gabung, kode, maupun sambung ulang otomatis. */
(function () {
  'use strict';
  if (window.__lnRoomTop) return; window.__lnRoomTop = 1;
  var $ = function (id) { return document.getElementById(id); };
  var area = $('room-active-area');
  if (!area) return;
  var wasHidden = area.classList.contains('hidden'), run = 0;

  function offset() {
    var bar = $('ln-appbar'), top = $('ln-top'), h = 0;
    [bar, top].forEach(function (e) {
      if (!e) return;
      var cs = getComputedStyle(e), r = e.getBoundingClientRect();
      if (cs.display !== 'none' && (cs.position === 'fixed' || cs.position === 'sticky') && r.top <= 2 && r.height > 0) h = Math.max(h, r.bottom);
    });
    return h;
  }
  function jump() {
    if (area.classList.contains('hidden')) return;
    var y = Math.max(0, area.getBoundingClientRect().top + (window.pageYOffset || 0) - offset() - 6);
    if (Math.abs((window.pageYOffset || 0) - y) > 3) { try { window.scrollTo({ top: y, left: 0, behavior: 'instant' }); } catch (e) { window.scrollTo(0, y); } }
  }
  function toTop() {
    var my = ++run, stopped = false;
    // tab default = Chat (kartu pertama)
    var tabs = $('lr-tabs'), chat = tabs && tabs.querySelector('button[data-p="chat"]');
    if (chat && chat.getAttribute('aria-selected') !== 'true') chat.click();
    var evs = ['touchstart', 'wheel', 'mousedown', 'keydown'];
    var stop = function () { stopped = true; evs.forEach(function (ev) { window.removeEventListener(ev, stop, true); }); };
    evs.forEach(function (ev) { window.addEventListener(ev, stop, { capture: true, passive: true }); });
    [0, 60, 160, 350, 700, 1200, 2000].forEach(function (t) { setTimeout(function () { if (!stopped && my === run) jump(); }, t); });
    setTimeout(stop, 2300);
  }
  new MutationObserver(function () {
    var h = area.classList.contains('hidden');
    if (wasHidden && !h) toTop();
    wasHidden = h;
  }).observe(area, { attributes: true, attributeFilter: ['class'] });
  if (!wasHidden) toTop();
})();
