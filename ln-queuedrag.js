/* LNMusic — Drawer Antrean: tekan-tahan sebuah lagu lalu geser ke atas/bawah untuk mengubah urutan.
   Berlaku untuk "Berikutnya" (antrean sendiri) dan "Antrean pilihan kita" (antrean room).
   Tombol panah naik/turun yang lama tetap ada. Memakai: queue, roomQueue, queueMove, lnRenderQD, renderFullscreenQueue. */
(function () {
  'use strict';
  if (window.__lnQueueDrag) return; window.__lnQueueDrag = 1;

  var body = document.getElementById('ln-qd-body');
  if (!body) return;

  var HOLD = 300, SLOP = 8, EDGE = 64;

  var css = document.createElement('style');
  css.textContent =
    '#ln-qd-body .ln-qr{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}' +
    '#ln-qd-body .ln-qr.qd-shift{transition:transform .18s ease}' +
    '#ln-qd-body .ln-qr.qd-lift{position:relative;z-index:5;background:#26262c!important;box-shadow:0 14px 34px -10px rgba(0,0,0,.85);transform-origin:center;transition:box-shadow .15s,background .15s;cursor:grabbing}' +
    '#ln-qd-body.qd-on{scroll-behavior:auto}' +
    'html[data-theme="light"] #ln-qd-body .ln-qr.qd-lift{background:#fff!important;box-shadow:0 14px 34px -12px rgba(16,24,40,.45)}';
  document.head.appendChild(css);

  function keyOf(row) {
    var b = row && row.querySelector('[data-k]');
    return b ? { k: b.getAttribute('data-k'), r: b.getAttribute('data-r') } : { k: 'cur', r: '' };
  }
  function rowsOf(k) {
    return Array.prototype.filter.call(body.querySelectorAll('.ln-qr'), function (r) { return keyOf(r).k === k; });
  }
  function rerender() { try { lnRenderQD(); } catch (e) {} try { renderFullscreenQueue(); } catch (e) {} }

  var S = null, timer = 0, suppress = false, raf = 0;

  function begin(row, y, isTouch) {
    var key = keyOf(row);
    if (key.k !== 'q' && key.k !== 'rq') return;
    clearTimeout(timer);
    S = { row: row, k: key.k, y0: y, y: y, active: false, touch: isTouch };
    timer = setTimeout(activate, HOLD);
  }

  function activate() {
    if (!S || !S.row.isConnected) { S = null; return; }
    var rows = rowsOf(S.k), idx = rows.indexOf(S.row);
    if (idx < 0 || rows.length < 2) { S = null; return; }
    var bRect = body.getBoundingClientRect();
    S.active = true; S.rows = rows; S.idx = idx; S.target = idx; S.scroll0 = body.scrollTop;
    S.centers = rows.map(function (r) { var rc = r.getBoundingClientRect(); return rc.top - bRect.top + body.scrollTop + rc.height / 2; });
    S.step = rows.length > 1 ? Math.abs(S.centers[1] - S.centers[0]) : S.row.offsetHeight;
    S.min = S.centers[0] - S.centers[idx]; S.max = S.centers[rows.length - 1] - S.centers[idx];
    rows.forEach(function (r) { if (r !== S.row) r.classList.add('qd-shift'); });
    S.row.classList.add('qd-lift');
    body.classList.add('qd-on');
    try { navigator.vibrate && navigator.vibrate(18); } catch (e) {}
    S.y0 = S.y;   // mulai geser dari posisi jari saat terangkat
    loop();
  }

  function layout() {
    var dy = (S.y - S.y0) + (body.scrollTop - S.scroll0);
    dy = Math.max(S.min, Math.min(S.max, dy));
    S.row.style.transform = 'translateY(' + dy + 'px) scale(1.02)';
    var c = S.centers[S.idx] + dy, t = S.idx, i;
    for (i = S.idx + 1; i < S.rows.length; i++) if (c > S.centers[i] - S.step / 2) t = i;   // tukar saat lewat setengah baris
    for (i = S.idx - 1; i >= 0; i--) if (c < S.centers[i] + S.step / 2) t = i;
    S.target = t;
    S.rows.forEach(function (r, j) {
      if (j === S.idx) return;
      var sh = 0;
      if (S.idx < t && j > S.idx && j <= t) sh = -S.step;
      else if (S.idx > t && j >= t && j < S.idx) sh = S.step;
      r.style.transform = sh ? 'translateY(' + sh + 'px)' : '';
    });
  }

  function loop() {
    cancelAnimationFrame(raf);
    if (!S || !S.active) return;
    if (!S.row.isConnected) { cleanup(); return; }
    var bRect = body.getBoundingClientRect(), v = 0;
    if (S.y < bRect.top + EDGE) v = -Math.ceil((bRect.top + EDGE - S.y) / 6);
    else if (S.y > bRect.bottom - EDGE) v = Math.ceil((S.y - (bRect.bottom - EDGE)) / 6);
    if (v) body.scrollTop += v;
    layout();
    raf = requestAnimationFrame(loop);
  }

  function apply(k, rows, from, to) {
    if (from === to) return;
    if (k === 'q') {
      var a = parseInt(keyOf(rows[from]).r, 10), b = parseInt(keyOf(rows[to]).r, 10);
      if (isNaN(a) || isNaN(b) || !queue[a]) return;
      var it = queue.splice(a, 1)[0];
      queue.splice(b, 0, it);
    } else {
      var qid = keyOf(rows[from]).r, d = to > from ? 1 : -1, n = Math.abs(to - from);
      for (var i = 0; i < n; i++) { try { queueMove(qid, d); } catch (e) {} }
      setTimeout(rerender, 450);   // tamu: tunggu daftar baru dari host
    }
  }

  function cleanup() {
    cancelAnimationFrame(raf);
    body.classList.remove('qd-on');
    if (S && S.rows) S.rows.forEach(function (r) { r.style.transform = ''; r.classList.remove('qd-shift', 'qd-lift'); });
    S = null;
  }

  function end() {
    clearTimeout(timer);
    if (!S) return;
    if (!S.active) { S = null; return; }
    suppress = true; setTimeout(function () { suppress = false; }, 350);
    var k = S.k, rows = S.rows, from = S.idx, to = S.target, st = body.scrollTop;
    cleanup();
    apply(k, rows, from, to);
    rerender();
    body.scrollTop = st;
  }

  // ---- sentuh (HP) ----
  body.addEventListener('touchstart', function (e) {
    if (e.touches.length !== 1) return;
    var t = e.target, row = t.closest && t.closest('.ln-qr');
    if (!row || t.closest('button')) return;
    begin(row, e.touches[0].clientY, true);
  }, { passive: true });
  body.addEventListener('touchmove', function (e) {
    if (!S) return;
    var y = e.touches[0].clientY;
    if (!S.active) { if (Math.abs(y - S.y0) > SLOP) { clearTimeout(timer); S = null; } return; }   // jari bergerak sebelum tertahan = gulir biasa
    e.preventDefault();
    S.y = y;
  }, { passive: false });
  body.addEventListener('touchend', end);
  body.addEventListener('touchcancel', function () { clearTimeout(timer); if (S && S.active) end(); else S = null; });

  // ---- mouse (desktop) ----
  body.addEventListener('mousedown', function (e) {
    if (e.button !== 0) return;
    var t = e.target, row = t.closest && t.closest('.ln-qr');
    if (!row || t.closest('button')) return;
    begin(row, e.clientY, false);
  });
  document.addEventListener('mousemove', function (e) {
    if (!S || S.touch) return;
    if (!S.active) { if (Math.abs(e.clientY - S.y0) > SLOP) { clearTimeout(timer); S = null; } return; }
    e.preventDefault();
    S.y = e.clientY;
  });
  document.addEventListener('mouseup', function () { if (S && !S.touch) end(); });

  // setelah menggeser, jangan ikut memutar lagu (klik bawaan baris) atau membuka menu tahan bawaan browser
  body.addEventListener('click', function (e) { if (suppress) { e.stopPropagation(); e.preventDefault(); suppress = false; } }, true);
  body.addEventListener('contextmenu', function (e) { if (S || suppress) e.preventDefault(); });
})();
