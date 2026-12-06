// Push pesan chat (Supabase) ke HP lewat FCM. Dipanggil oleh trigger database Supabase (pg_net), bukan oleh browser.
// Bukan fungsi Vercel sendiri (awalan _): lewat api/import.js (_fn=chatpush), rewrite /api/chat-push di vercel.json.
// POST { tokens:[fcm...], title, body, cid }  + header  x-chat-secret: <CHAT_PUSH_SECRET>
// Env Vercel: FIREBASE_SERVICE_ACCOUNT (sudah dipakai push.js) dan CHAT_PUSH_SECRET (baru, bebas, panjang & acak).
const crypto = require('crypto');

const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
const clip = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

// Trigger database mengirim '📎 nama-file' / '📷 Foto' untuk lampiran; di notifikasi dibuat rapi seperti aplikasi chat modern.
// Jenis pesan ('mt') ikut dikirim ke aplikasi Android supaya ikon status bar-nya menyesuaikan (foto / stiker / video / ...).
// Kalau trigger database ikut mengirim `kind` + `file_name` (lihat sql/chat-push-sticker.sql), stiker dikenali pasti.
const mmss = n => Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0');
const EM = { photo: '˖°📷 ༘', sticker: '˖°🏷️ ༘', video: '🎬', vnote: '🎥', voice: '🎙️', audio: '🎵', file: '📎' };
const isImg = n => /\.(jpe?g|png|gif|webp|bmp|heic)$/i.test(n);
// -> { mt, text }
function describe(b) {
  const raw = String(b.body == null ? '' : b.body).trim();
  const fn = String(b.file_name || b.file || '').trim();
  const kind = String(b.kind || '').toLowerCase();
  const out = (mt, label) => ({ mt, text: EM[mt] + ' ' + label });
  // 1) petunjuk pasti dari trigger
  if (/^stk-/i.test(fn)) return out('sticker', 'Stiker');
  if (b.sticker === true || b.sticker === 'true') return out('sticker', 'Stiker');
  // 2) teks bawaan trigger / klien
  const t = raw.replace(/^[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F\u200D\s]+/u, '').trim();   // buang emoji di depan
  const em = raw !== t;   // teks biasa yang kebetulan 'foto' / 'video' tidak boleh diubah; hanya yang berawalan emoji dari sistem
  if (em && /^stiker$/i.test(t)) return out('sticker', 'Stiker');
  const att = /^📎\s*(.+)$/.exec(raw);
  const n = att ? att[1].trim() : (fn || '');
  let y;
  if (att || (fn && kind !== 'text')) {
    if (/^stk-/i.test(n)) return out('sticker', 'Stiker');
    if ((y = /^vnote-(\d+)\./i.exec(n))) return out('vnote', 'Catatan video · ' + mmss(+y[1]));
    if ((y = /^vn-(\d+)\.(webm|ogg|m4a|mp4|mp3|wav|aac)$/i.exec(n))) return out('voice', 'Pesan suara · ' + mmss(+y[1]));
    if (/\.(mp4|m4v|mov|3gp|webm|mkv)$/i.test(n)) return out('video', 'Video');
    if (isImg(n)) return out('photo', 'Foto');
    if (/\.(mp3|m4a|wav|ogg|aac|flac)$/i.test(n)) return out('audio', 'Audio');
    return { mt: 'file', text: EM.file + ' ' + n };
  }
  if (em && /^foto$/i.test(t)) return out('photo', 'Foto');
  if (em && /^foto sekali lihat$/i.test(t)) return { mt: 'photo', text: '🔥 Foto sekali lihat' };
  if (em && /^video$/i.test(t)) return out('video', 'Video');
  if (em && (y = /^catatan video(?:\s*·?\s*(\d+:\d{2}))?$/i.exec(t))) return out('vnote', 'Catatan video' + (y[1] ? ' · ' + y[1] : ''));
  if (em && (y = /^pesan suara(?:\s*·?\s*(\d+:\d{2}))?$/i.exec(t))) return out('voice', 'Pesan suara' + (y[1] ? ' · ' + y[1] : ''));
  if (em && /^audio$/i.test(t)) return out('audio', 'Audio');
  return { mt: 'text', text: raw };
}


// Foto / stiker di notifikasi: bucket 'chat' bersifat privat, jadi server membuat tautan bertanda tangan SEMENTARA (10 menit)
// yang langsung diunduh aplikasi saat notifikasi masuk. Butuh env Vercel SUPABASE_SERVICE_ROLE_KEY (+ SUPABASE_URL yang sudah ada).
// Gagal / belum diisi -> notifikasi tetap tampil, hanya tanpa gambar. Foto "sekali lihat" TIDAK PERNAH dipratinjau.
async function signedImage(path) {
  const base = String(process.env.SUPABASE_URL || '').replace(/\/+$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  path = String(path || '');
  if (!base || !key || !path || path.length > 300 || path.includes('..') || !/^[A-Za-z0-9_\-./]+$/.test(path)) return '';
  const ac = new AbortController(); const tm = setTimeout(() => ac.abort(), 4000);
  try {
    const x = await fetch(base + '/storage/v1/object/sign/chat/' + path.split('/').map(encodeURIComponent).join('/'), {
      method: 'POST', signal: ac.signal,
      headers: { Authorization: 'Bearer ' + key, apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ expiresIn: 600 })
    });
    if (!x.ok) return '';
    const j = await x.json();
    const u = String(j.signedURL || j.signedUrl || '');
    if (!u) return '';
    return u.startsWith('http') ? u : base + '/storage/v1' + (u.startsWith('/') ? '' : '/') + u;
  } catch (e) { return ''; } finally { clearTimeout(tm); }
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
  const info = type === 'sbchat' ? describe(b) : { mt: '', text: b.body };
  const body = clip(info.text, 140), title = clip(b.title, 60) || (type === 'sbchat' ? 'Pesan baru' : 'Pasanganmu');
  if (!tokens.length || (type === 'sbchat' && !body)) return s.json({ ok: true, sent: 0 });
  const data = { type, name: title, body, cid: clip(b.cid, 64), ts: String(Date.now()) };
  if (type === 'sbchat' && info.mt) data.mt = info.mt;   // jenis pesan -> ikon notifikasi Android
  // pratinjau gambar (hanya foto & stiker biasa, bukan sekali-lihat)
  if (type === 'sbchat' && (info.mt === 'photo' || info.mt === 'sticker') && b.path && !(b.once === true || b.once === 'true')) {
    const img = await signedImage(b.path);
    if (img) data.img = img;
  }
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
