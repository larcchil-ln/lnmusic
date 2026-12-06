// Kredensial akun Room Kita (Nuki & Nana) yang bisa diubah dari profil.
//   Bawaan : username "nuki"/"nana" + password dari env LN_HASH_NUKI / LN_HASH_NANA
//   Diubah : disimpan di Redis  ->  lncred:<slot>        = {login, salt, hash(scrypt)}
//                                    lncred:alias:<login> = <slot>
// "slot" (nuki / nana) tetap jadi identitas internal (room, peer, chat, token), hanya nama login & password yang berganti.
// Begitu slot punya kredensial baru, password env untuk slot itu TIDAK berlaku lagi.
const crypto = require('crypto');
const { r, same, ip } = require('./_r');

const SLOTS = ['nuki', 'nana'];
const RESERVED = ['nuki', 'nana', 'admin', 'guest', 'tamu'];
const hasRedis = () => !!(process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL);
const scrypt = (p, s) => new Promise((res, rej) => crypto.scrypt(p, s, 32, (e, k) => e ? rej(e) : res(k.toString('hex'))));
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const envHash = slot => String(slot === 'nuki' ? process.env.LN_HASH_NUKI || '' : slot === 'nana' ? process.env.LN_HASH_NANA || '' : '').trim().toLowerCase();
const normName = n => String(n || '').trim().toLowerCase();
const validName = n => /^[a-z0-9_]{3,20}$/.test(n);

function envCheck(slot, pass) {
  const h = envHash(slot);
  return !!h && same(sha(`lnmusic|${slot}|${pass}`), h);
}
async function getRec(slot) {
  if (!hasRedis()) return null;
  const v = await r('GET', 'lncred:' + slot);          // kalau Redis error, biarkan melempar (jangan jatuh ke password lama)
  if (!v) return null;
  try { return JSON.parse(v); } catch (e) { return null; }
}
async function slotForName(name) {
  if (!hasRedis() || !validName(name)) return null;
  const s = await r('GET', 'lncred:alias:' + name);
  return SLOTS.includes(s) ? s : null;
}
// apakah nama ini milik Nuki/Nana (tanpa password) — dipakai form login untuk membedakan dari akun room pribadi
async function isKnown(name) {
  name = normName(name);
  if (await slotForName(name)) return true;
  return SLOTS.includes(name) && !(await getRec(name));
}
// -> 'nuki' | 'nana' | null
async function verifyLogin(name, pass) {
  name = normName(name); pass = String(pass || '');
  if (!pass || pass.length > 200) return null;
  const s = await slotForName(name);
  if (s) {
    const rec = await getRec(s);
    return rec && same(await scrypt(pass, rec.salt), rec.hash) ? s : null;
  }
  if (SLOTS.includes(name) && !(await getRec(name))) return envCheck(name, pass) ? name : null;
  return null;
}
async function checkCurrent(slot, pass) {
  pass = String(pass || '');
  if (!pass || pass.length > 200) return false;
  const rec = await getRec(slot);
  return rec ? same(await scrypt(pass, rec.salt), rec.hash) : envCheck(slot, pass);
}
// Ubah username login dan/atau password untuk slot. Wajib password saat ini.
async function setCred(slot, q, b) {
  if (!SLOTS.includes(slot)) return { code: 400, error: 'akun tidak dikenal' };
  if (!hasRedis()) return { code: 501, error: 'database belum terhubung' };
  const fk = 'lncred:fail:' + ip(q), f = +(await r('GET', fk) || 0);
  if (f >= 8) return { code: 429, error: 'Terlalu banyak percobaan. Coba lagi sekitar 10 menit lagi.' };
  const cur = String(b.curPass || '');
  if (!(await checkCurrent(slot, cur))) {
    const n = await r('INCR', fk); if (n === 1) await r('EXPIRE', fk, 600);
    return { code: 403, error: 'Password saat ini salah' };
  }
  const old = await getRec(slot);
  const login = normName(b.newLogin || (old && old.login) || slot);
  if (!validName(login)) return { code: 400, error: 'Username 3-20 karakter: huruf kecil, angka, atau _' };
  if (RESERVED.includes(login) && login !== slot) return { code: 400, error: 'Username ini tidak tersedia' };
  const np = String(b.newPass || '');
  if (np && (np.length < 6 || np.length > 72)) return { code: 400, error: 'Password baru minimal 6 karakter' };
  if (await r('GET', 'lnacct:' + login)) return { code: 409, error: 'Username sudah dipakai' };   // bentrok dengan akun room pribadi
  const claimed = await r('SET', 'lncred:alias:' + login, slot, 'NX');
  if (!claimed && (await r('GET', 'lncred:alias:' + login)) !== slot) return { code: 409, error: 'Username sudah dipakai' };
  const salt = crypto.randomBytes(16).toString('hex'), pw = np || cur;
  const rec = { login, salt, hash: await scrypt(pw, salt), at: Date.now() };
  await r('SET', 'lncred:' + slot, JSON.stringify(rec));
  const oldLogin = old ? old.login : null;
  if (oldLogin && oldLogin !== login) await r('DEL', 'lncred:alias:' + oldLogin);
  return { code: 200, login };
}
module.exports = { verifyLogin, isKnown, setCred, hasRedis, RESERVED };
