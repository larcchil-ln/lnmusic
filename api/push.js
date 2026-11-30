// Push notifikasi (FCM HTTP v1) untuk Nuki & Nana: panggilan + chat ke aplikasi Android.
// POST { token, action, ... }  token = token login database (sama dengan /api/store).
//   action 'register'   { fcm }          simpan token HP milik akun ini
//   action 'unregister' { fcm }          hapus token HP ini
//   action 'call'                        telepon pasangan (berdering di HP-nya)
//   action 'cancel'                      batalkan panggilan yang sedang berdering
//   action 'chat'       { text }         notifikasi pesan baru ke pasangan
//   action 'answer'                      penerima menjawab panggilan (penelepon melihat status "terjawab")
//   action 'status'                      penelepon: { state: 'answered' | '' }
// Env Vercel: FIREBASE_SERVICE_ACCOUNT = isi file JSON service account dari Firebase.
// Tidak butuh paket npm tambahan: JWT dibuat dengan crypto bawaan Node.
const crypto = require('crypto');
const { r, rp } = require('./_r');
const { guard } = require('./_guard');

const HASH = {
  nuki: process.env.LN_HASH_NUKI || '969a8ff0c04cacdbf3b1571fda2369c022cd11b8f20cd75feda6895df99e6043',
  nana: process.env.LN_HASH_NANA || 'c4314da79256da8fe80faa6e33c7ffb7bb26869ffe46e93e85c4040bf7bd0c77'
};
const SECRET = process.env.LN_DB_SECRET || (HASH.nuki + HASH.nana);
const NAME = { nuki: 'Nuki', nana: 'Nana' };
const PARTNER = { nuki: 'nana', nana: 'nuki' };
const sign = s => crypto.createHmac('sha256', SECRET).update(s).digest('hex');
const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
function verify(tok) { // format sama persis dengan api/store.js
  const [u, exp, sig] = String(tok || '').split('.');
  if (!HASH[u] || !sig || Date.now() > +exp || !same(sig, sign(u + '.' + exp))) return null;
  return u;
}

let SA = null;
function serviceAccount() {
  if (SA) return SA;
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) return null;
  let o = null;
  try { o = JSON.parse(raw); } catch (e) {
    try { o = JSON.parse(Buffer.from(raw, 'base64').toString('utf8')); } catch (e2) { o = null; }
  }
  if (!o || !o.private_key || !o.client_email || !o.project_id) return null;
  o.private_key = String(o.private_key).replace(/\\n/g, '\n');
  SA = o;
  return SA;
}

let AT = { t: '', exp: 0 };
async function accessToken() {
  if (AT.t && Date.now() < AT.exp - 60000) return AT.t;
  const s = serviceAccount();
  if (!s) throw new Error('no-sa');
  const now = Math.floor(Date.now() / 1000);
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const unsigned = b64({ alg: 'RS256', typ: 'JWT' }) + '.' + b64({
    iss: s.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600
  });
  const sig = crypto.createSign('RSA-SHA256').update(unsigned).sign(s.private_key, 'base64url');
  const x = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=' + encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer') + '&assertion=' + unsigned + '.' + sig
  });
  const j = await x.json();
  if (!j.access_token) throw new Error('oauth: ' + String(j.error_description || j.error || 'gagal').slice(0, 100));
  AT = { t: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 };
  return AT.t;
}

// Kirim satu pesan data-only berprioritas tinggi. Hasil: 'ok' | 'dead' (token sudah tidak berlaku) | 'err'
async function sendOne(fcm, data, ttl) {
  const s = serviceAccount();
  const at = await accessToken();
  const x = await fetch('https://fcm.googleapis.com/v1/projects/' + s.project_id + '/messages:send', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: { token: fcm, data, android: { priority: 'HIGH', ttl: ttl + 's' } } })
  });
  if (x.ok) return 'ok';
  let j = {}; try { j = await x.json(); } catch (e) {}
  const st = (j.error && j.error.status) || '';
  const det = JSON.stringify((j.error && j.error.details) || '');
  if (st === 'NOT_FOUND' || st === 'UNREGISTERED' || det.indexOf('UNREGISTERED') >= 0) return 'dead';
  const msg = String((j.error && j.error.message) || '').slice(0, 100);
  console.error('FCM gagal', x.status, st, msg);
  return 'err:' + x.status + ' ' + st + ' ' + msg;
}

async function pushTo(user, data, ttl) {
  const key = 'ln:fcm:' + user;
  const list = (await r('SMEMBERS', key)) || [];
  let sent = 0, why = '';
  for (const t of list) {
    const res = await sendOne(t, data, ttl);
    if (res === 'ok') sent++;
    else if (res === 'dead') { await r('SREM', key, t); why = why || 'token HP sudah tidak berlaku, buka app di HP itu lagi'; }
    else why = why || 'FCM ' + String(res).replace(/^err:/, '');
  }
  return { sent, devices: list.length, why };
}

async function limited(k, max, sec) {
  const n = await r('INCR', k);
  if (n === 1) await r('EXPIRE', k, sec);
  return n > max;
}

