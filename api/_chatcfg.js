// Konfigurasi chat (bukan fungsi sendiri: awalan _ ; dipanggil lewat api/import.js supaya jumlah fungsi Vercel Hobby tetap 12).
// Memberi frontend chat alamat & anon key Supabase dari env var Vercel (SUPABASE_URL, SUPABASE_ANON_KEY).
// Anon key memang publik; keamanan data dijaga oleh RLS di database, bukan oleh kerahasiaan key ini.
module.exports = (q, s) => {
  if (require('./_cors').cors(q, s)) return;
  s.setHeader('Cache-Control', 'no-store');
  // Konfigurasi web Firebase (publik, bukan rahasia) + kunci VAPID untuk notifikasi iPhone/web. Kosong = fitur nonaktif.
  let fb = null;
  try {
    const raw = process.env.FIREBASE_WEB_CONFIG || '';
    const o = raw ? JSON.parse(raw.trim().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8')) : null;
    if (o && o.apiKey && o.projectId && o.messagingSenderId && o.appId) {
      fb = { apiKey: o.apiKey, authDomain: o.authDomain || (o.projectId + '.firebaseapp.com'), projectId: o.projectId, messagingSenderId: String(o.messagingSenderId), appId: o.appId };
    }
  } catch (e) { fb = null; }
  s.json({ url: process.env.SUPABASE_URL || '', key: process.env.SUPABASE_ANON_KEY || '', fb, vapid: fb ? (process.env.FIREBASE_VAPID_KEY || '') : '' });
};
