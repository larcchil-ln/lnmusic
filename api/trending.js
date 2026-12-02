// /api/trending?region=ID  -> lagu trending per negara.
// Sumber 1: tangga lagu Apple Music (feed RSS resmi, tanpa kunci, diperbarui terus per negara).
// Sumber 2: tangga lagu YT Music (FEmusic_charts).
// Sumber 3 (cadangan): YouTube Data API, chart=mostPopular kategori Musik.
// Lagu dari Apple belum punya ID YouTube: ditandai lazy:true, dan dicarikan YouTube-nya saat diputar (lihat ln-trending.js).
// v3: dua alamat host Apple + batas waktu tiap permintaan, video bukan-lagu disaring, ditambah feed iTunes klasik sebagai
//     cadangan KEDUA sebelum YouTube (YouTube 'mostPopular' berisi video viral/live, bukan tangga lagu sungguhan).

const walk = (o, out) => {
  if (!o || typeof o !== 'object') return;
  if (o.musicResponsiveListItemRenderer) out.push(o.musicResponsiveListItemRenderer);
  for (const k in o) walk(o[k], out);
};

// fetch dengan batas waktu supaya satu sumber yang macet tidak menahan sumber cadangan
async function get(url, opt, ms) {
  const ac = new AbortController(), tm = setTimeout(() => ac.abort(), ms || 7000);
  try { return await fetch(url, Object.assign({}, opt || {}, { signal: ac.signal })); } finally { clearTimeout(tm); }
}

// judul yang jelas bukan lagu (kompilasi, reaksi, siaran langsung, dsb)
const JUNK = /\b(reaction|reacts?|compilation|full album|podcast|episode|karaoke|tutorial|lesson|live ?stream|livestream|24\/7|non ?stop|1 hour|one hour|trailer|news|gameplay)\b/i;
const clean = items => items.filter(t => t && t.title && !JUNK.test(t.title));

const APPLE_HOSTS = ['rss.marketingtools.apple.com', 'rss.applemarketingtools.com'];

async function fromApple(region) {
  const cc = region.toLowerCase();
  let d = null, err = null;
  for (const host of APPLE_HOSTS) {
    try {
      const r = await get(`https://${host}/api/v2/${cc}/music/most-played/50/songs.json`, { headers: { accept: 'application/json' } });
      if (!r.ok) { err = new Error('apple ' + r.status); continue; }
      d = await r.json();
      if (d && d.feed && d.feed.results && d.feed.results.length) break;
      d = null;
    } catch (e) { err = e; }
  }
  if (!d) throw err || new Error('apple kosong');
  const seen = new Set(), items = [];
  for (const s of (d.feed && d.feed.results) || []) {
    if (!s || !s.id || !s.name || seen.has(s.id)) continue;
    seen.add(s.id);
    items.push({
      id: 'am:' + s.id, appleId: String(s.id), lazy: true,
      title: s.name, artist: s.artistName || 'Apple Music',
      thumb: String(s.artworkUrl100 || '').replace(/\/\d+x\d+(bb)?\.(jpg|png)$/i, '/400x400bb.$2'),
      type: 'youtube', isVideo: false
    });
  }
  if (!items.length) throw new Error('apple kosong');
  return items;
}

