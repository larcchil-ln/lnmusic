/* LNMusic — "Pilihan Lagu hari ini" jadi rak Mix per genre (Pop, Hip-Hop, R&B, EDM, Latin, Reggae, Rock, Jazz, Metal, Classical) dengan sampul gradasi + tumpukan cover album dan chip kategori.
   Data dari /api/mixes (tangga lagu harian per genre). Daftar hasil pencarian tetap tampil saat mengetik. */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var grid = $('online-tracks-grid');
  if (!grid || !grid.parentNode) return;
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var KEY = 'ln_mixes_v2', FRESH = 30 * 60 * 1000, STALE = 12 * 3600 * 1000;
  var mixes = [], ready = false, openKey = null, cat = 'all';
  try { localStorage.removeItem('ln_mixes_v1'); } catch (e) {}

  var I = {
    play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.2v13.6a1 1 0 0 0 1.5.86l11-6.8a1 1 0 0 0 0-1.72l-11-6.8A1 1 0 0 0 8 5.2z"/></svg>',
    shuf: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5-7 7 7 7"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>'
  };

  // ---------- gaya ----------
  var st = document.createElement('style');
  st.textContent =
    '#ln-mixes{margin-top:2px}' +
    '.mx-chips{display:flex;gap:8px;overflow-x:auto;margin:0 -16px 16px;padding:2px 16px 4px;scrollbar-width:none;-webkit-overflow-scrolling:touch}.mx-chips::-webkit-scrollbar{display:none}' +
    '.mx-chip{flex:none;height:34px;padding:0 16px;border-radius:999px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.06);color:#e4e4e7;font-size:13px;font-weight:700;letter-spacing:-.01em;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:background .15s,color .15s,transform .12s}' +
    '.mx-chip:active{transform:scale(.95)}.mx-chip.on{background:#fff;color:#0b0b0e;border-color:#fff}' +
    '.mx-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px 14px}' +
    '@media(min-width:768px){.mx-grid{grid-template-columns:repeat(4,minmax(0,1fr));gap:24px 20px}.mx-chips{margin:0 0 16px;padding:2px 0 4px}}' +
    '.mx-card{display:block;text-align:left;width:100%;min-width:0;padding:0;background:none;border:0;color:#fff;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:transform .14s}' +
    '.mx-card:active{transform:scale(.97)}' +
    '.mx-cover{position:relative;container-type:inline-size;aspect-ratio:1;border-radius:18px;overflow:hidden;background:linear-gradient(150deg,var(--c) 0%,var(--c2,#111827) 100%);box-shadow:0 12px 28px rgba(0,0,0,.45)}' +
    '.mx-cover::before{content:"";position:absolute;inset:0;background:radial-gradient(circle at 85% 8%,rgba(255,255,255,.38),transparent 46%),radial-gradient(circle at 0% 100%,rgba(0,0,0,.38),transparent 60%)}' +
    '.mx-a{position:absolute;display:block;object-fit:cover;background:#1d1d24;border-radius:3.5cqw;box-shadow:0 2.5cqw 7cqw rgba(0,0,0,.5)}' +
    '.mx-a1{width:50cqw;height:50cqw;left:44cqw;top:13cqw;transform:rotate(8deg);z-index:3}' +
    '.mx-a2{width:40cqw;height:40cqw;left:9cqw;top:26cqw;transform:rotate(-9deg);z-index:2;filter:saturate(1.1) brightness(.92)}' +
    '.mx-pill{position:absolute;left:5.5cqw;top:5.5cqw;z-index:5;display:flex;align-items:center;gap:1.8cqw;height:8.4cqw;padding:0 3.4cqw;border-radius:99px;background:rgba(0,0,0,.32);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);font-size:max(9px,3.4cqw);font-weight:800;letter-spacing:.01em;white-space:nowrap}' +
    '.mx-pill b{font-weight:900;letter-spacing:.02em}' +
    '.mx-tag{position:absolute;left:6cqw;bottom:6cqw;z-index:4;max-width:64cqw;line-height:.9;text-shadow:0 2px 14px rgba(0,0,0,.35)}' +
    '.mx-tag b{display:block;font-size:15cqw;font-weight:900;letter-spacing:-.045em}' +
    '.mx-tag.long b{font-size:11.5cqw}' +
    '.mx-tag i{display:block;font-style:normal;font-size:max(10px,3.6cqw);font-weight:800;letter-spacing:.02em;margin-top:2cqw;opacity:.9}' +
    '.mx-play{position:absolute;right:10px;bottom:10px;z-index:6;width:44px;height:44px;border-radius:50%;background:#fff;color:#0b0b0e;display:grid;place-items:center;box-shadow:0 6px 18px rgba(0,0,0,.45);transition:transform .14s}' +
    '.mx-play:active{transform:scale(.9)}.mx-play svg{width:20px;height:20px;margin-left:2px}' +
    '.mx-t{display:block;margin-top:10px;font-size:15px;font-weight:700;letter-spacing:-.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.mx-s{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;margin-top:3px;font-size:12.5px;line-height:1.35;color:#a1a1ab}' +
    '.mx-sk .mx-cover{background:linear-gradient(100deg,#1b1b21 30%,#26262f 50%,#1b1b21 70%);background-size:200% 100%;animation:mxSh 1.2s linear infinite}.mx-sk .mx-cover::before{display:none}' +
    '@keyframes mxSh{to{background-position:-200% 0}}' +
    /* detail */
    '#ln-mixd{position:fixed;inset:0;z-index:39;display:none;flex-direction:column;background:#0b0b0e;overflow-y:auto;overscroll-behavior:contain;padding-bottom:calc(var(--sn-h,68px) + 96px + env(safe-area-inset-bottom))}' +
    '#ln-mixd.on{display:flex;animation:mxIn .2s ease-out}@keyframes mxIn{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}' +
    '.mxd-hero{position:relative;padding:calc(env(safe-area-inset-top) + 12px) 18px 22px;background:linear-gradient(to bottom,var(--c2,var(--c)) 0%,rgba(11,11,14,0) 100%)}' +
    '.mxd-back{width:42px;height:42px;border-radius:50%;background:rgba(0,0,0,.35);color:#fff;display:grid;place-items:center;border:0}.mxd-back svg{width:22px;height:22px}' +
    '.mxd-art{width:min(64vw,260px);margin:6px auto 0}.mxd-art .mx-cover{box-shadow:0 18px 44px rgba(0,0,0,.55)}.mxd-art .mx-play{display:none}' +
    '.mxd-h{padding:0 18px}.mxd-h h2{font-size:28px;font-weight:900;letter-spacing:-.03em;color:#fff;line-height:1.1}.mxd-h p{margin-top:6px;color:#b3b3b3;font-size:13.5px;line-height:1.4}' +
    '.mxd-act{display:flex;align-items:center;gap:14px;padding:16px 18px 8px}' +
    '.mxd-go{width:58px;height:58px;border-radius:50%;background:#fff;color:#0b0b0e;display:grid;place-items:center;border:0;box-shadow:0 8px 22px rgba(0,0,0,.35)}.mxd-go svg{width:26px;height:26px;margin-left:3px}.mxd-go:active{transform:scale(.93)}' +
    '.mxd-sh{width:46px;height:46px;border-radius:50%;background:rgba(255,255,255,.08);color:#fff;display:grid;place-items:center;border:0}.mxd-sh svg{width:22px;height:22px}.mxd-sh:active{transform:scale(.93)}' +
    '.mxd-row{display:flex;align-items:center;gap:12px;padding:8px 18px;-webkit-tap-highlight-color:transparent;cursor:pointer}.mxd-row:active{background:rgba(255,255,255,.06)}' +
    '.mxd-row img{width:50px;height:50px;border-radius:8px;object-fit:cover;flex:none;background:#1d1d24}' +
    '.mxd-row .i{min-width:0;flex:1}.mxd-row b{display:block;font-size:15px;font-weight:600;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.mxd-row small{display:block;margin-top:2px;font-size:13px;color:#a1a1ab;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.mxd-add{width:40px;height:40px;border-radius:50%;display:grid;place-items:center;color:#b3b3b3;background:none;border:0;flex:none}.mxd-add svg{width:20px;height:20px}' +
    '@media(min-width:768px){#ln-mixd{left:16rem;padding-bottom:140px}.mxd-art{width:230px;margin:6px 0 0}.mxd-hero{padding-bottom:10px}}' +
    '@media(prefers-reduced-motion:reduce){#ln-mixd.on{animation:none}.mx-sk .mx-cover{animation:none}}';
  document.head.appendChild(st);

  var host = document.createElement('div'); host.id = 'ln-mixes';
  grid.parentNode.insertBefore(host, grid);
  var panel = document.createElement('div'); panel.id = 'ln-mixd'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Mix');
  document.body.appendChild(panel);

  // ---------- util ----------
  function searching() { var i = $('yt-search-input'); return !!(i && i.value.trim()); }
  function artists(m) {
    var seen = {}, out = [];
    m.tracks.forEach(function (t) { var a = String(t.artist || '').split(/,|&| feat\.?| ft\.?/i)[0].trim(); if (a && !seen[a]) { seen[a] = 1; out.push(a); } });
    return out.slice(0, 3).join(', ') + ' dan lainnya';
  }
  function today() { try { return new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }); } catch (e) { return 'hari ini'; } }
  function img(t, c) { return t ? '<img class="mx-a ' + c + '" src="' + esc(t.thumb) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : ''; }
  function cover(m, withPlay) {
    var short = m.short || m.title.replace(/ Mix$/i, '');
    return '<div class="mx-cover" style="--c:' + esc(m.color) + ';--c2:' + esc(m.color2 || '#111827') + '">' +
      img(m.tracks[1], 'mx-a2') + img(m.tracks[0], 'mx-a1') +
      '<span class="mx-pill"><b>LN</b>Update ' + esc(today()) + '</span>' +
      '<span class="mx-tag' + (short.length > 8 ? ' long' : '') + '"><b>' + esc(short) + '</b><i>Mix hari ini</i></span>' +
      (withPlay ? '<span class="mx-play" data-play="1" role="button" aria-label="Putar ' + esc(m.title) + '">' + I.play + '</span>' : '') + '</div>';
  }
  function find(k) { for (var i = 0; i < mixes.length; i++) if (mixes[i].key === k) return mixes[i]; return null; }
  function playList(list, i, full) { try { playTrackFromList(list, i, full); } catch (e) {} }
  function shuffled(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  // ---------- rak ----------
  function skeleton() {
    var h = ''; for (var i = 0; i < 4; i++) h += '<div class="mx-card mx-sk"><div class="mx-cover"></div><span class="mx-t" style="width:60%;height:14px;border-radius:6px;background:#1d1d24"></span></div>';
    host.innerHTML = '<div class="mx-grid">' + h + '</div>';
  }
  function chips() {
    return '<div class="mx-chips" role="tablist" aria-label="Kategori">' +
      '<button class="mx-chip' + (cat === 'all' ? ' on' : '') + '" data-cat="all" role="tab">Semua</button>' +
      mixes.map(function (m) { return '<button class="mx-chip' + (cat === m.key ? ' on' : '') + '" data-cat="' + esc(m.key) + '" role="tab">' + esc(m.short || m.title.replace(/ Mix$/i, '')) + '</button>'; }).join('') + '</div>';
  }
  function render() {
    if (cat !== 'all' && !find(cat)) cat = 'all';
    var list = cat === 'all' ? mixes : mixes.filter(function (m) { return m.key === cat; });
    host.innerHTML = chips() + '<div class="mx-grid">' + list.map(function (m) {
      return '<button class="mx-card" data-k="' + esc(m.key) + '" aria-label="' + esc(m.title) + '">' + cover(m, true) +
        '<span class="mx-t">' + esc(m.title) + '</span><span class="mx-s">' + esc(artists(m)) + '</span></button>';
    }).join('') + '</div>';
  }
  host.addEventListener('click', function (e) {
    var ch = e.target.closest && e.target.closest('.mx-chip[data-cat]');
    if (ch) { cat = ch.dataset.cat; var sc = host.querySelector('.mx-chips'), x = sc ? sc.scrollLeft : 0; render(); var n = host.querySelector('.mx-chips'); if (n) n.scrollLeft = x; return; }
    var c = e.target.closest && e.target.closest('.mx-card[data-k]'); if (!c) return;
    var m = find(c.dataset.k); if (!m) return;
    if (e.target.closest('[data-play]')) { e.stopPropagation(); playList(m.tracks, 0, false); try { showToast('Memutar ' + m.title); } catch (x) {} return; }
    openMix(m);
  });

  // ---------- detail ----------
  function openMix(m) {
    openKey = m.key;
    panel.style.setProperty('--c', m.color); panel.style.setProperty('--c2', m.color2 || m.color);
    panel.innerHTML =
      '<div class="mxd-hero"><button class="mxd-back" aria-label="Kembali">' + I.back + '</button><div class="mxd-art">' + cover(m, false) + '</div></div>' +
      '<div class="mxd-h"><h2>' + esc(m.title) + '</h2><p>' + esc(artists(m)) + '<br>' + m.tracks.length + ' lagu \u00b7 Diperbarui hari ini</p></div>' +
      '<div class="mxd-act"><button class="mxd-go" aria-label="Putar semua">' + I.play + '</button><button class="mxd-sh" aria-label="Acak">' + I.shuf + '</button></div>' +
      m.tracks.map(function (t, i) {
        return '<div class="mxd-row" data-i="' + i + '"><img src="' + esc(t.thumb) + '" alt="" loading="lazy" referrerpolicy="no-referrer"><span class="i"><b>' + esc(t.title) + '</b><small>' + esc(t.artist) + '</small></span>' +
          '<button class="mxd-add" data-add="' + i + '" aria-label="Tambah ke playlist">' + I.plus + '</button></div>';
      }).join('');
    panel.scrollTop = 0; panel.classList.add('on');
  }
  function closeMix() { openKey = null; panel.classList.remove('on'); }
  panel.addEventListener('click', function (e) {
    var m = find(openKey); if (!m) return;
    if (e.target.closest('.mxd-back')) return closeMix();
    if (e.target.closest('.mxd-go')) return playList(m.tracks, 0, true);
    if (e.target.closest('.mxd-sh')) return playList(shuffled(m.tracks), 0, true);
    var add = e.target.closest('[data-add]');
    if (add) { e.stopPropagation(); var t = m.tracks[+add.dataset.add]; try { openAddToPlaylistModal({ id: t.id, title: t.title, artist: t.artist, thumb: t.thumb, type: 'youtube', lazy: true, appleId: t.appleId }); } catch (x) {} return; }
    var row = e.target.closest('.mxd-row'); if (row) playList(m.tracks, +row.dataset.i, true);
  });
  // dipakai tombol Back (ln-nav.js): true = ditangani
  window.lnMixBack = function () { if (openKey) { closeMix(); return true; } return false; };
  // Ketuk menu navigasi saat halaman Mix terbuka: tutup halaman Mix lalu pindah tab (tidak nyangkut)
  document.addEventListener('click', function (e) {
    if (!openKey) return;
    var b = e.target && e.target.closest ? e.target.closest('#ln-mnav .mnav, #ln-top .nav-btn, #ln-top nav button') : null;
    if (b) closeMix();
  }, true);

  // ---------- tampilkan rak / daftar hasil cari ----------
  function sync() {
    var s = searching(), on = ready && !s;
    host.style.display = on ? '' : 'none';
    grid.style.display = on ? 'none' : '';
    if (s && openKey) closeMix();
    if (on) { var t = $('search-status-text'); if (t) t.textContent = 'Diperbarui hari ini'; }
  }
  var origHRS = window.handleRealtimeSearch;
  if (typeof origHRS === 'function') window.handleRealtimeSearch = function () { var r = origHRS.apply(this, arguments); sync(); return r; };
  var inp = $('yt-search-input'); if (inp) inp.addEventListener('input', function () { setTimeout(sync, 0); });

  // ---------- data: tampilkan cache dulu, segarkan di latar ----------
  function url(p) { try { return typeof lnApiUrl === 'function' ? lnApiUrl(p) : p; } catch (e) { return p; } }
  function load() {
    var cached = null; try { cached = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
    var age = cached ? Date.now() - cached.t : Infinity;
    if (cached && cached.d && cached.d.length && age < STALE) { mixes = cached.d; ready = true; render(); sync(); if (age < FRESH) return; }
    else { skeleton(); host.style.display = ''; grid.style.display = 'none'; }
    fetch(url('/api/mixes?region=ID&b=' + Math.floor(Date.now() / 18e5)))
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (j && j.mixes && j.mixes.length) {
          mixes = j.mixes; ready = true; render();
          try { localStorage.setItem(KEY, JSON.stringify({ t: Date.now(), d: mixes })); } catch (e) {}
        } else if (!ready) { host.innerHTML = ''; }   // gagal & belum ada cache -> kembali ke daftar lama
        sync();
      })
      .catch(function () { if (!ready) host.innerHTML = ''; sync(); });
  }
  load();
  setInterval(function () { if (!document.hidden && ready && Date.now() - (JSON.parse(localStorage.getItem(KEY) || '{"t":0}').t || 0) > FRESH) load(); }, 10 * 60 * 1000);
})();
