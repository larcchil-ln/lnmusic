/* LNMusic — Menu titik 3 (bottom sheet) untuk lagu di hasil pencarian Beranda.
   Isi: Putar, Tambahkan ke playlist, Putar selanjutnya, Tambahkan ke Antrean, Buka Antrean, Buka artis.
   Panggil: lnTrackSheet(track, list, index) */
(function () {
  'use strict';
  if (window.__lnTrackSheet) return; window.__lnTrackSheet = 1;

  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var toast = function (m) { try { showToast(m); } catch (e) {} };
  var clean = function (s) { return String(s || '').replace(/ - Topic$/, '').trim(); };
  var DEF = function () { try { return DEFAULT_LOGO; } catch (e) { return ''; } };

  var sv = function (d, fill) { return '<svg width="24" height="24" viewBox="0 0 24 24" fill="' + (fill ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; };
  var I = {
    play: sv('<circle cx="12" cy="12" r="9.2"/><path d="M10 8.6v6.8l5.6-3.4z" fill="currentColor"/>'),
    plus: sv('<circle cx="12" cy="12" r="9.2"/><path d="M12 8v8M8 12h8"/>'),
    next: sv('<path d="M4 6h10M4 11h7M4 16h6"/><path d="M14.5 13.2v7l5.6-3.5z" fill="currentColor"/>'),
    qadd: sv('<path d="M3.5 7h10M3.5 12h10M3.5 17h7"/><path d="M18 4v6M15 7h6"/>'),
    queue: sv('<path d="M4 7.5h16M4 12h16"/><rect x="4" y="15.5" width="16" height="4" rx="2"/>'),
    artist: sv('<circle cx="9.5" cy="8" r="3.5"/><path d="M3.5 20c.6-3.4 3-5.4 6-5.4 1.3 0 2.5.4 3.5 1"/><path d="M18 11v6.2"/><circle cx="16.4" cy="17.6" r="1.7"/><path d="M18 11l2.6.9"/>')
  };

  var css = document.createElement('style');
  css.textContent =
    '#ln-ts{position:fixed;inset:0;z-index:100050;display:none}' +
    '#ln-ts.show{display:block}' +
    '#ln-ts .ts-ov{position:absolute;inset:0;background:rgba(0,0,0,.6);opacity:0;transition:opacity .25s}' +
    '#ln-ts.open .ts-ov{opacity:1}' +
    '#ln-ts .ts-sh{position:absolute;left:0;right:0;bottom:0;margin:0 auto;max-width:560px;max-height:88vh;overflow-y:auto;overscroll-behavior:contain;background:#212121;color:#fff;border-radius:20px 20px 0 0;padding:10px 0 calc(12px + env(safe-area-inset-bottom));transform:translateY(100%);transition:transform .3s cubic-bezier(.22,1,.36,1);box-shadow:0 -18px 50px -20px rgba(0,0,0,.8);touch-action:pan-y}' +
    '#ln-ts.open .ts-sh{transform:none}' +
    '#ln-ts .ts-grab{width:40px;height:4px;border-radius:4px;background:rgba(255,255,255,.3);margin:2px auto 14px}' +
    '#ln-ts .ts-hd{display:flex;align-items:center;gap:14px;padding:0 20px 16px;border-bottom:1px solid rgba(255,255,255,.12)}' +
    '#ln-ts .ts-hd img{width:56px;height:56px;border-radius:6px;object-fit:cover;background:#18181b;flex:none}' +
    '#ln-ts .ts-hd div{min-width:0}' +
    '#ln-ts .ts-hd b,#ln-ts .ts-hd small{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '#ln-ts .ts-hd b{font-size:17px;font-weight:600;line-height:1.35}' +
    '#ln-ts .ts-hd small{font-size:14.5px;color:#a7a7a7;margin-top:2px}' +
    '#ln-ts .ts-ls{padding-top:6px}' +
    '#ln-ts .ts-it{display:flex;align-items:center;gap:20px;width:100%;padding:14px 22px;font-size:17px;font-weight:500;color:#f4f4f5;text-align:left;background:none;border:0;cursor:pointer;-webkit-tap-highlight-color:transparent}' +
    '#ln-ts .ts-it svg{flex:none;color:#b3b3b3}' +
    '#ln-ts .ts-it:hover,#ln-ts .ts-it:focus-visible{background:rgba(255,255,255,.07);outline:none}' +
    '#ln-ts .ts-it:active{background:rgba(255,255,255,.12)}' +
    '@media (min-width:768px){#ln-ts .ts-sh{bottom:50%;border-radius:20px;transform:translateY(calc(50% + 40px)) scale(.96);opacity:0;transition:transform .25s,opacity .2s}#ln-ts.open .ts-sh{transform:translateY(50%);opacity:1}#ln-ts .ts-grab{display:none}#ln-ts .ts-hd{padding-top:8px}}' +
    'html[data-theme="light"] #ln-ts .ts-sh{background:#fff;color:#101828}' +
    'html[data-theme="light"] #ln-ts .ts-grab{background:rgba(16,24,40,.2)}' +
    'html[data-theme="light"] #ln-ts .ts-hd{border-color:rgba(16,24,40,.12)}' +
    'html[data-theme="light"] #ln-ts .ts-hd small{color:#5d5e60}' +
    'html[data-theme="light"] #ln-ts .ts-it{color:#101828}' +
    'html[data-theme="light"] #ln-ts .ts-it svg{color:#5d5e60}' +
    'html[data-theme="light"] #ln-ts .ts-it:hover{background:rgba(16,24,40,.06)}';
  document.head.appendChild(css);

  var root = document.createElement('div');
  root.id = 'ln-ts'; root.setAttribute('aria-hidden', 'true');
  root.innerHTML = '<div class="ts-ov" data-x="1"></div><div class="ts-sh" role="dialog" aria-modal="true" aria-label="Opsi lagu"><div class="ts-grab"></div><div class="ts-hd"></div><div class="ts-ls"></div></div>';
  (document.body || document.documentElement).appendChild(root);
  var sheet = root.querySelector('.ts-sh'), head = root.querySelector('.ts-hd'), listEl = root.querySelector('.ts-ls');

  var cur = null, curList = null, curIdx = -1, curOpts = null, hideT = 0, lastFocus = null;

  function canArtist(t) {
    var nm = String(t && t.artist || '');
    return !!(nm && t.type === 'youtube' && !t.isVideo && !/^(YouTube|Musik Offline|Link YouTube \/ Film)$/i.test(nm) && typeof window.lnArtistOpen === 'function');
  }

  var ACTIONS = [
    { k: 'play', label: 'Putar', icon: 'play' },
    { k: 'pl', label: 'Tambahkan ke playlist', icon: 'plus' },
    { k: 'next', label: 'Putar selanjutnya', icon: 'next' },
    { k: 'qadd', label: 'Tambahkan ke Antrean', icon: 'qadd' },
    { k: 'queue', label: 'Buka Antrean', icon: 'queue' },
    { k: 'artist', label: 'Buka artis', icon: 'artist', when: canArtist }
  ];

  // opts (opsional): { play: fn(track) untuk mengganti aksi Putar, onAction: fn(aksi, track) dipanggil sebelum aksi jalan }
  function open(t, list, idx, opts) {
    if (!t) return;
    cur = t; curList = Array.isArray(list) ? list : null; curIdx = typeof idx === 'number' ? idx : -1; curOpts = opts || null;
    var art = clean(t.artist);
    head.innerHTML = '<img src="' + esc(t.thumb || DEF()) + '" alt=""><div><b>' + esc(t.title) + '</b><small>' + esc(art || (t.isVideo ? 'Video' : '')) + '</small></div>';
    listEl.innerHTML = ACTIONS.filter(function (a) { return !a.when || a.when(t); }).map(function (a) {
      return '<button type="button" class="ts-it" data-a="' + a.k + '">' + I[a.icon] + '<span>' + a.label + '</span></button>';
    }).join('');
    clearTimeout(hideT);
    lastFocus = document.activeElement;
    root.classList.add('show'); root.setAttribute('aria-hidden', 'false');
    sheet.style.transform = '';
    requestAnimationFrame(function () { requestAnimationFrame(function () { root.classList.add('open'); }); });
    setTimeout(function () { var f = listEl.querySelector('.ts-it'); if (f) try { f.focus({ preventScroll: true }); } catch (e) {} }, 60);
  }

  function close() {
    if (!root.classList.contains('show')) return false;
    sheet.style.transform = '';
    root.classList.remove('open'); root.setAttribute('aria-hidden', 'true');
    clearTimeout(hideT);
    hideT = setTimeout(function () { root.classList.remove('show'); sheet.style.transform = ''; }, 300);
    try { if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true }); } catch (e) {}
    return true;
  }

  function run(a) {
    var t = cur, o = curOpts || {}; if (!t) return;
    close();
    if (o.onAction) { try { o.onAction(a, t); } catch (e) {} }
    if (a === 'play' && o.play) { try { o.play(t); } catch (e) {} return; }
    if (a === 'play') {
      try { if (curList && curIdx >= 0 && curList[curIdx] === t) playTrackFromList(curList, curIdx, true); else playTrackFromList([t], 0, true); } catch (e) {}
    } else if (a === 'pl') {
      try { openAddToPlaylistModal(t); } catch (e) { toast('Gagal membuka playlist'); }
    } else if (a === 'next') {
      if (window.lnPlaylistEdit && window.lnPlaylistEdit.playNext) window.lnPlaylistEdit.playNext(t);
      else toast('Fitur antrean belum siap');
    } else if (a === 'qadd') {
      if (window.lnPlaylistEdit && window.lnPlaylistEdit.addToQueue) window.lnPlaylistEdit.addToQueue([t]);
      else { try { queueAdd(t); toast('Masuk antrean'); } catch (e) {} }
    } else if (a === 'queue') {
      setTimeout(function () { try { lnQueueOpen(); } catch (e) {} }, 120);
    } else if (a === 'artist') {
      try { window.lnArtistOpen(clean(t.artist), t.ch || ''); } catch (e) {}
    }
  }

  root.addEventListener('click', function (e) {
    if (e.target && e.target.getAttribute && e.target.getAttribute('data-x')) return close();
    var b = e.target && e.target.closest ? e.target.closest('.ts-it') : null;
    if (b) run(b.getAttribute('data-a'));
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && root.classList.contains('open')) { e.stopPropagation(); close(); } }, true);

  // geser ke bawah untuk menutup
  var y0 = null, dy = 0;
  sheet.addEventListener('touchstart', function (e) { if (sheet.scrollTop > 0) { y0 = null; return; } y0 = e.touches[0].clientY; dy = 0; sheet.style.transition = 'none'; }, { passive: true });
  sheet.addEventListener('touchmove', function (e) { if (y0 == null) return; dy = Math.max(0, e.touches[0].clientY - y0); if (dy > 0) sheet.style.transform = 'translateY(' + dy + 'px)'; }, { passive: true });
  sheet.addEventListener('touchend', function () {
    if (y0 == null) return; y0 = null; sheet.style.transition = '';
    if (dy > 90) close(); else sheet.style.transform = '';
  });

  window.lnTrackSheet = open;
  window.lnTrackSheetClose = close;
  window.lnTrackSheetBack = function () { return root.classList.contains('open') ? close() : false; };
})();
