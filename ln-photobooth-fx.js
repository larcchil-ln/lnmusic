/* LNMusic Photobooth FX — aksesoris realistis (topi koboi, kacamata, syal rajut, gitar, boneka kucing & beruang)
   - Tiap aksesoris digambar sekali jadi "sprite" berlapis bayangan, tekstur & kilau, lalu ditempel mengikuti wajah.
   - Posisi otomatis memakai MediaPipe FaceLandmarker (sama seperti efek wajah di video call). Kalau gagal dimuat /
     offline, aksesoris tetap muncul di posisi default dan bisa digeser manual dengan jari.
   - Aksesoris ikut "dibakar" ke foto saat jepret, jadi pasangan juga melihatnya di hasil akhir. */
(function () {
  'use strict';
  if (window.LNPBFx) return;
  const TAU = Math.PI * 2, CW = 480, CH = 640;

  // ---------- util ----------
  function rnd(seed) { let a = seed | 0; return function () { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function mk(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
  function lin(g, x0, y0, x1, y1, st) { const q = g.createLinearGradient(x0, y0, x1, y1); st.forEach(s => q.addColorStop(s[0], s[1])); return q; }
  function rad(g, x0, y0, r0, x1, y1, r1, st) { const q = g.createRadialGradient(x0, y0, r0, x1, y1, r1); st.forEach(s => q.addColorStop(s[0], s[1])); return q; }
  function shade(hex, a) { const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = n >> 8 & 255, b = n & 255; const t = a < 0 ? 0 : 255, p = Math.abs(a); r = Math.round(r + (t - r) * p); g = Math.round(g + (t - g) * p); b = Math.round(b + (t - b) * p); return 'rgb(' + r + ',' + g + ',' + b + ')'; }
  function lum(hex) { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * .3 + (n >> 8 & 255) * .59 + (n & 255) * .11) / 255; }

  // ---------- katalog ----------
  const ACC = [
    { id: 'hat', n: 'Topi Koboi', e: '🤠', v: [['Cokelat', '#8b5a2b', '#8b5a2b'], ['Hitam', '#262322', '#262322'], ['Krem', '#d9bf8a', '#d9bf8a'], ['Merah bata', '#a3262a', '#a3262a']] },
    { id: 'glasses', n: 'Kacamata', e: '🕶️', v: [['Hitam', '#222222', 0], ['Aviator', '#c9a227', 1], ['Bulat', '#7a4a22', 2]] },
    { id: 'scarf', n: 'Syal', e: '🧣', v: [['Merah', '#c62828', '#c62828|#f3ece0'], ['Biru', '#1d4e89', '#1d4e89|#e6eef8'], ['Pink', '#e75480', '#e75480|#fff0f5'], ['Hijau', '#2e7d32', '#2e7d32|#f1e6c8']] },
    { id: 'guitar', n: 'Gitar', e: '🎸', v: [['Sunburst', '#d98c3a', 0], ['Natural', '#e0b370', 1], ['Hitam', '#222222', 2]] },
    { id: 'cat', n: 'Boneka Kucing', e: '🐱', v: [['Oranye', '#e8963a', '#e8963a'], ['Abu', '#9aa1ab', '#9aa1ab'], ['Putih', '#f3efe8', '#f3efe8'], ['Hitam', '#3a3940', '#3a3940']] },
    { id: 'bear', n: 'Boneka Beruang', e: '🧸', v: [['Cokelat', '#a9733f', '#a9733f'], ['Krem', '#e6cfa6', '#e6cfa6'], ['Pink', '#f2a6bf', '#f2a6bf']] }
  ];
  const byId = {}; ACC.forEach(a => { byId[a.id] = a; });
  const ORDER = ['guitar', 'scarf', 'cat', 'bear', 'glasses', 'hat'];   // urutan lapisan (belakang → depan)

  // ---------- tekstur bantu ----------
  function fur(g, cx, cy, R, base, seed, n, len) {
    const r = rnd(seed);
    for (let i = 0; i < n; i++) {
      const a = r() * TAU, d = Math.sqrt(r()) * R, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d, ang = a + (r() - .5) * 1.3, l = len * (.5 + r());
      g.strokeStyle = shade(base, (r() - .5) * .4); g.globalAlpha = .3 + r() * .4; g.lineWidth = 1 + r() * 1.8;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(ang) * l * .5, y + Math.sin(ang) * l * .5 - 2, x + Math.cos(ang) * l, y + Math.sin(ang) * l); g.stroke();
    }
    g.globalAlpha = 1;
  }
  function puff(g, x, y, rx, ry, c, seed, o) {
    o = o || {};
    g.save(); g.translate(x, y); g.scale(1, ry / rx);
    g.shadowColor = 'rgba(0,0,0,.3)'; g.shadowBlur = o.sb == null ? 14 : o.sb; g.shadowOffsetY = 6;
    g.beginPath(); g.arc(0, 0, rx, 0, TAU);
    g.fillStyle = rad(g, -rx * .3, -rx * .38, rx * .08, 0, 0, rx, [[0, shade(c, .4)], [.55, c], [1, shade(c, -.34)]]); g.fill();
    g.shadowColor = 'transparent'; g.clip();
    fur(g, 0, 0, rx, c, seed, Math.round(rx * 3.4), rx * .13);
    g.restore();
    g.save(); g.translate(x, y); g.scale(1, ry / rx); g.beginPath(); g.arc(0, 0, rx - .5, 0, TAU); g.strokeStyle = shade(c, -.5); g.globalAlpha = .3; g.lineWidth = 2; g.stroke(); g.restore();
  }
  function ball(g, x, y, r, c0, c1) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = rad(g, x - r * .3, y - r * .35, r * .1, x, y, r, [[0, c0], [1, c1]]); g.fill(); }
  function eye(g, x, y, r) {
    ball(g, x, y, r, '#5b3a28', '#0d0706');
    g.fillStyle = '#fff'; g.beginPath(); g.arc(x - r * .32, y - r * .36, r * .34, 0, TAU); g.fill();
    g.globalAlpha = .8; g.beginPath(); g.arc(x + r * .3, y + r * .32, r * .15, 0, TAU); g.fill(); g.globalAlpha = 1;
  }
  function blush(g, x, y, r) { g.fillStyle = rad(g, x, y, 0, x, y, r, [[0, 'rgba(255,110,140,.5)'], [1, 'rgba(255,110,140,0)']]); g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
  function felt(g, r, W, H) { for (let i = 0; i < 1100; i++) { g.fillStyle = r() > .5 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.09)'; g.fillRect(r() * W, r() * H, 1.7, 1.7); } }

  // ---------- sprite: boneka ----------
  function plushBody(g, c, seed) {
    puff(g, 280, 505, 150, 125, c, seed + 1);
    g.save(); g.globalAlpha = .9; puff(g, 280, 515, 82, 68, hexMix(c, .4), seed + 2, { sb: 0 }); g.restore();
    puff(g, 138, 470, 52, 78, c, seed + 3); puff(g, 422, 470, 52, 78, c, seed + 4);
  }
  function hexMix(hex, a) { const m = shade(hex, a).match(/\d+/g).map(Number); return '#' + m.map(v => ('0' + v.toString(16)).slice(-2)).join(''); }
  function sprBear(c) {
    const [cv, g] = mk(560, 620), seed = 41; g.lineCap = g.lineJoin = 'round';
    plushBody(g, c, seed);
    puff(g, 150, 118, 64, 64, c, seed + 5); puff(g, 410, 118, 64, 64, c, seed + 6);
    ball(g, 150, 124, 34, hexMix(c, .5), hexMix(c, .1)); ball(g, 410, 124, 34, hexMix(c, .5), hexMix(c, .1));
    puff(g, 280, 265, 175, 160, c, seed + 7);
    puff(g, 280, 318, 84, 64, hexMix(c, .5), seed + 8, { sb: 4 });
    g.save(); g.translate(280, 288); g.scale(1, .72); ball(g, 0, 0, 30, '#5a4033', '#1d120d'); g.restore();
    g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.ellipse(270, 280, 9, 5, -.4, 0, TAU); g.fill();
    g.strokeStyle = '#2a1812'; g.lineWidth = 5; g.beginPath(); g.moveTo(280, 306); g.lineTo(280, 326); g.moveTo(280, 326); g.quadraticCurveTo(278, 348, 248, 342); g.moveTo(280, 326); g.quadraticCurveTo(282, 348, 312, 342); g.stroke();
    eye(g, 214, 232, 23); eye(g, 346, 232, 23); blush(g, 172, 292, 34); blush(g, 388, 292, 34);
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 2.5; g.setLineDash([7, 6]); g.beginPath(); g.ellipse(280, 265, 168, 153, 0, 0.35, 2.8); g.stroke(); g.setLineDash([]);
    bow(g, 280, 424, '#d33a4f');
    return cv;
  }
  function bow(g, x, y, c) {
    g.save(); g.shadowColor = 'rgba(0,0,0,.3)'; g.shadowBlur = 8; g.shadowOffsetY = 3;
    [-1, 1].forEach(s => { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + s * 50, y - 44, x + s * 78, y - 20); g.quadraticCurveTo(x + s * 86, y + 6, x + s * 78, y + 30); g.quadraticCurveTo(x + s * 44, y + 40, x, y); g.fillStyle = lin(g, x, y - 40, x + s * 80, y + 40, [[0, hexMix(c, .25)], [1, hexMix(c, -.3)]]); g.fill(); });
    ball(g, x, y, 17, hexMix(c, .3), hexMix(c, -.35)); g.restore();
  }
  function sprCat(c) {
    const [cv, g] = mk(560, 620), seed = 77; g.lineCap = g.lineJoin = 'round';
    plushBody(g, c, seed);
    [0, 1].forEach(s => {
      const X = x => s ? 560 - x : x;
      g.save(); g.shadowColor = 'rgba(0,0,0,.3)'; g.shadowBlur = 12; g.shadowOffsetY = 5;
      g.beginPath(); g.moveTo(X(100), 215); g.lineTo(X(122), 38); g.lineTo(X(262), 108); g.closePath();
      g.lineWidth = 26; g.strokeStyle = c; g.stroke(); g.fillStyle = lin(g, X(120), 40, X(200), 220, [[0, hexMix(c, .25)], [1, hexMix(c, -.25)]]); g.fill(); g.restore();
      g.beginPath(); g.moveTo(X(138), 178); g.lineTo(X(144), 84); g.lineTo(X(218), 124); g.closePath(); g.lineWidth = 14; g.strokeStyle = '#f4a7b9'; g.stroke(); g.fillStyle = '#f7b9c8'; g.fill();
    });
    puff(g, 280, 288, 192, 150, c, seed + 7);
    if (lum(c) > .3 && lum(c) < .75) { g.save(); g.strokeStyle = hexMix(c, -.4); g.globalAlpha = .4; g.lineWidth = 11; [[280, 150, 280, 188], [238, 156, 246, 188], [322, 156, 314, 188]].forEach(p => { g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(p[2], p[3]); g.stroke(); }); g.restore(); }
    puff(g, 280, 338, 72, 50, hexMix(c, .55), seed + 8, { sb: 3 });
    g.beginPath(); g.moveTo(262, 300); g.lineTo(298, 300); g.lineTo(280, 320); g.closePath(); g.lineWidth = 8; g.strokeStyle = '#ef6f85'; g.stroke(); g.fillStyle = '#f58aa0'; g.fill();
    g.strokeStyle = '#2a1812'; g.lineWidth = 4.5; g.beginPath(); g.moveTo(280, 322); g.lineTo(280, 334); g.moveTo(280, 334); g.quadraticCurveTo(266, 352, 246, 338); g.moveTo(280, 334); g.quadraticCurveTo(294, 352, 314, 338); g.stroke();
    g.strokeStyle = lum(c) > .8 ? 'rgba(70,60,60,.5)' : 'rgba(255,255,255,.85)'; g.lineWidth = 3;
    [[-1, 0], [-1, 1], [-1, 2], [1, 0], [1, 1], [1, 2]].forEach(w => { const s = w[0], k = w[1]; g.beginPath(); g.moveTo(280 + s * 72, 336 + k * 8); g.quadraticCurveTo(280 + s * 130, 322 + k * 20, 280 + s * 176, 316 + k * 34); g.stroke(); });
    eye(g, 204, 266, 27); eye(g, 356, 266, 27); blush(g, 160, 326, 34); blush(g, 400, 326, 34);
    g.fillStyle = '#d33a4f'; g.fillRect(190, 424, 180, 22); g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(190, 424, 180, 7);
    ball(g, 280, 458, 19, '#ffe27a', '#b8860b'); g.strokeStyle = 'rgba(90,60,0,.6)'; g.lineWidth = 2; g.beginPath(); g.moveTo(268, 458); g.lineTo(292, 458); g.stroke();
    return cv;
  }

  // ---------- sprite: syal rajut ----------
  function knit(g, path, c1, c2, dir) {
    g.save(); path(); g.clip(); g.fillStyle = c1; g.fillRect(0, 0, 1000, 800);
    g.fillStyle = c2; for (let p = -100; p < 1000; p += 104) { if (dir === 'v') g.fillRect(p, 0, 34, 800); else g.fillRect(0, p, 1000, 34); }
    g.lineWidth = 3;
    for (let y = 0; y < 800; y += 18) for (let x = -((y / 18) % 2) * 7; x < 1000; x += 14) {
      g.strokeStyle = 'rgba(0,0,0,.2)'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 7, y + 11); g.lineTo(x + 14, y); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.15)'; g.beginPath(); g.moveTo(x, y - 2); g.lineTo(x + 7, y + 9); g.lineTo(x + 14, y - 2); g.stroke();
    }
    g.restore();
  }
  function sprScarf(v) {
    const p = v.split('|'), c1 = p[0], c2 = p[1], [cv, g] = mk(900, 720);
    const wrap = () => { g.beginPath(); g.moveTo(40, 70); g.quadraticCurveTo(450, 215, 860, 70); g.lineTo(860, 185); g.quadraticCurveTo(450, 380, 40, 185); g.closePath(); };
    const t1 = () => { g.beginPath(); g.moveTo(560, 200); g.lineTo(705, 215); g.quadraticCurveTo(718, 450, 692, 690); g.lineTo(545, 700); g.quadraticCurveTo(560, 450, 560, 200); g.closePath(); };
    const t2 = () => { g.beginPath(); g.moveTo(470, 205); g.lineTo(612, 218); g.quadraticCurveTo(606, 420, 596, 590); g.lineTo(458, 580); g.quadraticCurveTo(480, 420, 470, 205); g.closePath(); };
    const knot = () => { g.beginPath(); g.ellipse(612, 190, 98, 78, -.12, 0, TAU); };
    const part = (path, dir, shadeFn) => {
      g.save(); g.shadowColor = 'rgba(0,0,0,.38)'; g.shadowBlur = 20; g.shadowOffsetY = 9; path(); g.fillStyle = c1; g.fill(); g.restore();
      knit(g, path, c1, c2, dir);
      g.save(); path(); g.clip(); shadeFn(); g.restore();
    };
    part(wrap, 'v', () => { g.fillStyle = lin(g, 0, 60, 0, 330, [[0, 'rgba(255,255,255,.14)'], [.5, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.4)']]); g.fillRect(0, 0, 900, 720); });
    const tailShade = (x0, x1) => () => { g.fillStyle = lin(g, x0, 0, x1, 0, [[0, 'rgba(0,0,0,.32)'], [.35, 'rgba(255,255,255,.1)'], [.7, 'rgba(0,0,0,.05)'], [1, 'rgba(0,0,0,.35)']]); g.fillRect(0, 0, 900, 720); };
    part(t2, 'h', tailShade(458, 612)); part(t1, 'h', tailShade(545, 705));
    g.strokeStyle = c1; g.lineWidth = 6; g.lineCap = 'round';
    for (let x = 548; x < 694; x += 11) { g.globalAlpha = .9; g.beginPath(); g.moveTo(x, 692 + (x - 545) * .07); g.lineTo(x + (x % 2 ? 2 : -2), 722); g.stroke(); }
    for (let x = 462; x < 598; x += 11) { g.globalAlpha = .9; g.beginPath(); g.moveTo(x, 582 + (x - 458) * .07); g.lineTo(x + (x % 2 ? 2 : -2), 612); g.stroke(); }
    g.globalAlpha = 1;
    part(knot, 'v', () => { g.fillStyle = rad(g, 585, 160, 8, 612, 190, 100, [[0, 'rgba(255,255,255,.2)'], [.6, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.42)']]); g.fillRect(0, 0, 900, 720); });
    return cv;
  }

  // ---------- sprite: kacamata ----------
  function sprGlasses(m) {
    const [cv, g] = mk(760, 300); g.lineCap = g.lineJoin = 'round';
    const L = [215, 150], R = [545, 150];
    const shape = [
      s => { const X = v => v * s; g.beginPath(); g.moveTo(X(-112), -58); g.bezierCurveTo(X(-60), -76, X(60), -80, X(118), -72); g.lineTo(X(112), -44); g.bezierCurveTo(X(108), 22, X(88), 74, X(30), 76); g.lineTo(X(-58), 76); g.bezierCurveTo(X(-102), 74, X(-116), 30, X(-112), -20); g.closePath(); },
      s => { const X = v => v * s; g.beginPath(); g.moveTo(X(0), -84); g.bezierCurveTo(X(92), -94, X(134), -40, X(122), 12); g.bezierCurveTo(X(112), 62, X(60), 96, X(0), 88); g.bezierCurveTo(X(-72), 80, X(-122), 32, X(-118), -30); g.bezierCurveTo(X(-114), -64, X(-60), -82, X(0), -84); g.closePath(); },
      s => { g.beginPath(); g.arc(0, 0, 94, 0, TAU); }
    ][m];
    const lens = [
      ['rgba(25,30,45,.92)', 'rgba(4,6,12,.97)'], ['rgba(120,105,70,.78)', 'rgba(24,18,10,.94)'], ['rgba(190,225,255,.2)', 'rgba(140,190,235,.12)']
    ][m];
    const fw = [24, 8, 14][m];
    const frameFill = m === 0 ? lin(g, 0, -80, 0, 80, [[0, '#4a4a50'], [.4, '#17171a'], [1, '#050506']]) : m === 1 ? lin(g, 0, -90, 0, 90, [[0, '#fff1b0'], [.5, '#c9a227'], [1, '#7a5a08']]) : lin(g, -90, -90, 90, 90, [[0, '#b5763a'], [.3, '#5a2f12'], [.55, '#c98d4a'], [.8, '#4a230d'], [1, '#8a5326']]);
    [L, R].forEach((c, i) => {
      const s = i ? -1 : 1;
      g.save(); g.translate(c[0], c[1]);
      g.save(); g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 16; g.shadowOffsetY = 8; shape(s); g.fillStyle = 'rgba(0,0,0,.01)'; g.fill(); g.lineWidth = fw; g.strokeStyle = frameFill; g.stroke(); g.restore();
      shape(s); g.fillStyle = lin(g, 0, -80, 0, 80, [[0, lens[0]], [1, lens[1]]]); g.fill();
      g.save(); shape(s); g.clip();
      g.fillStyle = lin(g, -90, -90, 90, 90, [[0, 'rgba(255,255,255,.55)'], [.34, 'rgba(255,255,255,.12)'], [.35, 'rgba(255,255,255,0)'], [1, 'rgba(255,255,255,0)']]); g.fillRect(-160, -160, 320, 320);
      g.fillStyle = 'rgba(255,255,255,.2)'; g.beginPath(); g.moveTo(10, -100); g.lineTo(36, -100); g.lineTo(-34, 100); g.lineTo(-60, 100); g.closePath(); g.fill();
      g.fillStyle = lin(g, 0, 20, 0, 90, [[0, 'rgba(90,150,255,0)'], [1, 'rgba(90,150,255,.28)']]); g.fillRect(-160, 20, 320, 100);
      g.restore();
      shape(s); g.lineWidth = Math.max(2, fw * .22); g.strokeStyle = 'rgba(255,255,255,.35)'; g.save(); g.translate(0, -fw * .28); g.stroke(); g.restore();
      g.restore();
    });
    // jembatan hidung & tangkai
    g.save(); g.strokeStyle = frameFill; g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 8; g.shadowOffsetY = 4;
    if (m === 1) { g.lineWidth = 7; g.beginPath(); g.moveTo(322, 92); g.quadraticCurveTo(380, 64, 438, 92); g.stroke(); g.lineWidth = 6; g.beginPath(); g.moveTo(326, 120); g.quadraticCurveTo(380, 100, 434, 120); g.stroke(); }
    else { g.lineWidth = m === 0 ? 22 : 12; g.beginPath(); g.moveTo(m === 0 ? 326 : 309, 100); g.quadraticCurveTo(380, m === 0 ? 70 : 52, m === 0 ? 434 : 451, 100); g.stroke(); }
    g.lineWidth = m === 0 ? 20 : m === 1 ? 7 : 11; g.beginPath(); g.moveTo(98, 96); g.lineTo(18, 88); g.moveTo(662, 96); g.lineTo(742, 88); g.stroke(); g.restore();
    g.fillStyle = m === 0 ? '#9a9aa2' : '#fff4c2'; [[104, 98], [656, 98]].forEach(p => { g.beginPath(); g.arc(p[0], p[1], 5, 0, TAU); g.fill(); });
    return cv;
  }

  // ---------- sprite: topi koboi ----------
  function sprHat(c) {
    const [cv, g] = mk(900, 560), r = rnd(11); g.lineCap = g.lineJoin = 'round';
    const brim = () => { g.beginPath(); g.moveTo(16, 285); g.bezierCurveTo(60, 440, 260, 478, 450, 478); g.bezierCurveTo(640, 478, 840, 440, 884, 285); g.bezierCurveTo(850, 350, 650, 372, 450, 372); g.bezierCurveTo(250, 372, 50, 350, 16, 285); g.closePath(); };
    const crown = () => { g.beginPath(); g.moveTo(240, 372); g.bezierCurveTo(226, 270, 232, 150, 282, 104); g.bezierCurveTo(325, 66, 392, 92, 450, 118); g.bezierCurveTo(508, 92, 575, 66, 618, 104); g.bezierCurveTo(668, 150, 674, 270, 660, 372); g.bezierCurveTo(560, 392, 340, 392, 240, 372); g.closePath(); };
    g.save(); g.shadowColor = 'rgba(0,0,0,.42)'; g.shadowBlur = 24; g.shadowOffsetY = 10; brim(); g.fillStyle = lin(g, 0, 300, 0, 480, [[0, shade(c, .12)], [1, shade(c, -.38)]]); g.fill(); g.restore();
    g.save(); brim(); g.clip();
    g.fillStyle = lin(g, 0, 0, 900, 0, [[0, 'rgba(0,0,0,.38)'], [.2, 'rgba(255,255,255,.14)'], [.5, 'rgba(255,255,255,.04)'], [.8, 'rgba(255,255,255,.14)'], [1, 'rgba(0,0,0,.38)']]); g.fillRect(0, 0, 900, 560);
    g.fillStyle = lin(g, 0, 372, 0, 478, [[0, 'rgba(0,0,0,.4)'], [.25, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.18)']]); g.fillRect(0, 360, 900, 130);
    felt(g, r, 900, 560); g.restore();
    g.save(); g.setLineDash([9, 7]); g.strokeStyle = shade(c, -.55); g.globalAlpha = .75; g.lineWidth = 2.4; g.beginPath(); g.moveTo(50, 310); g.bezierCurveTo(100, 425, 270, 462, 450, 462); g.bezierCurveTo(630, 462, 800, 425, 850, 310); g.stroke(); g.restore();
    g.save(); g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 16; g.shadowOffsetY = 4; crown(); g.fillStyle = c; g.fill(); g.restore();
    g.save(); crown(); g.clip();
    g.fillStyle = lin(g, 230, 0, 670, 0, [[0, shade(c, -.45)], [.28, shade(c, .08)], [.5, shade(c, .22)], [.72, shade(c, -.05)], [1, shade(c, -.5)]]); g.fillRect(0, 0, 900, 560);
    g.fillStyle = lin(g, 0, 60, 0, 390, [[0, 'rgba(255,255,255,.18)'], [.5, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.35)']]); g.fillRect(0, 0, 900, 560);
    g.lineCap = 'round'; g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 16; g.strokeStyle = 'rgba(0,0,0,.34)'; g.lineWidth = 22; g.beginPath(); g.moveTo(450, 122); g.quadraticCurveTo(438, 195, 450, 268); g.stroke();
    g.shadowBlur = 10; g.strokeStyle = 'rgba(0,0,0,.2)'; g.lineWidth = 12; g.beginPath(); g.moveTo(330, 108); g.quadraticCurveTo(298, 190, 316, 275); g.moveTo(570, 108); g.quadraticCurveTo(602, 190, 584, 275); g.stroke(); g.shadowBlur = 0;
    g.fillStyle = lin(g, 330, 0, 400, 0, [[0, 'rgba(255,255,255,0)'], [.5, 'rgba(255,255,255,.2)'], [1, 'rgba(255,255,255,0)']]); g.fillRect(320, 90, 90, 280);
    felt(g, r, 900, 560); g.restore();
    const band = () => { g.beginPath(); g.moveTo(238, 322); g.quadraticCurveTo(450, 346, 662, 322); g.lineTo(660, 372); g.quadraticCurveTo(450, 400, 240, 372); g.closePath(); };
    g.save(); g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 8; g.shadowOffsetY = 3; band(); g.fillStyle = '#2a190f'; g.fill(); g.restore();
    g.save(); band(); g.clip(); g.fillStyle = lin(g, 0, 320, 0, 400, [[0, '#5a3a22'], [.5, '#2d1a0f'], [1, '#150b06']]); g.fillRect(0, 300, 900, 120);
    g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(0, 326, 900, 4);
    g.setLineDash([8, 6]); g.strokeStyle = 'rgba(240,210,150,.55)'; g.lineWidth = 2; g.beginPath(); g.moveTo(240, 332); g.quadraticCurveTo(450, 354, 660, 332); g.moveTo(240, 364); g.quadraticCurveTo(450, 390, 660, 364); g.stroke(); g.restore();
    g.save(); g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 8; g.shadowOffsetY = 3;
    g.fillStyle = lin(g, 418, 336, 482, 382, [[0, '#fff2b0'], [.45, '#d4a017'], [1, '#7a5a08']]); rr(g, 418, 338, 64, 46, 9); g.fill(); g.restore();
    g.fillStyle = '#2d1a0f'; rr(g, 428, 347, 44, 28, 5); g.fill(); g.strokeStyle = '#e8c85a'; g.lineWidth = 4; g.beginPath(); g.moveTo(436, 361); g.lineTo(468, 361); g.stroke();
    return cv;
  }
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

  // ---------- sprite: gitar akustik ----------
  function sprGuitar(m) {
    const [cv, g] = mk(1540, 580), r = rnd(5); g.lineCap = g.lineJoin = 'round';
    const neck = () => { g.beginPath(); g.moveTo(860, 242); g.lineTo(1400, 250); g.lineTo(1400, 310); g.lineTo(860, 318); g.closePath(); };
    g.save(); g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 14; g.shadowOffsetY = 8; neck(); g.fillStyle = '#b07a42'; g.fill(); g.restore();
    neck(); g.fillStyle = lin(g, 0, 242, 0, 318, [[0, '#d09a5c'], [1, '#7a4c22']]); g.fill();
    g.fillStyle = lin(g, 0, 250, 0, 312, [[0, '#3a261b'], [.5, '#1f130d'], [1, '#120a06']]); g.beginPath(); g.moveTo(880, 250); g.lineTo(1400, 256); g.lineTo(1400, 304); g.lineTo(880, 310); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(880, 252, 520, 6);
    for (let n = 1; n <= 16; n++) { const x = 880 + 760 * (1 - Math.pow(2, -n / 12)) * .72; if (x > 1396) break; g.strokeStyle = lin(g, x, 0, x + 4, 0, [[0, '#8a8a90'], [.5, '#f2f2f4'], [1, '#8a8a90']]); g.lineWidth = 3.4; g.beginPath(); g.moveTo(x, 252 + (x - 880) * .0115); g.lineTo(x, 308 - (x - 880) * .0115); g.stroke(); }
    g.fillStyle = 'rgba(235,225,200,.85)'; [3, 5, 7, 9].forEach(n => { const x = 880 + 760 * (1 - Math.pow(2, -(n - .5) / 12)) * .72; g.beginPath(); g.arc(x, 280 + (x - 880) * .0003, 5, 0, TAU); g.fill(); });
    g.fillStyle = '#f2eadb'; g.fillRect(1394, 250, 7, 60);
    const head = () => { g.beginPath(); g.moveTo(1398, 246); g.lineTo(1488, 226); g.quadraticCurveTo(1518, 224, 1520, 246); g.lineTo(1520, 318); g.quadraticCurveTo(1518, 336, 1488, 334); g.lineTo(1398, 312); g.closePath(); };
    g.save(); g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 12; g.shadowOffsetY = 6; head(); g.fillStyle = '#2a170d'; g.fill(); g.restore();
    head(); g.fillStyle = lin(g, 0, 226, 0, 336, [[0, '#4a2c1a'], [1, '#1a0e07']]); g.fill();
    g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(1402, 238, 112, 5);
    [1430, 1462, 1494].forEach(x => { [[212, 238], [342, 322]].forEach(p => { g.strokeStyle = '#b9b9c0'; g.lineWidth = 6; g.beginPath(); g.moveTo(x, p[0] + (p[0] < 250 ? 14 : -4)); g.lineTo(x, p[1]); g.stroke(); ball(g, x, p[0] < 250 ? 212 : 342, 12, '#fffaf0', '#a9a39a'); }); ball(g, x, 280, 6, '#f2f2f4', '#7a7a80'); });
    // badan
    const body = () => { g.beginPath(); g.moveTo(900, 215); g.bezierCurveTo(850, 120, 760, 110, 700, 110); g.bezierCurveTo(630, 112, 600, 170, 545, 170); g.bezierCurveTo(480, 170, 470, 10, 300, 10); g.bezierCurveTo(140, 10, 20, 130, 20, 280); g.bezierCurveTo(20, 430, 140, 550, 300, 550); g.bezierCurveTo(470, 550, 480, 390, 545, 390); g.bezierCurveTo(600, 390, 630, 448, 700, 450); g.bezierCurveTo(760, 450, 850, 440, 900, 345); g.closePath(); };
    g.save(); g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 26; g.shadowOffsetY = 14; body(); g.fillStyle = '#6a3a14'; g.fill(); g.restore();
    const wood = m === 0 ? rad(g, 610, 280, 40, 520, 280, 560, [[0, '#f4cb80'], [.4, '#dc9040'], [.78, '#8e4a17'], [1, '#33170a']]) : m === 1 ? lin(g, 20, 10, 900, 550, [[0, '#f5dba6'], [.5, '#e3b774'], [1, '#c58a44']]) : lin(g, 20, 10, 900, 550, [[0, '#46464c'], [.5, '#17171a'], [1, '#050506']]);
    body(); g.fillStyle = wood; g.fill();
    g.save(); body(); g.clip();
    for (let i = 0; i < 70; i++) { const y = r() * 560; g.strokeStyle = r() > .5 ? 'rgba(80,40,10,.1)' : 'rgba(255,255,255,.08)'; g.lineWidth = .8 + r() * 1.6; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(300, y + (r() - .5) * 16, 600, y + (r() - .5) * 16, 920, y + (r() - .5) * 10); g.stroke(); }
    g.fillStyle = lin(g, 40, 20, 520, 360, [[0, 'rgba(255,255,255,.34)'], [.45, 'rgba(255,255,255,.04)'], [1, 'rgba(0,0,0,0)']]); g.fillRect(0, 0, 920, 580);
    g.fillStyle = lin(g, 0, 430, 0, 560, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.3)']]); g.fillRect(0, 400, 920, 180);
    g.restore();
    body(); g.lineWidth = 16; g.strokeStyle = m === 2 ? '#e9e9ec' : '#efe3c8'; g.stroke(); g.lineWidth = 3; g.strokeStyle = 'rgba(40,20,6,.55)'; g.save(); body(); g.clip(); body(); g.lineWidth = 22; g.stroke(); g.restore();
    g.fillStyle = m === 2 ? 'rgba(210,210,218,.9)' : 'rgba(18,10,6,.8)'; g.beginPath(); g.moveTo(650, 330); g.quadraticCurveTo(770, 336, 805, 402); g.quadraticCurveTo(762, 436, 700, 412); g.quadraticCurveTo(640, 392, 650, 330); g.closePath(); g.fill();
    g.strokeStyle = '#efe3c8'; g.lineWidth = 6; g.beginPath(); g.arc(610, 280, 104, 0, TAU); g.stroke(); g.strokeStyle = '#150b06'; g.lineWidth = 5; g.beginPath(); g.arc(610, 280, 96, 0, TAU); g.stroke();
    g.fillStyle = rad(g, 610, 262, 10, 610, 280, 90, [[0, '#2a1710'], [.6, '#0c0605'], [1, '#000']]); g.beginPath(); g.arc(610, 280, 88, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(255,220,170,.35)'; g.lineWidth = 3; g.beginPath(); g.arc(610, 280, 82, Math.PI * 1.05, Math.PI * 1.55); g.stroke();
    g.save(); g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 8; g.shadowOffsetY = 4; g.fillStyle = lin(g, 0, 215, 0, 345, [[0, '#3a2418'], [1, '#150b06']]); rr(g, 170, 212, 48, 136, 8); g.fill(); g.restore();
    g.fillStyle = '#f4efe2'; g.fillRect(190, 224, 7, 112); for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#f4efe2' : '#cfc9b8'; g.beginPath(); g.arc(205 + (i % 2) * 0, 230 + i * 20, 3.4, 0, TAU); g.fill(); }
    // senar
    for (let i = 0; i < 6; i++) {
      const y0 = 232 + i * 18, y1 = 256 + i * 9.6, w = i < 3 ? 2.6 - i * .3 : 1.6 - (i - 3) * .15;
      g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = w + 1.6; g.beginPath(); g.moveTo(193, y0 + 3); g.lineTo(1470, y1 + 3); g.stroke();
      g.strokeStyle = i < 3 ? 'rgba(225,200,160,.95)' : 'rgba(240,240,245,.95)'; g.lineWidth = w; g.beginPath(); g.moveTo(193, y0); g.lineTo(1470, y1); g.stroke();
    }
    return cv;
  }

  // ---------- cache sprite ----------
  const cache = {};
  function sprite(id, vi) {
    const k = id + ':' + vi; if (cache[k]) return cache[k];
    const v = byId[id].v[vi][2]; let s = null;
    try { s = id === 'hat' ? sprHat(v) : id === 'glasses' ? sprGlasses(v) : id === 'scarf' ? sprScarf(v) : id === 'guitar' ? sprGuitar(v) : id === 'cat' ? sprCat(v) : sprBear(v); } catch (e) { s = null; }
    return cache[k] = s;
  }

  // ---------- gambar aksesoris mengikuti wajah ----------
  function defFace() { const fw = CW * .48, fh = fw * 1.28; return { cx: CW * .5, cy: CH * .42, roll: 0, fw: fw, fh: fh, ed: fw * .66, ty: -fh * .46, by: fh * .54 }; }
  function drawAcc(g, W, H, F, sel, adj) {
    adj = adj || { dx: 0, dy: 0, s: 1 };
    const S = adj.s || 1, list = sel.slice().sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));
    list.forEach(a => {
      const sp = sprite(a.id, a.v); if (!sp) return;
      g.save(); g.translate(F.cx + adj.dx, F.cy + adj.dy);
      if (a.id === 'hat') { g.rotate(F.roll); const k = F.fw * 1.95 * S / 870; g.translate(0, F.ty + F.fh * .07); g.drawImage(sp, -450 * k, -420 * k, 900 * k, 560 * k); }
      else if (a.id === 'glasses') { g.rotate(F.roll); const k = F.ed * .65 * S / 330; g.translate(0, F.fh * .012); g.drawImage(sp, -380 * k, -150 * k, 760 * k, 300 * k); }
      else if (a.id === 'scarf') { g.rotate(F.roll * .6); const k = F.fw * 1.5 * S / 820; g.translate(0, F.by + F.fh * .05); g.drawImage(sp, -450 * k, -150 * k, 900 * k, 720 * k); }
      else if (a.id === 'guitar') { g.rotate(F.roll * .3); const k = F.fw * 2.7 * S / 1520; g.translate(F.fw * .1, F.by + F.fh * 1.08); g.rotate(Math.PI + .46); g.scale(1, -1); g.drawImage(sp, -420 * k, -290 * k, 1540 * k, 580 * k); }
      else { // boneka
        g.restore(); g.save();
        const side = a.id === 'cat' ? -1 : 1, pw = F.fw * .86 * S, ph = pw * 620 / 560;
        let gx = F.cx + adj.dx + side * F.fw * .84, gy = F.cy + adj.dy + F.by + F.fh * .42;
        gx = Math.max(pw * .4, Math.min(W - pw * .4, gx)); gy = Math.min(gy, H - ph * .36);
        g.translate(gx, gy); g.rotate(side * .12 + F.roll * .3); g.drawImage(sp, -pw / 2, -ph * .5, pw, ph);
      }
      g.restore();
    });
  }

  // ---------- pelacak wajah ----------
  const T = { st: 'idle', fl: null, last: 0, lastT: -1, face: null, seen: 0 };
  const V = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14', M = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
  let stateCb = null;
  function setSt(s) { if (T.st !== s) { T.st = s; if (stateCb) try { stateCb(s); } catch (e) {} } }
  async function load() {
    if (T.st !== 'idle') return; setSt('loading');
    try {
      const imp = new Function('u', 'return import(u)');
      const mod = await imp(V + '/+esm'), fs = await mod.FilesetResolver.forVisionTasks(V + '/wasm');
      const mkf = d => mod.FaceLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: M, delegate: d }, runningMode: 'VIDEO', numFaces: 1 });
      try { T.fl = await mkf('GPU'); } catch (e) { T.fl = await mkf('CPU'); }
      setSt('ready');
    } catch (e) { setSt('fail'); }
  }
  function smooth(o, k, v, a) { o[k] = o[k] == null ? v : o[k] + (v - o[k]) * a; }
  function ingest(lm, vw, vh, facing, now) {
    const ta = CW / CH, va = vw / vh; let sw = vw, sh = vh, sx = 0, sy = 0;
    if (va > ta) { sw = vh * ta; sx = (vw - sw) / 2; } else { sh = vw / ta; sy = (vh - sh) / 2; }
    const P = i => { let x = (lm[i].x * vw - sx) / sw * CW; const y = (lm[i].y * vh - sy) / sh * CH; if (facing === 'user') x = CW - x; return { x: x, y: y }; };
    let a = P(33), b = P(263); if (a.x > b.x) { const t = a; a = b; b = t; }
    const cl = P(234), cr = P(454), top = P(10), chin = P(152), d = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
    const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2, roll = Math.atan2(b.y - a.y, b.x - a.x), co = Math.cos(roll), si = Math.sin(roll);
    const loc = p => ({ x: (p.x - cx) * co + (p.y - cy) * si, y: -(p.x - cx) * si + (p.y - cy) * co });
    const F = T.face = T.face || {}, al = T.seen && now - T.seen < 800 ? .55 : 1;
    smooth(F, 'cx', cx, al); smooth(F, 'cy', cy, al); smooth(F, 'roll', roll, al); smooth(F, 'fw', d(cl, cr), al); smooth(F, 'fh', d(top, chin), al);
    smooth(F, 'ed', d(a, b), al); smooth(F, 'ty', loc(top).y, al); smooth(F, 'by', loc(chin).y, al);
    T.seen = now;
  }
  function detect(v, facing, now, force) {
    if (T.st !== 'ready' || !v || v.readyState < 2 || !v.videoWidth) return;
    if (!force && now - T.last < 55) return; T.last = now;
    if (!force && v.currentTime === T.lastT) return; T.lastT = v.currentTime;
    let res; try { res = T.fl.detectForVideo(v, now); } catch (e) { return; }
    const lm = res && res.faceLandmarks && res.faceLandmarks[0];
    if (lm) ingest(lm, v.videoWidth, v.videoHeight, facing, now);
  }
  const face = () => T.face && T.face.fw > 20 ? T.face : defFace();

  // ---------- loop live ----------
  let run = false, raf = 0, O = null, lastClear = true;
  function loop(t) {
    if (!run) return; raf = requestAnimationFrame(loop);
    const o = O; if (!o || !o.active()) { run = false; cancelAnimationFrame(raf); return; }
    const cv = o.canvas; if (!cv) return; const g = cv.getContext('2d'), sel = o.sel();
    if (!sel.length) { if (!lastClear) { g.clearRect(0, 0, CW, CH); lastClear = true; } return; }
    if (T.st === 'idle') load();
    detect(o.video, o.facing(), t, false);
    g.clearRect(0, 0, CW, CH); lastClear = false; drawAcc(g, CW, CH, face(), sel, o.adj());
  }
  function start(opts) { O = opts; stateCb = opts.onState || null; if (!run) { run = true; raf = requestAnimationFrame(loop); } if (stateCb) try { stateCb(T.st); } catch (e) {} }
  function burn(g, sel, adj, video, facing) {
    if (!sel || !sel.length) return;
    if (T.st === 'idle') return drawAcc(g, CW, CH, face(), sel, adj);
    detect(video, facing, performance.now(), true); drawAcc(g, CW, CH, face(), sel, adj);
  }

  window.LNPBFx = { ACC: ACC, byId: byId, start: start, burn: burn, drawAcc: drawAcc, load: load, _T: T, _ingest: ingest, W: CW, H: CH };
})();
