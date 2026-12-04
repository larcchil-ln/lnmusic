/* LNMusic — Tebak Daerah (game solo).
   Gambar tempat terkenal ditutup kotak-kotak, makin sering minta petunjuk makin banyak yang terbuka.
   Pemain menebak kota/daerahnya (4 pilihan). Gambar diambil dari Wikipedia saat game dibuka.
   Izin lokasi diminta di layar awal (boleh dilewati). Kalau diizinkan: jarak tiap jawaban dihitung dari lokasi pemain,
   dan lokasi ikut dikirim ke dashboard admin (window.lnGeo, dibaca ln-guard.js).
   Buka manual: lnOpenTebakDaerah() */
(function () {
  'use strict';
  if (window.__lnTD2) return; window.__lnTD2 = 1;
  const $ = id => document.getElementById(id);

  // wp = judul artikel id.wikipedia.org; loc = jawaban; lat/lon perkiraan lokasi tempatnya
  const P = [
    { wp: 'Monumen_Nasional', n: 'Monas', loc: 'Jakarta, DKI Jakarta', lat: -6.1754, lon: 106.8272 },
    { wp: 'Candi_Borobudur', n: 'Candi Borobudur', loc: 'Magelang, Jawa Tengah', lat: -7.6079, lon: 110.2038 },
    { wp: 'Candi_Prambanan', n: 'Candi Prambanan', loc: 'Sleman, DI Yogyakarta', lat: -7.752, lon: 110.4915 },
    { wp: 'Tugu_Yogyakarta', n: 'Tugu Jogja', loc: 'Yogyakarta, DI Yogyakarta', lat: -7.7829, lon: 110.367 },
    { wp: 'Jam_Gadang', n: 'Jam Gadang', loc: 'Bukittinggi, Sumatera Barat', lat: -0.3052, lon: 100.3693 },
    { wp: 'Gedung_Sate', n: 'Gedung Sate', loc: 'Bandung, Jawa Barat', lat: -6.9025, lon: 107.6188 },
    { wp: 'Jembatan_Ampera', n: 'Jembatan Ampera', loc: 'Palembang, Sumatera Selatan', lat: -2.9921, lon: 104.7646 },
    { wp: 'Masjid_Raya_Baiturrahman', n: 'Masjid Raya Baiturrahman', loc: 'Banda Aceh, Aceh', lat: 5.5539, lon: 95.3174 },
    { wp: 'Tugu_Khatulistiwa', n: 'Tugu Khatulistiwa', loc: 'Pontianak, Kalimantan Barat', lat: 0.0007, lon: 109.3231 },
    { wp: 'Benteng_Rotterdam', n: 'Benteng Rotterdam', loc: 'Makassar, Sulawesi Selatan', lat: -5.134, lon: 119.4054 },
    { wp: 'Tugu_Pahlawan', n: 'Tugu Pahlawan', loc: 'Surabaya, Jawa Timur', lat: -7.2459, lon: 112.7379 },
    { wp: 'Masjid_Agung_Jawa_Tengah', n: 'Masjid Agung Jawa Tengah', loc: 'Semarang, Jawa Tengah', lat: -6.985, lon: 110.4458 },
    { wp: 'Lawang_Sewu', n: 'Lawang Sewu', loc: 'Semarang, Jawa Tengah', lat: -6.984, lon: 110.4108 },
    { wp: 'Istana_Maimun', n: 'Istana Maimun', loc: 'Medan, Sumatera Utara', lat: 3.5753, lon: 98.6838 },
    { wp: 'Pura_Ulun_Danu_Bratan', n: 'Pura Ulun Danu Bratan', loc: 'Tabanan, Bali', lat: -8.2753, lon: 115.1667 },
    { wp: 'Tanah_Lot', n: 'Tanah Lot', loc: 'Tabanan, Bali', lat: -8.6212, lon: 115.0868 },
    { wp: 'Menara_Kudus', n: 'Menara Kudus', loc: 'Kudus, Jawa Tengah', lat: -6.8048, lon: 110.8321 },
    { wp: 'Masjid_Agung_Demak', n: 'Masjid Agung Demak', loc: 'Demak, Jawa Tengah', lat: -6.8943, lon: 110.6388 },
    { wp: 'Jembatan_Mahakam', n: 'Jembatan Mahakam', loc: 'Samarinda, Kalimantan Timur', lat: -0.5112, lon: 117.1275 },
    { wp: 'Masjid_Raya_Sumatera_Barat', n: 'Masjid Raya Sumatera Barat', loc: 'Padang, Sumatera Barat', lat: -0.9372, lon: 100.3612 },
    { wp: 'Pura_Besakih', n: 'Pura Besakih', loc: 'Karangasem, Bali', lat: -8.3742, lon: 115.4508 },
    { wp: 'Monumen_Simpang_Lima_Gumul', n: 'Simpang Lima Gumul', loc: 'Kediri, Jawa Timur', lat: -7.8, lon: 112.0 },
    { wp: 'Masjid_Sultan_Suriansyah', n: 'Masjid Sultan Suriansyah', loc: 'Banjarmasin, Kalimantan Selatan', lat: -3.2965, lon: 114.5923 }
  ];
  const ROUND = 8, TILES_W = 4, TILES_H = 3, SHOW = [2, 5, 8, 12], PTS = [100, 70, 40, 20];
  let S = null, geo = null, root = null, cache = {};

  // ---------- lokasi ----------
  try { const g = JSON.parse(localStorage.getItem('ln_geo') || 'null'); if (g && g.lat != null && Date.now() - g.t < 6 * 3600e3) geo = g; } catch (e) {}
  window.lnGeo = geo;
  function setGeo(p) {
    geo = { lat: +p.coords.latitude.toFixed(5), lon: +p.coords.longitude.toFixed(5), acc: Math.round(p.coords.accuracy || 0), t: Date.now() };
    window.lnGeo = geo;
    try { localStorage.setItem('ln_geo', JSON.stringify(geo)); } catch (e) {}
    try { window.dispatchEvent(new CustomEvent('ln:geo', { detail: geo })); } catch (e) {}
  }
  function askGeo() {
    return new Promise(function (ok) {
      if (!navigator.geolocation) return ok('na');
      navigator.geolocation.getCurrentPosition(function (p) { setGeo(p); ok('ok'); },
        function (e) { ok(e && e.code === 1 ? 'denied' : 'fail'); }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
    });
  }
  // tetap segar selama game terbuka
  function watchGeo() {
    if (!navigator.geolocation || S.watch) return;
    S.watch = navigator.geolocation.watchPosition(setGeo, function () {}, { enableHighAccuracy: false, maximumAge: 30000, timeout: 20000 });
  }
  function km(a, b, c, d) {
    const R = 6371, r = x => x * Math.PI / 180, dl = r(c - a), dn = r(d - b);
    const h = Math.sin(dl / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(dn / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  const fmtKm = d => d < 1 ? 'kurang dari 1 km' : d < 10 ? d.toFixed(1).replace('.', ',') + ' km' : Math.round(d).toLocaleString('id-ID') + ' km';

  // ---------- gambar dari Wikipedia ----------
  async function imgOf(p) {
    if (cache[p.wp] !== undefined) return cache[p.wp];
    const fetchJson = async (url, ms = 9000) => {
      const ac = new AbortController(), tm = setTimeout(() => ac.abort(), ms);
      try {
        const r = await fetch(url, { signal: ac.signal, mode: 'cors', cache: 'no-store' });
        if (!r.ok) return null;
        return await r.json();
      } catch (e) { return null; }
      finally { clearTimeout(tm); }
    };
    let u = '';
    // Coba ringkasan Wikipedia Indonesia, lalu Wikipedia Inggris.
    for (const host of ['id.wikipedia.org', 'en.wikipedia.org']) {
      const j = await fetchJson('https://' + host + '/api/rest_v1/page/summary/' + encodeURIComponent(p.wp));
      u = (j && j.thumbnail && j.thumbnail.source) || '';
      if (u) break;
    }
    // Jika artikel tidak punya thumbnail, cari foto tempat melalui Wikimedia Commons.
    if (!u) {
      const q = encodeURIComponent(p.n + ' Indonesia');
      const j = await fetchJson('https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=' + q + '&gsrnamespace=6&gsrlimit=8&prop=imageinfo&iiprop=url&iiurlwidth=1000&format=json&origin=*');
      const pages = j && j.query && j.query.pages ? Object.values(j.query.pages) : [];
      const hit = pages.find(x => x.imageinfo && x.imageinfo[0] && (x.imageinfo[0].thumburl || x.imageinfo[0].url));
      if (hit) u = hit.imageinfo[0].thumburl || hit.imageinfo[0].url || '';
    }
    if (u) {
      u = await new Promise(function (ok) {
        const im = new Image(), tm = setTimeout(() => ok(''), 10000);
        im.onload = () => { clearTimeout(tm); ok(u); };
        im.onerror = () => { clearTimeout(tm); ok(''); };
        im.src = u;
      });
    }
    return (cache[p.wp] = u);
  }
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // ---------- tampilan ----------
  const CSS = `
#td2{position:fixed;inset:0;z-index:2147482000;display:none;flex-direction:column;color:#f4f4f6;font-family:"Plus Jakarta Sans",system-ui,-apple-system,sans-serif;
  background:radial-gradient(120% 60% at 50% -10%,#143a63 0%,#0a1424 45%,#06080d 100%);padding:max(14px,env(safe-area-inset-top)) 16px max(16px,env(safe-area-inset-bottom));overflow-y:auto;-webkit-tap-highlight-color:transparent}
#td2.on{display:flex}#td2 *{box-sizing:border-box}
#td2 .top{display:flex;align-items:center;gap:10px;margin-bottom:12px}
#td2 .x{width:40px;height:40px;border-radius:14px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.06);color:#fff;font-size:18px;cursor:pointer}
#td2 .ttl{flex:1;font-weight:800;font-size:17px}
#td2 .sc{font-weight:800;font-size:14px;color:#7cc4ff}
#td2 .box{width:100%;max-width:460px;margin:auto}
#td2 .card{padding:22px 20px;border-radius:26px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.09)}
#td2 h2{margin:0 0 8px;font-size:24px;font-weight:800;letter-spacing:-.02em}
#td2 p{margin:0 0 14px;font-size:14px;line-height:1.55;color:#b4c3d6}
#td2 .note{font-size:12.5px;color:#8fa3bb;margin:2px 0 16px;padding:10px 12px;border-radius:12px;background:rgba(0,0,0,.28);line-height:1.5}
#td2 .b{display:block;width:100%;height:52px;border:0;border-radius:16px;font-family:inherit;font-weight:800;font-size:15px;cursor:pointer;margin-top:10px;transition:transform .15s}
#td2 .b:active{transform:scale(.98)}
#td2 .b.p{color:#06223d;background:linear-gradient(135deg,#7cc4ff,#4fa3ff)}
#td2 .b.g{color:#dbe7f5;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.12)}
#td2 .b[disabled]{opacity:.5}
#td2 .pic{position:relative;width:100%;aspect-ratio:4/3;border-radius:22px;overflow:hidden;background:#0d1626;border:1px solid rgba(255,255,255,.1)}
#td2 .pic img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
#td2 .tl{position:absolute;inset:0;display:grid;grid-template-columns:repeat(${TILES_W},1fr);grid-template-rows:repeat(${TILES_H},1fr)}
#td2 .tl i{background:#0b1322;border:1px solid rgba(124,196,255,.14);transition:opacity .5s}
#td2 .tl i.o{opacity:0}
#td2 .hint{display:flex;justify-content:space-between;align-items:center;margin:10px 2px 0;font-size:13px;color:#9fb2c8}
#td2 .hint button{height:34px;padding:0 14px;border-radius:999px;border:1px solid rgba(124,196,255,.4);background:rgba(124,196,255,.1);color:#bfe1ff;font-weight:700;font-size:12.5px;font-family:inherit;cursor:pointer}
#td2 .hint button[disabled]{opacity:.35}
#td2 .opt{display:block;width:100%;min-height:52px;margin-top:9px;padding:10px 16px;text-align:left;border-radius:16px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.05);color:#fff;font-family:inherit;font-size:15px;font-weight:600;cursor:pointer;transition:background .2s,border-color .2s}
#td2 .opt.ok{background:rgba(34,211,106,.2);border-color:#22d36a}
#td2 .opt.no{background:rgba(251,113,133,.18);border-color:#fb7185}
#td2 .res{margin-top:12px;padding:14px;border-radius:16px;background:rgba(0,0,0,.3);font-size:14px;line-height:1.55;color:#cfdcec}
#td2 .res b{color:#fff}
#td2 .big{font-size:54px;font-weight:800;margin:6px 0;color:#7cc4ff}
#td2 .ld{padding:60px 0;text-align:center;color:#8fa3bb}
`;
  function build() {
    if (root) return;
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    root = document.createElement('div'); root.id = 'td2'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Tebak Daerah');
    document.body.appendChild(root);
  }
  function frame(inner, score) {
    root.innerHTML = '<div class="top"><button class="x" aria-label="Tutup">✕</button><div class="ttl">🗺️ Tebak Daerah</div><div class="sc">' + (score == null ? '' : score + ' poin') + '</div></div><div class="box">' + inner + '</div>';
    root.querySelector('.x').onclick = close;
  }

  function intro() {
    const has = !!geo;
    frame('<div class="card"><h2>Tebak ini di mana?</h2><p>Gambar tempat terkenal ditutup kotak-kotak. Tebak kota atau daerahnya, minta petunjuk kalau perlu. Makin sedikit petunjuk, makin besar poinnya.</p>' +
      '<div class="note">📍 <b>Mode Daerahku (opsional).</b> Jika diizinkan, jarak tempat ditampilkan dan koordinat lokasi perangkat dibagikan ke panel admin untuk ditampilkan pada peta. Boleh dilewati, game tetap bisa dimainkan.</div>' +
      '<button class="b p" id="td2-geo">' + (has ? '📍 Perbarui lokasi & main' : '📍 Izinkan lokasi & main') + '</button>' +
      '<button class="b g" id="td2-nogeo">Main tanpa lokasi</button><div id="td2-m" class="note" style="display:none;margin-top:12px"></div></div>');
    $('td2-geo').onclick = async function () {
      // Selalu ambil posisi terbaru saat pemain menekan tombol izin; jangan melewati permintaan hanya karena ada cache lama.
      this.disabled = true; this.textContent = 'Meminta izin lokasi…';
      const r = await askGeo();
      if (r === 'ok') return start();
      const m = $('td2-m'); m.style.display = 'block';
      m.textContent = r === 'denied' ? 'Izin lokasi ditolak, jadi game jalan tanpa jarak. Kamu bisa mengizinkannya lewat pengaturan situs/aplikasi.' : 'Lokasi belum bisa didapat. Game jalan tanpa jarak.';
      setTimeout(start, 1600);
    };
    $('td2-nogeo').onclick = start;
  }

  async function start() {
    S = { q: shuffle(P).slice(0, ROUND + 6), i: -1, score: 0, got: 0, right: 0, watch: 0, played: 0 };
    if (geo) watchGeo();
    frame('<div class="ld">Menyiapkan gambar…</div>', 0);
    next();
  }
  async function next() {
    S.played = S.played || 0;
    if (S.played >= ROUND) return finish();
    let p = null, u = '';
    while (!u && ++S.i < S.q.length) { p = S.q[S.i]; frame('<div class="ld">Memuat gambar…</div>', S.score); u = await imgOf(p); if (!root.classList.contains('on')) return; }
    if (!u) { if (S.played === 0) return noNet(); return finish(); }
    S.cur = p; S.url = u; S.lvl = 0; S.done = false;
    const pool = shuffle(P.filter(x => x.loc !== p.loc)), seen = {}, opts = [p.loc];
    pool.forEach(x => { if (opts.length < 4 && !seen[x.loc]) { seen[x.loc] = 1; opts.push(x.loc); } });
    S.opts = shuffle(opts);
    S.order = shuffle(Array.from({ length: TILES_W * TILES_H }, (_, k) => k));
    paint();
  }
  function noNet() {
    frame('<div class="card"><h2>Gambar belum bisa dimuat</h2><p>Game butuh internet untuk mengambil gambar tempat. Coba lagi kalau sudah online.</p><button class="b p" id="td2-r">Coba lagi</button><button class="b g" id="td2-c">Tutup</button></div>');
    $('td2-r').onclick = start; $('td2-c').onclick = close;
  }
  function tiles() {
    const open = SHOW[S.lvl] || SHOW[SHOW.length - 1], on = {};
    S.order.slice(0, S.done ? 99 : open).forEach(k => on[k] = 1);
    let h = ''; for (let k = 0; k < TILES_W * TILES_H; k++) h += '<i class="' + (on[k] ? 'o' : '') + '"></i>';
    return h;
  }
  function paint() {
    const left = S.lvl < SHOW.length - 1;
    frame('<div class="pic"><img alt="Tempat yang harus ditebak" src="' + S.url + '"><div class="tl">' + tiles() + '</div></div>' +
      '<div class="hint"><span>Soal ' + (S.played + 1) + '/' + ROUND + ' · bisa dapat ' + PTS[S.lvl] + ' poin</span><button id="td2-h"' + (left ? '' : ' disabled') + '>Buka petunjuk</button></div>' +
      '<div id="td2-o">' + S.opts.map((o, k) => '<button class="opt" data-k="' + k + '">' + o + '</button>').join('') + '</div><div id="td2-res"></div>', S.score);
    $('td2-h').onclick = function () { if (S.lvl < SHOW.length - 1) { S.lvl++; paint(); } };
    root.querySelectorAll('.opt').forEach(b => b.onclick = () => answer(+b.dataset.k));
  }
  function answer(k) {
    if (S.done) return; S.done = true;
    const p = S.cur, pick = S.opts[k], ok = pick === p.loc, gain = ok ? PTS[S.lvl] : 0;
    S.score += gain; if (ok) S.right++; S.played++;
    root.querySelectorAll('.opt').forEach((b, i) => { b.disabled = true; if (S.opts[i] === p.loc) b.classList.add('ok'); else if (i === k) b.classList.add('no'); });
    root.querySelector('.tl').innerHTML = tiles(); root.querySelector('.hint button').disabled = true;
    root.querySelector('.sc').textContent = S.score + ' poin';
    let h = (ok ? '✅ <b>Benar!</b> +' + gain + ' poin.' : '❌ Kurang tepat.') + '<br><b>' + p.n + '</b> ada di ' + p.loc + '.';
    if (geo) h += '<br>📍 Jaraknya sekitar <b>' + fmtKm(km(geo.lat, geo.lon, p.lat, p.lon)) + '</b> dari lokasimu.';
    h += '<button class="b p" id="td2-n">' + (S.played >= ROUND ? 'Lihat hasil' : 'Lanjut') + '</button>';
    $('td2-res').innerHTML = '<div class="res">' + h + '</div>';
    $('td2-n').onclick = next;
    try { navigator.vibrate && navigator.vibrate(ok ? 20 : [40, 40, 40]); } catch (e) {}
  }
  function finish() {
    let best = 0; try { best = +localStorage.getItem('ln_td2_best') || 0; if (S.score > best) { best = S.score; localStorage.setItem('ln_td2_best', best); } } catch (e) {}
    let near = '';
    if (geo) { const n = P.slice().sort((a, b) => km(geo.lat, geo.lon, a.lat, a.lon) - km(geo.lat, geo.lon, b.lat, b.lon))[0]; near = '<div class="note">📍 Tempat di game yang paling dekat denganmu: <b>' + n.n + '</b> (' + n.loc + '), sekitar ' + fmtKm(km(geo.lat, geo.lon, n.lat, n.lon)) + '.</div>'; }
    frame('<div class="card" style="text-align:center"><h2>Selesai!</h2><div class="big">' + S.score + '</div><p>' + S.right + ' dari ' + S.played + ' tebakan benar · Rekor ' + best + '</p>' + near +
      '<button class="b p" id="td2-a">Main lagi</button><button class="b g" id="td2-c">Tutup</button></div>', S.score);
    $('td2-a').onclick = start; $('td2-c').onclick = close;
  }

  function open() { build(); root.classList.add('on'); intro(); }
  function close() {
    if (S && S.watch) { try { navigator.geolocation.clearWatch(S.watch); } catch (e) {} S.watch = 0; }
    if (root) root.classList.remove('on');
  }
  window.lnOpenTebakDaerah = open;

  // ---------- kartu di dalam room (sama seperti game lain) ----------
  const CSS2 = `#td2-card{display:flex;align-items:center;gap:14px;padding:14px 16px;border-radius:20px;background:linear-gradient(110deg,rgba(79,163,255,.22),rgba(34,211,106,.1));border:1px solid rgba(110,180,255,.4)}
  #td2-card .ic{flex:none;width:46px;height:46px;border-radius:14px;display:grid;place-items:center;font-size:24px;background:linear-gradient(120deg,#4fa3ff,#22d36a)}
  #td2-card .tx{flex:1;min-width:0}#td2-card .tx b{display:block;font-size:.95rem;color:#fff}#td2-card .tx small{display:block;margin-top:2px;font-size:.74rem;color:#a1a1ab;line-height:1.4}
  #td2-card button{flex:none;height:38px;padding:0 18px;border-radius:999px;border:0;font-weight:800;font-size:.8rem;color:#06223d;background:linear-gradient(100deg,#7cc4ff,#7df0a9);cursor:pointer}`;
  function ensureCard() {
    if ($('td2-card')) return;
    const ra = $('room-active-area'); if (!ra || !ra.firstElementChild) return;
    if (!document.getElementById('td2-css')) { const s = document.createElement('style'); s.id = 'td2-css'; s.textContent = CSS2; document.head.appendChild(s); }
    const c = document.createElement('div'); c.id = 'td2-card';
    c.innerHTML = '<span class="ic">🗺️</span><span class="tx"><b>Tebak Daerah</b><small>Tebak kota dari gambar yang terbuka pelan-pelan. Main sendiri.</small></span><button type="button">Main</button>';
    const ref = $('bb-card') || $('ld-card') || ra.firstElementChild; ref.insertAdjacentElement('afterend', c);
    c.querySelector('button').addEventListener('click', open);
  }
  if (typeof window.lnPoll === 'function') window.lnPoll(ensureCard, 1500);
  ensureCard();
})();