function parseYTM(json) {
  const rs = []; walk(json, rs);
  const seen = new Set(), items = [];
  for (const r of rs) {
    const id = r.playlistItemData?.videoId ||
      r.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId;
    if (!id || seen.has(id)) continue;
    const cols = r.flexColumns || [];
    const txt = i => (cols[i]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || []).map(x => x.text).join('');
    const title = txt(0); if (!title) continue;
    const th = r.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
    seen.add(id);
    items.push({ id, title, artist: txt(1) || 'YouTube Music', thumb: th.length ? th[th.length - 1].url : `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, type: 'youtube', isVideo: false });
    if (items.length >= 50) break;
  }
  return items;
}

async function fromYTMusic(region) {
  const r = await get('https://music.youtube.com/youtubei/v1/browse?prettyPrint=false', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'https://music.youtube.com', 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36' },
    body: JSON.stringify({
      context: { client: { clientName: 'WEB_REMIX', clientVersion: '1.20250101.01.00', hl: 'id', gl: region } },
      browseId: 'FEmusic_charts', formData: { selectedValues: [region] }
    })
  });
  if (!r.ok) throw new Error('ytmusic ' + r.status);
  const items = clean(parseYTM(await r.json()));
  if (!items.length) throw new Error('ytmusic kosong');
  return items;
}

const fmt = n => { n = +n || 0; return (n >= 1e6 ? (n / 1e6).toFixed(1).replace('.', ',').replace(/,0$/, '') + ' jt' : n >= 1e3 ? Math.round(n / 1e3) + ' rb' : String(n)) + ' x ditonton'; };

// durasi ISO-8601 (PT3M45S) -> detik
const secs = d => { const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(d || ''); return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0; };

async function fromDataApi(region) {
  const key = process.env.YOUTUBE_API_KEY; if (!key) throw new Error('tanpa YOUTUBE_API_KEY');
  const u = `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics,contentDetails&chart=mostPopular&videoCategoryId=10&regionCode=${region}&maxResults=50&key=${key}`;
  const r = await get(u); if (!r.ok) throw new Error('dataapi ' + r.status);
  const d = await r.json();
  const items = clean((d.items || [])
    .filter(v => { const s = secs(v.contentDetails && v.contentDetails.duration); return s >= 60 && s <= 900; })   // lagu: 1-15 menit (buang Shorts & siaran panjang)
    .map(v => ({
      id: v.id, title: v.snippet.title, artist: String(v.snippet.channelTitle || '').replace(/ - Topic$/, ''),
      thumb: v.snippet.thumbnails?.medium?.url || `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`,
      views: fmt(v.statistics?.viewCount), type: 'youtube', isVideo: false
    })));
  if (!items.length) throw new Error('dataapi kosong');
  return items;
}

// Feed iTunes klasik (sama yang dipakai /api/mixes, terbukti jalan): tangga lagu resmi per negara.
async function fromItunes(region) {
  const cc = region.toLowerCase();
  const r = await get(`https://itunes.apple.com/${cc}/rss/topsongs/limit=50/json`, { headers: { accept: 'application/json' } });
  if (!r.ok) throw new Error('itunes ' + r.status);
  const d = await r.json();
  let en = d && d.feed && d.feed.entry; if (!en) throw new Error('itunes kosong');
  if (!Array.isArray(en)) en = [en];
  const seen = new Set(), items = [];
  for (const e of en) {
    const id = e.id && e.id.attributes && e.id.attributes['im:id'];
    const title = e['im:name'] && e['im:name'].label;
    const artist = e['im:artist'] && e['im:artist'].label;
    const imgs = e['im:image'] || [];
    const thumb = imgs.length ? String(imgs[imgs.length - 1].label || '').replace(/\/\d+x\d+(bb)?\.(jpg|png)$/i, '/400x400bb.$2') : '';
    if (!id || !title || seen.has(id)) continue;
    seen.add(id);
    items.push({ id: 'am:' + id, appleId: String(id), lazy: true, title, artist: artist || 'Apple Music', thumb, type: 'youtube', isVideo: false });
  }
  if (!items.length) throw new Error('itunes kosong');
  return items;
}

const { guard } = require('./_guard');
const { over } = require('./_rl');
module.exports = async function handler(req, res) {
  if (await guard(req, res)) return;
  if (await over(req, 'trend', 30)) return res.status(429).json({ items: [], error: 'Terlalu sering' });
  const q = String((req.query && req.query.region) || 'ID').toUpperCase();
  const region = /^[A-Z]{2}$/.test(q) ? q : 'ID';
  res.setHeader('Cache-Control', 's-maxage=600, stale-while-revalidate=120'); // segar tiap 10 menit
  // Urutan: tangga lagu resmi dulu; YouTube mostPopular paling akhir karena isinya video viral (dangdut live, dsb), bukan tangga lagu.
  for (const [source, fn] of [['apple-music', fromApple], ['itunes-rss', fromItunes], ['ytmusic', fromYTMusic], ['youtube-music-category', fromDataApi]]) {
    try { return res.status(200).json({ source, region, items: await fn(region) }); } catch (e) {}
  }
  res.setHeader('Cache-Control', 'no-store');   // jangan menyimpan kegagalan di cache edge
  res.status(502).json({ items: [] });
};
module.exports._test = { fromApple, fromItunes, fromYTMusic, fromDataApi, clean };
