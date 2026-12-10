// Vercel Serverless Function: /api/search
// Key YouTube disimpan di Environment Variable Vercel: YOUTUBE_API_KEY
//
// Pemakaian:
//   /api/search?q=tulus&mode=music            -> cari lagu (kategori Music)
//   /api/search?q=tulus&mode=music&n=40       -> minta 40 hasil (maks 50)
//   /api/search?q=film&mode=video&short=1     -> cari video (short=1: durasi pendek)
//   /api/search?chart=1&region=ID             -> lagu terpopuler per negara
//
// Kuota gratis YouTube = 10.000 unit/hari. search.list = 100 unit (jadi ~100 pencarian/hari),
// videos.list (chart) = 1 unit. Karena itu hasil di-cache di edge Vercel supaya hemat kuota.

const YT = 'https://www.googleapis.com/youtube/v3';
const { guard } = require('./_guard');
const { over, dailyOver } = require('./_rl');


const decode = (s) => String(s || '')
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#x27;/g, "'");

const toTrack = (id, sn, isVideo) => ({
  id,
  title: decode(sn.title),
  artist: decode(String(sn.channelTitle || 'YouTube').replace(/ - Topic$/, '')),
  thumb: (sn.thumbnails && ((sn.thumbnails.high && sn.thumbnails.high.url) ||
          (sn.thumbnails.medium && sn.thumbnails.medium.url) ||
          (sn.thumbnails.default && sn.thumbnails.default.url))) || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
  type: 'youtube',
  isVideo: !!isVideo,
  ch: sn.channelId || ''
});

// Rekomendasi kata saat mengetik: /api/search?suggest=1&q=sesi%20potret  -> { items: ["sesi potret koplo", ...] }
// Memakai Google Suggest (YouTube), TIDAK memakai kuota YouTube Data API.
async function suggest(req, res) {
  const q = String((req.query && req.query.q) || '').trim().slice(0, 100);
  if (!q) return res.status(200).json({ items: [] });
  try {
    const r = await fetch('https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&hl=id&gl=id&oe=utf-8&q=' + encodeURIComponent(q), { headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (!r.ok) throw new Error('suggest ' + r.status);
    const m = /charset=([^;]+)/i.exec(r.headers.get('content-type') || '');
    let txt; try { txt = new TextDecoder(m ? m[1].trim() : 'utf-8').decode(await r.arrayBuffer()); } catch (e) { txt = await r.text(); }
    const d = JSON.parse(txt);
    const items = (Array.isArray(d && d[1]) ? d[1] : []).map(x => decode(Array.isArray(x) ? x[0] : x)).filter(Boolean).slice(0, 8);
    res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=172800');
    return res.status(200).json({ items });
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({ items: [] });
  }
}

module.exports = async (req, res) => {
  if (req.method === 'GET' && req.query && req.query.suggest) {
    if (await guard(req, res)) return;
    return suggest(req, res);
  }
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) return res.status(500).json({ error: 'YOUTUBE_API_KEY belum diatur di Vercel' });
  if (req.method !== 'GET') return res.status(405).json({ error: 'Metode tidak didukung' });
  if (await guard(req, res)) return;

  const { q = '', mode = 'music', short = '', chart = '', region = 'ID', n = '' } = req.query || {};
  // jumlah hasil: default 12, bisa diminta sampai 50 (batas YouTube). Biaya kuota tetap 100 unit per pencarian.
  const want = Math.min(50, Math.max(12, parseInt(n, 10) || 12));
  const isVideo = mode === 'video';

  try {
    let url, items;

    if (chart) {
      const rc = /^[A-Za-z]{2}$/.test(region) ? region.toUpperCase() : 'ID';
      url = `${YT}/videos?part=snippet&chart=mostPopular&videoCategoryId=10&regionCode=${rc}&maxResults=50&key=${key}`;
      const r = await fetch(url);
      const d = await r.json();
      if (!r.ok) throw Object.assign(new Error((d.error && d.error.message) || 'YouTube error'), { status: r.status });
      items = (d.items || []).map(i => toTrack(i.id, i.snippet, false));
      res.setHeader('Cache-Control', 's-maxage=21600, stale-while-revalidate=43200'); // 6 jam
      return res.status(200).json({ items });
    }

    const query = String(q).trim().slice(0, 120);
    if (!query) return res.status(400).json({ error: 'Parameter q kosong' });
    // Sampai sini berarti cache edge meleset dan akan memakai 100 unit kuota YouTube.
    if (await over(req, 'search', 20)) { res.setHeader('Cache-Control', 'no-store'); return res.status(429).json({ error: 'Terlalu sering mencari, coba lagi sebentar' }); }
    // Opsional: set env YT_DAILY_SEARCH_CAP (mis. 90) agar kuota harian tidak habis; klien otomatis pindah ke Piped/Invidious.
    if (await dailyOver('ytsearch', parseInt(process.env.YT_DAILY_SEARCH_CAP, 10) || 0)) { res.setHeader('Cache-Control', 'no-store'); return res.status(502).json({ error: 'Kuota pencarian hari ini habis', status: 429 }); }

    const p = new URLSearchParams({
      part: 'snippet', type: 'video', maxResults: String(want), q: query, key,
      safeSearch: 'none'
    });
    if (!isVideo) p.set('videoCategoryId', '10');
    if (short) p.set('videoDuration', 'short');

    const r = await fetch(`${YT}/search?${p.toString()}`);
    const d = await r.json();
    if (!r.ok) throw Object.assign(new Error((d.error && d.error.message) || 'YouTube error'), { status: r.status });

    items = (d.items || [])
      .filter(i => i.id && i.id.videoId)
      .map(i => toTrack(i.id.videoId, i.snippet, isVideo));

    // cache 1 jam di edge; pencarian yang sama tidak memakai kuota lagi
    res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=7200');
    return res.status(200).json({ items });
  } catch (e) {
    // jangan di-cache; client otomatis pindah ke Piped/Invidious
    res.setHeader('Cache-Control', 'no-store');
    return res.status(502).json({ error: e.message || 'Gagal menghubungi YouTube', status: e.status || 0 });
  }
};
