/* LNMusic: (1) klik di MANA SAJA pada mini player membuka Full Player, kecuali tombol (putar/jeda, berikutnya, antrean, dll.)
            (2) tiap lagu di drawer Antrean punya tombol ⋮: Naikkan, Turunkan, Tambah ke antrean, Tambah ke playlist.
   Memakai fungsi yang sudah ada di index.html: openFullscreenPlayer, queueMove, queueAdd, openAddToPlaylistModal, lnRenderQD. */
(function () {
  'use strict';
  if (window.__lnQueuePlus) return; window.__lnQueuePlus = 1;
  var D = document;
  function $(id) { return D.getElementById(id); }
  function E(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  // ---------- 1) Mini player: klik di mana saja -> Full Player ----------
  var mini = $('ln-mini');
  if (mini) mini.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    // Pakai composedPath(): ikon tombol (mis. putar/jeda) diganti ulang oleh handler-nya, sehingga e.target
    // sudah lepas dari DOM saat event naik ke sini dan t.closest('button') gagal -> Full Player ikut terbuka.
    var path = (e.composedPath && e.composedPath()) || [], i, n;
    for (i = 0; i < path.length && path[i] !== mini; i++) {
      n = path[i];
      if (n && n.matches && n.matches('button, input, select, textarea, a, label, [role="button"]')) return;   // tombol punya aksi sendiri
    }
    if (t.closest('button, input, select, textarea, a, label, [role="button"]')) return;
    if (t.closest('[onclick*="openFullscreenPlayer"]')) return;                                     // area judul sudah membukanya sendiri
    try { openFullscreenPlayer(); } catch (x) {}
  });

  // ---------- 2) Opsi lagu di drawer Antrean ----------
  var css = D.createElement('style');
  css.textContent = [
    '.ln-qo{width:36px;height:36px;border-radius:999px;color:#a1a1aa;display:grid;place-items:center;flex:none}.ln-qo:hover,.ln-qo:active{background:rgba(255,255,255,.12);color:#fff}',
    '.ln-qm2{width:32px;height:36px;border-radius:999px;color:#a1a1aa;display:grid;place-items:center;flex:none;margin-right:-6px}.ln-qm2:hover,.ln-qm2:active{background:rgba(255,255,255,.12);color:#22d36a}.ln-qm2[disabled]{opacity:.22;pointer-events:none}',
    '#modal-add-to-playlist{z-index:140!important}',
    '#ln-qa{position:fixed;inset:0;z-index:130;display:none}#ln-qa.on{display:block}',
    '#ln-qa .ov{position:absolute;inset:0;background:rgba(0,0,0,.6)}',
    '#ln-qa .box{position:absolute;left:0;right:0;bottom:0;max-width:520px;margin:0 auto;background:#17171c;border-radius:24px 24px 0 0;padding:10px 14px calc(env(safe-area-inset-bottom,0px) + 14px);box-shadow:0 -12px 40px rgba(0,0,0,.5);animation:lnqa .22s ease-out}',
    '@keyframes lnqa{from{transform:translateY(30px);opacity:0}to{transform:none;opacity:1}}',
    '#ln-qa .grab{display:block;width:38px;height:4px;border-radius:2px;background:rgba(255,255,255,.22);margin:2px auto 12px}',
    '#ln-qa .who{display:flex;align-items:center;gap:12px;padding:2px 4px 12px;border-bottom:1px solid rgba(255,255,255,.08);margin-bottom:6px}',
    '#ln-qa .who img{width:46px;height:46px;border-radius:9px;object-fit:cover;background:#222;flex:none}',
    '#ln-qa .who div{min-width:0}#ln-qa .who b{display:block;color:#fff;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#ln-qa .who small{display:block;color:#9ca3af;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '#ln-qa .op{display:flex;align-items:center;gap:16px;width:100%;padding:14px 10px;border-radius:14px;color:#f4f4f6;font-size:15.5px;text-align:left}#ln-qa .op:active{background:rgba(255,255,255,.1)}',
    '#ln-qa .op svg{width:22px;height:22px;flex:none;color:#a1a1aa}#ln-qa .op[disabled]{opacity:.35;pointer-events:none}',
    '#ln-qa .cancel{justify-content:center;color:#a1a1aa;margin-top:4px}'
  ].join('\n');
  D.head.appendChild(css);

  var I = {
    up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>',
    down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M19 12l-7 7-7-7"/></svg>',
    queue: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h12M4 12h8M4 18h8M17 14v6M14 17h6"/></svg>',
    list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h11M4 12h11M4 18h7M18 8v8M14 12h8"/></svg>'
  };

  var ctx = null, sheet = null;
  function toast(m) { try { showToast(m); } catch (e) {} }
  function rerender() { try { lnRenderQD(); } catch (e) {} try { renderFullscreenQueue(); } catch (e) {} }
  function clean(t) { var c = {}; for (var k in t) if (k !== 'qid' && k !== 'by') c[k] = t[k]; return c; }

  function resolve(k, r) {
    try {
      if (k === 'cur') return currentTrack ? { t: currentTrack } : null;
      if (k === 'rq') { var i = roomQueue.findIndex(function (x) { return x.qid === r; }); return i >= 0 ? { t: roomQueue[i], i: i, qid: r } : null; }
      var j = parseInt(r, 10); return queue[j] ? { t: queue[j], i: j } : null;
    } catch (e) { return null; }
  }
  function qBase() { try { var ci = currentTrack ? queue.findIndex(function (x) { return x.id === currentTrack.id; }) : -1; return ci >= 0 ? ci + 1 : 0; } catch (e) { return 0; } }

  function close() { if (sheet) sheet.classList.remove('on'); ctx = null; }
  function build() {
    if (sheet) return sheet;
    sheet = D.createElement('div'); sheet.id = 'ln-qa';
    sheet.innerHTML = '<div class="ov"></div><div class="box" role="dialog" aria-modal="true"><span class="grab"></span><div class="who"></div><div class="ops"></div></div>';
    D.body.appendChild(sheet);
    sheet.querySelector('.ov').addEventListener('click', close);
    sheet.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-op]'); if (!b || b.disabled) return;
      run(b.getAttribute('data-op'));
    });
    D.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    return sheet;
  }

  window.lnQOpt = function (btn) {
    var k = btn.getAttribute('data-k'), r = btn.getAttribute('data-r'), it = resolve(k, r);
    if (!it || !it.t) { toast('Lagu tidak ditemukan'); return; }
    ctx = { k: k, r: r, it: it };
    var s = build(), t = it.t, ops = '';
    var first, last;
    if (k === 'rq') { first = it.i <= 0; last = it.i >= roomQueue.length - 1; }
    if (k === 'q') { first = it.i <= qBase(); last = it.i >= queue.length - 1; }
    if (k !== 'rq') ops += '<button class="op" data-op="addq">' + I.queue + (k === 'cur' ? 'Tambah ke antrean lagi' : 'Pindah ke antrean pilihan') + '</button>';
    ops += '<button class="op" data-op="pl">' + I.list + 'Tambah ke playlist</button>';
    ops += '<button class="op cancel" data-op="x">Batal</button>';
    s.querySelector('.who').innerHTML = '<img alt="" src="' + E(t.thumb || '') + '"><div><b>' + E(t.title || '') + '</b><small>' + E(t.artist || t.channel || '') + '</small></div>';
    s.querySelector('.ops').innerHTML = ops;
    s.classList.add('on');
  };

  // Tombol ikon naik/turun di baris antrean (di sebelah titik tiga)
  window.lnQMove = function (btn, d) {
    var k = btn.getAttribute('data-k'), r = btn.getAttribute('data-r'), it = resolve(k, r); if (!it) return;
    var body = $('ln-qd-body'), st = body ? body.scrollTop : 0;
    function keep() { if (body) body.scrollTop = st; }
    if (k === 'rq') { try { queueMove(r, d); } catch (e) {} setTimeout(function () { rerender(); keep(); }, 0); setTimeout(function () { rerender(); keep(); }, 450); }
    else if (k === 'q') {
      var j = it.i + d;
      if (j >= qBase() && j < queue.length) { var tmp = queue[it.i]; queue[it.i] = queue[j]; queue[j] = tmp; rerender(); keep(); }
    }
  };

  function run(op) {
    var c = ctx; if (!c) return; var t = c.it.t;
    if (op === 'x') return close();
    if (op === 'pl') { close(); try { openAddToPlaylistModal(clean(t)); } catch (e) { toast('Playlist belum siap'); } return; }
    if (op === 'up' || op === 'down') {
      var d = op === 'up' ? -1 : 1;
      if (c.k === 'rq') { try { queueMove(c.r, d); } catch (e) {} setTimeout(rerender, 0); setTimeout(rerender, 450); }
      else if (c.k === 'q') {
        var j = c.it.i + d;
        if (j >= qBase() && j < queue.length) { var tmp = queue[c.it.i]; queue[c.it.i] = queue[j]; queue[j] = tmp; rerender(); }
      }
      return close();
    }
    if (op === 'addq') {
      try {
        if (c.k === 'q') queue.splice(c.it.i, 1);        // dipindah ke "Antrean pilihan kita" supaya tidak terputar dua kali
        queueAdd(clean(t)); toast(c.k === 'cur' ? 'Ditambahkan ke antrean' : 'Dipindah ke antrean pilihan');
      } catch (e) { toast('Gagal menambah antrean'); }
      setTimeout(rerender, 0); return close();
    }
  }
})();
