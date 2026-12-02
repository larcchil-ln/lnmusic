// Pratinjau tautan untuk chat (bukan fungsi sendiri: awalan _ ; dipanggil lewat api/import.js supaya fungsi Vercel Hobby tetap 12).
// GET /api/link-preview?u=<url>  ->  { url, site, title, desc, img }   (404 = tidak ada pratinjau)
// YouTube & Spotify memakai oEmbed resmi (host tetap). Situs lain: baca <meta og:*> dari HTML halamannya.
// Keamanan: ini satu-satunya tempat server mengambil URL mentah dari pengguna, jadi dijaga ketat:
//   hanya http/https port 80/443, host harus punya nama (bukan IP), DNS-nya tidak boleh menunjuk ke alamat privat/internal,
//   redirect diikuti manual (maks 3) dan tiap lompatan dicek ulang, isi dibaca maks 300 KB, timeout 5 detik, harus HTML.
const dns = require('dns').promises;
const net = require('net');
const { cors } = require('./_cors');
const { guard } = require('./_guard');
const { over } = require('./_rl');

const UA = 'Mozilla/5.0 (compatible; LNMusicBot/1.0; +https://lnmusic.web.id) facebookexternalhit/1.1';
const MAX_BYTES = 300 * 1024;

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (s) => String(s || '')
  .replace(/&#x([0-9a-f]+);/gi, (m, h) => { try { return String.fromCodePoint(parseInt(h, 16)); } catch (e) { return ''; } })
  .replace(/&#(\d+);/g, (m, d) => { try { return String.fromCodePoint(+d); } catch (e) { return ''; } })
  .replace(/&([a-z]+);/gi, (m, n) => (ENT[n.toLowerCase()] !== undefined ? ENT[n.toLowerCase()] : m));
const clip = (s, n) => decode(s).replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

function privateIp(ip) {
  if (net.isIPv6(ip)) {
    const x = ip.toLowerCase();
    if (x === '::1' || x === '::') return true;
    if (x.startsWith('::ffff:')) return privateIp(x.slice(7));
    return /^(fc|fd|fe[89ab])/.test(x);
  }
  const p = ip.split('.').map(Number);
  if (p.length !== 4 || p.some((n) => !(n >= 0 && n <= 255))) return true;
  const [a, b] = p;
  return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
}

// Lempar error kalau URL tidak aman; kembalikan objek URL kalau aman.
async function safeUrl(raw) {
  let u;
  try { u = new URL(raw); } catch (e) { throw new Error('url'); }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('proto');
  if (u.username || u.password) throw new Error('auth');
  if (u.port && u.port !== '80' && u.port !== '443') throw new Error('port');
  const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!h || net.isIP(h) || h === 'localhost' || !h.includes('.') || /\.(local|internal|localhost|lan|home|intranet)$/.test(h)) throw new Error('host');
  const addrs = await dns.lookup(h, { all: true });
  if (!addrs.length || addrs.some((a) => privateIp(a.address))) throw new Error('private');
  return u;
}

async function fetchTimed(url, accept) {
  const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), 5000);
  try {
    return await fetch(url, { signal: ctrl.signal, redirect: 'manual', headers: { 'user-agent': UA, accept: accept || 'text/html,application/xhtml+xml', 'accept-language': 'id,en;q=0.8' } });
  } finally { clearTimeout(t); }
}

