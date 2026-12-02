// Auth bersama untuk store.js & push.js. Tidak ada hash/secret di kode: semuanya dari env Vercel.
//   LN_DB_SECRET  = string acak panjang (>= 32 karakter), WAJIB. Contoh buat: openssl rand -hex 32
//   LN_HASH_NUKI, LN_HASH_NANA = sha256("lnmusic|<user>|<password>")
// Kalau env belum lengkap, semua endpoint yang butuh token menolak (fail closed), bukan memakai nilai bawaan.
const crypto = require('crypto');

const HASH = { nuki: process.env.LN_HASH_NUKI || '', nana: process.env.LN_HASH_NANA || '' };
const SECRET = process.env.LN_DB_SECRET || '';
const configured = () => SECRET.length >= 32 && !!(HASH.nuki || HASH.nana);

const sign = s => crypto.createHmac('sha256', SECRET).update(s).digest('hex');
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const same = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};
const userHash = u => (HASH[u] || '').trim().toLowerCase();

function verify(tok) {
  if (!configured()) return null;
  const [u, exp, sig] = String(tok || '').split('.');
  if (!userHash(u) || !sig || !(+exp > Date.now()) || !same(sig, sign(u + '.' + exp))) return null;
  return u;
}
function checkLogin(user, pass) {
  const u = String(user || '').toLowerCase();
  if (!configured() || !userHash(u)) return null;
  const p = String(pass || '');
  if (!p || p.length > 200) return null;
  return same(sha(`lnmusic|${u}|${p}`), userHash(u)) ? u : null;
}
function issue(u, days) {
  const exp = Date.now() + days * 864e5;
  return `${u}.${exp}.${sign(u + '.' + exp)}`;
}
// IP klien: x-real-ip / x-vercel-forwarded-for diisi Vercel (tidak bisa dipalsukan klien), bukan x-forwarded-for mentah.
const clientIp = q => String(q.headers['x-real-ip'] || q.headers['x-vercel-forwarded-for'] || (q.headers['x-forwarded-for'] || '').split(',').pop() || '?').trim() || '?';

module.exports = { configured, verify, checkLogin, issue, sha, same, clientIp };
