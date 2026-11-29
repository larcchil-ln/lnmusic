/* LNMusic — Halaman Artis.
   Ketuk nama artis di mana saja (hasil pencarian, antrean, mini player, player penuh) untuk membuka halamannya:
   foto & jumlah subscriber, lagu populer, album/playlist, semua lagu, dan tentang artis.
   Data dari /api/artist (hemat kuota: ~5 unit per halaman kalau channelId sudah ada di lagu).
   Kalau API tidak tersedia, otomatis pakai hasil pencarian biasa sebagai cadangan. */
(function () {
  'use strict';
  if (window.__lnArtist) return; window.__lnArtist = 1;

  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toast = t => { try { showToast(t); } catch (e) {} };
  const api = p => { try { return lnApiUrl(p); } catch (e) { return p; } };
  const clean = s => String(s || '').replace(/ - Topic$/, '').trim();

  // ---------- tautan nama artis di daftar lagu ----------
  window.lnAr = t => {
    const nm = String(t && t.artist || '');
    if (!nm || !t || t.type !== 'youtube' || t.isVideo || /^(YouTube|Musik Offline)$/i.test(nm)) return esc(nm);
    return '<span class="ln-ar" data-ar="' + esc(clean(nm)) + '" data-ch="' + esc(t.ch || '') + '">' + esc(nm) + '</span>';
  };

  const S = { open: false, view: 'artist', name: '', ch: '', data: null, album: null, albumMeta: null, more: { top: false, songs: false }, seq: 0, loading: false, err: '' };
  const cache = {}, acache = {};

  // ---------- gaya ----------
  const css = document.createElement('style');
  css.textContent = `
  .ln-ar{cursor:pointer;transition:color .15s}
  .ln-ar:hover{color:#fda4af;text-decoration:underline;text-underline-offset:2px}
  #player-artist,#fs-artist{cursor:pointer}#player-artist:hover,#fs-artist:hover{color:#fda4af;text-decoration:underline;text-underline-offset:2px}
  #lnar{position:fixed;left:0;right:0;top:0;bottom:0;z-index:39;display:none;flex-direction:column;background:#0a0a0b;color:#fff;font-family:inherit;overflow:hidden;-webkit-user-select:none;user-select:none}
  #lnar.on{display:flex;animation:arIn .26s cubic-bezier(.22,1,.36,1)}
  @keyframes arIn{from{opacity:0;transform:translateY(14px)}}
  #lnar button{font-family:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation;border:0;background:none;color:inherit}
  .ar-bar{position:absolute;z-index:5;left:0;right:0;top:0;display:flex;align-items:center;gap:10px;padding:max(10px,env(safe-area-inset-top)) 14px 10px;background:linear-gradient(rgba(10,10,11,var(--ba,0)),rgba(10,10,11,0));pointer-events:none}
  .ar-bar>*{pointer-events:auto}
  .ar-bk{width:42px;height:42px;border-radius:50%;background:rgba(10,10,11,.55)!important;backdrop-filter:blur(10px);display:grid;place-items:center}.ar-bk svg{width:22px;height:22px}
  .ar-bt{font-weight:800;font-size:1.05rem;opacity:var(--ba,0);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
  .ar-sc{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding-bottom:24px}
  .ar-hero{position:relative;min-height:240px;display:flex;align-items:flex-end;padding:72px 20px 20px;overflow:hidden;background:#17171b}
  .ar-bg{position:absolute;inset:-20px;background-size:cover;background-position:center;filter:blur(26px) saturate(1.3) brightness(.7);transform:scale(1.15)}
  .ar-hero.bn .ar-bg{filter:brightness(.75);inset:0;transform:none}
  .ar-hero::after{content:"";position:absolute;inset:0;background:linear-gradient(rgba(10,10,11,.15),rgba(10,10,11,.55) 60%,#0a0a0b)}
  .ar-hi{position:relative;z-index:2;display:flex;align-items:flex-end;gap:18px;width:100%;max-width:1100px;margin:0 auto}
  .ar-av{flex:none;width:132px;height:132px;border-radius:50%;object-fit:cover;background:#232328;box-shadow:0 14px 40px rgba(0,0,0,.6);border:3px solid rgba(255,255,255,.12);display:grid;place-items:center;font-size:3rem;font-weight:800;color:#fff}
  .ar-nm{min-width:0}.ar-nm h1{font-size:clamp(1.8rem,6vw,3.4rem);font-weight:900;letter-spacing:-.03em;line-height:1.05;overflow-wrap:anywhere}
  .ar-nm p{margin-top:8px;font-size:.92rem;color:#d4d4d8;font-weight:600}
  .ar-act{display:flex;align-items:center;gap:12px;padding:16px 20px 4px;max-width:1100px;margin:0 auto}
  .ar-pl{width:60px;height:60px;border-radius:50%;background:#f43f5e!important;display:grid;place-items:center;box-shadow:0 10px 26px rgba(244,63,94,.4);transition:transform .12s}.ar-pl:active{transform:scale(.93)}.ar-pl svg{width:28px;height:28px;margin-left:3px}
  .ar-sh{height:48px;padding:0 20px;border-radius:999px;border:1px solid rgba(255,255,255,.18)!important;display:flex;align-items:center;gap:8px;font-weight:700;font-size:.92rem}.ar-sh:active{transform:scale(.96)}.ar-sh svg{width:19px;height:19px}
  .ar-pl:disabled,.ar-sh:disabled{opacity:.4}
  .ar-sec{max-width:1100px;margin:0 auto;padding:18px 20px 0}
  .ar-sec h2{font-size:1.28rem;font-weight:800;letter-spacing:-.01em;margin-bottom:6px}
  .ar-r{display:flex;align-items:center;gap:12px;padding:8px 6px;border-radius:12px;cursor:pointer;transition:background .15s}
  .ar-r:hover,.ar-r:active{background:rgba(255,255,255,.07)}
  .ar-n{flex:none;width:24px;text-align:center;font-size:.92rem;font-weight:700;color:#a1a1aa}
  .ar-r img{flex:none;width:50px;height:50px;border-radius:8px;object-fit:cover;background:#1c1c21}
  .ar-m{flex:1;min-width:0}.ar-m b{display:block;font-size:.98rem;font-weight:700;line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .ar-m small{display:block;margin-top:2px;font-size:.8rem;color:#a1a1aa;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .ar-r.on .ar-m b,.ar-r.on .ar-n{color:#fb7185}
  .ar-add{flex:none;height:34px;padding:0 12px;border-radius:999px;background:rgba(255,255,255,.07)!important;font-size:.76rem;font-weight:700;color:#e4e4e7}
  .ar-more{display:block;margin:6px 6px 0;padding:8px 12px;font-size:.86rem;font-weight:700;color:#a1a1aa}
  .ar-alb{display:flex;gap:14px;overflow-x:auto;padding:6px 20px 8px;margin:0 -20px;scrollbar-width:none}.ar-alb::-webkit-scrollbar{display:none}
  .ar-al{flex:none;width:150px;text-align:left;cursor:pointer}
  .ar-al img{width:150px;height:150px;border-radius:12px;object-fit:cover;background:#1c1c21;box-shadow:0 8px 22px rgba(0,0,0,.45);transition:transform .15s}.ar-al:active img{transform:scale(.97)}
  .ar-al b{display:block;margin-top:8px;font-size:.9rem;font-weight:700;line-height:1.3;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
  .ar-al small{display:block;margin-top:2px;font-size:.76rem;color:#a1a1aa}
  .ar-ab{font-size:.92rem;line-height:1.65;color:#c4c4cc;white-space:pre-line;-webkit-user-select:text;user-select:text}
  .ar-note{margin:14px auto 0;max-width:1100px;padding:0 20px;font-size:.8rem;color:#a1a1aa}
  .ar-ab-h{display:flex;gap:18px;align-items:flex-end}.ar-cov{flex:none;width:150px;height:150px;border-radius:14px;object-fit:cover;box-shadow:0 14px 40px rgba(0,0,0,.6);background:#1c1c21}
  .ar-sk{height:16px;border-radius:8px;background:linear-gradient(90deg,#1c1c21,#2a2a31,#1c1c21);background-size:200% 100%;animation:arSk 1.2s linear infinite}@keyframes arSk{to{background-position:-200% 0}}
  .ar-er{max-width:420px;margin:60px auto;padding:0 24px;text-align:center;color:#d4d4d8;line-height:1.6}.ar-er button{margin-top:14px;height:44px;padding:0 24px;border-radius:999px;background:#f43f5e!important;font-weight:800}
  @media (max-width:700px){.ar-hero{min-height:210px;padding:64px 16px 16px}.ar-av{width:96px;height:96px;font-size:2.2rem}.ar-hi{gap:14px}.ar-act,.ar-sec{padding-left:16px;padding-right:16px}.ar-alb{padding-left:16px;margin:0 -16px}.ar-al,.ar-al img{width:132px}.ar-al img{height:132px}.ar-cov{width:112px;height:112px}.ar-add{display:none}}
  @media (prefers-reduced-motion:reduce){#lnar.on{animation:none}}`;
  document.head.appendChild(css);

  const ui = document.createElement('div');
  ui.id = 'lnar';
  ui.innerHTML = '<div class="ar-bar"><button class="ar-bk" data-a="back" aria-label="Kembali"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button><span class="ar-bt" id="ar-bt"></span></div><div class="ar-sc" id="ar-sc"></div>';
  document.body.appendChild(ui);
  const sc = $('ar-sc');

  const ICP = '<svg viewBox="0 0 24 24" fill="#fff"><path d="M7 4.5v15a1 1 0 001.5.86l12.5-7.5a1 1 0 000-1.72L8.5 3.64A1 1 0 007 4.5z"/></svg>';
  const ICS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>';

  // ---------- util ----------
  const fmtN = (n, u) => { n = +n || 0; if (n >= 1e9) return (n / 1e9).toFixed(1).replace('.', ',').replace(',0', '') + ' M ' + u; if (n >= 1e6) return (n / 1e6).toFixed(1).replace('.', ',').replace(',0', '') + ' jt ' + u; if (n >= 1e3) return Math.round(n / 1e3) + ' rb ' + u; return n ? n + ' ' + u : ''; };
  const fmtD = s => { s = s | 0; if (!s) return ''; const m = (s / 60) | 0, r = s % 60; return m + ':' + (r < 10 ? '0' : '') + r; };
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const curId = () => { try { return currentTrack && currentTrack.id; } catch (e) { return ''; } };
  const lists = () => ({ top: (S.data && S.data.top) || [], songs: (S.data && S.data.songs) || [], album: S.album || [] });

  // ---------- render ----------
  function rowHTML(t, i, l, rank) {
    const sub = [fmtN(t.views, 'ditonton'), fmtD(t.dur)].filter(Boolean).join(' · ') || esc(clean(t.artist));
    return '<div class="ar-r' + (t.id === curId() ? ' on' : '') + '" data-l="' + l + '" data-i="' + i + '" data-id="' + esc(t.id) + '"><span class="ar-n">' + (rank ? i + 1 : '') + '</span><img src="' + esc(t.thumb) + '" loading="lazy" alt=""><div class="ar-m"><b>' + esc(t.title) + '</b><small>' + sub + '</small></div><button class="ar-add" data-add="' + l + ':' + i + '">+ Playlist</button></div>';
  }
  function actHTML(disabled) { return '<div class="ar-act"><button class="ar-pl" data-a="play" aria-label="Putar"' + (disabled ? ' disabled' : '') + '>' + ICP + '</button><button class="ar-sh" data-a="shuffle"' + (disabled ? ' disabled' : '') + '>' + ICS + 'Acak</button></div>'; }
  function skeleton() { return '<div class="ar-hero"><div class="ar-hi"><div class="ar-av ar-sk"></div><div class="ar-nm" style="flex:1"><h1>' + esc(S.name) + '</h1></div></div></div><div class="ar-sec">' + '<div class="ar-sk" style="width:40%;margin:8px 0 18px"></div>'.repeat(1) + '<div class="ar-sk" style="height:50px;margin-bottom:12px"></div>'.repeat(5) + '</div>'; }

  function render() {
    if (!S.open) return;
    let h = '';
    const bt = $('ar-bt');
    if (S.loading) { h = skeleton(); bt.textContent = S.name; }
    else if (S.err) { h = '<div class="ar-er"><p>' + esc(S.err) + '</p><button data-a="retry">Coba lagi</button></div>'; }
    else if (S.view === 'album' && S.albumMeta) {
      const m = S.albumMeta, L = S.album, n = L ? L.length : 0; bt.textContent = m.title;
      h = '<div class="ar-hero"><div class="ar-bg" style="background-image:url(\'' + esc(m.thumb) + '\')"></div><div class="ar-hi ar-ab-h"><img class="ar-cov" src="' + esc(m.thumb) + '" alt=""><div class="ar-nm"><h1 style="font-size:clamp(1.4rem,5vw,2.6rem)">' + esc(m.title) + '</h1><p>' + esc(S.data && S.data.artist.name || S.name) + (m.year ? ' · ' + esc(m.year) : '') + (n ? ' · ' + n + ' lagu' : '') + '</p></div></div></div>' + actHTML(!n) +
        '<div class="ar-sec">' + (L ? (L.length ? L.map((t, i) => rowHTML(t, i, 'album', true)).join('') : '<p class="ar-ab">Isi album tidak bisa dimuat.</p>') : '<div class="ar-sk" style="height:50px;margin-bottom:12px"></div>'.repeat(5)) + '</div>';
    } else if (S.data) {
      const d = S.data, a = d.artist, top = d.top || [], songs = d.songs || [], albums = d.albums || [];
      bt.textContent = a.name;
      const img = a.banner || a.thumb, subs = a.subs ? fmtN(a.subs, 'subscriber') : '';
      h = '<div class="ar-hero' + (a.banner ? ' bn' : '') + '">' + (img ? '<div class="ar-bg" style="background-image:url(\'' + esc(img) + '\')"></div>' : '') + '<div class="ar-hi">' +
        (a.thumb ? '<img class="ar-av" src="' + esc(a.thumb) + '" alt="">' : '<div class="ar-av">' + esc(a.name.charAt(0).toUpperCase()) + '</div>') +
        '<div class="ar-nm"><h1>' + esc(a.name) + '</h1>' + (subs ? '<p>' + subs + '</p>' : '') + '</div></div></div>' + actHTML(!songs.length && !top.length);
      if (d.fallback) h += '<p class="ar-note">Info lengkap artis belum tersedia, menampilkan hasil pencarian lagunya.</p>';
      if (top.length) h += '<div class="ar-sec"><h2>Populer</h2>' + top.slice(0, S.more.top ? 10 : 5).map((t, i) => rowHTML(t, i, 'top', true)).join('') + (top.length > 5 ? '<button class="ar-more" data-a="mtop">' + (S.more.top ? 'Lebih sedikit' : 'Lihat semua') + '</button>' : '') + '</div>';
      if (albums.length) h += '<div class="ar-sec"><h2>Album &amp; Playlist</h2><div class="ar-alb">' + albums.map((al, i) => '<button class="ar-al" data-al="' + i + '"><img src="' + esc(al.thumb) + '" loading="lazy" alt=""><b>' + esc(al.title) + '</b><small>' + (al.year ? esc(al.year) + ' · ' : '') + al.count + ' lagu</small></button>').join('') + '</div></div>';
      if (songs.length) h += '<div class="ar-sec"><h2>Semua lagu</h2>' + songs.slice(0, S.more.songs ? 50 : 10).map((t, i) => rowHTML(t, i, 'songs', false)).join('') + (songs.length > 10 ? '<button class="ar-more" data-a="msongs">' + (S.more.songs ? 'Lebih sedikit' : 'Lihat semua (' + songs.length + ')') + '</button>' : '') + '</div>';
      if (a.desc) h += '<div class="ar-sec"><h2>Tentang</h2><p class="ar-ab">' + esc(a.desc) + '</p></div>';
    }
    const st = sc.scrollTop; sc.innerHTML = h; sc.scrollTop = st; onScroll();
  }
  function onScroll() { const a = Math.min(1, Math.max(0, (sc.scrollTop - 120) / 120)); ui.style.setProperty('--ba', a.toFixed(2)); }
  sc.addEventListener('scroll', onScroll, { passive: true });

  // ---------- data ----------
  async function getJSON(path) {
    const ctrl = new AbortController(), tm = setTimeout(() => ctrl.abort(), 12000);
    try { const r = await fetch(api(path), { signal: ctrl.signal }); const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'Gagal memuat'); return d; } finally { clearTimeout(tm); }
  }
  async function load() {
    const my = ++S.seq, key = S.ch || 'n:' + S.name.toLowerCase();
    if (cache[key]) { S.data = cache[key]; S.loading = false; S.err = ''; render(); return; }
    S.loading = true; S.err = ''; S.data = null; render();
    let d = null;
    try { d = await getJSON('/api/artist?' + (S.ch ? 'ch=' + encodeURIComponent(S.ch) : 'name=' + encodeURIComponent(S.name))); } catch (e) {
      if (S.ch) { try { d = await getJSON('/api/artist?name=' + encodeURIComponent(S.name)); } catch (e2) {} }
    }
    if (my !== S.seq) return;
    if (!d || !d.artist) {                       // cadangan: pakai pencarian biasa
      let items = []; try { items = await fetchSearchResults(S.name + ' lagu', 'music', false, 40); } catch (e) {}
      if (my !== S.seq) return;
      const low = S.name.toLowerCase(), mine = items.filter(t => clean(t.artist).toLowerCase().indexOf(low) >= 0 || low.indexOf(clean(t.artist).toLowerCase()) >= 0);
      const use = mine.length >= 3 ? mine : items;
      if (!use.length) { S.loading = false; S.err = 'Halaman artis belum bisa dimuat. Cek koneksi lalu coba lagi.'; render(); return; }
      d = { artist: { id: '', name: S.name, thumb: use[0].thumb, banner: '', desc: '', subs: 0 }, top: use.slice(0, 10), songs: use, albums: [], fallback: true };
    } else { cache[key] = d; if (d.artist.id) cache[d.artist.id] = d; }
    S.data = d; S.loading = false; S.err = ''; render();
  }
  async function openAlbum(i) {
    const al = (S.data && S.data.albums || [])[i]; if (!al) return;
    S.view = 'album'; S.albumMeta = al; S.album = acache[al.id] || null; sc.scrollTop = 0; render();
    if (S.album) return;
    const my = ++S.seq;
    try { const d = await getJSON('/api/artist?pl=' + encodeURIComponent(al.id)); acache[al.id] = d.items || []; if (my === S.seq) { S.album = acache[al.id]; render(); } }
    catch (e) { if (my === S.seq) { S.album = []; render(); } }
  }

  // ---------- buka / tutup ----------
  function place() {
    let top = 0, bottom = 0;
    const tp = $('ln-top'); if (tp) { const cs = getComputedStyle(tp), r = tp.getBoundingClientRect(); if (cs.display !== 'none' && r.height > 0 && r.top <= 2) top = Math.max(0, r.bottom); }
    let min = innerHeight; ['ln-mini', 'ln-mnav'].forEach(id => { const e = $(id); if (!e) return; const cs = getComputedStyle(e), r = e.getBoundingClientRect(); if (cs.display !== 'none' && cs.visibility !== 'hidden' && r.height > 0 && r.top > innerHeight * .4) min = Math.min(min, r.top); });
    bottom = Math.max(0, innerHeight - min);
    ui.style.top = top + 'px'; ui.style.bottom = bottom + 'px';
  }
  function openArtist(name, ch) {
    name = clean(name); if (!name) return;
    try { if ($('fullscreen-player') && !$('fullscreen-player').classList.contains('translate-y-full')) closeFullscreenPlayer(); } catch (e) {}
    S.open = true; S.view = 'artist'; S.name = name; S.ch = String(ch || ''); S.album = null; S.albumMeta = null; S.more = { top: false, songs: false };
    place(); ui.classList.add('on'); sc.scrollTop = 0; load();
  }
  function close() { if (!S.open) return; S.open = false; S.seq++; ui.classList.remove('on'); }
  window.lnArtistOpen = openArtist;
  window.lnArtistBack = () => { if (!S.open) return false; if (S.view === 'album') { S.view = 'artist'; S.seq++; render(); } else close(); return true; };
  window.addEventListener('resize', () => { if (S.open) place(); });
  setInterval(() => { if (!S.open) return; place(); const id = curId(); Array.prototype.forEach.call(sc.querySelectorAll('.ar-r'), r => { const on = r.dataset.id === id; if (r.classList.contains('on') !== on) r.classList.toggle('on', on); }); }, 1000);

  // ---------- interaksi ----------
  function playList(list, i) {
    if (!list || !list.length) return;
    try { playTrackFromList(list.map(t => Object.assign({}, t)), i, false); } catch (e) { toast('Gagal memutar lagu'); }
  }
  ui.addEventListener('click', e => {
    const t = e.target, L = lists();
    const add = t.closest('[data-add]'); if (add) { e.stopPropagation(); const [l, i] = add.dataset.add.split(':'); const tr = L[l] && L[l][+i]; if (tr) { try { openAddToPlaylistModal(Object.assign({}, tr)); } catch (er) {} } return; }
    const row = t.closest('.ar-r'); if (row) { playList(L[row.dataset.l], +row.dataset.i); return; }
    const al = t.closest('[data-al]'); if (al) { openAlbum(+al.dataset.al); return; }
    const b = t.closest('[data-a]'); if (!b) return; const a = b.dataset.a;
    const cur = S.view === 'album' ? L.album : (L.songs.length ? L.songs.slice().sort((x, y) => (y.views || 0) - (x.views || 0)) : L.top);
    if (a === 'back') window.lnArtistBack();
    else if (a === 'play') playList(cur, 0);
    else if (a === 'shuffle') playList(shuffle(cur), 0);
    else if (a === 'mtop') { S.more.top = !S.more.top; render(); }
    else if (a === 'msongs') { S.more.songs = !S.more.songs; render(); }
    else if (a === 'retry') load();
  });
  // nama artis di mana saja (capture: mengalahkan klik baris lagu)
  document.addEventListener('click', e => {
    const el = e.target && e.target.closest ? e.target : null; if (!el) return;
    const a = el.closest('.ln-ar');
    if (a) { e.preventDefault(); e.stopPropagation(); openArtist(a.dataset.ar, a.dataset.ch); return; }
    const pl = el.closest('#player-artist,#fs-artist');
    if (pl) {
      let t = null; try { t = currentTrack; } catch (er) {}
      if (t && t.type === 'youtube' && !t.isVideo && t.artist) { e.preventDefault(); e.stopPropagation(); openArtist(t.artist, t.ch); }
      return;
    }
    if (S.open && el.closest('#ln-mnav,#ln-top nav,.mnav,.nav-btn')) close();   // pindah tab = tutup halaman artis
  }, true);
})();
