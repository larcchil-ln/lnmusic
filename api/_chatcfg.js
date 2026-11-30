// Konfigurasi chat (bukan fungsi sendiri: awalan _ ; dipanggil lewat api/import.js supaya jumlah fungsi Vercel Hobby tetap 12).
// Memberi frontend chat alamat & anon key Supabase dari env var Vercel (SUPABASE_URL, SUPABASE_ANON_KEY).
// Anon key memang publik; keamanan data dijaga oleh RLS di database, bukan oleh kerahasiaan key ini.
module.exports = (q, s) => {
  if (require('./_cors').cors(q, s)) return;
  s.setHeader('Cache-Control', 'no-store');
  s.json({ url: process.env.SUPABASE_URL || '', key: process.env.SUPABASE_ANON_KEY || '' });
};
