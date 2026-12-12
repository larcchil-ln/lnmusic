/* LNMusic — Photobooth Berdua di dalam room Bareng.
   Dua orang memakai kamera masing-masing, hitung mundur bareng, lalu foto kalian masuk ke satu strip/grid yang bisa disimpan.
   - Grid bebas: kolom 1-4 x baris 1-4 (maks 16 frame), ada preset 1x4 strip, 2x2, 2x3, 3x3, 4x4.
   - Mode "Selang-seling" (frame bergantian foto kamu & dia) atau "Satu frame berdua" (tiap frame berisi dua orang).
   - 6 tema bingkai, 5 filter, pose acak lucu & romantis tiap jepretan.
   - Foto dikirim lewat koneksi room (PeerJS) dalam potongan kecil: pesan type "PHOTO" otomatis diteruskan host.
   - Mode "Satu ruangan": video kamera dikirim langsung (WebRTC) ke pasangan untuk preview live. Mode lain hanya mengirim foto. */
(function () {
  'use strict';
  if (window.__lnPhoto) return; window.__lnPhoto = 1;

  const $ = id => document.getElementById(id);
  const peerOpen = () => { try { return connections.filter(c => c.open); } catch (e) { return []; } };
  const myId = () => { try { return peer.id || ''; } catch (e) { return ''; } };
  const myName = () => { try { return String(myDisplayName || 'Pemain').slice(0, 14); } catch (e) { return 'Pemain'; } };
  const toast = t => { try { showToast(t); } catch (e) {} };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const send = m => { m.type = 'PHOTO'; m.from = myId(); peerOpen().forEach(c => { try { c.send(m); } catch (e) {} }); };
  const pick = a => a[Math.floor(Math.random() * a.length)];
  function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  // ---------- data ----------
  const CAP_W = 480, CAP_H = 640;          // ukuran foto lokal (3:4)
  const NET_W = 300, NET_H = 400, NET_Q = 0.72, CHUNK = 7000;
  const MAX_CELLS = 16, PAIR_MAX = 9;
  const POSES = [
    ['Senyum manis dulu 😊', 'smile'], ['Bikin hati pakai jari 🫶', 'heart'], ['Muka lucu! 🤪', 'silly'], ['Kiss jauh 😘', 'kiss'],
    ['Pura-pura kaget 😲', 'shock'], ['Pose kucing 🐱', 'cat'], ['Tempel pipi ke layar 🥰', 'cheek'], ['Kedip satu mata 😉', 'wink'],
    ['Tos jari bikin love ✌️', 'peace'], ['Peluk virtual 🤗', 'hug'], ['Pura-pura galau 🥺', 'sad'], ['Tunjuk ke pasangan 👉👈', 'point'],
    ['Pose imut pegang pipi 🥹', 'cute'], ['Ketawa lepas! 😆', 'laugh'], ['Pose sok keren 😎', 'cool'], ['Mata berbinar 🤩', 'wow']
  ];
  const THEMES = {
    blush:  { n: 'Pink Blush', e: '💗', bg: ['#ffe3ef', '#ffb7d3'], ink: '#8a1e4d', line: '#ffffff', st: ['💗', '✨', '🌸', '💖', '🎀'] },
    berry:  { n: 'Strawberry Milk', e: '🍓', bg: ['#fff6f8', '#ffd9e0'], ink: '#c9184a', line: '#ff4d6d', st: ['🍓', '🤍', '🎀', '✨', '🍰'] },
    night:  { n: 'Midnight Love', e: '🌙', bg: ['#1b1035', '#4a1f6e'], ink: '#ffd6f0', line: '#ffd6f0', st: ['🌙', '⭐', '💜', '✨', '🪐'] },
    bear:   { n: 'Kawaii Bear', e: '🧸', bg: ['#fff4e1', '#ffe0b8'], ink: '#7a4a2b', line: '#ffffff', st: ['🧸', '🍯', '🤎', '🎀', '🐻'] },
    sakura: { n: 'Sakura', e: '🌸', bg: ['#fde8f5', '#e4d4ff'], ink: '#7b3fa0', line: '#ffffff', st: ['🌸', '🦋', '💮', '✨', '🌷'] },
    film:   { n: 'Retro Film', e: '🎞️', bg: ['#161616', '#2a2a2a'], ink: '#f4f1ea', line: '#f4f1ea', st: ['❤', '✦', '♡'], mono: true }
  };
  const FILTERS = {
    normal:  { n: 'Normal', css: 'none', tint: null },
    warm:    { n: 'Hangat', css: 'sepia(.25) saturate(1.2) brightness(1.05)', tint: 'rgba(255,170,90,.14)' },
    pink:    { n: 'Pink Dream', css: 'sepia(.3) hue-rotate(-30deg) saturate(1.6) brightness(1.08)', tint: 'rgba(255,110,170,.2)' },
    bw:      { n: 'Hitam Putih', css: 'grayscale(1) contrast(1.1)', tint: null, gray: true },
    vintage: { n: 'Vintage', css: 'sepia(.5) contrast(.92) brightness(1.1) saturate(.85)', tint: 'rgba(190,140,80,.18)' }
  };
  // ---------- bingkai, tema & filter tambahan ----------
  Object.assign(THEMES, {
    polaroid: { n: 'Polaroid', e: '🖼️', bg: ['#f4efe6', '#e6dccb'], ink: '#4a3d30', line: '#ffffff', st: [], fr: 'polaroid', gap: 70, rad: 4 },
    neon:     { n: 'Neon Night', e: '⚡', bg: ['#0a0220', '#1d0646'], ink: '#8ff6ff', line: '#ff3df2', st: ['⚡', '✦', '💜', '✨'], fr: 'neon', pat: 'grid', pc: 'rgba(255,61,242,.16)' },
    gold:     { n: 'Golden Luxe', e: '👑', bg: ['#241806', '#4d3610'], ink: '#ffe8a8', line: '#d4a017', st: ['✨', '⭐', '👑', '💛'], fr: 'gold', pat: 'glitter', gap: 36 },
    dots:     { n: 'Polka Pop', e: '🎈', bg: ['#fff1b8', '#ffd1e8'], ink: '#c2185b', line: '#ffffff', st: ['🍬', '🎈', '⭐', '🍭'], pat: 'dots', pc: 'rgba(255,255,255,.55)' },
    candy:    { n: 'Candy Stripe', e: '🍭', bg: ['#ffffff', '#ffe3ea'], ink: '#d6336c', line: '#ffffff', st: ['🍭', '🍬', '🎀', '💖'], pat: 'stripes', pc: 'rgba(255,140,170,.18)', fr: 'dashed' },
    comic:    { n: 'Komik Pop', e: '💥', bg: ['#fff35c', '#ffb400'], ink: '#111111', line: '#ffffff', st: ['💥', '⚡', '❗', '⭐'], pat: 'halftone', pc: 'rgba(255,255,255,.35)', fr: 'comic', rad: 8, gap: 38 },
    tape:     { n: 'Scrapbook', e: '📌', bg: ['#f7ecd9', '#ead7b6'], ink: '#6b4a2b', line: '#ffffff', st: ['📌', '🌼', '✂️', '📎'], pat: 'grid', pc: 'rgba(120,90,50,.1)', fr: 'tape', gap: 42, rad: 4 },
    ocean:    { n: 'Ocean Breeze', e: '🌊', bg: ['#d8f3ff', '#8fd3ff'], ink: '#0b4f7a', line: '#ffffff', st: ['🐚', '🌊', '🐠', '⭐'], pat: 'waves', pc: 'rgba(255,255,255,.4)' },
    mint:     { n: 'Mint Fresh', e: '🍃', bg: ['#e3fff3', '#b8f2d8'], ink: '#1b7a55', line: '#ffffff', st: ['🍃', '🌿', '🍀', '✨'], pat: 'dots', pc: 'rgba(255,255,255,.6)', fr: 'double' },
    xmas:     { n: 'Natal', e: '🎄', bg: ['#0d4d2b', '#7a1717'], ink: '#ffffff', line: '#fff7e6', st: ['🎄', '❄️', '🎁', '⭐', '🔔'], pat: 'snow', fr: 'double' },
    galaxy:   { n: 'Galaksi', e: '🪐', bg: ['#0b0b2e', '#3b1c6e'], ink: '#e8dcff', line: '#8ab4ff', st: ['⭐', '🪐', '🌙', '✨', '☄️'], pat: 'stars', fr: 'neon' },
    sunset:   { n: 'Sunset', e: '🌅', bg: ['#ff9a8b', '#ffd36e'], ink: '#5a1e3a', line: '#fff6e8', st: ['☀️', '🌴', '🌅', '✨'], fr: 'double' },
    floral:   { n: 'Floral', e: '🌷', bg: ['#fff0f6', '#ffd6e7'], ink: '#a61e4d', line: '#ffffff', st: ['🌷', '🌹', '🌼', '🌺', '🍃'], pat: 'flowers', fr: 'scallop', gap: 46 },
    cloud:    { n: 'Awan Lembut', e: '☁️', bg: ['#cfe9ff', '#f3faff'], ink: '#2b6cb0', line: '#ffffff', st: ['☁️', '⭐', '🌈', '💙'], pat: 'clouds', fr: 'scallop', gap: 46 },
    lovely:   { n: 'Love Pattern', e: '💕', bg: ['#ff8fab', '#ffc2d1'], ink: '#ffffff', line: '#fff0f4', st: ['💖', '💗', '💕', '💘'], pat: 'hearts', fr: 'dashed' }
  });
  Object.assign(FILTERS, {
    cool:     { n: 'Dingin', css: 'saturate(1.1) hue-rotate(12deg) brightness(1.05) contrast(1.03)', tint: 'rgba(90,150,255,.16)' },
    bright:   { n: 'Cerah', css: 'brightness(1.16) contrast(1.04) saturate(1.15)', tint: 'rgba(255,255,255,.1)' },
    soft:     { n: 'Soft Glow', css: 'brightness(1.12) contrast(.94) saturate(1.1)', glow: .45 },
    dreamy:   { n: 'Dreamy', css: 'brightness(1.1) saturate(1.25) hue-rotate(-8deg) contrast(.95)', glow: .5, ov: ['rgba(255,190,230,.28)', 'rgba(190,200,255,.28)', 'soft-light'], tint: 'rgba(255,180,230,.15)' },
    golden:   { n: 'Golden Hour', css: 'sepia(.4) saturate(1.5) brightness(1.1) contrast(1.05)', tint: 'rgba(255,190,90,.2)', glow: .25 },
    sunset:   { n: 'Sunset', css: 'sepia(.35) saturate(1.7) hue-rotate(-14deg) brightness(1.06)', tint: 'rgba(255,120,60,.18)', ov: ['rgba(255,150,80,.28)', 'rgba(255,60,120,.2)', 'soft-light'] },
    mint:     { n: 'Mint', css: 'hue-rotate(35deg) saturate(1.15) brightness(1.08)', tint: 'rgba(120,255,200,.14)' },
    lavender: { n: 'Lavender', css: 'hue-rotate(-25deg) saturate(1.2) brightness(1.08)', tint: 'rgba(190,150,255,.2)', ov: ['rgba(200,170,255,.22)', 'rgba(255,170,220,.22)', 'soft-light'] },
    fade:     { n: 'Matte Fade', css: 'contrast(.82) brightness(1.12) saturate(.78)', tint: 'rgba(255,255,255,.14)' },
    film90:   { n: 'Film 90an', css: 'contrast(1.12) saturate(1.2) sepia(.18) brightness(1.04)', tint: 'rgba(255,200,140,.1)', grain: .35, vig: .35 },
    lomo:     { n: 'Lomo', css: 'contrast(1.3) saturate(1.45) brightness(1.02)', vig: .6, grain: .25 },
    retro:    { n: 'Retro VHS', css: 'contrast(1.1) saturate(1.35) hue-rotate(-6deg) brightness(1.05)', grain: .4, ov: ['rgba(255,60,100,.2)', 'rgba(60,120,255,.24)', 'soft-light'], vig: .3 },
    cine:     { n: 'Cinematic', css: 'contrast(1.15) saturate(.92) brightness(.98)', ov: ['rgba(0,150,170,.3)', 'rgba(255,150,70,.28)', 'soft-light'], vig: .35 },
    drama:    { n: 'Dramatis', css: 'contrast(1.35) saturate(1.25) brightness(.95)', vig: .45 },
    cyber:    { n: 'Cyber Neon', css: 'hue-rotate(-50deg) saturate(1.9) contrast(1.2) brightness(1.02)', tint: 'rgba(255,0,200,.15)', ov: ['rgba(0,255,230,.3)', 'rgba(255,0,200,.32)', 'soft-light'] },
    sepia:    { n: 'Sepia', css: 'sepia(.9) contrast(1.02)', tint: 'rgba(150,100,50,.2)' },
    noir:     { n: 'Noir', css: 'grayscale(1) contrast(1.4) brightness(.92)', gray: true, vig: .5, grain: .3 }
  });
  const grainCv = (() => { try { const c = document.createElement('canvas'); c.width = c.height = 128; const q = c.getContext('2d'), d = q.createImageData(128, 128); for (let i = 0; i < d.data.length; i += 4) { const v = 90 + Math.random() * 150; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } q.putImageData(d, 0, 0); return c; } catch (e) { return null; } })();
  function spark(g, x, y, r) { g.beginPath(); g.moveTo(x, y - r); g.quadraticCurveTo(x, y, x + r, y); g.quadraticCurveTo(x, y, x, y + r); g.quadraticCurveTo(x, y, x - r, y); g.quadraticCurveTo(x, y, x, y - r); g.fill(); }
  const PAT = {
    dots(g, W, H, T) { g.fillStyle = T.pc; for (let y = 20, i = 0; y < H; y += 58, i++) for (let x = (i % 2) * 29 + 14; x < W; x += 58) { g.beginPath(); g.arc(x, y, 11, 0, 6.283); g.fill(); } },
    stripes(g, W, H, T) { g.save(); g.translate(W / 2, H / 2); g.rotate(-Math.PI / 4); const L = Math.hypot(W, H); g.fillStyle = T.pc; for (let x = -L; x < L; x += 64) g.fillRect(x, -L, 30, 2 * L); g.restore(); },
    grid(g, W, H, T) { g.strokeStyle = T.pc; g.lineWidth = 2; g.beginPath(); for (let x = 0; x < W; x += 46) { g.moveTo(x, 0); g.lineTo(x, H); } for (let y = 0; y < H; y += 46) { g.moveTo(0, y); g.lineTo(W, y); } g.stroke(); },
    halftone(g, W, H, T) { g.fillStyle = T.pc; for (let y = 16, i = 0; y < H; y += 34, i++) for (let x = (i % 2) * 17 + 8; x < W; x += 34) { g.beginPath(); g.arc(x, y, 2 + (y / H) * 9, 0, 6.283); g.fill(); } },
    glitter(g, W, H, T, r) { const cs = ['#ffffff', '#ffe27a', '#ffd1f0']; for (let i = 0; i < 170; i++) { g.fillStyle = cs[Math.floor(r() * 3)]; g.globalAlpha = .25 + r() * .5; g.beginPath(); g.arc(r() * W, r() * H, 1.4 + r() * 3, 0, 6.283); g.fill(); } g.globalAlpha = .85; for (let i = 0; i < 26; i++) { g.fillStyle = cs[Math.floor(r() * 3)]; spark(g, r() * W, r() * H, 9 + r() * 14); } g.globalAlpha = 1; },
    waves(g, W, H, T) { g.strokeStyle = T.pc; g.lineWidth = 6; for (let y = 40; y < H + 40; y += 70) { g.beginPath(); for (let x = 0; x <= W; x += 8) { const yy = y + Math.sin(x / 38 + y) * 11; if (x) g.lineTo(x, yy); else g.moveTo(x, yy); } g.stroke(); } },
    snow(g, W, H, T, r) { g.fillStyle = '#fff'; for (let i = 0; i < 120; i++) { g.globalAlpha = .35 + r() * .55; g.beginPath(); g.arc(r() * W, r() * H, 2 + r() * 5, 0, 6.283); g.fill(); } g.globalAlpha = 1; },
    stars(g, W, H, T, r) { g.fillStyle = '#fff'; for (let i = 0; i < 150; i++) { g.globalAlpha = .2 + r() * .7; g.beginPath(); g.arc(r() * W, r() * H, .8 + r() * 2.2, 0, 6.283); g.fill(); } g.globalAlpha = .9; for (let i = 0; i < 22; i++) spark(g, r() * W, r() * H, 8 + r() * 13); g.globalAlpha = 1; },
    hearts(g, W, H, T) { for (let y = 40, i = 0; y < H; y += 92, i++) for (let x = (i % 2) * 46 + 30; x < W; x += 92) emoji(g, '💗', x, y, 38, (i % 2 ? .2 : -.2), .2); },
    flowers(g, W, H, T) { for (let y = 50, i = 0; y < H; y += 112, i++) for (let x = (i % 2) * 56 + 40; x < W; x += 112) emoji(g, T.st[0], x, y, 46, (i % 2 ? .25 : -.25), .22); },
    clouds(g, W, H, T, r) { g.fillStyle = '#fff'; for (let i = 0; i < 14; i++) { const x = r() * W, y = r() * H, s = 30 + r() * 50; g.globalAlpha = .55; [[0, 0, 1], [s * .9, s * .15, .8], [-s * .9, s * .2, .75], [s * .4, -s * .4, .8]].forEach(c => { g.beginPath(); g.arc(x + c[0], y + c[1], s * c[2], 0, 6.283); g.fill(); }); } g.globalAlpha = 1; }
  };
  function frameBox(g, T, x, y, w, h, rad, gap) {
    const fr = T.fr || 'plain', box = (o, r) => rr(g, x - o, y - o, w + o * 2, h + o * 2, r); g.save();
    if (fr === 'neon') {
      g.fillStyle = 'rgba(6,2,20,.6)'; box(10, rad + 6); g.fill();
      g.strokeStyle = T.line; g.lineWidth = 7; g.shadowColor = T.line; g.shadowBlur = 30; box(8, rad + 6); g.stroke(); g.shadowBlur = 12; g.stroke();
      g.shadowBlur = 0; g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 2.5; box(8, rad + 6); g.stroke();
    } else if (fr === 'gold') {
      const q = g.createLinearGradient(x, y, x + w, y + h); ['#fff3b0', '#d4a017', '#8a6508', '#ffe27a', '#b8860b', '#fff3b0'].forEach((c, i, a) => q.addColorStop(i / (a.length - 1), c));
      g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 18; g.shadowOffsetY = 8; g.fillStyle = q; box(14, rad + 8); g.fill();
      g.shadowColor = 'transparent'; g.strokeStyle = 'rgba(90,60,0,.7)'; g.lineWidth = 2; box(14, rad + 8); g.stroke(); box(3, rad + 2); g.stroke();
    } else if (fr === 'polaroid') {
      g.shadowColor = 'rgba(0,0,0,.3)'; g.shadowBlur = 20; g.shadowOffsetY = 8; g.fillStyle = '#fff'; rr(g, x - 16, y - 16, w + 32, h + 32 + gap * .62, 6); g.fill();
    } else if (fr === 'flat') {
      /* tanpa bingkai: foto menempel langsung ke latar */
    } else if (fr === 'thin') {
      g.strokeStyle = '#111'; g.lineWidth = 4; box(2, 0); g.stroke();
    } else if (fr === 'tape') {
      g.shadowColor = 'rgba(0,0,0,.28)'; g.shadowBlur = 16; g.shadowOffsetY = 7; g.fillStyle = '#fff'; box(12, rad + 2); g.fill();
    } else if (fr === 'comic') {
      g.fillStyle = '#111'; rr(g, x - 8 + 13, y - 8 + 13, w + 16, h + 16, rad + 4); g.fill();
      g.fillStyle = '#fff'; box(8, rad + 4); g.fill(); g.strokeStyle = '#111'; g.lineWidth = 8; box(8, rad + 4); g.stroke();
    } else if (fr === 'scallop') {
      g.shadowColor = 'rgba(0,0,0,.25)'; g.shadowBlur = 16; g.shadowOffsetY = 6; g.fillStyle = T.line; box(10, 10); g.fill(); g.shadowColor = 'transparent';
      for (let px = x - 10 + 12; px < x + w + 10; px += 24) { g.beginPath(); g.arc(px, y - 10, 12, 0, 6.283); g.arc(px, y + h + 10, 12, 0, 6.283); g.fill(); }
      for (let py = y - 10 + 12; py < y + h + 10; py += 24) { g.beginPath(); g.arc(x - 10, py, 12, 0, 6.283); g.arc(x + w + 10, py, 12, 0, 6.283); g.fill(); }
    } else {
      g.shadowColor = 'rgba(0,0,0,.28)'; g.shadowBlur = 22; g.shadowOffsetY = 8; g.fillStyle = T.line; box(8, rad + 6); g.fill();
      if (fr === 'dashed') { g.shadowColor = 'transparent'; g.setLineDash([12, 9]); g.strokeStyle = T.ink; g.globalAlpha = .55; g.lineWidth = 3; box(3, rad + 1); g.stroke(); }
      else if (fr === 'double') { g.shadowColor = 'transparent'; g.strokeStyle = T.ink; g.globalAlpha = .6; g.lineWidth = 2.5; box(4, rad + 2); g.stroke(); }
    }
    g.restore();
  }
  function frameTop(g, T, x, y, w, h) {
    if (T.fr !== 'tape') return; const cols = ['rgba(255,170,190,.88)', 'rgba(170,210,255,.88)'];
    [[x + 20, y - 4, -.62, 0], [x + w - 20, y - 4, .62, 1]].forEach(t => {
      g.save(); g.translate(t[0], t[1]); g.rotate(t[2]); g.shadowColor = 'rgba(0,0,0,.25)'; g.shadowBlur = 6; g.fillStyle = cols[t[3]]; g.fillRect(-52, -15, 104, 30);
      g.shadowBlur = 0; g.fillStyle = 'rgba(255,255,255,.38)'; for (let i = -48; i < 52; i += 14) g.fillRect(i, -15, 6, 30); g.restore();
    });
  }

  // ---------- tema referensi: Devilish Charm, Caution Too Hot, Pink Stripe, Clean White, Dark Aesthetic ----------
  // Semua dekorasi digambar sendiri (canvas), tanpa aset luar. Tiap tema bisa punya hook: deco() & footer().
  const SANS = 'system-ui,"Segoe UI",Roboto,sans-serif', COND = '900 {s}px Impact,"Arial Narrow Bold","Arial Narrow","Roboto Condensed",sans-serif';
  const cond = s => COND.replace('{s}', Math.round(s));
  const stamp = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); let h = d.getHours() % 12; if (!h) h = 12; return p(d.getMonth() + 1) + '/' + p(d.getDate()) + '/' + d.getFullYear() + ' ' + h + ':' + p(d.getMinutes()) + ' ' + (d.getHours() < 12 ? 'AM' : 'PM'); };
  const corner = (r, i, cx, cy) => ({ x: r[i % r.length].x + (cx ? r[i % r.length].w : 0), y: r[i % r.length].y + (cy ? r[i % r.length].h : 0) });
  function web(g, x, y, R, a0, col) {
    g.save(); g.translate(x, y); g.rotate(a0); g.strokeStyle = col; g.lineWidth = Math.max(1.3, R / 85); g.lineCap = 'round';
    const n = 6, span = Math.PI / 2;
    for (let i = 0; i <= n; i++) { const a = span * i / n; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * R, Math.sin(a) * R); g.stroke(); }
    for (let k = 1; k <= 6; k++) { const r = R * k / 6; g.beginPath(); for (let i = 0; i <= n; i++) { const a = span * i / n, px = Math.cos(a) * r, py = Math.sin(a) * r; if (!i) g.moveTo(px, py); else { const am = span * (i - .5) / n; g.quadraticCurveTo(Math.cos(am) * r * .84, Math.sin(am) * r * .84, px, py); } } g.stroke(); }
    const sx = Math.cos(.8) * R * .6, sy = Math.sin(.8) * R * .6; g.fillStyle = col; g.beginPath(); g.ellipse(sx, sy, R * .03, R * .04, .8, 0, 6.283); g.fill();
    g.lineWidth = Math.max(1, R / 130); for (let i = -2; i <= 2; i++) { if (!i) continue; g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + Math.cos(.8 + i * .55) * R * .07, sy + Math.sin(.8 + i * .55) * R * .07); g.stroke(); }
    g.restore();
  }
  function starO(g, x, y, r, rot, col, lw) {
    g.save(); g.translate(x, y); g.rotate(rot); g.strokeStyle = col; g.lineWidth = lw; g.lineJoin = 'round'; g.lineCap = 'round'; g.beginPath();
    for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * 4 * Math.PI / 5, px = Math.cos(a) * r, py = Math.sin(a) * r; if (i) g.lineTo(px, py); else g.moveTo(px, py); }
    g.closePath(); g.stroke(); g.restore();
  }
  function pumpkin(g, x, y, s, rot) {
    g.save(); g.translate(x, y); g.rotate(rot); g.shadowColor = 'rgba(0,0,0,.25)'; g.shadowBlur = s * .08;
    g.fillStyle = '#b3241f'; [[-.34, .0, .36, .46], [.34, .0, .36, .46], [0, 0, .42, .5]].forEach(e => { g.beginPath(); g.ellipse(e[0] * s, e[1] * s, e[2] * s, e[3] * s, 0, 0, 6.283); g.fill(); });
    g.shadowColor = 'transparent'; g.fillStyle = '#7e1512'; g.beginPath(); g.moveTo(-.06 * s, -.5 * s); g.lineTo(.02 * s, -.78 * s); g.lineTo(.12 * s, -.5 * s); g.closePath(); g.fill();
    g.fillStyle = '#ffe9d2'; [[-.3, -.08], [.3, -.08]].forEach(e => { g.beginPath(); g.moveTo(e[0] * s, e[1] * s - .16 * s); g.lineTo(e[0] * s - .15 * s, e[1] * s + .12 * s); g.lineTo(e[0] * s + .15 * s, e[1] * s + .12 * s); g.closePath(); g.fill(); });
    g.beginPath(); g.moveTo(-.46 * s, .18 * s); for (let i = 0; i < 7; i++) g.lineTo((-.46 + i * .153) * s, (.18 + (i % 2 ? .2 : .02)) * s); g.lineTo(.46 * s, .18 * s); g.closePath(); g.fill();
    g.restore();
  }
  function bow(g, x, y, s, rot) {
    g.save(); g.translate(x, y); g.rotate(rot); g.shadowColor = 'rgba(0,0,0,.3)'; g.shadowBlur = s * .1; g.fillStyle = '#1a1a1c';
    [-1, 1].forEach(d => { g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(d * .55 * s, -.62 * s, d * .98 * s, -.22 * s); g.quadraticCurveTo(d * 1.02 * s, .26 * s, d * .98 * s, .5 * s); g.quadraticCurveTo(d * .5 * s, .46 * s, 0, 0); g.fill(); });
    g.shadowColor = 'transparent'; g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = Math.max(1, s * .02); [-1, 1].forEach(d => { for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(d * .1 * s, 0); g.quadraticCurveTo(d * (.35 + i * .16) * s, -.3 * s + i * .05 * s, d * (.5 + i * .14) * s, .2 * s - i * .02 * s); g.stroke(); } });
    g.fillStyle = '#0c0c0e'; rr(g, -.17 * s, -.2 * s, .34 * s, .4 * s, s * .1); g.fill(); g.restore();
  }
  function fangs(g, x, y, s, rot) {
    g.save(); g.translate(x, y); g.rotate(rot); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = s * .1;
    g.fillStyle = '#2a2a2d'; g.beginPath(); g.ellipse(0, 0, s * .6, s * .33, 0, 0, 6.283); g.fill(); g.shadowColor = 'transparent';
    g.fillStyle = '#f4f4f4'; g.beginPath(); g.ellipse(0, -s * .02, s * .46, s * .17, 0, 0, 6.283); g.fill();
    g.fillStyle = '#fff'; [-1, 1].forEach(d => { g.beginPath(); g.moveTo(d * s * .24 - s * .07, -s * .12); g.lineTo(d * s * .24 + s * .07, -s * .12); g.lineTo(d * s * .24, s * .2); g.closePath(); g.fill(); g.strokeStyle = '#999'; g.lineWidth = 1.2; g.stroke(); });
    g.restore();
  }
  function tail(g, x0, y0, x1, y1, w) {
    g.save(); g.strokeStyle = '#8b1a1f'; g.fillStyle = '#8b1a1f'; g.lineCap = 'round'; g.lineWidth = w;
    g.beginPath(); g.moveTo(x0, y0); g.bezierCurveTo(x0 + (x1 - x0) * .1, y0 - (y0 - y1) * .55, x1 - (x1 - x0) * .55, y1 + (y0 - y1) * .25, x1, y1); g.stroke();
    const a = Math.atan2(y1 - (y1 + (y0 - y1) * .25), x1 - (x1 - (x1 - x0) * .55)); g.translate(x1, y1); g.rotate(a);
    g.beginPath(); g.moveTo(w * 2.6, 0); g.lineTo(-w * .6, -w * 2); g.lineTo(-w * .2, 0); g.lineTo(-w * .6, w * 2); g.closePath(); g.fill(); g.restore();
  }
  function label(g, x, y, w, h, txt, rot, bg, fg) {
    g.save(); g.translate(x, y); g.rotate(rot); g.fillStyle = bg; g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 8; g.fillRect(-w / 2, -h / 2, w, h); g.shadowColor = 'transparent';
    g.fillStyle = fg; g.font = cond(h * .8); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 0, h * .04, w * .92); g.restore();
  }
  function band(g, x0, y0, x1, y1, th, txt) {
    const len = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0);
    g.save(); g.translate(x0, y0); g.rotate(a); g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = th * .22; g.shadowOffsetY = th * .08; g.fillStyle = '#ffd60a'; g.fillRect(0, -th / 2, len, th); g.shadowColor = 'transparent';
    g.beginPath(); g.rect(0, -th / 2, len, th); g.clip(); g.fillStyle = '#111'; g.font = cond(th * .66); g.textAlign = 'left'; g.textBaseline = 'middle';
    const unit = txt + '   '; const uw = g.measureText(unit).width || 100; for (let x = -uw * .3; x < len; x += uw) g.fillText(unit, x, th * .04);
    g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, -th / 2, len, th * .06); g.fillRect(0, th / 2 - th * .06, len, th * .06); g.restore();
  }
  function stopSign(g, x, y, s, rot) {
    g.save(); g.translate(x, y); g.rotate(rot); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = s * .1;
    const oct = r => { g.beginPath(); for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + i * Math.PI / 4; i ? g.lineTo(Math.cos(a) * r, Math.sin(a) * r) : g.moveTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); };
    g.fillStyle = '#111'; oct(s); g.fill(); g.shadowColor = 'transparent'; g.fillStyle = '#ffd60a'; oct(s * .92); g.fill(); g.strokeStyle = '#111'; g.lineWidth = s * .06; oct(s * .83); g.stroke();
    g.fillStyle = '#111'; rr(g, -s * .3, -s * .02, s * .52, s * .5, s * .12); g.fill();
    [[-.26, -.46, .13], [-.09, -.56, .13], [.08, -.54, .13], [.24, -.42, .12]].forEach(f => { rr(g, f[0] * s, f[1] * s, f[2] * s * 1.0, s * .6, s * .07); g.fill(); });
    g.save(); g.translate(-s * .3, s * .16); g.rotate(-.7); rr(g, -s * .05, -s * .26, s * .13, s * .34, s * .06); g.fill(); g.restore(); g.restore();
  }
  function warnTri(g, x, y, s, rot) {
    g.save(); g.translate(x, y); g.rotate(rot); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = s * .1; g.lineJoin = 'round';
    const tri = r => { g.beginPath(); g.moveTo(0, -r); g.lineTo(r * .9, r * .62); g.lineTo(-r * .9, r * .62); g.closePath(); };
    g.fillStyle = '#ffd60a'; g.strokeStyle = '#111'; g.lineWidth = s * .12; tri(s); g.stroke(); g.fill(); g.shadowColor = 'transparent';
    g.fillStyle = '#111'; rr(g, -s * .07, -s * .42, s * .14, s * .5, s * .05); g.fill(); g.beginPath(); g.arc(0, s * .27, s * .08, 0, 6.283); g.fill(); g.restore();
  }
  function cautionSticker(g, x, y, w, rot) {
    const h = w * .62; g.save(); g.translate(x, y); g.rotate(rot); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = w * .06;
    g.fillStyle = '#ffd60a'; rr(g, -w / 2, -h / 2, w, h, w * .1); g.fill(); g.shadowColor = 'transparent';
    g.fillStyle = '#111'; g.fillRect(-w * .45, -h * .42, w * .9, h * .36); g.fillStyle = '#ffd60a'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = cond(h * .27); g.fillText('CAUTION!', 0, -h * .24, w * .82); g.fillStyle = '#111'; g.font = cond(h * .38); g.fillText('TOO HOT', 0, h * .2, w * .86); g.restore();
  }
  Object.assign(PAT, {
    devil(g, W, H, T, r) {
      g.fillStyle = '#161616';
      for (let y = 12, i = 0; y < H; y += 20, i++) for (let x = (i % 2) * 10 + 8; x < W; x += 20) {
        const n = .5 + .5 * Math.sin(x * .021 + Math.sin(y * .013) * 2.2) * Math.cos(y * .017 + x * .006), edge = Math.min(x, W - x) / W, rad = 1.2 + 6.2 * Math.max(0, n * .75 + (.28 - Math.min(edge, .28)) * 1.5) * (.55 + r() * .45);
        g.beginPath(); g.arc(x, y, rad, 0, 6.283); g.fill();
      }
    },
    vstripes(g, W, H, T) { g.fillStyle = T.pc; const w = Math.max(18, Math.round(W / 40)); for (let x = Math.round(w * .6); x < W; x += w * 2) g.fillRect(x, 0, w, H); }
  });
  function ftScript(g, txt, x, y, size, maxW) {
    g.save(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'italic 700 ' + Math.round(size) + 'px "Snell Roundhand","Segoe Script","Brush Script MT","Lucida Handwriting","Apple Chancery",cursive';
    g.lineJoin = 'round'; g.strokeStyle = '#ffb6d3'; g.lineWidth = size * .26; g.shadowColor = 'rgba(255,150,195,.7)'; g.shadowBlur = size * .25; g.strokeText(txt, x, y, maxW); g.shadowBlur = 0; g.fillStyle = '#fff'; g.fillText(txt, x, y, maxW); g.restore();
  }
  function ftPlain(g, W, fy, foot, pad, title, color, sub, subColor, names) {
    const fs = Math.round(Math.min(W * .075, foot * .34)), cy = fy + foot / 2;
    g.save(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color; g.font = '800 ' + fs + 'px ' + SANS; g.fillText(title, W / 2, cy - fs * (sub ? .45 : 0), W - pad * 2);
    if (sub) { g.fillStyle = subColor || color; g.font = '500 ' + Math.round(fs * .5) + 'px ' + SANS; g.fillText(sub, W / 2, cy + fs * .5, W - pad * 2); }
    if (names) { g.globalAlpha = .6; g.font = '600 ' + Math.round(fs * .4) + 'px ' + SANS; g.fillText(names, W / 2, cy + fs * 1.15, W - pad * 2); }
    g.restore();
  }
  const namesOf = () => (S.names[0] || S.names[1]) ? (S.names[0] || 'Kamu') + '  ♡  ' + (S.names[1] || 'Dia') : '';
  Object.assign(THEMES, {
    devil: { n: 'Devilish Charm', e: '🎃', bg: ['#f6f6f6', '#ececec'], ink: '#8b1a1f', line: '#ffffff', st: [], pat: 'devil', fr: 'flat', rad: 0, pad: 52, gap: 38, asp: 3 / 2, cwMax: 640,
      deco(g, W, H, R, fy, foot, r, pad) {
        const u = R[0].w, lw = Math.max(3, u * .008);
        const a = corner(R, 0, 0, 0); bow(g, a.x + u * .07, a.y + u * .02, u * .1, -.35);
        const b = corner(R, 0, 1, 0); web(g, b.x, b.y, u * .34, Math.PI / 2, '#1d1d1f');
        const p = corner(R, 0, 0, 1); pumpkin(g, p.x + u * .02, p.y + u * .02, u * .1, -.1);
        const c = corner(R, 2, 0, 0); web(g, c.x + u * .14, c.y, u * .3, 0, '#1d1d1f');
        const d = corner(R, 1, 0, 1); starO(g, d.x + u * .02, d.y - u * .12, u * .09, .3, '#a3151e', lw);
        const e = corner(R, 1, 1, 0); starO(g, e.x - u * .005, e.y + u * .13, u * .05, -.4, '#a3151e', lw * .8); g.fillStyle = 'rgba(255,255,255,.95)'; g.save(); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 6; spark(g, e.x - u * .12, e.y + u * .05, u * .055); spark(g, e.x - u * .06, e.y + u * .12, u * .03); g.restore();
        const f = corner(R, 2, 1, 1); starO(g, f.x - u * .01, f.y - u * .55, u * .08, .2, '#a3151e', lw); starO(g, f.x + u * .005, f.y - u * .08, u * .05, .1, '#a3151e', lw * .8);
        const k = corner(R, 3, 0, 0); fangs(g, k.x + u * .11, k.y + u * .07, u * .15, -.12); starO(g, corner(R, 3, 0, 1).x + u * .02, corner(R, 3, 0, 1).y - u * .08, u * .06, .5, '#a3151e', lw * .8);
        const lx = W - pad * .4 - u * .12, ly = fy + foot * .55; tail(g, lx - u * .06, ly + foot * .35, lx + u * .1, fy - u * .12, Math.max(4, u * .012));
        label(g, lx - u * .08, ly - foot * .02, u * .3, foot * .27, 'DEVILISH', -.03, '#8b1a1f', '#fff'); label(g, lx - u * .02, ly + foot * .27, u * .3, foot * .27, 'CHARM', .05, '#8b1a1f', '#fff');
      },
      footer(g, W, H, fy, foot) { g.save(); g.fillStyle = '#8b1a1f'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 ' + Math.round(W * .05) + 'px ' + SANS; g.fillText('photobooth', W * .4, fy + foot * .62); g.restore(); } },
    caution: { n: 'Caution Too Hot', e: '⚠️', bg: ['#0b0b0b', '#111111'], ink: '#ffffff', line: '#ffffff', st: [], fr: 'flat', rad: 0, pad: 40, gap: 26, asp: 3 / 2, cwMax: 640,
      deco(g, W, H, R, fy, foot, r, pad) {
        const u = R[0].w, th = u * .085, T = 'CAUTION! TOO HOT';
        band(g, W * .32, -th * .4, W * 1.08, H * .028 + th * 1.2, th, T); band(g, -W * .06, H * .02 + th * 1.8, W * .46, -th * .5, th, T);
        band(g, -W * .05, H * .66, W * .3, H * .99, th, T); band(g, W * .5, H + th * .4, W * 1.06, H * .93, th, T);
        const a = corner(R, 0, 0, 1); stopSign(g, a.x + u * .02, a.y - u * .02, u * .1, -.12);
        const b = corner(R, 1, 1, 1); cautionSticker(g, b.x - u * .08, b.y - u * .08, u * .26, .07);
        const c = corner(R, 2, 0, 1); warnTri(g, c.x + u * .08, c.y + u * .005, u * .09, -.1);
      },
      footer(g, W, H, fy, foot) { g.save(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 ' + Math.round(W * .052) + 'px ' + SANS; g.fillText('photobooth', W / 2, fy + foot * .62); g.restore(); } },
    pinkstripe: { n: 'Pink Stripe', e: '🎀', bg: ['#ffffff', '#ffffff'], ink: '#d6336c', line: '#ffffff', st: [], pat: 'vstripes', pc: 'rgba(255,196,218,.5)', fr: 'thin', rad: 0, pad: 56, gap: 40,
      footer(g, W, H, fy, foot) { ftScript(g, 'LNMusic Photobooth', W / 2, fy + foot * .5, Math.min(W * .095, foot * .46), W * .86); } },
    cleanwhite: { n: 'Clean White', e: '🤍', bg: ['#ffffff', '#ffffff'], ink: '#111111', line: '#ffffff', st: [], fr: 'flat', rad: 0, pad: 46, gap: 32, asp: 1.7, cwMax: 700,
      footer(g, W, H, fy, foot, s, T, pad) { ftPlain(g, W, fy, foot, pad, 'photobooth', '#111', stamp(), '#222', namesOf()); } },
    darkaes: { n: 'Dark Aesthetic', e: '🖤', bg: ['#060606', '#0b0b0b'], ink: '#ffd6e6', line: '#ffffff', st: [], fr: 'flat', rad: 0, pad: 46, gap: 28, asp: 1.7, cwMax: 700,
      footer(g, W, H, fy, foot, s, T, pad) { ftPlain(g, W, fy, foot, pad, 'photobooth', '#ffd6e6', stamp(), 'rgba(255,214,230,.7)', namesOf()); } }
  });

  const PRESETS = [[1, 4, 'Strip 1×4'], [2, 2, '2×2'], [2, 3, '2×3'], [3, 3, '3×3'], [4, 4, '4×4']];
  const canFilter = (() => { try { return 'filter' in document.createElement('canvas').getContext('2d'); } catch (e) { return false; } })();
  const isNative = () => { try { const c = window.Capacitor; return !!(c && ((c.isNativePlatform && c.isNativePlatform()) || (c.getPlatform && c.getPlatform() !== 'web'))); } catch (e) { return false; } };

  const RM = window.LNPBRoom || null;
  const cellsOf = c => c.c * c.r;
  const roundsOf = c => c.m !== 'alt' ? cellsOf(c) : Math.ceil(cellsOf(c) / 2);
  const cleanCfg = c => {
    const o = { c: Math.min(4, Math.max(1, (c && c.c) | 0 || 2)), r: Math.min(4, Math.max(1, (c && c.r) | 0 || 2)), m: c && (c.m === 'pair' || (c.m === 'room' && RM)) ? c.m : 'alt', bg: c && RM && RM.ROOMS[c.bg] ? c.bg : 'bilik', t: c && THEMES[c.t] ? c.t : 'blush', f: c && FILTERS[c.f] ? c.f : 'normal' };
    const cap = o.m !== 'alt' ? PAIR_MAX : MAX_CELLS;
    while (o.c * o.r > cap) { if (o.c >= o.r) o.c--; else o.r--; }
    return o;
  };
  const cfgText = c => c.c + '×' + c.r + ' · ' + (c.m === 'room' ? 'satu ruangan' : c.m === 'pair' ? 'satu frame berdua' : 'selang-seling') + ' · ' + THEMES[c.t].n;

  // ---------- state ----------
  const S = {
    open: false, phase: 'idle',              // idle | wait | joining | cam | count | shot | reveal | next | end
    ov: null, invite: null, opp: null, role: 0, names: ['', ''], cfg: cleanCfg({ c: 2, r: 2 }), seed: 0, poses: [],
    r: 0, rounds: 0, photos: [], rx: {}, cdEnd: 0, shotAt: 0, revEnd: 0, nextAt: 0, camAt: 0,
    meReady: 0, opReady: 0, lastMsg: 0, waitT: 0, joinT: 0, note: '', seen: {}, _n: -1, out: null, miss: 0, facing: 'user'
  };
  let stream = null;
  const inGame = () => ['cam', 'count', 'shot', 'reveal', 'next'].indexOf(S.phase) >= 0;
  const showStage = () => inGame();

  // ---------- UI ----------
  const css = document.createElement('style');
  css.textContent = `
  #pb{position:fixed;inset:0;z-index:2147482000;display:none;align-items:flex-start;justify-content:center;padding:max(12px,env(safe-area-inset-top)) 12px max(12px,env(safe-area-inset-bottom));background:radial-gradient(120% 90% at 50% 0%,#40152f 0%,#1b0a1a 52%,#0c050d 100%);color:#fff;font-family:inherit;-webkit-user-select:none;user-select:none;overflow:auto;-webkit-overflow-scrolling:touch}
  #pb.on{display:flex}
  .pb-box{width:min(100%,520px);display:flex;flex-direction:column;gap:12px;margin:auto 0}
  .pb-top{display:flex;align-items:center;gap:10px}
  .pb-top .t{flex:1;font-size:1.05rem;font-weight:800}
  .pb-top .r{font-size:.78rem;font-weight:700;color:#ffc9a8;padding:5px 11px;border-radius:999px;background:rgba(255,150,100,.14);border:1px solid rgba(255,170,130,.3)}
  .pb-x{width:36px;height:36px;border-radius:12px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.07);color:#fff;font-size:15px;cursor:pointer;padding:0}
  .pb-card{position:relative;padding:20px 16px;border-radius:24px;background:linear-gradient(160deg,rgba(255,140,170,.16),rgba(255,180,120,.09));border:1px solid rgba(255,160,190,.28);box-shadow:0 18px 50px -20px rgba(255,110,150,.5);text-align:center;display:flex;flex-direction:column;gap:14px;align-items:center;justify-content:center;overflow:hidden}
  .pb-card h3{font-size:1.2rem;font-weight:800;line-height:1.4;color:#ffe3ee}
  .pb-card p{font-size:.86rem;line-height:1.55;color:#dcc6cf;max-width:38ch}
  .pb-tag{font-size:.7rem;font-weight:800;letter-spacing:.14em;color:#ffae9d}
  .pb-btn{height:46px;padding:0 24px;border-radius:999px;border:0;font-weight:800;font-size:.9rem;color:#33121f;background:linear-gradient(100deg,#ff9ab8,#ffc59a);cursor:pointer}
  .pb-btn.alt{background:rgba(255,255,255,.1);color:#fff;border:1px solid rgba(255,255,255,.2)}
  .pb-btn:disabled{opacity:.5}
  .pb-row{display:flex;gap:10px;flex-wrap:wrap;justify-content:center;width:100%}
  .pb-sec{width:100%;text-align:left;display:flex;flex-direction:column;gap:7px}
  .pb-sec>b{font-size:.74rem;letter-spacing:.08em;color:#ffb9a6;font-weight:800}
  .pb-chips{display:flex;gap:7px;overflow-x:auto;padding-bottom:3px;scrollbar-width:none}.pb-chips::-webkit-scrollbar{display:none}
  .pb-chip{flex:none;padding:8px 13px;border-radius:999px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.07);color:#fff;font-size:.78rem;font-weight:700;cursor:pointer;white-space:nowrap}
  .pb-chip.on{background:linear-gradient(100deg,#ff8fb1,#ffc08f);color:#33121f;border-color:transparent}
  .pb-step{display:flex;align-items:center;justify-content:space-between;gap:8px}
  .pb-step .g{display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:14px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1);flex:1;justify-content:space-between}
  .pb-step .g small{font-size:.72rem;color:#d9c1ca}.pb-step .g strong{font-size:1.05rem;min-width:1.4ch;text-align:center}
  .pb-step button{width:32px;height:32px;border-radius:10px;border:0;background:rgba(255,255,255,.14);color:#fff;font-size:1.1rem;font-weight:800;cursor:pointer;padding:0}
  .pb-mini{display:grid;gap:4px;padding:8px;border-radius:14px;background:rgba(255,255,255,.06);justify-content:center}
  .pb-mini i{display:block;border-radius:5px;background:linear-gradient(140deg,#ff9ab8,#ffc59a);opacity:.85}
  .pb-sum{font-size:.78rem;color:#f1d4dc;font-weight:700}
  /* stage */
  .pb-stage{display:none;flex-direction:column;gap:10px}.pb-stage.on{display:flex}
  .pb-pose{min-height:48px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;text-align:center}
  .pb-pose b{font-size:1.08rem;color:#ffe3ee}.pb-pose small{font-size:.74rem;color:#ffae9d;letter-spacing:.1em;font-weight:800}
  .pb-cam{position:relative;width:100%;margin:0 auto;aspect-ratio:3/4;width:min(100%,420px,43.5vh);border-radius:26px;overflow:hidden;background:#150912;border:2px solid rgba(255,170,200,.4);box-shadow:0 20px 60px -24px rgba(255,100,160,.7)}
  .pb-cam video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:#150912}
  .pb-cam video.mir{transform:scaleX(-1)}
  #pb-live{position:absolute;inset:0;width:100%;height:100%;display:none}
  .pb-cam.room{aspect-ratio:4/3;width:min(100%,500px)}.pb-cam.room video{opacity:0;pointer-events:none}.pb-cam.room #pb-live{display:block}
  .pb-cam.room #pb-ov{display:none}.pb-cam.room .pb-cnt{font-size:5rem}.pb-cam.room .pb-shut{bottom:40px;padding:10px 22px}
  .pb-cnt{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:7rem;font-weight:900;color:#fff;text-shadow:0 6px 30px rgba(255,80,140,.9);pointer-events:none}
  .pb-shut{position:absolute;left:50%;bottom:54px;transform:translateX(-50%);padding:14px 30px;border:0;border-radius:999px;font-size:1.05rem;font-weight:800;color:#fff;background:linear-gradient(135deg,#ff5c9a,#ff8a5c);box-shadow:0 6px 24px rgba(255,80,140,.6);z-index:5}
  .pb-shut:active{transform:translateX(-50%) scale(.95)}
  .pb-cnt.pop{animation:pbPop .9s ease-out}
  @keyframes pbPop{0%{transform:scale(1.8);opacity:0}25%{opacity:1}100%{transform:scale(.9);opacity:.2}}
  .pb-fl{position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none}.pb-fl.go{animation:pbFl .6s ease-out}
  @keyframes pbFl{0%{opacity:.95}100%{opacity:0}}
  .pb-msg{position:absolute;left:0;right:0;bottom:0;padding:12px;text-align:center;font-size:.82rem;font-weight:700;background:linear-gradient(0deg,rgba(20,6,16,.85),transparent);pointer-events:none}
  .pb-rev{position:absolute;inset:0;display:none;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:14px;background:rgba(20,6,16,.88)}
  .pb-rev.on{display:flex}
  .pb-rev .pp{display:flex;gap:10px;width:100%;justify-content:center}
  .pb-rev .pp div{flex:1;min-width:0;display:flex;flex-direction:column;gap:5px;align-items:center}
  .pb-rev img{width:100%;aspect-ratio:3/4;object-fit:cover;border-radius:14px;border:3px solid #fff;box-shadow:0 10px 24px -8px #000;animation:pbIn .5s cubic-bezier(.2,1.4,.4,1)}
  .pb-rev small{font-size:.72rem;color:#e8cbd5;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .pb-rev .ok{font-size:1.1rem;font-weight:800;color:#ffd1e1}
  @keyframes pbIn{0%{transform:scale(.6) rotate(-6deg);opacity:0}100%{transform:none;opacity:1}}
  .pb-fx{position:absolute;bottom:-30px;font-size:22px;pointer-events:none;animation:pbUp 2.2s ease-out forwards}
  @keyframes pbUp{0%{transform:translateY(0) scale(.6);opacity:0}15%{opacity:1}100%{transform:translateY(-360px) scale(1.2);opacity:0}}
  .pb-info{display:flex;gap:8px;align-items:center;justify-content:center;flex-wrap:wrap}
  .pb-pill{padding:6px 12px;border-radius:999px;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.12);font-size:.74rem;font-weight:700;color:#e8d3da}.pb-pill.ok{color:#8ef3c8}
  .pb-flip{height:34px;padding:0 12px;border-radius:999px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.08);color:#fff;font-size:.76rem;font-weight:700;cursor:pointer}
  .pb-dots{display:flex;gap:5px;justify-content:center;flex-wrap:wrap}.pb-dots i{font-style:normal;font-size:14px;filter:grayscale(1) opacity(.35);transition:.3s}.pb-dots i.on{filter:none;transform:scale(1.15)}
  /* hasil */
  .pb-out{width:100%;display:flex;justify-content:center}
  .pb-out canvas{max-width:100%;max-height:62vh;width:auto;height:auto;border-radius:12px;box-shadow:0 18px 40px -14px #000;background:#fff}
  .pb-big{position:fixed;inset:0;z-index:2147482500;background:rgba(8,3,8,.96);display:none;flex-direction:column;align-items:center;gap:10px;padding:max(14px,env(safe-area-inset-top)) 14px max(14px,env(safe-area-inset-bottom));overflow:auto}
  .pb-big.on{display:flex}.pb-big img{max-width:100%;border-radius:12px;-webkit-user-select:auto;user-select:auto;-webkit-touch-callout:default}
  .pb-big p{font-size:.82rem;color:#f2d6df;text-align:center;max-width:36ch;line-height:1.5}
  /* kartu di room */
  #pb-card{display:flex;align-items:center;gap:14px;padding:14px 16px;border-radius:20px;background:linear-gradient(110deg,rgba(255,150,120,.2),rgba(255,120,170,.1));border:1px solid rgba(255,160,140,.38)}
  #pb-card.pulse{animation:pbp 1.1s ease-in-out infinite}@keyframes pbp{50%{box-shadow:0 0 0 6px rgba(255,160,140,.2)}}
  #pb-card .ic{flex:none;width:46px;height:46px;border-radius:14px;display:grid;place-items:center;font-size:24px;background:linear-gradient(120deg,#ff8a7a,#ff6fae)}
  #pb-card .tx{flex:1;min-width:0}#pb-card .tx b{display:block;font-size:.95rem;color:#fff}#pb-card .tx small{display:block;margin-top:2px;font-size:.74rem;color:#a1a1ab;line-height:1.4}
  #pb-card button{flex:none;height:38px;padding:0 18px;border-radius:999px;border:0;font-weight:800;font-size:.8rem;color:#33121f;background:linear-gradient(100deg,#ffa38f,#ffc2dd);cursor:pointer}
  #pb-ov{position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:grab}
  .pb-dot{display:inline-block;width:9px;height:9px;border-radius:50%;margin-left:7px;border:1.5px solid rgba(255,255,255,.85);vertical-align:middle}
  .pb-adj{display:flex;gap:7px;align-items:center;flex-wrap:wrap;justify-content:center}
  .pb-adj button{height:30px;padding:0 11px;border-radius:999px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.08);color:#fff;font-size:.74rem;font-weight:700;cursor:pointer}
  #pb-trk{font-size:.7rem;color:#e8cbd5;flex-basis:100%;text-align:center;line-height:1.4}.pb-hint{font-size:.7rem;color:#d9c1ca}`;
  document.head.appendChild(css);

  const ui = document.createElement('div');
  ui.id = 'pb';
  ui.innerHTML =
    '<div class="pb-box"><div class="pb-top"><div class="t">📸 Photobooth Berdua</div><div class="r" id="pb-r">siap</div><button class="pb-x" id="pb-x" type="button" aria-label="Tutup">✕</button></div>' +
    '<div class="pb-card" id="pb-cd"></div>' +
    '<div class="pb-stage" id="pb-stage">' +
      '<div class="pb-pose" id="pb-pose"></div>' +
      '<div class="pb-cam"><video id="pb-v" autoplay playsinline muted></video><video id="pb-rv" autoplay playsinline muted></video><canvas id="pb-live" width="640" height="480"></canvas><canvas id="pb-ov" width="480" height="640"></canvas><div class="pb-cnt" id="pb-ct"></div><div class="pb-fl" id="pb-fl"></div><div class="pb-msg" id="pb-sm"></div><button class="pb-shut" id="pb-shut" type="button" style="display:none">📸 Jepret</button>' +
      '<div class="pb-rev" id="pb-rev"></div></div>' +
      '<div class="pb-sec" id="pb-accs"><div class="pb-chips" id="pb-acc"></div><div class="pb-adj"><button type="button" data-ad="-">A−</button><button type="button" data-ad="+">A+</button><button type="button" data-ad="0">↺ Reset posisi</button><span id="pb-trk"></span></div></div>' +
      '<div class="pb-info"><span class="pb-pill" id="pb-me"></span><span class="pb-pill" id="pb-op"></span><button class="pb-flip" id="pb-flip" type="button">🔄 Putar kamera</button><button class="pb-flip" id="pb-man" type="button">🖐 Manual: Mati</button></div>' +
      '<div class="pb-dots" id="pb-dots"></div>' +
    '</div></div>';
  document.body.appendChild(ui);
  const big = document.createElement('div'); big.className = 'pb-big'; big.id = 'pb-big'; document.body.appendChild(big);
  const cd = $('pb-cd'), vid = $('pb-v'), rv = $('pb-rv'), lv = $('pb-live'), cam = vid.parentNode;
  const isRoom = () => !!RM && S.cfg.m === 'room';

  const btn = (a, label, alt) => '<button type="button" class="pb-btn ' + (alt ? 'alt' : '') + '" data-a="' + a + '">' + label + '</button>';
  const chip = (a, v, label, on) => '<button type="button" class="pb-chip' + (on ? ' on' : '') + '" data-a="' + a + '" data-v="' + v + '">' + label + '</button>';

  function miniGrid(c) {
    const cells = cellsOf(c), w = c.m !== 'alt' ? 22 : 15, h = c.m !== 'alt' ? 15 : 20;
    return '<div class="pb-mini" style="grid-template-columns:repeat(' + c.c + ',' + w + 'px)">' + Array.from({ length: cells }, () => '<i style="width:' + w + 'px;height:' + h + 'px"></i>').join('') + '</div>';
  }
  function roomSec(a) {
    const c = S.cfg; if (!RM || c.m !== 'room') return '';
    return '<div class="pb-sec"><b>' + (a === 'bg' ? 'RUANGAN' : 'GANTI RUANGAN') + '</b><div class="pb-chips">' + Object.keys(RM.ROOMS).map(k => chip(a, k, RM.ROOMS[k].e + ' ' + RM.ROOMS[k].n, c.bg === k)).join('') + '</div>' +
      (a === 'bg' ? '<small class="pb-hint">Kalian tampil berdua secara live sebelum dijepret (video terkirim langsung ke pasangan). Aksesoris belum tersedia di mode ini. Paling rapi kalau wajah terang, badan kelihatan sampai dada, dan tidak terlalu dekat ke kamera.</small>' : '') + '</div>';
  }
  function setupHtml() {
    const c = S.cfg, n = peerOpen().length, cells = cellsOf(c), rd = roundsOf(c);
    return '<div style="font-size:40px">📸</div><h3>Photobooth Berdua</h3><p>Kamu dan pasangan sama-sama menyalakan kamera, hitung mundur bareng, lalu foto kalian masuk ke satu grid yang bisa disimpan.</p>' +
      '<div class="pb-sec"><b>UKURAN GRID</b><div class="pb-chips">' + PRESETS.map(p => chip('pre', p[0] + 'x' + p[1], p[2], c.c === p[0] && c.r === p[1])).join('') + '</div>' +
      '<div class="pb-step"><div class="g"><small>Kolom</small><button type="button" data-a="cm">−</button><strong>' + c.c + '</strong><button type="button" data-a="cp">+</button></div>' +
      '<div class="g"><small>Baris</small><button type="button" data-a="rm">−</button><strong>' + c.r + '</strong><button type="button" data-a="rp">+</button></div></div></div>' +
      '<div class="pb-sec"><b>GAYA FRAME</b><div class="pb-chips">' + chip('mode', 'alt', '🔀 Selang-seling', c.m === 'alt') + chip('mode', 'pair', '👫 Satu frame berdua', c.m === 'pair') + (RM ? chip('mode', 'room', '🏠 Satu ruangan', c.m === 'room') : '') + '</div></div>' + roomSec('bg') +
      '<div class="pb-sec"><b>TEMA</b><div class="pb-chips">' + Object.keys(THEMES).map(k => chip('theme', k, THEMES[k].e + ' ' + THEMES[k].n, c.t === k)).join('') + '</div></div>' +
      '<div class="pb-sec"><b>FILTER</b><div class="pb-chips">' + Object.keys(FILTERS).map(k => chip('filt', k, FILTERS[k].n, c.f === k)).join('') + '</div></div>' +
      (c.m === 'room' ? '' : accSetup()) + miniGrid(c) + '<div class="pb-sum">' + cells + ' frame · ' + rd + '× jepret · sekitar ' + Math.max(1, Math.round(rd * 11 / 60 * 10) / 10) + ' menit</div>' +
      (n ? '' : '<p style="color:#ffb9a6">Masuk room bareng dulu untuk mengajak pasangan.</p>') +
      '<div class="pb-row">' + (n ? btn('inv', 'Ajak foto bareng') : '') + btn('close', 'Tutup', 1) + '</div>';
  }

  function render() {
    if (S.ov === 'confirm' && S.open) { showConfirm(); return; }
    const st = showStage();
    $('pb-stage').classList.toggle('on', st); cd.style.display = st ? 'none' : '';
    $('pb-r').textContent = st ? (S.phase === 'cam' ? 'siap-siap' : 'Foto ' + Math.min(S.rounds, S.r + 1) + '/' + S.rounds) : S.phase === 'end' ? 'hasil' : 'siap';
    if (st) { renderStage(); fxSync(); return; }
    let h = '';
    if (S.ov === 'confirm') h = '<h3>Keluar dari photobooth?</h3><p>Sesi foto berhenti untuk kalian berdua.</p><div class="pb-row">' + btn('stay', 'Lanjut foto') + btn('quit', 'Keluar', 1) + '</div>';
    else if (S.phase === 'end') {
      if (S.invite) h = '<h3>Foto lagi?</h3><p>' + esc(S.invite.name) + ' mengajak photobooth ' + esc(cfgText(S.invite.cfg)) + '.</p><div class="pb-row">' + btn('acc', 'Terima') + btn('close', 'Tutup', 1) + '</div>';
      else if (!S.out) h = '<div style="font-size:40px">🙈</div><h3>Belum ada foto</h3><p>' + esc(S.note || 'Sesi photobooth berakhir sebelum ada foto yang masuk.') + '</p><div class="pb-row">' + btn('inv', '🔁 Coba lagi') + btn('close', 'Tutup', 1) + '</div>';
      else {
        const c = S.cfg;
        h = '<div class="pb-tag">HASIL FOTO KALIAN 💞</div>' + (S.note ? '<p>' + esc(S.note) + '</p>' : '') + '<div class="pb-out" id="pb-out"></div>' + roomSec('rbg') +
          '<div class="pb-sec"><b>GANTI TEMA</b><div class="pb-chips">' + Object.keys(THEMES).map(k => chip('rtheme', k, THEMES[k].e + ' ' + THEMES[k].n, c.t === k)).join('') + '</div></div>' +
          '<div class="pb-sec"><b>GANTI FILTER</b><div class="pb-chips">' + Object.keys(FILTERS).map(k => chip('rfilt', k, FILTERS[k].n, c.f === k)).join('') + '</div></div>' +
          '<div class="pb-row">' + btn('save', '💾 Simpan') + (navigator.share ? btn('share', '📤 Bagikan', 1) : '') + '</div>' +
          '<div class="pb-row">' + btn('inv', '🔁 Foto lagi', 1) + btn('close', 'Tutup', 1) + '</div>';
      }
    } else if (S.phase === 'wait') h = '<h3>Menunggu…</h3><p>Ajakan terkirim (' + esc(cfgText(S.cfg)) + '). Menunggu pasanganmu menerima.</p><div class="pb-row">' + btn('cancel', 'Batal', 1) + '</div>';
    else if (S.phase === 'joining') h = '<h3>Menyambung…</h3><p>Bersiap masuk ke photobooth.</p>';
    else if (S.invite) h = '<div style="font-size:40px">📸</div><h3>Ajakan photobooth!</h3><p>' + esc(S.invite.name) + ' mengajak foto bareng.<br><b>' + esc(cfgText(S.invite.cfg)) + '</b><br>Siapkan wajah dan senyum terbaikmu. Kamu akan diminta izin kamera.</p><div class="pb-row">' + btn('acc', 'Terima') + btn('close', 'Nanti', 1) + '</div>';
    else h = setupHtml();
    cd.innerHTML = h;
    if (S.phase === 'end' && !S.invite && S.out && $('pb-out')) $('pb-out').appendChild(S.out);
  }

  function renderStage() {
    const p = S.phase, rev = $('pb-rev'), ct = $('pb-ct'), sm = $('pb-sm');
    vid.classList.toggle('mir', S.facing === 'user');
    const pose = S.poses[S.r] || POSES[0];
    $('pb-pose').innerHTML = p === 'cam' ? '<small>KAMERA</small><b>Mengaktifkan kamera…</b>' :
      '<small>JEPRETAN ' + (S.r + 1) + ' DARI ' + S.rounds + '</small><b>' + esc(pose[0]) + '</b>';
    rev.classList.toggle('on', p === 'reveal' && !isRoom());
    cam.classList.toggle('room', isRoom());
    if (p !== 'count') ct.textContent = '';
    sm.textContent = p === 'reveal' && isRoom() ? 'Cekrek! 💖' : p === 'cam' ? (S.meReady ? (isRoom() && S.opReady ? 'Menyambungkan kalian ke ruangan…' : 'Menunggu ' + S.opp.name + ' siap…') : 'Izinkan akses kamera saat diminta') :
      p === 'shot' ? 'Menunggu foto ' + S.opp.name + '…' : p === 'next' ? 'Bersiap jepretan berikutnya…' : p === 'count' ? (S.manual ? 'Berpose dulu, tekan 📸 Jepret kalau sudah siap' : 'Lihat kamera dan berpose!') : '';
    $('pb-shut').style.display = (p === 'count' && S.manual) ? '' : 'none';
    $('pb-man').textContent = '🖐 Manual: ' + (S.manual ? 'Hidup' : 'Mati');
    $('pb-me').textContent = '📷 ' + myName() + ' (kamu)';
    const op = $('pb-op'); op.textContent = (S.opReady ? '✓ ' : '… ') + S.opp.name; op.classList.toggle('ok', !!S.opReady);
    const dots = $('pb-dots'), ph = S.photos;
    dots.innerHTML = Array.from({ length: S.rounds }, (_, i) => '<i class="' + (ph[i] && ph[i].me && (ph[i].op || ph[i].miss) ? 'on' : '') + '">📸</i>').join('');
    if (p === 'reveal') {
      const f = S.photos[S.r] || {};
      const mine = f.meUrl || '', theirs = f.opUrl || '';
      rev.innerHTML = '<div class="ok">Cantik & ganteng semua! 💖</div><div class="pp"><div><img alt="" src="' + mine + '"><small>' + esc(myName()) + '</small></div><div>' +
        (theirs ? '<img alt="" src="' + theirs + '">' : '<div style="aspect-ratio:3/4;width:100%;display:grid;place-items:center;font-size:42px;border-radius:14px;background:rgba(255,255,255,.08)">🙈</div>') +
        '<small>' + esc(S.opp.name) + '</small></div></div>';
      fx(rev);
    }
  }
  function fx(host) {
    for (let i = 0; i < 12; i++) {
      const s = document.createElement('span'); s.className = 'pb-fx'; s.textContent = pick(['❤️', '💖', '💗', '💘', '✨', '🌸']);
      s.style.left = (6 + Math.random() * 86) + '%'; s.style.animationDelay = (Math.random() * .6) + 's'; host.appendChild(s); setTimeout(() => s.remove(), 3200);
    }
  }

  cd.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a, v = b.dataset.v, c = S.cfg;
    const set = o => { S.cfg = cleanCfg(Object.assign({}, c, o)); render(); };
    const cap = c.m !== 'alt' ? PAIR_MAX : MAX_CELLS;
    if (a === 'pre') { const p = v.split('x'); set({ c: +p[0], r: +p[1] }); }
    else if (a === 'cm') set({ c: c.c - 1 }); else if (a === 'rm') set({ r: c.r - 1 });
    else if (a === 'cp') { if ((c.c + 1) * c.r > cap) toast('Maksimal ' + cap + ' frame untuk gaya ini'); else set({ c: c.c + 1 }); }
    else if (a === 'rp') { if (c.c * (c.r + 1) > cap) toast('Maksimal ' + cap + ' frame untuk gaya ini'); else set({ r: c.r + 1 }); }
    else if (a === 'mode') set({ m: v }); else if (a === 'bg') set({ bg: v });
    else if (a === 'rbg') { S.cfg = cleanCfg(Object.assign({}, c, { bg: v })); compose(); render(); }
    else if (a === 'theme') set({ t: v }); else if (a === 'filt') set({ f: v });
    else if (a === 'rtheme' || a === 'rfilt') { S.cfg = cleanCfg(Object.assign({}, c, a === 'rtheme' ? { t: v } : { f: v })); compose(); render(); }
    else if (a === 'inv') { if (S.phase === 'end') { S.phase = 'idle'; S.note = ''; S.out = null; render(); } else invite(); } else if (a === 'acc') accept();
    else if (a === 'cancel') { send({ k: 'cx' }); S.phase = 'idle'; render(); }
    else if (a === 'close') { if (S.invite && S.phase === 'end') S.invite = null; closeGame(true); }
    else if (a === 'stay') { S.ov = null; render(); } else if (a === 'quit') closeGame(true);
    else if (a === 'save') save(false); else if (a === 'share') save(true);
  });
  try { S.manual = localStorage.getItem('pbManual') === '1'; } catch (e) { S.manual = false; }
  $('pb-man').addEventListener('click', () => {
    S.manual = !S.manual; try { localStorage.setItem('pbManual', S.manual ? '1' : '0'); } catch (e) {}
    if (S.phase === 'count' && !S.manual) S.cdEnd = performance.now() + CD_PREP + CD_FROM * 1000 + 1000;   // balik ke otomatis -> mulai hitung mundur lagi
    render();
  });
  $('pb-shut').addEventListener('click', () => { if (S.phase === 'count' && S.manual) takePhoto(); });
  $('pb-flip').addEventListener('click', () => { S.facing = S.facing === 'user' ? 'environment' : 'user'; startCamera(true); });

  // ---------- aksesoris (topi, kacamata, syal, gitar, boneka) ----------
  const PFX = window.LNPBFx || null;
  const AS = { sel: [], adj: { dx: 0, dy: 0, s: 1 } };
  let trkSt = 'idle';
  function accLoad() { try { const a = JSON.parse(localStorage.getItem('lnpb_acc') || '[]'); return a.filter(x => x && PFX.byId[x.id]).map(x => ({ id: x.id, v: Math.max(0, x.v | 0) % PFX.byId[x.id].v.length })); } catch (e) { return []; } }
  function accSave() { try { localStorage.setItem('lnpb_acc', JSON.stringify(AS.sel)); } catch (e) {} }
  if (PFX) AS.sel = accLoad();
  function accChips() {
    if (!PFX) return '';
    return PFX.ACC.map(a => { const s = AS.sel.find(x => x.id === a.id); return '<button type="button" class="pb-chip pb-ac' + (s ? ' on' : '') + '" data-acc="' + a.id + '">' + a.e + ' ' + a.n + (s ? '<i class="pb-dot" style="background:' + a.v[s.v][1] + '"></i>' : '') + '</button>'; }).join('') + '<button type="button" class="pb-chip" data-acc="_none">🚫 Lepas</button>';
  }
  function accSetup() { return PFX ? '<div class="pb-sec"><b>AKSESORIS (khusus kameramu)</b><div class="pb-chips" id="pb-acc-s">' + accChips() + '</div><small class="pb-hint">Ketuk lagi untuk ganti warna/model, ketuk sampai lepas. Bisa diganti juga saat kamera menyala.</small></div>' : ''; }
  function trkText() {
    const t = $('pb-trk'), box = $('pb-accs'); if (!t || !box) return;
    box.style.display = PFX ? '' : 'none';
    t.textContent = !AS.sel.length ? 'Pilih aksesoris di atas — seret di kamera untuk menggeser.' : trkSt === 'loading' ? '⏳ Memuat pelacak wajah…' : trkSt === 'ready' ? '✅ Aksesoris mengikuti wajahmu. Seret di kamera untuk geser halus.' : trkSt === 'fail' ? '⚠️ Pelacak wajah tidak tersedia (cek internet). Seret aksesoris di kamera untuk menempatkannya.' : '';
  }
  function accRefresh() {
    [['pb-acc'], ['pb-acc-s']].forEach(p => { const t = $(p[0]); if (t) { const sl = t.scrollLeft; t.innerHTML = accChips(); t.scrollLeft = sl; } });
    trkText();
  }
  function accTap(id) {
    if (!PFX) return;
    if (id === '_none') AS.sel = [];
    else { const a = PFX.byId[id], i = AS.sel.findIndex(x => x.id === id); if (i < 0) AS.sel.push({ id: id, v: 0 }); else if (AS.sel[i].v + 1 >= a.v.length) AS.sel.splice(i, 1); else AS.sel[i].v++; }
    accSave(); accRefresh();
  }
  function fxSync() {
    const F = FILTERS[S.cfg.f]; vid.style.filter = F && F.css !== 'none' ? F.css : '';
    $('pb-accs').style.display = isRoom() ? 'none' : ''; if (!PFX || isRoom()) return; accRefresh();
    PFX.start({ video: vid, canvas: $('pb-ov'), active: () => S.open && showStage() && !isRoom(), facing: () => S.facing, sel: () => AS.sel, adj: () => AS.adj, onState: s => { trkSt = s; trkText(); } });
  }
  ui.addEventListener('click', e => {
    const a = e.target.closest('[data-acc]'); if (a) { accTap(a.dataset.acc); return; }
    const d = e.target.closest('[data-ad]'); if (!d) return; const v = d.dataset.ad;
    if (v === '0') AS.adj = { dx: 0, dy: 0, s: 1 }; else AS.adj.s = Math.max(.5, Math.min(1.8, AS.adj.s * (v === '+' ? 1.08 : 1 / 1.08)));
  });
  (function () {
    const ov = $('pb-ov'); if (!ov || !PFX) return; let d = null;
    ov.addEventListener('pointerdown', e => { if (!AS.sel.length) return; d = { x: e.clientX, y: e.clientY, dx: AS.adj.dx, dy: AS.adj.dy }; try { ov.setPointerCapture(e.pointerId); } catch (_) {} });
    ov.addEventListener('pointermove', e => { if (!d) return; const r = ov.getBoundingClientRect(), k = PFX.W / (r.width || PFX.W); AS.adj.dx = d.dx + (e.clientX - d.x) * k; AS.adj.dy = d.dy + (e.clientY - d.y) * k; });
    const up = () => { d = null; }; ov.addEventListener('pointerup', up); ov.addEventListener('pointercancel', up);
  })();

  // ---------- kamera ----------
  function stopCam() { if (stream) { try { stream.getTracks().forEach(t => t.stop()); } catch (e) {} } stream = null; try { vid.srcObject = null; } catch (e) {} }
  async function startCamera(switching) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return camFail('Kamera belum didukung di perangkat ini.');
    try {
      stopCam();
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: S.facing }, width: { ideal: 960 }, height: { ideal: 1280 } }, audio: false });
      vid.srcObject = stream; await vid.play().catch(() => {});
      if (L.pc) L.pc.getSenders().forEach(x => { if (x.track && x.track.kind === 'video') x.replaceTrack(stream.getVideoTracks()[0]).catch(() => {}); });
      if (!S.meReady) { S.meReady = 1; send({ k: 'rdy', to: S.opp && S.opp.id }); }
      vid.classList.toggle('mir', S.facing === 'user');
      if (!switching) tryStart();
    } catch (e) {
      camFail(e && e.name === 'NotAllowedError' ? 'Izin kamera ditolak. Izinkan kamera di pengaturan untuk aplikasi/situs ini, lalu coba lagi.' :
        'Kamera tidak bisa dipakai. Pastikan tidak sedang dipakai aplikasi lain (misalnya video call).');
    }
  }
  function camFail(msg) { if (S.opp) send({ k: 'bye', to: S.opp.id }); finishGame(msg, true); }

  // ---------- preview live "satu ruangan" ----------
  const L = { pc: null, q: [], ok: false, peerOk: false, model: false, mir: true, since: 0, gaveUp: false, id: 0, timer: 0 };
  function linkStop() {
    L.id++; if (L.pc) { try { L.pc.close(); } catch (e) {} }
    clearTimeout(L.timer); Object.assign(L, { pc: null, q: [], ok: false, peerOk: false, mir: true, since: 0, gaveUp: false });
    try { rv.srcObject = null; } catch (e) {}
  }
  function liveCheck() {
    if (L.ok || !L.model || !rv.videoWidth || !S.opp) return;
    L.ok = true; send({ k: 'live', to: S.opp.id }); tryStart();
  }
  async function linkMake() {
    const id = L.id;
    let ice = [{ urls: 'stun:stun.l.google.com:19302' }];
    try { if (typeof getIceServers === 'function') ice = await getIceServers(); } catch (e) {}
    if (id !== L.id || !stream) return null;
    const pc = new RTCPeerConnection({ iceServers: ice }), to = S.opp.id;
    stream.getVideoTracks().forEach(t => pc.addTrack(t, stream));
    pc.onicecandidate = e => { if (e.candidate && id === L.id) send({ k: 'sig', to, ice: e.candidate.toJSON() }); };
    pc.ontrack = e => { if (id !== L.id) return; rv.srcObject = e.streams[0] || new MediaStream([e.track]); rv.play().catch(() => {}); };
    L.pc = pc; return pc;
  }
  async function linkOffer() {
    if (L.since) return; L.since = performance.now();
    try {
      const pc = await linkMake(); if (!pc) return;
      await pc.setLocalDescription(await pc.createOffer());
      send({ k: 'sig', to: S.opp.id, sdp: { type: 'offer', sdp: pc.localDescription.sdp } });
    } catch (e) { console.warn('preview live gagal', e); }
  }
  let sigChain = Promise.resolve();
  function linkSignal(d) {
    const id = L.id;
    sigChain = sigChain.then(async () => {
      if (id !== L.id || !S.opp) return;
      if (d.sdp && d.sdp.type === 'offer' && S.role === 1) {
        const pc = await linkMake(); if (!pc) return;
        await pc.setRemoteDescription(d.sdp);
        await pc.setLocalDescription(await pc.createAnswer());
        send({ k: 'sig', to: S.opp.id, sdp: { type: 'answer', sdp: pc.localDescription.sdp } });
      } else if (d.sdp && d.sdp.type === 'answer' && L.pc) await L.pc.setRemoteDescription(d.sdp);
      else if (d.ice) L.q.push(d.ice);
      if (L.pc && L.pc.remoteDescription) while (L.q.length) await L.pc.addIceCandidate(L.q.shift()).catch(() => {});
    }).catch(e => console.warn('sinyal preview', e));
  }
  function paint() {
    if (!S.open || !isRoom() || !inGame() || !S.opp) return;
    liveCheck();
    if (S.phase !== 'shot' && S.phase !== 'reveal') {   // saat dijepret, gambar dibekukan sebentar
      const F = FILTERS[S.cfg.f]; lv.style.filter = F && F.css !== 'none' ? F.css : '';
      try {
        const me = L.model && RM.matte(vid, S.facing === 'user'), op = L.model && RM.matte(rv, L.mir);
        const a = me ? { cv: me } : null, b = op ? { cv: op } : null;
        RM.scene(640, 480, S.cfg.bg, S.role === 0 ? a : b, S.role === 0 ? b : a, lv);
        const g = lv.getContext('2d'); g.font = '700 18px system-ui,sans-serif'; g.textAlign = 'center'; g.fillStyle = '#fff'; g.shadowColor = '#000'; g.shadowBlur = 6;
        if (!b) g.fillText(L.gaveUp ? 'Preview pasangan tidak tersambung' : 'Menunggu ' + S.opp.name + ' masuk ruangan…', S.role === 0 ? 455 : 185, 200);
        g.shadowBlur = 0;
      } catch (e) { console.warn('preview', e); }
    }
    clearTimeout(L.timer); L.timer = setTimeout(paint, 60);
  }

  // ---------- jalannya game ----------
  function invite() {
    S.cfg = cleanCfg(S.cfg); send({ k: 'inv', n: myName(), cfg: S.cfg }); S.phase = 'wait'; S.waitT = performance.now() + 25000; S.invite = null; render();
  }
  function accept() { const iv = S.invite; if (!iv) return; send({ k: 'acc', to: iv.id, n: myName() }); S.phase = 'joining'; S.joinT = performance.now() + 5000; render(); }
  function begin(oppId, oppName, role, seed, cfg) {
    S.opp = { id: oppId, name: String(oppName || 'Pasangan').slice(0, 14) }; S.role = role; S.names[role] = myName(); S.names[1 - role] = S.opp.name;
    S.cfg = cleanCfg(cfg); S.seed = seed >>> 0; S.rounds = roundsOf(S.cfg);
    const rnd = mulberry(S.seed), idx = POSES.map((_, i) => i);
    for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = idx[i]; idx[i] = idx[j]; idx[j] = t; }
    S.poses = Array.from({ length: S.rounds }, (_, i) => POSES[idx[i % idx.length]]);
    S.r = 0; S.photos = []; S.rx = {}; S.meReady = 0; S.opReady = 0; S.invite = null; S.note = ''; S.ov = null; S.out = null; S.miss = 0; S.facing = 'user';
    S.lastMsg = performance.now(); S.camAt = performance.now() + 25000;
    S.open = true; ui.classList.add('on'); S.phase = 'cam'; render(); startCamera(false);
    linkStop(); sigChain = Promise.resolve();
    if (isRoom()) {
      S.camAt = performance.now() + 60000;
      RM.load().then(() => { L.model = true; }).catch(() => toast('Penghapus latar gagal dimuat, cek internet'));
      paint();
    }
  }
  function tryStart() {
    if (S.phase !== 'cam' || S.role !== 0 || !S.meReady || !S.opReady) return;
    if (isRoom() && !L.gaveUp) { linkOffer(); if (!(L.ok && L.peerOk)) return; }   // tunggu sampai kalian berdua kelihatan
    goRound(0, true);
  }
  function goRound(r, announce) { if (announce) send({ k: 'go', to: S.opp.id, r }); startRound(r); }
  const CD_FROM = 5, CD_PREP = 2000;   // jeda siap-siap 2 detik, lalu hitung mundur 5-4-3-2-1
  function startRound(r) {
    S.r = r; S.phase = 'count'; S.cdEnd = performance.now() + CD_PREP + CD_FROM * 1000 + 1000; S.photos[r] = S.photos[r] || {}; render();
  }
  function takePhoto() {
    const cv = document.createElement('canvas'); cv.width = CAP_W; cv.height = CAP_H; const g = cv.getContext('2d');
    const vw = vid.videoWidth, vh = vid.videoHeight;
    if (vw && vh) {
      const ta = CAP_W / CAP_H, va = vw / vh; let sw = vw, sh = vh, sx = 0, sy = 0;
      if (va > ta) { sw = vh * ta; sx = (vw - sw) / 2; } else { sh = vw / ta; sy = (vh - sh) / 2; }
      g.save(); if (S.facing === 'user') { g.translate(CAP_W, 0); g.scale(-1, 1); } g.drawImage(vid, sx, sy, sw, sh, 0, 0, CAP_W, CAP_H); g.restore();
    } else { g.fillStyle = '#ffb7d3'; g.fillRect(0, 0, CAP_W, CAP_H); g.font = '120px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🙈', CAP_W / 2, CAP_H / 2); }
    try { if (PFX && AS.sel.length && !isRoom()) PFX.burn(g, AS.sel, AS.adj, vid, S.facing); } catch (e) {}
    const hi = S.cfg.m === 'room', nw = hi ? 420 : NET_W, nh = hi ? 560 : NET_H;
    const sc = document.createElement('canvas'); sc.width = nw; sc.height = nh; sc.getContext('2d').drawImage(cv, 0, 0, nw, nh);
    const url = sc.toDataURL('image/jpeg', hi ? .8 : NET_Q);
    const f = S.photos[S.r] = S.photos[S.r] || {}; f.me = cv; f.meUrl = url;
    const fl = $('pb-fl'); fl.classList.remove('go'); void fl.offsetWidth; fl.classList.add('go');
    S.phase = 'shot'; S.shotAt = performance.now(); render(); sendPhoto(S.r, url); check();
  }
  function sendPhoto(r, url) {
    const b64 = url.split(',')[1] || '', n = Math.ceil(b64.length / CHUNK);
    for (let i = 0; i < n; i++) send({ k: 'pc', to: S.opp.id, r, i, n, d: b64.slice(i * CHUNK, (i + 1) * CHUNK) });
  }
  function gotChunk(d) {
    const r = d.r | 0, i = d.i | 0, n = d.n | 0;
    if (r < 0 || r >= S.rounds || n < 1 || n > 24 || i < 0 || i >= n || typeof d.d !== 'string' || d.d.length > CHUNK + 50 || !/^[A-Za-z0-9+\/=]*$/.test(d.d)) return;
    const f = S.photos[r] = S.photos[r] || {}; if (f.op) return;
    const b = S.rx[r] = S.rx[r] || { n, parts: {}, got: 0 };
    if (b.n !== n || b.parts[i] !== undefined) return;
    b.parts[i] = d.d; b.got++;
    if (b.got === n) {
      let s = ''; for (let k = 0; k < n; k++) s += b.parts[k];
      const url = 'data:image/jpeg;base64,' + s, im = new Image();
      im.onload = () => { f.op = im; f.opUrl = url; delete S.rx[r]; if (S.phase === 'end') compose(); check(); if (S.phase === 'reveal' && S.r === r) render(); };
      im.onerror = () => { delete S.rx[r]; };
      im.src = url;
    }
  }
  function check() {
    const f = S.photos[S.r];
    if (S.phase === 'shot' && f && f.me && f.op) toReveal();
  }
  function toReveal() { S.phase = 'reveal'; S.revEnd = performance.now() + 3000; render(); }
  function finishGame(note, noPhotos) {
    stopCam(); linkStop(); S.phase = 'end'; S.note = note || ''; S.ov = null; S.out = null;
    const have = S.photos.some(f => f && f.me);
    if (have && !noPhotos) compose(); else if (!have) S.note = S.note || 'Belum ada foto yang berhasil diambil.';
    ui.classList.add('on'); render();
  }

  // ---------- gabung foto jadi grid ----------
  function rr(g, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function cover(g, im, x, y, w, h) {
    const iw = im.width || im.naturalWidth, ih = im.height || im.naturalHeight; if (!iw || !ih) return;
    const ta = w / h, ia = iw / ih; let sw = iw, sh = ih, sx = 0, sy = 0;
    if (ia > ta) { sw = ih * ta; sx = (iw - sw) / 2; } else { sh = iw / ta; sy = (ih - sh) * 0.4; }
    g.drawImage(im, sx, sy, sw, sh, x, y, w, h);
  }
  const photoOf = (r, role) => { const f = S.photos[r]; if (!f) return null; return role === S.role ? f.me : f.op; };
  function drawPhoto(g, im, x, y, w, h, F) {
    if (!im) { g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(x, y, w, h); g.fillStyle = '#999'; g.font = Math.round(h * .28) + 'px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🙈', x + w / 2, y + h / 2); return; }
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    if (canFilter) { g.filter = F.css; cover(g, im, x, y, w, h); g.filter = 'none'; }
    else {
      cover(g, im, x, y, w, h);
      if (F.gray) { g.globalCompositeOperation = 'saturation'; g.fillStyle = '#808080'; g.fillRect(x, y, w, h); }
      else if (F.tint) { g.globalCompositeOperation = 'soft-light'; g.fillStyle = F.tint; g.fillRect(x, y, w, h); }
      g.globalCompositeOperation = 'source-over';
    }
    if (F.glow && canFilter) { g.globalAlpha = F.glow; g.globalCompositeOperation = 'screen'; g.filter = 'blur(' + Math.max(3, Math.round(w * .03)) + 'px) brightness(1.25)'; cover(g, im, x, y, w, h); g.filter = 'none'; g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
    if (F.ov) { const q = g.createLinearGradient(x, y, x, y + h); q.addColorStop(0, F.ov[0]); q.addColorStop(1, F.ov[1]); g.globalCompositeOperation = F.ov[2] || 'soft-light'; g.fillStyle = q; g.fillRect(x, y, w, h); g.globalCompositeOperation = 'source-over'; }
    if (F.grain && grainCv) { g.globalAlpha = F.grain; g.globalCompositeOperation = 'overlay'; g.fillStyle = g.createPattern(grainCv, 'repeat'); g.fillRect(x, y, w, h); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
    if (F.vig) { const q = g.createRadialGradient(x + w / 2, y + h / 2, Math.min(w, h) * .3, x + w / 2, y + h / 2, Math.max(w, h) * .75); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(1, 'rgba(0,0,0,' + F.vig + ')'); g.fillStyle = q; g.fillRect(x, y, w, h); }
    g.restore();
  }
  function emoji(g, ch, x, y, size, rot, alpha) {
    g.save(); g.globalAlpha = alpha == null ? 1 : alpha; g.translate(x, y); g.rotate(rot || 0); g.font = Math.round(size) + 'px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch, 0, 0); g.restore();
  }
  // hapus latar di belakang layar; setelah selesai, hasil digambar ulang
  function cutLater(r, role) {
    const f = S.photos[r], im = photoOf(r, role); if (!f || !im) return;
    f.cut = f.cut || {}; if (f.cut[role] !== undefined) return;
    f.cut[role] = null;   // sedang diproses
    const photos = S.photos, redo = () => { if (photos === S.photos && S.phase === 'end' && S.out) compose(); };
    RM.cut(im).then(p => { f.cut[role] = p; redo(); }).catch(() => { f.cut[role] = false; toast('Latar belum bisa dihapus di salah satu foto, ditampilkan apa adanya'); redo(); });
  }
  function drawRoom(g, k, x, y, w, h, F) {
    cutLater(k, 0); cutLater(k, 1);
    const f = S.photos[k], a = f && f.cut && f.cut[0], b = f && f.cut && f.cut[1];
    if (a && b) drawPhoto(g, RM.scene(w, h, S.cfg.bg, a, b), x, y, w, h, F);
    else { drawPhoto(g, photoOf(k, 0), x, y, w / 2, h, F); drawPhoto(g, photoOf(k, 1), x + w / 2, y, w / 2, h, F); }
  }
  function compose() {
    const c = S.cfg, T = THEMES[c.t], F = FILTERS[c.f], room = c.m === 'room', pair = c.m === 'pair' || room, cells = cellsOf(c);
    const pad = T.pad != null ? T.pad : 44, gap = T.gap || 26, aspect = room ? 4 / 3 : T.asp && !pair ? T.asp : pair ? 3 / 2 : 3 / 4;
    let cw = Math.floor((1400 - pad * 2 - gap * (c.c - 1)) / c.c); cw = Math.min(cw, T.cwMax || (pair ? 720 : 480));
    const ch = Math.round(cw / aspect), W = pad * 2 + cw * c.c + gap * (c.c - 1), foot = Math.max(150, Math.round(W * .17));
    const H = pad + ch * c.r + gap * (c.r - 1) + foot;
    const cv = S.out && S.out.tagName === 'CANVAS' ? S.out : document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, T.bg[0]); bg.addColorStop(1, T.bg[1]); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const rnd = mulberry(S.seed + 17);
    if (PAT[T.pat]) PAT[T.pat](g, W, H, T, mulberry(S.seed + 99));
    // pola emoji kecil di latar
    if (T.st.length) for (let i = 0; i < 26; i++) emoji(g, pick2(T.st, rnd), rnd() * W, rnd() * H, 26 + rnd() * 22, (rnd() - .5) * .8, T.mono ? .12 : .2);
    const rad = T.rad != null ? T.rad : T.mono ? 6 : 26, rects = [];
    for (let k = 0; k < cells; k++) {
      const col = k % c.c, row = Math.floor(k / c.c), x = pad + col * (cw + gap), y = pad + row * (ch + gap);
      frameBox(g, T, x, y, cw, ch, rad, gap); rects.push({ x, y, w: cw, h: ch });
      g.save(); rr(g, x, y, cw, ch, rad); g.clip();
      if (room) drawRoom(g, k, x, y, cw, ch, F);
      else if (pair) {
        const hw = cw / 2; drawPhoto(g, photoOf(k, 0), x, y, hw, ch, F); drawPhoto(g, photoOf(k, 1), x + hw, y, hw, ch, F);
      } else if (cells % 2 === 1 && k === cells - 1) {
        const rd = S.rounds - 1, hh = ch / 2; drawPhoto(g, photoOf(rd, 0), x, y, cw, hh, F); drawPhoto(g, photoOf(rd, 1), x, y + hh, cw, hh, F);
      } else drawPhoto(g, photoOf(Math.floor(k / 2), k % 2), x, y, cw, ch, F);
      g.restore();
      // hati di sambungan dua foto
      if (room) { /* tanpa hati di tengah */ }
      else if (pair) { g.save(); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 10; emoji(g, T.mono ? '♡' : '💗', x + cw / 2, y + ch / 2, cw * .12, 0, 1); g.restore(); }
      else if (cells % 2 === 1 && k === cells - 1) { g.save(); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 10; emoji(g, T.mono ? '♡' : '💗', x + cw / 2, y + ch / 2, cw * .16, 0, 1); g.restore(); }
      frameTop(g, T, x, y, cw, ch);
      // stiker lucu di sudut frame
      const sr = mulberry(S.seed + k * 7919 + 3), n = T.mono || !T.st.length ? 0 : 1 + (sr() > .45 ? 1 : 0);
      for (let s = 0; s < n; s++) {
        const corner = Math.floor(sr() * 4), sx = x + (corner % 2 ? cw : 0) + (sr() - .5) * 10, sy = y + (corner < 2 ? 0 : ch) + (sr() - .5) * 10;
        g.save(); g.shadowColor = 'rgba(0,0,0,.3)'; g.shadowBlur = 8; emoji(g, pick2(T.st, sr), sx, sy, Math.min(cw, ch) * .24, (sr() - .5) * .7, 1); g.restore();
      }
    }
    // footer
    const fy = pad + ch * c.r + gap * (c.r - 1), cy = fy + foot / 2 + 4, fs = Math.round(W * .056);
    if (T.footer) T.footer(g, W, H, fy, foot, S, T, pad); else {
    g.fillStyle = T.ink; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '800 ' + fs + 'px system-ui,"Segoe UI",Roboto,sans-serif';
    const nm = (S.names[0] || 'Kamu') + '  ' + (T.mono ? '♡' : '💞') + '  ' + (S.names[1] || 'Dia'); g.fillText(nm, W / 2, cy - fs * .35, W - pad);
    g.globalAlpha = .75; g.font = '600 ' + Math.round(fs * .52) + 'px system-ui,"Segoe UI",Roboto,sans-serif';
    let ds = ''; try { ds = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) {}
    g.fillText(ds + ' · LNMusic Photobooth', W / 2, cy + fs * .75, W - pad); g.globalAlpha = 1;
    }
    if (T.deco) { try { T.deco(g, W, H, rects, fy, foot, mulberry(S.seed + 555), pad); } catch (e) {} }
    S.out = cv; return cv;
  }
  function pick2(a, rnd) { return a[Math.floor(rnd() * a.length)]; }

  // ---------- simpan ----------
  async function save(share) {
    if (!S.out) return;
    try {
      const blob = await new Promise(res => S.out.toBlob(res, 'image/jpeg', .93)); if (!blob) throw 0;
      const name = 'LNMusic-Photobooth-' + Date.now() + '.jpg';
      let file = null; try { file = new File([blob], name, { type: 'image/jpeg' }); } catch (e) {}
      if (file && navigator.canShare && navigator.canShare({ files: [file] }) && (share || isNative())) {
        try { await navigator.share({ files: [file], title: 'Photobooth LNMusic' }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
      }
      const url = URL.createObjectURL(blob);
      if (isNative()) { showBig(S.out.toDataURL('image/jpeg', .93), true); return; }
      const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000); toast('💾 Foto disimpan ke folder Download');
    } catch (e) { try { showBig(S.out.toDataURL('image/jpeg', .93), false); } catch (e2) { toast('Gagal menyimpan foto'); } }
  }
  function showBig(url, native) {
    big.innerHTML = '<p>' + (native ? 'Tekan dan tahan foto, lalu pilih Simpan/Unduh gambar. Atau screenshot layar ini.' : 'Tekan dan tahan foto untuk menyimpannya.') + '</p><img alt="Hasil photobooth" src="' + url + '"><div class="pb-row">' + btn('bigx', 'Tutup', 1) + '</div>';
    big.classList.add('on');
  }
  big.addEventListener('click', e => { if (e.target.closest('[data-a="bigx"]')) { big.classList.remove('on'); big.innerHTML = ''; } });

  // ---------- jaringan ----------
  window.lnPhotoRecv = function (d) {
    if (!d || d.from === myId()) return;
    const now = performance.now(), mine = !d.to || d.to === myId();
    if (d.k === 'inv') {
      if (S.phase === 'idle' || S.phase === 'end') {
        S.invite = { id: d.from, name: String(d.n || 'Teman').slice(0, 14), cfg: cleanCfg(d.cfg), at: now };
        toast('📸 ' + S.invite.name + ' mengajak photobooth! Buka card di room'); if (S.open) render(); refreshCard();
      }
      return;
    }
    if (d.k === 'cx') { if (S.invite && S.invite.id === d.from) { S.invite = null; if (S.open) render(); refreshCard(); } return; }
    if (d.k === 'acc') { if (mine && S.phase === 'wait') { const seed = (Math.random() * 4294967295) >>> 0, cfg = S.cfg; send({ k: 'beg', to: d.from, seed, n: myName(), cfg }); begin(d.from, d.n, 0, seed, cfg); } return; }
    if (d.k === 'beg') { if (mine && S.phase === 'joining') begin(d.from, d.n, 1, d.seed, d.cfg); return; }
    if (d.k === 'hb' && !mine) { S.seen[d.from] = now; return; }
    if (!mine || !S.opp || d.from !== S.opp.id) return;
    S.lastMsg = now;
    if (d.k === 'sig') { if (inGame() && isRoom()) linkSignal(d); }
    else if (d.k === 'live') { L.peerOk = true; tryStart(); }
    else if (d.k === 'hb') { L.mir = d.fm !== 0; if (d.rdy && !S.opReady) { S.opReady = 1; tryStart(); if (S.phase === 'cam') render(); } }
    else if (d.k === 'rdy') { S.opReady = 1; tryStart(); if (S.phase === 'cam') render(); }
    else if (d.k === 'go') { const r = d.r | 0; if (S.role === 1 && r >= 0 && r < S.rounds && (S.phase === 'cam' || r > S.r || S.phase === 'next')) startRound(r); }
    else if (d.k === 'pc') gotChunk(d);
    else if (d.k === 'bye') { if (inGame()) { finishGame(S.photos.some(f => f && f.me) ? 'Pasanganmu keluar dari photobooth. Ini foto yang sempat diambil.' : 'Pasanganmu keluar dari photobooth.'); toast('Pasangan keluar dari photobooth'); } }
  };
  window.addEventListener('pagehide', () => { if (inGame() && S.opp) send({ k: 'bye', to: S.opp.id }); stopCam(); });

  // ---------- timer ----------
  setInterval(() => {
    if (!S.open) return; const now = performance.now();
    if (S.phase === 'count' && S.manual) { $('pb-ct').textContent = ''; }   // mode manual: tunggu tombol jepret
    else if (S.phase === 'count') {
      const left = S.cdEnd - now, ct = $('pb-ct');
      if (left > 0) {
        const n = Math.ceil((left - 1000) / 1000);
        if (n >= 1 && n <= CD_FROM) { if (ct.textContent !== String(n)) { ct.textContent = n; ct.classList.remove('pop'); void ct.offsetWidth; ct.classList.add('pop'); } }
        else if (n < 1) { if (ct.textContent !== '📸') { ct.textContent = '📸'; ct.classList.remove('pop'); void ct.offsetWidth; ct.classList.add('pop'); } }
        else ct.textContent = '';
      } else { ct.textContent = ''; takePhoto(); }
    }
  }, 100);
  setInterval(() => {
    if (!S.open) return; const now = performance.now();
    if (S.phase === 'shot') {
      if (S.role === 0 && now - S.shotAt > 45000) { const f = S.photos[S.r]; if (f && !f.op) { f.miss = 1; S.miss++; toReveal(); } }
      else if (S.role === 1 && now - S.shotAt > 60000) finishGame('Koneksi pasanganmu terputus.');
    } else if (S.phase === 'reveal' && now >= S.revEnd) {
      if (S.r + 1 >= S.rounds) finishGame(S.miss ? 'Beberapa foto pasangan tidak masuk, tapi kenangannya tetap manis 💞' : 'Selesai! Semua jepretan sudah masuk 💞');
      else if (S.role === 0) goRound(S.r + 1, true);
      else { S.phase = 'next'; S.nextAt = now + 12000; render(); }
    } else if (S.phase === 'next' && now > S.nextAt) finishGame('Koneksi pasanganmu terputus.');
    else if (S.phase === 'cam' && now > S.camAt) { if (S.opp) send({ k: 'bye', to: S.opp.id }); finishGame('Pasangan belum siap. Coba ajak lagi.', true); }
    if (inGame()) {
      send({ k: 'hb', to: S.opp.id, rdy: S.meReady ? 1 : 0, fm: S.facing === 'user' ? 1 : 0 });
      if (isRoom() && S.phase === 'cam' && S.role === 0 && L.since && !L.gaveUp && now - L.since > 20000) { L.gaveUp = true; toast('Preview live belum tersambung, lanjut foto saja'); tryStart(); }
      if (now - S.lastMsg > 15000) { finishGame(S.photos.some(f => f && f.me) ? 'Koneksi pasanganmu terputus. Ini foto yang sempat diambil.' : 'Koneksi pasanganmu terputus.', !S.photos.some(f => f && f.me)); toast('Koneksi pasangan terputus'); }
    }
    if (S.phase === 'wait' && now > S.waitT) { S.phase = 'idle'; render(); }
    if (S.phase === 'joining' && now > S.joinT) { S.phase = 'idle'; toast('Ajakan sudah kedaluwarsa'); render(); }
    const pn = peerOpen().length; if (pn !== S._n) { S._n = pn; if (S.phase === 'idle') render(); }
  }, 1000);

  // ---------- buka / tutup ----------
  function openGame(auto) {
    S.open = true; ui.classList.add('on');
    if (inGame()) { render(); return; }
    if (S.phase !== 'end' && S.phase !== 'wait' && S.phase !== 'joining') S.phase = 'idle';
    render(); if (auto && S.invite && (S.phase === 'idle' || S.phase === 'end')) accept();
  }
  function closeGame(force) {
    if (!S.open) return;
    if (!force && (inGame() || S.ov === 'confirm')) { S.ov = 'confirm'; ui.classList.add('on'); showConfirm(); return; }
    if (inGame() && S.opp) send({ k: 'bye', to: S.opp.id });
    if (S.phase === 'wait') send({ k: 'cx' });
    stopCam(); linkStop(); big.classList.remove('on');
    S.open = false; S.phase = 'idle'; S.ov = null; S.opp = null; S.note = ''; S.photos = []; S.rx = {}; S.out = null; S.meReady = 0; S.opReady = 0;
    ui.classList.remove('on'); render(); refreshCard();
  }
  function showConfirm() {
    $('pb-stage').classList.remove('on'); cd.style.display = '';
    cd.innerHTML = '<h3>Keluar dari photobooth?</h3><p>Sesi foto berhenti untuk kalian berdua.</p><div class="pb-row">' + btn('stay', 'Lanjut foto') + btn('quit', 'Keluar', 1) + '</div>';
  }
  window.lnPhotoBack = () => {
    if (big.classList.contains('on')) { big.classList.remove('on'); big.innerHTML = ''; return true; }
    if (!S.open) return false;
    if (S.ov === 'confirm') { S.ov = null; render(); } else closeGame(false); return true;
  };
  $('pb-x').addEventListener('click', () => closeGame(false));
  window.addEventListener('keydown', e => { if (S.open && e.key === 'Escape') { e.preventDefault(); window.lnPhotoBack(); } }, true);

  // ---------- kartu di dalam room ----------
  const busy = () => { const t = performance.now(); return Object.keys(S.seen).some(id => t - S.seen[id] < 4000); };
  function refreshCard() {
    const c = $('pb-card'); if (!c) return;
    if (S.invite && performance.now() - S.invite.at > 30000 && S.phase === 'idle') S.invite = null;
    const tx = c.querySelector('small'), bt = c.querySelector('button'), on = inGame() || S.phase === 'wait' || S.phase === 'joining';
    if (on) { tx.textContent = 'Photobooth sedang berjalan.'; bt.textContent = 'Lanjut'; }
    else if (S.invite) { tx.textContent = S.invite.name + ' mengajak foto bareng (' + S.invite.cfg.c + '×' + S.invite.cfg.r + ')'; bt.textContent = 'Gabung'; }
    else if (busy()) { tx.textContent = 'Temanmu lagi foto. Tunggu selesai ya.'; bt.textContent = 'Ajak'; }
    else { tx.textContent = 'Foto bareng pakai kamera masing-masing, pilih grid & tema, lalu simpan.'; bt.textContent = 'Main'; }
    c.classList.toggle('pulse', !on && !!S.invite);
  }
  function ensureCard() {
    if ($('pb-card')) { refreshCard(); return; }
    const ra = $('room-active-area'); if (!ra || !ra.firstElementChild) return;
    const c = document.createElement('div'); c.id = 'pb-card';
    c.innerHTML = '<span class="ic">📸</span><span class="tx"><b>Photobooth Berdua</b><small></small></span><button type="button">Main</button>';
    const ref = $('pn-card') || $('fl-card') || $('ld-card') || ra.firstElementChild; ref.insertAdjacentElement('afterend', c);
    c.querySelector('button').addEventListener('click', () => openGame(!!S.invite));
    refreshCard();
  }
  lnPoll(ensureCard, 1500); ensureCard();
})();