async function readHtml(res) {
  const reader = res.body && res.body.getReader ? res.body.getReader() : null;
  if (!reader) return (await res.text()).slice(0, MAX_BYTES);
  const chunks = []; let n = 0;
  while (n < MAX_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(Buffer.from(value)); n += value.length;
    if (/<\/head>/i.test(Buffer.concat(chunks.slice(-2)).toString('latin1'))) break;
  }
  try { reader.cancel(); } catch (e) {}
  const buf = Buffer.concat(chunks).slice(0, MAX_BYTES);
  const ct = /charset=([\w-]+)/i.exec(res.headers.get('content-type') || '');
  let cs = ct ? ct[1].toLowerCase() : '';
  if (!cs) { const m = /<meta[^>]+charset=["']?([\w-]+)/i.exec(buf.toString('latin1').slice(0, 4096)); cs = m ? m[1].toLowerCase() : 'utf-8'; }
  try { return new TextDecoder(cs).decode(buf); } catch (e) { return buf.toString('utf8'); }
}

function metas(html) {
  const head = html.slice(0, (html.search(/<\/head>/i) + 1 || html.length));
  const out = {};
  const re = /<meta\s+([^>]+?)\/?>/gi; let m;
  while ((m = re.exec(head))) {
    const at = {}, ar = /([a-z:_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi; let a;
    while ((a = ar.exec(m[1]))) at[a[1].toLowerCase()] = a[2] !== undefined ? a[2] : (a[3] !== undefined ? a[3] : a[4]);
    const k = (at.property || at.name || '').toLowerCase();
    if (k && at.content !== undefined && out[k] === undefined) out[k] = at.content;
  }
  const t = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(head);
  if (t) out._title = t[1];
  return out;
}

function absImg(src, base) {
  if (!src) return '';
  try {
    const u = new URL(decode(src), base);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    u.protocol = 'https:';
    return u.href.slice(0, 600);
  } catch (e) { return ''; }
}

async function oembed(endpoint, url, site) {
  const res = await fetchTimed(endpoint + encodeURIComponent(url) + '&format=json', 'application/json');
  if (!res.ok) return null;
  const j = await res.json();
  if (!j || !j.title) return null;
  return { url, site, title: clip(j.title, 140), desc: clip(j.author_name || '', 160), img: absImg(j.thumbnail_url, url) };
}

async function preview(raw) {
  let u = await safeUrl(raw);
  const h = u.hostname.toLowerCase().replace(/^www\./, '');
  try {
    if (/^(youtube\.com|m\.youtube\.com|music\.youtube\.com|youtu\.be)$/.test(h)) {
      const o = await oembed('https://www.youtube.com/oembed?url=', u.href, 'YouTube');
      if (o) return o;
    } else if (h === 'open.spotify.com') {
      const o = await oembed('https://open.spotify.com/oembed?url=', u.href, 'Spotify');
      if (o) return o;
    }
  } catch (e) { /* lanjut ke cara umum */ }
  let res;
  for (let i = 0; i < 4; i++) {
    res = await fetchTimed(u.href);
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      if (i === 3) throw new Error('redirect');
      u = await safeUrl(new URL(res.headers.get('location'), u).href);
      continue;
    }
    break;
  }
  if (!res || !res.ok) throw new Error('status');
  if (!/html|xml/i.test(res.headers.get('content-type') || 'text/html')) throw new Error('type');
  const html = await readHtml(res);
  const m = metas(html);
  const title = clip(m['og:title'] || m['twitter:title'] || m._title, 140);
  if (!title) throw new Error('empty');
  return {
    url: u.href,
    site: clip(m['og:site_name'] || u.hostname.replace(/^www\./, ''), 60),
    title,
    desc: clip(m['og:description'] || m['twitter:description'] || m.description, 200),
    img: absImg(m['og:image'] || m['og:image:url'] || m['twitter:image'] || m['twitter:image:src'], u.href),
  };
}

module.exports = async (q, s) => {
  if (cors(q, s)) return;
  if (q.method !== 'GET') return s.status(405).json({ error: 'Metode tidak didukung' });
  if (await guard(q, s)) return;
  if (await over(q, 'lp', 40, 60)) { s.setHeader('Cache-Control', 'no-store'); return s.status(429).json({ error: 'Terlalu sering' }); }
  const raw = String((q.query && q.query.u) || '').trim().slice(0, 1000);
  if (!raw) return s.status(400).json({ error: 'u wajib' });
  try {
    const p = await preview(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw);
    s.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
    return s.status(200).json(p);
  } catch (e) {
    s.setHeader('Cache-Control', 'public, s-maxage=600');
    return s.status(404).json({ error: 'Tidak ada pratinjau' });
  }
};
