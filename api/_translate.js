// POST /api/translate  {lines:[...maks 60 baris], detect:true|false}  ->  { src:'en', tr:['...','',...] }
//  - Menerjemahkan baris lirik ke Bahasa Indonesia (tl=id). tr[i] sejajar dengan lines[i]; baris tanpa huruf (mis. "♪") dikembalikan kosong.
//  - detect:true -> bahasa lagu dideteksi dulu dari beberapa baris pertama. Kalau ternyata sudah Indonesia: { src:'id', tr:[] } (tidak perlu diterjemahkan).
//  - Memakai endpoint terjemahan publik Google (client=gtx, tanpa API key). Ini BUKAN API resmi: bisa dibatasi atau berubah format.
//    Kalau gagal, klien cukup menampilkan lirik asli. Mau lebih stabil? Ganti fungsi gt() ke Google Cloud Translation / DeepL (pakai key di Environment Variable Vercel).
// File ini dipanggil lewat api/import.js (rewrite /api/translate -> /api/import?_fn=translate) supaya jumlah fungsi Vercel tetap 11 (batas Hobby = 12).
const { r, ip, body } = require('./_r');
const { guard } = require('./_guard');
const { cors } = require('./_cors');

const UA = 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36';
const MAXL = 60, MAXC = 240;
const hasLetter = (x) => /\p{L}/u.test(x);

async function gt(text) {
  const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), 6000);
  try {
    const u = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=id&dt=t&q=' + encodeURIComponent(text);
    const res = await fetch(u, { signal: ctrl.signal, headers: { 'user-agent': UA, 'accept': 'application/json' } });
    if (!res.ok) throw new Error('translate ' + res.status);
    const j = await res.json();
    return { text: (Array.isArray(j[0]) ? j[0] : []).map((x) => (x && x[0]) || '').join('').trim(), src: String(j[2] || '') };
  } finally { clearTimeout(t); }
}

module.exports = async (q, s) => {
  if (cors(q, s)) return;
  s.setHeader('Cache-Control', 'no-store');
  if (q.method !== 'POST') return s.status(405).json({ error: 'Metode tidak didukung' });
  if (await guard(q, s)) return;
  try {
    const rk = 'lntr:' + ip(q), n = await r('INCR', rk); if (n === 1) await r('EXPIRE', rk, 60);
    if (n > 24) return s.status(429).json({ error: 'Terlalu sering, coba lagi sebentar' });
  } catch (e) {}

  const b = body(q);
  const lines = (Array.isArray(b.lines) ? b.lines : []).slice(0, MAXL)
    .map((x) => String(x == null ? '' : x).replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAXC));
  if (!lines.some(hasLetter)) return s.status(400).json({ error: 'lines kosong' });

  try {
    let src = '';
    if (b.detect) {
      const sample = lines.filter(hasLetter).slice(0, 8).join('. ');
      const d = await gt(sample); src = d.src;
      if (src === 'id') return s.status(200).json({ src: 'id', tr: [] });
    }
    const out = new Array(lines.length).fill(''), deadline = Date.now() + 8000;
    let next = 0, failed = 0;
    const worker = async () => {
      while (next < lines.length && Date.now() < deadline) {
        const i = next++;
        if (!hasLetter(lines[i])) continue;
        try { const d = await gt(lines[i]); out[i] = d.text; if (!src) src = d.src; } catch (e) { failed++; }
      }
    };
    await Promise.all(Array.from({ length: 8 }, worker));
    const done = out.filter(Boolean).length;
    if (!done) return s.status(502).json({ error: 'Layanan terjemahan tidak merespons' });
    return s.status(200).json({ src, tr: out, partial: next < lines.length || failed > 0 });
  } catch (e) {
    return s.status(502).json({ error: e.name === 'AbortError' ? 'Layanan terjemahan tidak merespons' : 'Gagal menerjemahkan' });
  }
};