module.exports = async (q, s) => {
  if (require('./_cors').cors(q, s)) return;
  s.setHeader('Cache-Control', 'no-store');
  if (q.method !== 'POST') return s.status(405).end();
  if (await guard(q, s)) return;
  let b = q.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
  b = b || {};
  const bad = (c, m) => s.status(c).json({ error: m });
  const me = verify(b.token);
  if (!me) return bad(401, 'token tidak valid');
  const other = PARTNER[me];
  try {
    if (b.action === 'register' || b.action === 'unregister') {
      const fcm = String(b.fcm || '');
      if (fcm.length < 20 || fcm.length > 400 || /\s/.test(fcm)) return bad(400, 'token fcm tidak valid');
      if (b.action === 'unregister') { await r('SREM', 'ln:fcm:' + me, fcm); return s.json({ ok: true }); }
      // satu HP = satu akun: kalau sebelumnya dipakai akun lain, lepas dari sana
      await rp([['SREM', 'ln:fcm:' + other, fcm], ['SADD', 'ln:fcm:' + me, fcm], ['EXPIRE', 'ln:fcm:' + me, 90 * 86400]]);
      return s.json({ ok: true });
    }
    if (b.action === 'status') {   // penelepon menanyakan: sudah dijawab belum?
      if (await limited('ln:rl:pst:' + me, 600, 600)) return s.json({ ok: true, state: '' });
      const st = await r('GET', 'ln:callst:' + me);
      return s.json({ ok: true, state: st || '' });
    }
    if (b.action === 'answer') {   // penerima menjawab: tandai untuk penelepon (+ kabari lewat push kalau app-nya di latar)
      if (await limited('ln:rl:pans:' + me, 30, 600)) return bad(429, 'Terlalu sering');
      await r('SET', 'ln:callst:' + other, 'answered', 'EX', 120);
      let res = { sent: 0, devices: 0 };
      if (serviceAccount()) { try { res = await pushTo(other, { type: 'answered', who: me, name: NAME[me], ts: String(Date.now()) }, 30); } catch (e) {} }
      return s.json({ ok: true, ...res });
    }
    if (!serviceAccount()) return bad(501, 'FIREBASE_SERVICE_ACCOUNT belum diisi di Vercel');
    if (b.action === 'call') {
      if (await limited('ln:rl:pcall:' + me, 8, 600)) return bad(429, 'Terlalu sering memanggil. Coba lagi sebentar.');
      await r('DEL', 'ln:callst:' + me);
      const res = await pushTo(other, { type: 'call', who: me, name: NAME[me], ts: String(Date.now()) }, 30);
      return s.json({ ok: true, ...res });
    }
    if (b.action === 'cancel') {
      if (await limited('ln:rl:pcancel:' + me, 30, 600)) return bad(429, 'Terlalu sering');
      const res = await pushTo(other, { type: 'cancel', who: me, ts: String(Date.now()) }, 30);
      return s.json({ ok: true, ...res });
    }
    if (b.action === 'reply') {   // balas chat dari notifikasi (app tertutup): simpan ke riwayat chat bersama, lalu beri tahu pasangan
      if (await limited('ln:rl:preply:' + me, 60, 600)) return bad(429, 'Terlalu sering membalas');
      const text = String(b.text || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 500);
      if (!text) return bad(400, 'Pesan kosong');
      let nick = NAME[me];   // nama tampil sama seperti di app (profil kalau ada, kalau tidak Nuki/Nana)
      try {
        const pr = JSON.parse(await r('GET', 'ln:profile:' + me));
        const n = pr && typeof pr.name === 'string' ? pr.name.replace(/[\u0000-\u001f<>&"']/g, '').trim().slice(0, 20) : '';
        if (n) nick = n;
      } catch (e) {}
      let list = [];
      try { const v = JSON.parse(await r('GET', 'ln:shared:chat')); if (Array.isArray(v)) list = v; } catch (e) {}
      const ts = Date.now(), id = ts.toString(36) + Math.random().toString(36).slice(2, 7);
      list.push({ id, ts, sender: nick, text, kind: 'text' });
      await r('SET', 'ln:shared:chat', JSON.stringify(list.slice(-300)));
      const res = await pushTo(other, { type: 'chat', who: me, name: NAME[me], body: text.slice(0, 120), ts: String(ts) }, 86400);
      return s.json({ ok: true, saved: true, ...res });
    }
    if (b.action === 'chat') {
      if (await limited('ln:rl:pchat:' + me, 120, 600)) return s.json({ ok: true, sent: 0, devices: 0, limited: true });
      const text = String(b.text || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 120);
      if (!text) return bad(400, 'Pesan kosong');
      const res = await pushTo(other, { type: 'chat', who: me, name: NAME[me], body: text, ts: String(Date.now()) }, 86400);
      return s.json({ ok: true, ...res });
    }
    return bad(400, 'Aksi tidak dikenal');
  } catch (e) {
    return bad(500, 'Server tidak bisa dihubungi' + (e && /^(oauth|no-sa)/.test(String(e.message)) ? ' (' + String(e.message).slice(0, 100) + ')' : ''));
  }
};
