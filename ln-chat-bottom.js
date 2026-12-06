/* LNMusic — tombol "gulir ke pesan terbaru" di Chat.
   Muncul (dengan animasi halus) saat kamu menggulir ke atas lebih dari ~220px dari dasar percakapan,
   dan hilang sendiri saat sudah di bawah. Menampilkan lencana jumlah pesan BARU dari lawan bicara yang
   masuk selama kamu sedang membaca pesan lama. Tidak mengubah logika chat; hanya menambah satu tombol.

   Pasang: taruh file ini sefolder dengan chat.html (di APK: di dalam lnmusic-main-final.zip), lalu muat dengan
   satu tag script src="./ln-chat-bottom.js" tepat sebelum penutup body di chat.html. */
(function () {
  if (window.__lnChatBottom) return; window.__lnChatBottom = 1;

  var FAR = 220;           // px dari dasar sebelum tombol muncul

  function init() {
    var conv = document.getElementById('conv'), msgs = document.getElementById('msgs');
    if (!conv || !msgs || document.getElementById('ln-cb')) return !!(conv && msgs);

    var css = document.createElement('style'); css.id = 'ln-cb-css';
    css.textContent =
      '#conv>#ln-cb{position:absolute!important;right:12px;bottom:70px;width:36px;height:36px;padding:0;border-radius:50%;' +
      'display:flex;align-items:center;justify-content:center;cursor:pointer;z-index:6!important;' +
      'border:1px solid rgba(255,255,255,.08);background:rgba(26,34,29,.96);color:#cfe9da;' +
      'box-shadow:0 2px 8px rgba(0,0,0,.4);-webkit-tap-highlight-color:transparent;' +
      'opacity:0;transform:translateY(8px) scale(.9);pointer-events:none;' +
      'transition:opacity .16s ease,transform .16s ease}' +
      '#conv>#ln-cb.on{opacity:1;transform:none;pointer-events:auto}' +
      '#conv>#ln-cb.on:active{transform:scale(.92);background:rgba(36,46,40,.98)}' +
      '#conv>#ln-cb svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2.2;' +
      'stroke-linecap:round;stroke-linejoin:round}' +
      '#conv>#ln-cb b{position:absolute;top:-7px;right:-3px;min-width:18px;height:18px;padding:0 5px;border-radius:9px;' +
      'background:var(--g,#2ee07a);color:#04130a;font:800 10.5px/18px system-ui,sans-serif;text-align:center;' +
      'box-shadow:0 1px 4px rgba(0,0,0,.4)}' +
      '#conv>#ln-cb b[hidden]{display:none}' +
      '@media (prefers-reduced-motion:reduce){#conv>#ln-cb{transition:none}}';
    document.head.appendChild(css);

    var btn = document.createElement('button');
    btn.id = 'ln-cb'; btn.type = 'button'; btn.tabIndex = -1;
    btn.setAttribute('aria-label', 'Gulir ke pesan terbaru');
    btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 6.5l5 5 5-5M7 12.5l5 5 5-5"/></svg><b hidden></b>';
    conv.appendChild(btn);

    var badge = btn.querySelector('b'), unread = 0, shown = false, raf = 0;

    function dist() { return msgs.scrollHeight - msgs.scrollTop - msgs.clientHeight; }
    function paint() { badge.hidden = !unread; badge.textContent = unread > 99 ? '99+' : String(unread); }
    function place() {            // tepat di atas kotak ketik, mengikuti tinggi area pesan
      var c = conv.getBoundingClientRect(), m = msgs.getBoundingClientRect();
      btn.style.bottom = Math.max(12, Math.round(c.bottom - m.bottom + 10)) + 'px';
    }
    function update() {
      raf = 0;
      var far = dist() > FAR;
      if (far !== shown) { shown = far; btn.classList.toggle('on', far); btn.tabIndex = far ? 0 : -1; }
      if (!far && unread) { unread = 0; paint(); }
      place();
    }
    function schedule() { if (!raf) raf = requestAnimationFrame(update); }

    msgs.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    if (window.ResizeObserver) new ResizeObserver(schedule).observe(msgs);

    // Pesan masuk dari lawan bicara saat kamu sedang jauh dari bawah -> tambah lencana.
    // `shown` masih berisi keadaan SEBELUM pesan ditambahkan, jadi bubble tinggi tidak salah hitung.
    new MutationObserver(function (list) {
      if (!msgs.firstChild) { unread = 0; paint(); }            // ganti/kosongkan percakapan
      else if (shown) {
        list.forEach(function (r) {
          [].forEach.call(r.addedNodes, function (n) {
            if (n.nodeType === 1 && n.classList && n.classList.contains('b') &&
                n.classList.contains('ot') && !n.nextSibling) unread++;
          });
        });
        paint();
      }
      schedule();
    }).observe(msgs, { childList: true });

    btn.addEventListener('click', function () {
      var far = dist() > 2500;       // jauh sekali: lompat langsung; dekat: gulir halus
      try { msgs.scrollTo({ top: msgs.scrollHeight, behavior: far ? 'auto' : 'smooth' }); }
      catch (e) { msgs.scrollTop = msgs.scrollHeight; }
      unread = 0; paint();
      // gambar/pratinjau yang dimuat belakangan menambah tinggi: rapikan sisa selisih kecil
      [400, 1000].forEach(function (t) {
        setTimeout(function () { var d = dist(); if (d > 4 && d < 600) msgs.scrollTop = msgs.scrollHeight; }, t);
      });
    });

    schedule();
    return true;
  }

  if (!init()) document.addEventListener('DOMContentLoaded', init);
})();
