/* LNMusic — Grid "Semua game" di dalam room Bareng.
   Mengumpulkan card game (Tebak Gambar, Flappy Face, Pernah Nggak?, Ular Tangga, Photobooth Berdua, Air Hockey, Block Buster, Z Fruit, Elang Tempur, LUDOW) ke satu grid kartu bercover,
   bukan lagi baris panjang bertumpuk. Logika tiap game tidak diubah: card aslinya hanya dipindah & ditata ulang.
   Status ajakan ("X mengajak main", "sedang berjalan") otomatis muncul sebagai lencana di cover. */
(function () {
  'use strict';
  if (window.__lnGameGrid) return; window.__lnGameGrid = 1;
  const $ = id => document.getElementById(id);

  // urutan game; tambah game baru cukup tambah satu baris di sini
  const GAMES = [
    { id: 'ld-card', meta: '10 menit · Suara nyala', col: '34,211,106', badge: '' },
    { id: 'fl-card', meta: '5 menit · Suara nyala', col: '255,150,215', badge: '' },
    { id: 'pn-card', meta: '5 menit · Suara nyala', col: '255,143,196', badge: '' },
    { id: 'td-card', meta: '10 menit · Suara nyala', col: '255,138,92', badge: 'BARU' },
    { id: 'ut-card', meta: '10 menit · Suara nyala', col: '143,124,255', badge: 'BARU' },
    { id: 'pb-card', meta: '3 menit · Kamera nyala', col: '255,163,143', badge: 'BARU' },
    { id: 'hk-card', meta: '4 menit · Suara nyala', col: '74,163,255', badge: 'BARU' },
    { id: 'bb-card', meta: 'Solo · Tanpa batas waktu', col: '86,140,255', badge: 'BARU' },
    { id: 'zf-card', meta: 'Solo · 30 level', col: '120,220,90', badge: 'BARU' },
    { id: 'pw-card', meta: 'Solo · 10 map & bos', col: '255,170,60', badge: 'BARU' },
    { id: 'td2-card', meta: 'Solo · Lokasi opsional', col: '79,163,255', badge: 'BARU' },
    { id: 'jy-card', meta: 'Solo · Mic nyala', col: '255,122,190', badge: 'BARU' },
    { id: 'lw-card', meta: '2–4 pemain · Bisa lawan bot', col: '47,123,255', badge: 'BARU' }
  ];

  // ---------- cover (SVG orisinal) ----------
  const T = (x, y, s, ch, rot) => '<text x="' + x + '" y="' + y + '" font-size="' + s + '" text-anchor="middle"' + (rot ? ' transform="rotate(' + rot + ' ' + x + ' ' + y + ')"' : '') + '>' + ch + '</text>';
  // cover Block Buster: papan mini 8x8 dengan blok bevel dan garis pelangi
  const BBCOVER = (() => {
    const P = { C: ['#2bb8e6', '#8be3fb', '#0b6c91'], P: ['#8a5ae0', '#b48cf5', '#482788'], G: ['#f3b83a', '#ffd778', '#a36d08'] };
    const rows = ['........', '........', '........', '..CCCC..', 'PPPCCC..', 'PPPCCC..', 'GGGGGGGG', 'GGGGGGGG'];
    const s = 17, x0 = 92, y0 = 28; let o = '';
    rows.forEach((row, r) => { for (let c = 0; c < 8; c++) {
      const k = row[c], x = x0 + c * s, y = y0 + r * s;
      if (k === '.') o += '<rect x="' + (x + 1) + '" y="' + (y + 1) + '" width="' + (s - 2) + '" height="' + (s - 2) + '" rx="3" fill="#212959"/>';
      else o += '<rect x="' + (x + .6) + '" y="' + (y + .6) + '" width="' + (s - 1.2) + '" height="' + (s - 1.2) + '" fill="' + P[k][2] + '"/><rect x="' + (x + .6) + '" y="' + (y + .6) + '" width="' + (s - 3) + '" height="' + (s - 3) + '" fill="' + P[k][1] + '"/><rect x="' + (x + 2.6) + '" y="' + (y + 2.6) + '" width="' + (s - 5.2) + '" height="' + (s - 5.2) + '" fill="' + P[k][0] + '"/>';
    } });
    o += '<rect x="' + x0 + '" y="' + (y0 + 6 * s) + '" width="' + (8 * s) + '" height="' + (2 * s) + '" fill="url(#gg8r)" opacity=".28"/>';
    o += T(40, 112, 26, '🧱', -12) + T(280, 46, 22, '✨') + T(272, 170, 26, '💥', 10) + T(46, 160, 20, '⭐');
    return o;
  })();
  // cover Z Fruit: papan mini 6x6 berisi buah bulat berwarna + satu kilau
  const ZFCOVER = (() => {
    const C = ['#ef3b4f', '#f78a1d', '#f7d62a', '#8a4fd0', '#33a853', '#3f6fe0'];
    const rows = ['013452', '240135', '532014', '014523', '325140', '451302'];
    const s = 24, x0 = 92, y0 = 30; let o = '';
    for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) {
      const k = +rows[r][c], cx = x0 + c * s + s / 2, cy = y0 + r * s + s / 2;
      o += '<circle cx="' + cx + '" cy="' + cy + '" r="' + (s * .4) + '" fill="' + C[k] + '"/><ellipse cx="' + (cx - 4) + '" cy="' + (cy - 5) + '" rx="4" ry="2.4" fill="#fff" opacity=".5" transform="rotate(-30 ' + (cx - 4) + ' ' + (cy - 5) + ')"/>';
    }
    o += '<rect x="' + (x0 + 2 * s) + '" y="' + (y0 + 2 * s) + '" width="' + (3 * s) + '" height="' + s + '" rx="10" fill="#fff" opacity=".28"/>';
    return o;
  })();
  const ART = {
    'ld-card':
      '<svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="gg1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0d3b22"/><stop offset="1" stop-color="#25c968"/></linearGradient></defs>' +
      '<rect width="320" height="200" fill="url(#gg1)"/>' +
      '<g opacity=".16" fill="#fff"><circle cx="40" cy="30" r="40"/><circle cx="300" cy="180" r="56"/></g>' +
      '<g transform="rotate(-5 90 100)"><rect x="22" y="34" width="132" height="116" rx="12" fill="#fff"/><path d="M52 118 L88 66 L124 118 Z M66 118 V96 H110 V118" fill="none" stroke="#ef476f" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="88" cy="100" r="4" fill="#ef476f"/></g>' +
      '<g transform="rotate(5 230 100)"><rect x="168" y="44" width="132" height="116" rx="12" fill="#fff"/><path d="M200 120 C196 80 236 70 238 100 C240 120 218 116 224 138" fill="none" stroke="#4361ee" stroke-width="5" stroke-linecap="round"/><circle cx="224" cy="150" r="5" fill="#4361ee"/></g>' +
      T(160, 28, 26, '🎨') + T(278, 188, 24, '✏️', 20) + '</svg>',
    'fl-card':
      '<svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="gg2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a0a3a"/><stop offset="1" stop-color="#4b1d84"/></linearGradient></defs>' +
      '<rect width="320" height="200" fill="url(#gg2)"/>' +
      '<g fill="#fff" opacity=".8"><circle cx="30" cy="30" r="1.6"/><circle cx="90" cy="18" r="1.2"/><circle cx="150" cy="40" r="1.6"/><circle cx="270" cy="24" r="1.4"/><circle cx="300" cy="70" r="1.2"/><circle cx="60" cy="70" r="1.2"/></g>' +
      '<g stroke="#ff7ad9" stroke-width="1.4" opacity=".75"><path d="M0 150 H320 M0 168 H320 M0 190 H320"/><path d="M160 130 L20 200 M160 130 L90 200 M160 130 L160 200 M160 130 L230 200 M160 130 L300 200"/></g>' +
      '<g><rect x="196" y="0" width="34" height="72" rx="4" fill="#12c98e" stroke="#7cffd4" stroke-width="2"/><rect x="190" y="62" width="46" height="16" rx="5" fill="#12c98e" stroke="#7cffd4" stroke-width="2"/>' +
      '<rect x="196" y="128" width="34" height="72" rx="4" fill="#12c98e" stroke="#7cffd4" stroke-width="2"/><rect x="190" y="122" width="46" height="16" rx="5" fill="#12c98e" stroke="#7cffd4" stroke-width="2"/></g>' +
      '<g><rect x="262" y="0" width="34" height="48" rx="4" fill="#12c98e" stroke="#7cffd4" stroke-width="2"/><rect x="256" y="40" width="46" height="16" rx="5" fill="#12c98e" stroke="#7cffd4" stroke-width="2"/>' +
      '<rect x="262" y="104" width="34" height="96" rx="4" fill="#12c98e" stroke="#7cffd4" stroke-width="2"/><rect x="256" y="98" width="46" height="16" rx="5" fill="#12c98e" stroke="#7cffd4" stroke-width="2"/></g>' +
      '<path d="M40 108 Q70 96 96 104" stroke="#ff9ad5" stroke-width="3" fill="none" stroke-dasharray="2 7" stroke-linecap="round"/>' +
      T(128, 118, 52, '🐦', -12) + T(60, 42, 20, '💗') + '</svg>',
    'pn-card':
      '<svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="gg3" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4a0f3a"/><stop offset="1" stop-color="#e5539b"/></linearGradient></defs>' +
      '<rect width="320" height="200" fill="url(#gg3)"/>' +
      '<g opacity=".25" fill="#fff"><circle cx="290" cy="30" r="46"/><circle cx="20" cy="190" r="50"/></g>' +
      '<g><rect x="22" y="38" width="170" height="54" rx="22" fill="#fff"/><path d="M52 90 L44 112 L74 92Z" fill="#fff"/>' +
      '<text x="107" y="72" font-size="22" font-weight="800" text-anchor="middle" fill="#c2185b" font-family="system-ui,sans-serif">Pernah 🙋</text></g>' +
      '<g><rect x="120" y="108" width="182" height="54" rx="22" fill="#ffd6ea"/><path d="M270 160 L282 182 L250 162Z" fill="#ffd6ea"/>' +
      '<text x="211" y="142" font-size="21" font-weight="800" text-anchor="middle" fill="#6a1b9a" font-family="system-ui,sans-serif">Tidak Pernah 🙅</text></g>' +
      T(262, 52, 26, '💖', 12) + T(34, 150, 22, '💘', -10) + T(290, 104, 16, '✨') + '</svg>',
    'td-card':
      '<svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="gg5" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2a0f1f"/><stop offset="1" stop-color="#ff7a45"/></linearGradient></defs>' +
      '<rect width="320" height="200" fill="url(#gg5)"/>' +
      '<g opacity=".18" fill="#fff"><circle cx="30" cy="170" r="50"/><circle cx="300" cy="24" r="44"/></g>' +
      '<g transform="translate(160 106)"><circle r="82" fill="#1f1f23"/><circle r="74" fill="#1c1c1f"/><path d="M-74 0 A74 74 0 0 1 74 0 Z" fill="#f4f4f5"/>' +
      '<path d="M-13 -80 h26 l-13 -20z" fill="#fff"/><circle r="15" fill="#1a1a1d" stroke="#2c2c33" stroke-width="3"/></g>' +
      T(160, 72, 24, '💭') + T(160, 160, 24, '🔥') + T(160, 118, 13, '❤️') +
      '<text x="160" y="90" font-size="12" font-weight="800" text-anchor="middle" fill="#111" font-family="system-ui,sans-serif">JUJUR</text>' +
      '<text x="160" y="137" font-size="11" font-weight="800" text-anchor="middle" fill="#fff" font-family="system-ui,sans-serif">TANTANGAN</text>' +
      T(34, 40, 24, '💗', -10) + T(288, 168, 22, '✨') + '</svg>',
    'ut-card':
      '<svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="gg6" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1b1654"/><stop offset="1" stop-color="#7c5cff"/></linearGradient></defs>' +
      '<rect width="320" height="200" fill="url(#gg6)"/><g opacity=".2" fill="#fff"><circle cx="30" cy="170" r="48"/><circle cx="300" cy="20" r="44"/></g>' +
      '<g transform="translate(160 112) rotate(-6) scale(1 .78)"><rect x="-96" y="-84" width="192" height="168" rx="14" fill="#6f62d8"/>' +
      '<g fill="#dedaff"><rect x="-90" y="-78" width="36" height="36" rx="5"/><rect x="-18" y="-78" width="36" height="36" rx="5"/><rect x="54" y="-78" width="36" height="36" rx="5"/><rect x="-54" y="-42" width="36" height="36" rx="5" fill="#a99df4"/><rect x="18" y="-42" width="36" height="36" rx="5" fill="#a99df4"/><rect x="-90" y="-6" width="36" height="36" rx="5"/><rect x="-18" y="-6" width="36" height="36" rx="5"/><rect x="54" y="-6" width="36" height="36" rx="5"/><rect x="-54" y="30" width="36" height="36" rx="5" fill="#a99df4"/><rect x="18" y="30" width="36" height="36" rx="5" fill="#a99df4"/></g>' +
      '<g stroke="#c98a3d" stroke-width="6" stroke-linecap="round"><path d="M-62 66 L-30 -70 M-42 66 L-10 -70"/></g><g stroke="#f6cd86" stroke-width="3"><path d="M-58 40 L-40 38 M-52 10 L-34 8 M-46 -20 L-28 -22 M-40 -48 L-22 -50"/></g>' +
      '<path d="M70 -66 C30 -40 90 -16 50 10 S70 44 36 62" fill="none" stroke="#2f9f2f" stroke-width="15" stroke-linecap="round"/><path d="M70 -66 C30 -40 90 -16 50 10 S70 44 36 62" fill="none" stroke="#8ee85a" stroke-width="9" stroke-dasharray="9 9" stroke-linecap="round"/>' +
      '<circle cx="72" cy="-70" r="11" fill="#2f9f2f"/><circle cx="68" cy="-73" r="3" fill="#fff"/><circle cx="76" cy="-73" r="3" fill="#fff"/></g>' +
      '<g transform="translate(246 142) rotate(12)"><rect x="-22" y="-22" width="44" height="44" rx="11" fill="#fff"/><g fill="#2a2272"><circle cx="-10" cy="-10" r="4"/><circle cx="10" cy="-10" r="4"/><circle cx="0" cy="0" r="4"/><circle cx="-10" cy="10" r="4"/><circle cx="10" cy="10" r="4"/></g></g>' +
      T(48, 38, 24, '🐍', -10) + T(278, 60, 22, '🏆', 10) + '</svg>',
    'hk-card':
      '<svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="gg7" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0a0f33"/><stop offset="1" stop-color="#1b4fb4"/></linearGradient><clipPath id="gg7c"><rect x="98" y="12" width="124" height="176" rx="20"/></clipPath><radialGradient id="gg7p" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ffd0d4"/><stop offset=".55" stop-color="#e03247"/><stop offset="1" stop-color="#7d1223"/></radialGradient><radialGradient id="gg7b" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#d4eeff"/><stop offset=".55" stop-color="#3a8ff0"/><stop offset="1" stop-color="#123b86"/></radialGradient></defs>' +
      '<rect width="320" height="200" fill="url(#gg7)"/><g opacity=".5"><circle cx="20" cy="110" r="70" fill="#2b7bff" opacity=".35"/><circle cx="310" cy="150" r="76" fill="#ff3c5a" opacity=".35"/></g>' +
      '<g transform="rotate(-8 160 100)"><g clip-path="url(#gg7c)"><rect x="98" y="12" width="124" height="90" fill="#1f56b0"/><rect x="98" y="100" width="124" height="90" fill="#a8324c"/></g>' +
      '<rect x="98" y="12" width="124" height="176" rx="20" fill="none" stroke="#c6d2ff" stroke-opacity=".55" stroke-width="3"/>' +
      '<line x1="98" y1="100" x2="222" y2="100" stroke="#fff" stroke-opacity=".6" stroke-width="2"/><circle cx="160" cy="100" r="22" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="2"/>' +
      '<path d="M138 14 H182" stroke="#5db0ff" stroke-width="5" stroke-linecap="round"/><path d="M138 186 H182" stroke="#ff6a82" stroke-width="5" stroke-linecap="round"/>' +
      '<circle cx="176" cy="58" r="15" fill="url(#gg7b)" stroke="#fff" stroke-opacity=".85" stroke-width="2.5"/><circle cx="142" cy="146" r="15" fill="url(#gg7p)" stroke="#fff" stroke-opacity=".85" stroke-width="2.5"/>' +
      '<circle cx="152" cy="98" r="8" fill="#cfdcff" stroke="#fff" stroke-width="2"/><path d="M146 116 L134 138" stroke="#cfdcff" stroke-opacity=".35" stroke-width="5" stroke-linecap="round"/></g>' +
      T(48, 52, 26, '🏒', -12) + T(276, 168, 24, '⚡', 10) + T(282, 46, 18, '✨') + '</svg>',
    'bb-card':
      '<svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="gg8" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2a3a82"/><stop offset="1" stop-color="#4f6fd0"/></linearGradient><linearGradient id="gg8r" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ff5d8f"/><stop offset=".25" stop-color="#ffd45c"/><stop offset=".5" stop-color="#5dff9e"/><stop offset=".75" stop-color="#5dc8ff"/><stop offset="1" stop-color="#b07cff"/></linearGradient></defs>' +
      '<rect width="320" height="200" fill="url(#gg8)"/><g opacity=".14" fill="#fff"><circle cx="34" cy="28" r="44"/><circle cx="296" cy="184" r="56"/></g>' +
      '<rect x="86" y="22" width="148" height="156" rx="12" fill="#161b44" stroke="#3a4690" stroke-width="2"/>' + BBCOVER + '</svg>',
    'zf-card':
      '<svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="gg11" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fd6ff"/><stop offset=".55" stop-color="#b9ec96"/><stop offset="1" stop-color="#4fb43a"/></linearGradient></defs>' +
      '<rect width="320" height="200" fill="url(#gg11)"/><ellipse cx="60" cy="210" rx="130" ry="46" fill="#3a9a34" opacity=".7"/><ellipse cx="280" cy="214" rx="120" ry="50" fill="#2f8a3a" opacity=".7"/>' +
      '<rect x="84" y="22" width="152" height="152" rx="12" fill="#17476a" stroke="#c4932f" stroke-width="3"/>' +
      '<g>' + ZFCOVER + '</g>' +
      T(40, 56, 26, '🍓', -12) + T(282, 52, 24, '🍋', 10) + T(278, 164, 26, '🍊', -8) + T(44, 158, 22, '⭐') + '</svg>',
    'pw-card':
      '<svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice"><rect width="320" height="200" fill="#d99a55"/>' +
      '<g fill="#a9573a"><path d="M0 0 H46 L30 34 L52 70 L26 110 L48 150 L22 200 H0Z"/><path d="M320 0 H272 L292 40 L266 82 L294 122 L270 162 L296 200 H320Z"/></g>' +
      '<g transform="translate(160 54)"><path d="M-12 -14 L-86 0 V16 L-12 20Z" fill="#5f6879"/><path d="M12 -14 L86 0 V16 L12 20Z" fill="#454d5c"/><path d="M0 46 L-24 22 V-22 L0 -40Z" fill="#aeb9cc"/><path d="M0 46 L24 22 V-22 L0 -40Z" fill="#6f7a8f"/><circle r="11" fill="#e23b45"/><circle cx="-58" cy="8" r="9" fill="#e23b45"/><circle cx="58" cy="8" r="9" fill="#e23b45"/></g>' +
      '<g fill="#fff" stroke="#35d6ff" stroke-width="3"><rect x="143" y="104" width="6" height="24" rx="3"/><rect x="171" y="104" width="6" height="24" rx="3"/></g>' +
      '<g transform="translate(160 160)"><path d="M0 -4 L-48 14 V24 L0 16Z" fill="#2f8fe8"/><path d="M0 -4 L48 14 V24 L0 16Z" fill="#1c62b4"/><path d="M0 -30 L-10 -8 L-8 28 H0Z" fill="#52b4ff"/><path d="M0 -30 L10 -8 L8 28 H0Z" fill="#2475cf"/><path d="M0 -16 L-5 -2 H5Z" fill="#10355f"/></g>' +
      T(82, 78, 26, '💥') + T(244, 112, 24, '💥') + T(78, 168, 20, '⭐') + '</svg>',
    'td2-card':
      '<svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="gg9" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#143a63"/><stop offset="1" stop-color="#1f9d67"/></linearGradient></defs>' +
      '<rect width="320" height="200" fill="url(#gg9)"/><g opacity=".14" fill="#fff"><circle cx="40" cy="30" r="44"/><circle cx="296" cy="184" r="56"/></g>' +
      '<g transform="translate(80 28)"><rect width="160" height="120" rx="12" fill="#e9f3ff"/><path d="M0 92 L40 56 L70 80 L108 40 L160 84 V108 a12 12 0 0 1 -12 12 H12 a12 12 0 0 1 -12 -12Z" fill="#7fb6ea"/><circle cx="122" cy="30" r="12" fill="#ffd56b"/>' +
      '<g fill="#0b1322" opacity=".92"><rect x="0" y="0" width="40" height="40"/><rect x="80" y="0" width="40" height="40"/><rect x="40" y="40" width="40" height="40"/><rect x="120" y="40" width="40" height="40"/><rect x="0" y="80" width="40" height="40"/><rect x="80" y="80" width="40" height="40"/></g></g>' +
      T(46, 168, 28, '📍', -10) + T(278, 52, 24, '🗺️', 8) + T(270, 176, 20, '✨') + '</svg>',
    'lw-card':
      '<svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="gg10" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#143a8c"/><stop offset="1" stop-color="#2f7bff"/></linearGradient></defs>' +
      '<rect width="320" height="200" fill="url(#gg10)"/><g opacity=".14" fill="#fff"><circle cx="34" cy="28" r="44"/><circle cx="296" cy="184" r="56"/></g>' +
      '<g transform="rotate(-6 160 100)"><rect x="90" y="20" width="140" height="140" rx="12" fill="#fff"/>' +
      '<rect x="90" y="20" width="56" height="56" rx="10" fill="#2f7bff"/><rect x="174" y="20" width="56" height="56" rx="10" fill="#ffb81c"/><rect x="174" y="104" width="56" height="56" rx="10" fill="#22b24c"/><rect x="90" y="104" width="56" height="56" rx="10" fill="#ef3b3b"/>' +
      '<g fill="#fff"><rect x="100" y="30" width="36" height="36" rx="8"/><rect x="184" y="30" width="36" height="36" rx="8"/><rect x="184" y="114" width="36" height="36" rx="8"/><rect x="100" y="114" width="36" height="36" rx="8"/></g>' +
      '<g opacity=".9"><circle cx="112" cy="42" r="6" fill="#0f3f9e"/><circle cx="124" cy="54" r="6" fill="#0f3f9e"/><circle cx="196" cy="42" r="6" fill="#a56a00"/><circle cx="208" cy="54" r="6" fill="#a56a00"/><circle cx="196" cy="126" r="6" fill="#0b6b2a"/><circle cx="208" cy="138" r="6" fill="#0b6b2a"/><circle cx="112" cy="126" r="6" fill="#9c1212"/><circle cx="124" cy="138" r="6" fill="#9c1212"/></g>' +
      '<polygon points="146,76 174,76 160,90" fill="#ffb81c"/><polygon points="146,104 174,104 160,90" fill="#ef3b3b"/><polygon points="146,76 146,104 160,90" fill="#2f7bff"/><polygon points="174,76 174,104 160,90" fill="#22b24c"/>' +
      '<g fill="#dfe4f2"><rect x="146" y="20" width="28" height="56"/><rect x="146" y="104" width="28" height="56"/></g></g>' +
      '<g transform="translate(262 142) rotate(14)"><rect x="-24" y="-24" width="48" height="48" rx="12" fill="#fff"/><g fill="#1b2a63"><circle cx="-11" cy="-11" r="4.4"/><circle cx="11" cy="-11" r="4.4"/><circle cx="0" cy="0" r="4.4"/><circle cx="-11" cy="11" r="4.4"/><circle cx="11" cy="11" r="4.4"/></g></g>' +
      T(48, 52, 26, '🎲', -12) + T(280, 44, 22, '✨') + T(50, 168, 22, '👑') + '</svg>',
    'pb-card':
      '<svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="gg4" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff9a8b"/><stop offset="1" stop-color="#ffc3df"/></linearGradient></defs>' +
      '<rect width="320" height="200" fill="url(#gg4)"/>' +
      '<g opacity=".35" fill="#fff"><circle cx="20" cy="20" r="36"/><circle cx="305" cy="190" r="50"/></g>' +
      '<g transform="rotate(-4 160 100)">' +
      '<rect x="88" y="14" width="144" height="172" rx="14" fill="#fff"/>' +
      '<rect x="98" y="24" width="60" height="76" rx="9" fill="#ffd6e7"/><rect x="162" y="24" width="60" height="76" rx="9" fill="#ffe3c7"/>' +
      '<rect x="98" y="104" width="60" height="76" rx="9" fill="#ffe3c7"/><rect x="162" y="104" width="60" height="76" rx="9" fill="#ffd6e7"/>' +
      T(128, 74, 36, '🥰') + T(192, 74, 36, '😘') + T(128, 154, 36, '😆') + T(192, 154, 36, '😍') + '</g>' +
      T(62, 56, 30, '🎀', -14) + T(268, 46, 30, '💗', 12) + T(266, 152, 32, '📸', -8) + T(48, 150, 22, '✨') + T(160, 196, 18, '🧸') + '</svg>',
    'jy-card':
      '<svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="gg9" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4b1d84"/><stop offset="1" stop-color="#ff7ac0"/></linearGradient></defs>' +
      '<rect width="320" height="200" fill="url(#gg9)"/><g opacity=".18" fill="#fff"><circle cx="30" cy="30" r="46"/><circle cx="300" cy="180" r="54"/></g>' +
      '<polygon points="112,86 108,30 148,64" fill="#fdfbfb"/><polygon points="208,86 212,30 172,64" fill="#fdfbfb"/><polygon points="117,74 115,44 138,64" fill="#f6b3d2"/><polygon points="203,74 205,44 182,64" fill="#f6b3d2"/>' +
      '<ellipse cx="160" cy="112" rx="64" ry="56" fill="#fdfbfb"/><ellipse cx="136" cy="104" rx="14" ry="17" fill="#fff" stroke="#2b2233" stroke-width="2"/><ellipse cx="184" cy="104" rx="14" ry="17" fill="#fff" stroke="#2b2233" stroke-width="2"/>' +
      '<ellipse cx="136" cy="106" rx="10" ry="12" fill="#2f8fe8"/><ellipse cx="184" cy="106" rx="10" ry="12" fill="#2f8fe8"/><ellipse cx="136" cy="107" rx="5" ry="7" fill="#17142a"/><ellipse cx="184" cy="107" rx="5" ry="7" fill="#17142a"/><circle cx="132" cy="100" r="3" fill="#fff"/><circle cx="180" cy="100" r="3" fill="#fff"/>' +
      '<polygon points="154,124 166,124 160,131" fill="#f08aae"/><ellipse cx="160" cy="144" rx="12" ry="11" fill="#5a1830"/><ellipse cx="160" cy="150" rx="7" ry="5" fill="#ff7f9c"/>' +
      '<ellipse cx="116" cy="128" rx="10" ry="6" fill="#ff8caf" opacity=".5"/><ellipse cx="204" cy="128" rx="10" ry="6" fill="#ff8caf" opacity=".5"/>' +
      '<g><rect x="232" y="36" width="70" height="34" rx="14" fill="#fff"/><path d="M240 68 L236 82 L254 68Z" fill="#fff"/><text x="267" y="59" font-size="16" font-weight="800" text-anchor="middle" fill="#c2185b" font-family="system-ui,sans-serif">blabla</text></g>' +
      T(48, 62, 26, '🎤', -14) + T(280, 150, 24, '🎵', 10) + T(40, 160, 20, '✨') + '</svg>'
  };

  // ---------- gaya ----------
  const css = document.createElement('style');
  css.textContent = `
  #lnGG{display:block}
  #lnGG .gg-head{display:none}
  #lnGG .gg-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;align-items:stretch}
  @media (min-width:620px){#lnGG .gg-grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}}
  @media (min-width:1100px){#lnGG .gg-grid{grid-template-columns:repeat(4,minmax(0,1fr))}}
  #lnGG .gg-grid>div[id$="-card"]{position:relative;display:flex;flex-direction:column;gap:0;padding:0;border-radius:20px;overflow:hidden;background:#101014;border:1px solid rgba(var(--gg-c),.38);min-width:0;contain:layout paint style;transition:transform .15s ease,border-color .15s ease}
  #lnGG .gg-grid>div[id$="-card"]:active{transform:scale(.985)}
  @media (hover:hover){#lnGG .gg-grid>div[id$="-card"]:hover{border-color:rgba(var(--gg-c),.8)}}
  #lnGG .gg-grid>div[id$="-card"].pulse{border-color:#f59e0b}
  #lnGG .gg-grid>div[id$="-card"] .ic{display:none}
  #lnGG .gg-cover{position:relative;flex:0 0 auto;width:100%;aspect-ratio:16/10;overflow:hidden;background:#111;cursor:pointer}
  #lnGG .gg-cover svg{position:absolute;inset:0;width:100%;height:100%;display:block}
  #lnGG .gg-cover::after{content:"";position:absolute;inset:auto 0 0 0;height:38%;background:linear-gradient(transparent,rgba(16,16,20,.9));pointer-events:none}
  #lnGG .gg-badge{position:absolute;z-index:2;top:8px;left:8px;padding:4px 10px;border-radius:999px;font-size:.62rem;font-weight:900;letter-spacing:.07em;color:#fff;background:#e11d48;display:none}
  #lnGG .gg-badge.on{display:block}
  #lnGG .gg-badge.live{background:#16a34a}
  #lnGG .gg-badge.inv{background:#f59e0b;color:#2b1700}
  #lnGG .gg-grid>div[id$="-card"] .tx{flex:1 1 auto;min-width:0;padding:10px 12px 0}
  #lnGG .gg-grid>div[id$="-card"] .tx b{display:block;font-size:.95rem;font-weight:800;line-height:1.25;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  #lnGG .gg-meta{display:block;margin-top:2px;font-size:.72rem;font-weight:600;color:#9a9aa6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #lnGG .gg-grid>div[id$="-card"] .tx small{display:none;margin-top:5px;font-size:.72rem;line-height:1.35;color:#ffd9e8}
  #lnGG .gg-grid>div[id$="-card"].gg-live .tx small{display:block}
  #lnGG .gg-grid>div[id$="-card"] button{flex:none;align-self:stretch;height:40px;margin:10px 12px 12px;padding:0 14px;font-size:.82rem;touch-action:manipulation}
  `;
  document.head.appendChild(css);

  // ---------- susun ----------
  let wrap = null, grid = null, lastN = -1, lastInv = null, lastSig = '';
  function ensureWrap(ra) {
    // Popup "Game" (ln-room-ui.js) menyediakan #rm-gsheet-body; kalau ada, grid game tinggal di sana (tidak perlu gulir ke bawah)
    // Kalau popup belum ada, grid dititipkan di wadah tersembunyi (bukan di halaman room) supaya kartu game tidak sempat tampil di atas room
    const hold = () => { let h = $('lnGG-hold'); if (!h) { h = document.createElement('div'); h.id = 'lnGG-hold'; h.hidden = true; h.style.display = 'none'; document.body.appendChild(h); } return h; };
    const host = () => $('rm-gsheet-body') || hold();
    if (wrap && wrap.isConnected) { const h = host(); if (wrap.parentNode !== h) h.appendChild(wrap); return true; }
    wrap = document.createElement('section'); wrap.id = 'lnGG';
    wrap.innerHTML = '<div class="gg-head"><h2>Semua game</h2><span class="gg-n" id="gg-n">0</span></div><div class="gg-grid" id="gg-grid"></div>';
    host().appendChild(wrap); grid = $('gg-grid');
    // ketuk cover = tekan tombol game (lebih mudah di HP/tablet)
    grid.addEventListener('click', e => {
      const cv = e.target.closest('.gg-cover'); if (!cv) return;
      const b = cv.parentElement.querySelector('button'); if (b) b.click();
    });
    return true;
  }
  function decorate(card, g) {
    if (card.dataset.gg) return; card.dataset.gg = '1';
    card.style.setProperty('--gg-c', g.col);
    const cover = document.createElement('div'); cover.className = 'gg-cover';
    cover.innerHTML = (ART[g.id] || '') + '<span class="gg-badge' + (g.badge ? ' on' : '') + '">' + g.badge + '</span>';
    card.insertBefore(cover, card.firstChild);
    const b = card.querySelector('.tx b'); if (b) b.insertAdjacentHTML('afterend', '<span class="gg-meta">' + g.meta + '</span>');
  }
  const setCls = (el, c, on) => { if (el.classList.contains(c) !== !!on) el.classList.toggle(c, !!on); };
  const setTxt = (el, t) => { if (el.textContent !== t) el.textContent = t; };
  function status(card, g) {
    const bd = card.querySelector('.gg-badge'), sm = card.querySelector('small'), bt = card.querySelector('button');
    const txt = sm ? sm.textContent : '', btn = bt ? bt.textContent.trim() : '';
    const inv = /mengajak|ajakan/i.test(txt) || btn === 'Gabung', run = !inv && (btn === 'Lanjut' || /sedang berjalan/i.test(txt)), busy = !inv && !run && /lagi (main|foto)|tunggu/i.test(txt);
    setCls(card, 'gg-live', inv || run || busy);
    if (bd) {
      setCls(bd, 'inv', inv); setCls(bd, 'live', run || busy);
      if (inv) { setTxt(bd, 'AJAKAN MASUK!'); setCls(bd, 'on', true); }
      else if (run) { setTxt(bd, 'SEDANG MAIN'); setCls(bd, 'on', true); }
      else if (busy) { setTxt(bd, 'TEMAN MAIN'); setCls(bd, 'on', true); }
      else { setTxt(bd, g.badge); setCls(bd, 'on', !!g.badge); }
    }
    return inv;
  }
  function tick() {
    if (document.hidden) return;                                   // tab browser/app di latar: tidak perlu kerja
    const ra = $('room-active-area'); if (!ra || ra.classList.contains('hidden') || !ra.firstElementChild) return;
    const present = GAMES.filter(g => $(g.id)); if (!present.length) return;
    if (!ensureWrap(ra)) return;
    let anyInv = false;
    present.forEach((g, i) => {
      const c = $(g.id); decorate(c, g);
      if (c.parentElement !== grid || grid.children[i] !== c) grid.insertBefore(c, grid.children[i] || null);
      if (status(c, g)) anyInv = true;
    });
    const n = present.length;
    if (n !== lastN) { lastN = n; setTxt($('gg-n'), String(n)); const t = $('lr-gn'); if (t) { t.textContent = String(n); t.hidden = false; } }
    if (anyInv !== lastInv) { lastInv = anyInv; const d = document.querySelector('#lr-tabs .lr-dot'); if (d) d.hidden = !anyInv; }
  }
  lnPoll(tick, 1000); tick();
})();
