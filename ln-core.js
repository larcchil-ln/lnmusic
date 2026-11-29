/* LNMusic core — dimuat paling awal. Dua alat bersama supaya file ln-*.js tidak saling menimpa / menggandakan kerja:
   1) lnWrapOnce(nama, kunci, buat): membungkus fungsi global (mis. switchTab) TEPAT SEKALI per kunci,
      walau init() dipanggil berkali-kali atau pembungkus lain sudah menumpuk di atasnya.
   2) lnPoll(fn, ms): satu penjadwal polling untuk semua modul (satu timer, otomatis berhenti saat tab/app di latar). */
(function () {
  'use strict';
  if (window.lnWrapOnce) return;

  var wrapped = Object.create(null);
  window.lnWrapOnce = function (name, key, make) {
    var id = name + ':' + key;
    if (wrapped[id]) return false;
    var orig = window[name];
    if (typeof orig !== 'function') return false;       // belum ada: pemanggil boleh coba lagi nanti
    wrapped[id] = 1;
    var w = make(orig);
    if (typeof w === 'function') window[name] = w;
    return true;
  };

  var jobs = [], timer = 0, BASE = 500;
  function runDue(force) {
    if (document.hidden) return;
    var now = Date.now();
    for (var i = 0; i < jobs.length; i++) {
      var j = jobs[i];
      if (!force && now - j.last < j.ms - 40) continue;
      j.last = now;
      try { j.fn(); } catch (e) {}
    }
  }
  window.lnPoll = function (fn, ms) {
    if (typeof fn !== 'function') return;
    for (var i = 0; i < jobs.length; i++) if (jobs[i].fn === fn) return;   // fungsi yang sama tidak didaftarkan dua kali
    jobs.push({ fn: fn, ms: Math.max(BASE, ms || 1000), last: Date.now() });
    if (!timer) timer = setInterval(function () { runDue(false); }, BASE);
  };
  document.addEventListener('visibilitychange', function () { if (!document.hidden) runDue(true); });
})();
