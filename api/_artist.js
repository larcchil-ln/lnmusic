// /api/artist  (dialihkan lewat /api/import?_fn=artist supaya jumlah fungsi Vercel tetap di batas Hobby = 12)
//   /api/artist?ch=UCxxxx          -> profil + lagu populer + semua lagu + album/playlist artis
//   /api/artist?name=Tulus         -> sama, tapi channel dicari lewat nama (100 unit kuota, di-cache 1 hari)
//   /api/artist?pl=PLxxxx          -> isi satu album / playlist (1 unit)
// Hemat kuota: dengan channelId (ikut di hasil pencarian) satu halaman artis cuma ~5 unit, bukan 100.
const YT = 'https://www.googleapis.com/youtube/v3';
const decode = (s) => String(s || '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#x27;/g, "'");
const thumbOf = (t, id) => (t && ((t.high && t.high.url) || (t.medium && t.medium.url) || (t.default && t.default.url))) || (id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : '');
const cleanName = (s) => decode(String(s || '').replace(/ - Topic$/, ''));
const dur = (iso) => { const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(iso || ''); return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0; };

async function yt(path, params, key) {
  const r = await fetch(`${YT}/${path}?${new URLSearchParams({ ...params, key }).toString()}`);
  const d = await r.json();
  if (!r.ok) throw Object.assign(new Error((d.error && d.error.message) || 'YouTube error'), { status: r.status });
  return d;
}
const track = (id, title, artist, thumb, ch) => ({ id, title: decode(title), artist: cleanName(artist), thumb, type: 'youtube', isVideo: false, ch: ch || '' });
const okItem = (i) => i && i.snippet && i.snippet.title && !/^(Private video|Deleted video)$/i.test(i.snippet.title);

module.exports = async (req, res) => {
  if (require('./_cors').cors(req, res)) return;
  if (await require('./_guard').guard(req, res)) return;
  if (await require('./_rl').over(req, 'artist', 30)) return res.status(429).json({ error: 'Terlalu sering' });
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) return res.status(500).json({ error: 'YOUTUBE_API_KEY belum diatur di Vercel' });
  if (req.method !== 'GET') return res.status(405).json({ error: 'Metode tidak didukung' });
  const qs = req.query || {};
  try {
    // ---- isi album / playlist ----
    if (qs.pl) {
      const pl = String(qs.pl).replace(/[^\w-]/g, '').slice(0, 64);
      const d = await yt('playlistItems', { part: 'snippet', maxResults: '50', playlistId: pl }, key);
      const items = (d.items || []).filter(okItem).map(i => {
        const sn = i.snippet, id = sn.resourceId && sn.resourceId.videoId;
        return id ? track(id, sn.title, sn.videoOwnerChannelTitle || sn.channelTitle, thumbOf(sn.thumbnails, id), sn.videoOwnerChannelId || '') : null;
      }).filter(Boolean);
      res.setHeader('Cache-Control', 's-maxage=21600, stale-while-revalidate=86400');
      return res.status(200).json({ items });
    }

    // ---- profil artis ----
    let cid = String(qs.ch || '').replace(/[^\w-]/g, '').slice(0, 40);
    if (!cid) {
      const name = String(qs.name || '').trim().slice(0, 100);
      if (!name) return res.status(400).json({ error: 'Parameter ch atau name kosong' });
      const s = await yt('search', { part: 'snippet', type: 'channel', maxResults: '5', q: name }, key);
      const list = s.items || [], low = name.toLowerCase();
      const pick = list.find(i => cleanName(i.snippet.channelTitle).toLowerCase() === low && / - Topic$/.test(i.snippet.channelTitle)) ||
        list.find(i => cleanName(i.snippet.channelTitle).toLowerCase() === low) || list[0];
      cid = pick && pick.snippet && pick.snippet.channelId || (pick && pick.id && pick.id.channelId) || '';
      if (!cid) { res.setHeader('Cache-Control', 'no-store'); return res.status(404).json({ error: 'Artis tidak ditemukan' }); }
    }
    const ch = await yt('channels', { part: 'snippet,statistics,brandingSettings,contentDetails', id: cid }, key);
    const c = (ch.items || [])[0];
    if (!c) { res.setHeader('Cache-Control', 'no-store'); return res.status(404).json({ error: 'Channel tidak ditemukan' }); }
    const uploads = c.contentDetails && c.contentDetails.relatedPlaylists && c.contentDetails.relatedPlaylists.uploads;
    const [pls, ups] = await Promise.all([
      yt('playlists', { part: 'snippet,contentDetails', channelId: cid, maxResults: '50' }, key).catch(() => ({ items: [] })),
      uploads ? yt('playlistItems', { part: 'snippet', maxResults: '50', playlistId: uploads }, key).catch(() => ({ items: [] })) : Promise.resolve({ items: [] })
    ]);
    const ids = (ups.items || []).filter(okItem).map(i => i.snippet.resourceId && i.snippet.resourceId.videoId).filter(Boolean);
    let songs = [];
    if (ids.length) {
      const v = await yt('videos', { part: 'snippet,statistics,contentDetails', id: ids.join(','), maxResults: '50' }, key).catch(() => ({ items: [] }));
      songs = (v.items || []).map(i => Object.assign(track(i.id, i.snippet.title, i.snippet.channelTitle || c.snippet.title, thumbOf(i.snippet.thumbnails, i.id), cid), {
        views: +((i.statistics && i.statistics.viewCount) || 0), dur: dur(i.contentDetails && i.contentDetails.duration)
      })).filter(t => t.dur === 0 || t.dur >= 45);   // buang cuplikan sangat pendek
    }
    const top = songs.slice().sort((a, b) => b.views - a.views).slice(0, 10);
    const albums = (pls.items || []).filter(p => p.contentDetails && p.contentDetails.itemCount > 0).map(p => ({
      id: p.id, title: decode(p.snippet.title).replace(/^Album - /, ''), thumb: thumbOf(p.snippet.thumbnails), count: p.contentDetails.itemCount, year: String(p.snippet.publishedAt || '').slice(0, 4)
    }));
    const sn = c.snippet || {}, bs = c.brandingSettings || {}, st = c.statistics || {};
    res.setHeader('Cache-Control', 's-maxage=21600, stale-while-revalidate=86400');
    return res.status(200).json({
      artist: { id: cid, name: cleanName(sn.title), thumb: thumbOf(sn.thumbnails), banner: (bs.image && bs.image.bannerExternalUrl) || '', desc: decode(sn.description || '').slice(0, 600), subs: st.hiddenSubscriberCount ? 0 : +(st.subscriberCount || 0) },
      top, songs, albums
    });
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(502).json({ error: e.message || 'Gagal menghubungi YouTube', status: e.status || 0 });
  }
};
