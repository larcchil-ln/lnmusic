// Push pesan chat (Supabase) ke HP lewat FCM. Dipanggil oleh trigger database Supabase (pg_net), bukan oleh browser.
// Bukan fungsi Vercel sendiri (awalan _): lewat api/import.js (_fn=chatpush), rewrite /api/chat-push di vercel.json.
// POST { tokens:[fcm...], title, body, cid }  + header  x-chat-secret: <CHAT_PUSH_SECRET>
// Env Vercel: FIREBASE_SERVICE_ACCOUNT (sudah dipakai push.js) dan CHAT_PUSH_SECRET (baru, bebas, panjang & acak).
const crypto = require('crypto');

const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
const clip = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

// Trigger database mengirim '📎 nama-file' untuk semua lampiran; di notifikasi dibuat rapi seperti aplikasi chat modern.
const mmss = n => Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0');
function nice(b) {
  const x = /^📎\s*(.+)$/.exec(String(b == null ? '' : b).trim());
  if (!x) return b;
  const n = x[1].trim();
  let y;
  if (/^stk-/i.test(n)) return '🏷️ Stiker';
  if ((y = /^vnote-(\d+)\./i.exec(n))) return '🎥 Catatan video · ' + mmss(+y[1]);
  if ((y = /^vn-(\d+)\.(webm|ogg|m4a|mp4|mp3|wav|aac)$/i.exec(n))) return '🎤 Pesan suara · ' + mmss(+y[1]);
  if (/\.(mp4|m4v|mov|3gp|webm|mkv)$/i.test(n)) return '🎬 Video';
  if (/\.(jpe?g|png|gif|webp|bmp|heic)$/i.test(n)) return '📷 Foto';
  if (/\.(mp3|m4a|wav|ogg|aac|flac)$/i.test(n)) return '🎵 Audio';
  return '📄 ' + n;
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

// 'ok' | 'dead' (token sudah tidak berlaku) | 'err'
async function sendOne(fcm, data) {
  const s = serviceAccount(), at = await accessToken();
  const x = await fetch('https://fcm.googleapis.com/v1/projects/' + s.project_id + '/messages:send', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: { token: fcm, data, android: { priority: 'HIGH', ttl: '86400s' },
      // Web/iPhone (PWA): urgensi tinggi; panggilan hanya berlaku 60 detik supaya tidak berdering telat
      webpush: { headers: { Urgency: 'high', TTL: data.type === 'sbcall' ? '60' : '86400' } } } })
  });
  if (x.ok) return 'ok';
  let j = {}; try { j = await x.json(); } catch (e) {}
  const st = (j.error && j.error.status) || '';
  const det = JSON.stringify((j.error && j.error.details) || '');
  if (st === 'NOT_FOUND' || st === 'UNREGISTERED' || det.indexOf('UNREGISTERED') >= 0) return 'dead';
  console.error('FCM chat gagal', x.status, st);
  return 'err';
}

module.exports = async (q, s) => {
  s.setHeader('Cache-Control', 'no-store');
  if (q.method !== 'POST') return s.status(405).end();
  const secret = process.env.CHAT_PUSH_SECRET || '';
  const got = String((q.headers && q.headers['x-chat-secret']) || '');
  if (!secret || !same(got, secret)) return s.status(401).json({ error: 'unauthorized' });
  if (!serviceAccount()) return s.status(501).json({ error: 'FIREBASE_SERVICE_ACCOUNT belum diisi di Vercel' });
  let b = q.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
  b = b || {};
  const tokens = (Array.isArray(b.tokens) ? b.tokens : []).map(String).filter(t => t.length >= 20 && t.length <= 400 && !/\s/.test(t)).slice(0, 20);
  // type: 'sbchat' (pesan, default) | 'sbcall' (dering telepon suara) | 'sbcancel' (panggilan dibatalkan / tak terjawab)
  const type = ['sbchat', 'sbcall', 'sbcancel'].includes(b.type) ? b.type : 'sbchat';
  const body = clip(type === 'sbchat' ? nice(b.body) : b.body, 140), title = clip(b.title, 60) || (type === 'sbchat' ? 'Pesan baru' : 'Pasanganmu');
  if (!tokens.length || (type === 'sbchat' && !body)) return s.json({ ok: true, sent: 0 });
  const data = { type, name: title, body, cid: clip(b.cid, 64), ts: String(Date.now()) };
  if (type === 'sbcall') data.id = clip(b.id, 64);
  let sent = 0; const dead = [];
  try {
    for (const t of tokens) {
      const res = await sendOne(t, data);
      if (res === 'ok') sent++; else if (res === 'dead') dead.push(t);
    }
  } catch (e) {
    return s.status(500).json({ error: 'push gagal' + (e && /^(oauth|no-sa)/.test(String(e.message)) ? ' (' + String(e.message).slice(0, 100) + ')' : '') });
  }
  return s.json({ ok: true, sent, dead });
};
