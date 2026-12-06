/* LNMusic (web): mini player otomatis tersembunyi saat belum ada lagu yang dipilih/diputar,
   dan tetap tampil selama ada lagu, termasuk saat dijeda. Hanya web biasa; APK tidak terpengaruh.
   Gaya sembunyinya ada di ln-redesign.css (#ln-mini tanpa kelas .ln-has-track disembunyikan). */
(function () {
  var mini = document.getElementById('ln-mini'), title = document.getElementById('player-title');
  if (!mini || !title) return;
  var IDLE = 'belum ada lagu diputar', last = null;

  function active() {
    var t = (title.textContent || '').trim().toLowerCase();
    if (t && t !== IDLE) return true;                         // ada lagu (diputar ATAU dijeda)
    return !!document.querySelector('#btn-play-pause [data-lucide="pause"], #btn-play-pause .lucide-pause');
  }
  function sync() {
    var a = active();
    if (a === last) return;
    last = a;
    mini.classList.toggle('ln-has-track', a);
  }

  try { new MutationObserver(sync).observe(title, { childList: true, characterData: true, subtree: true }); } catch (e) {}
  var btn = document.getElementById('btn-play-pause');
  if (btn) { try { new MutationObserver(sync).observe(btn, { childList: true, subtree: true, attributes: true }); } catch (e) {} }
  sync();
  setInterval(sync, 1500);   // jaring pengaman kalau ada kode lain mengubah judul tanpa memicu observer
})();
