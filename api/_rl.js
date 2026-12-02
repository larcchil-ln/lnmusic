// Rate limit sederhana (jendela tetap) berbasis Upstash. Awalan _ = bukan fungsi Vercel (batas Hobby 12 fungsi tetap aman).
// Kalau Redis error, request dibiarkan lewat (web tidak boleh mati hanya karena limiter).
const { r, ip } = require('./_r');
async function over(q, name, max, sec = 60) {
  try {
    const k = 'lnrl:' + name + ':' + ip(q), n = await r('INCR', k);
    if (n === 1) await r('EXPIRE', k, sec);
    return n > max;
  } catch (e) { return false; }
}
// Batas harian global (mis. kuota YouTube). max <= 0 = nonaktif.
async function dailyOver(name, max) {
  if (!(max > 0)) return false;
  try {
    const k = 'lnrl:day:' + name + ':' + new Date().toISOString().slice(0, 10), n = await r('INCR', k);
    if (n === 1) await r('EXPIRE', k, 172800);
    return n > max;
  } catch (e) { return false; }
}
module.exports = { over, dailyOver };
