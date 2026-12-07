/* LNMusic — tab Bareng (khusus WEB, tidak berlaku di APK):
   1) kartu header "Dengerin Musik & Nonton Film Bareng" disembunyikan
   2) kartu "Room Aktif" dipindah ke bawah tile "Room Kita", jadi yang paling atas = Bareng
   3) buka tab Bareng -> otomatis menggulir ke judul "Bareng" */
(function () {
  var root = document.documentElement;
  if (root.classList.contains('ln-android')) return;
  var $ = function (id) { return document.getElementById(id); };

  var st = document.createElement('style');
  st.textContent =
    'html:not(.ln-android) #ln-together-head{display:none!important}' +
    'html:not(.ln-android) #tab-together > .glass{padding-top:1rem}' +
    'html:not(.ln-android) #lr-start.lb > #ln-live{order:6;margin:0}' +
    'html:not(.ln-android) #lr-start.lb > #ln-live{max-width:none}';
  document.head.appendChild(st);

  function place() {
    var live = $('ln-live'), tile = document.querySelector('#lr-start > .lb-tile');
    if (!live || !tile) return false;
    if (tile.nextElementSibling !== live) tile.parentNode.insertBefore(live, tile.nextSibling);
    return true;
  }

  function toBareng() {
    setTimeout(function () {
      var t = document.querySelector('#lr-start > .lb-top');
      if (!t || !t.offsetParent) return;           // sedang di dalam room: tidak perlu
      var off = innerWidth < 768 ? 76 : (innerWidth >= 1024 ? 24 : 92);
      var y = Math.max(0, t.getBoundingClientRect().top + window.scrollY - off - 6);
      if (Math.abs(y - window.scrollY) < 2) return;
      try { window.scrollTo({ top: y, behavior: 'instant' }); } catch (e) { window.scrollTo(0, y); }
    }, 90);   // setelah gulir bawaan switchTab()
  }

  function init() {
    var tab = $('tab-together');
    place();
    if (tab) {
      new MutationObserver(function () { place(); }).observe(tab, { childList: true, subtree: true });
      var was = tab.classList.contains('hidden');
      new MutationObserver(function () {
        var now = tab.classList.contains('hidden');
        if (was && !now) toBareng();
        was = now;
      }).observe(tab, { attributes: true, attributeFilter: ['class'] });
    }
    var n = 0, iv = setInterval(function () { if (place() || ++n > 40) clearInterval(iv); }, 250);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
