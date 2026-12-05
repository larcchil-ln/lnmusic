/* LNMusic - pengatur tema (Gelap / Terang / Otomatis). Pilihan disimpan di localStorage 'ln_theme'. Bawaan: gelap. */
(function () {
  var K = 'ln_theme', H = document.documentElement, mq = window.matchMedia && matchMedia('(prefers-color-scheme: light)');
  var SUN = '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>';
  var MOON = '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
  function pref() { try { var v = localStorage.getItem(K); return v === 'light' || v === 'auto' ? v : 'dark'; } catch (e) { return 'dark'; } }
  function eff(p) { return p === 'auto' ? (mq && mq.matches ? 'light' : 'dark') : p; }
  function ui(p, t) {
    document.querySelectorAll('#ln-theme-box [data-p]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-p') === p)); });
    document.querySelectorAll('.ln-theme-ic').forEach(function (e) { e.innerHTML = t === 'light' ? SUN : MOON; });
    document.querySelectorAll('.ln-theme-lbl').forEach(function (e) { e.textContent = t === 'light' ? 'Tema terang' : 'Tema gelap'; });
  }
  function apply(p) {
    var t = eff(p);
    H.setAttribute('data-theme', t); H.classList.toggle('dark', t === 'dark'); H.style.colorScheme = t;
    var m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', t === 'light' ? '#f5f6f8' : '#000000');
    ui(p, t);
  }
  function set(p) { try { localStorage.setItem(K, p); } catch (e) {} apply(p); }
  window.lnTheme = { set: set, get: pref, toggle: function () { set(eff(pref()) === 'light' ? 'dark' : 'light'); } };
  apply(pref());
  var st = document.createElement('style');
  st.textContent = '#ln-theme-box [data-p]{transition:background .15s,color .15s}#ln-theme-box [data-p][aria-pressed="true"]{background:#22d36a!important;color:#04210f!important;border-color:#22d36a!important}';
  document.head.appendChild(st);
  document.addEventListener('DOMContentLoaded', function () {
    apply(pref());
    document.querySelectorAll('#ln-theme-box [data-p]').forEach(function (b) { b.addEventListener('click', function () { set(b.getAttribute('data-p')); }); });
  });
  if (mq && mq.addEventListener) mq.addEventListener('change', function () { if (pref() === 'auto') apply('auto'); });
})();
