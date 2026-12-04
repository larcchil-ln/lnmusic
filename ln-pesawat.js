/* LNMusic — Elang Tempur: arcade tembak-tembakan pesawat gaya jadul (solo) di dalam room Bareng.
   Geser untuk terbang, tembakan otomatis, tombol BOM. 4 senjata (Meriam, Laser, Rudal, Petir) sampai level 5,
   Mega Laser, perisai, combo, kejadian kejutan, drone pendamping, 10 map dengan 10 bos (bisa dipilih),
   lalu berulang makin sulit. Rekor tersimpan di perangkat.
   Semua grafis digambar sendiri (canvas) dan suara dibuat dengan WebAudio, tanpa aset luar. */
(function () {
  'use strict';
  if (window.__lnPesawat) return; window.__lnPesawat = 1;

  const $ = id => document.getElementById(id);
  const LS = { best: 'ln_pw_best', stage: 'ln_pw_stage', snd: 'ln_pw_snd', vib: 'ln_pw_vib' };
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  let SND = lsGet(LS.snd, '1') !== '0', VIB = lsGet(LS.vib, '1') !== '0';
  let best = parseInt(lsGet(LS.best, '0'), 10) || 0;
  let bestStage = parseInt(lsGet(LS.stage, '1'), 10) || 1;

  const TAU = Math.PI * 2, VW = 360, MAXLV = 5;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  let VH = 640;

  // ---------- data stage & senjata ----------
  const STAGES = [
    { name: 'Ngarai Pasir', boss: 'KALAJENGKING BAJA', theme: 'desert' },
    { name: 'Laut Karang', boss: 'HIU SAMUDRA', theme: 'sea' },
    { name: 'Rimba Hijau', boss: 'KUMBANG RAKSASA', theme: 'jungle' },
    { name: 'Puncak Salju', boss: 'BERUANG KUTUB', theme: 'snow' },
    { name: 'Kota Malam', boss: 'NAGA HITAM', theme: 'night' },
    { name: 'Gunung Api', boss: 'RAJA MAGMA', theme: 'volcano' },
    { name: 'Sawah Nusantara', boss: 'KEPITING BAJA', theme: 'sawah' },
    { name: 'Di Atas Awan', boss: 'PARI LANGIT', theme: 'sky' },
    { name: 'Pabrik Baja', boss: 'GERGAJI MAUT', theme: 'factory' },
    { name: 'Luar Angkasa', boss: 'INDUK ALIEN', theme: 'space' }
  ];
  const NS = STAGES.length;
  const NO_GROUND = { sea: 1, sky: 1, space: 1 };           // map tanpa daratan: tank diganti ranjau
  const WEAPON = { v: { name: 'MERIAM', col: '#ffb020' }, l: { name: 'LASER', col: '#35d6ff' }, m: { name: 'RUDAL', col: '#5ee06a' }, z: { name: 'PETIR', col: '#b98cff' } };

  // ---------- suara & getar ----------
  let AC = null, noiseBuf = null;
  const lastSfx = {};
  function ac() {
    try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); } catch (e) {}
    return AC;
  }
  function beep(f, d, type, v, to, delay) {
    if (!SND || !ac()) return;
    try {
      const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime + (delay || 0);
      o.type = type || 'square'; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
      g.gain.setValueAtTime(v || 0.04, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + d + 0.02);
    } catch (e) {}
  }
  function noise(d, v, freq) {
    if (!SND || !ac()) return;
    try {
      if (!noiseBuf) { noiseBuf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate); const a = noiseBuf.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; }
      const s = AC.createBufferSource(), g = AC.createGain(), f = AC.createBiquadFilter(), t = AC.currentTime;
      s.buffer = noiseBuf; f.type = 'lowpass'; f.frequency.setValueAtTime(freq || 1200, t); f.frequency.exponentialRampToValueAtTime(80, t + d);
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      s.connect(f); f.connect(g); g.connect(AC.destination); s.start(t); s.stop(t + d);
    } catch (e) {}
  }
  const every = (k, ms) => { const n = performance.now(); if (n - (lastSfx[k] || 0) < ms) return false; lastSfx[k] = n; return true; };
  const sfx = {
    shot: () => { if (every('s', 110)) beep(S.p.weapon === 'l' ? 1250 : 720, 0.05, 'square', 0.012, 260); },
    hit: () => { if (every('h', 70)) beep(190, 0.04, 'square', 0.022, 90); },
    boom: big => { if (big || every('b', 60)) noise(big ? 0.8 : 0.22, big ? 0.3 : 0.11, big ? 1800 : 1100); },
    zap: () => { if (every('z', 130)) { beep(rnd(1500, 2400), 0.07, 'sawtooth', 0.018, rnd(90, 240)); noise(0.06, 0.035, 5000); } },
    mega: () => { beep(90, 0.5, 'sawtooth', 0.09, 880); noise(2.4, 0.2, 2600); beep(220, 2.4, 'square', 0.03, 180, 0.4); },
    item: () => { beep(660, 0.08, 'square', 0.04); beep(990, 0.12, 'square', 0.04, 0, 0.07); },
    bomb: () => { noise(1.1, 0.35, 3000); beep(120, 0.7, 'sawtooth', 0.08, 30); },
    die: () => { noise(0.6, 0.28, 1500); beep(440, 0.5, 'sawtooth', 0.07, 60); },
    warn: () => { for (let i = 0; i < 4; i++) { beep(620, 0.18, 'square', 0.045, 0, i * 0.42); beep(440, 0.18, 'square', 0.045, 0, i * 0.42 + 0.2); } },
    clear: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => beep(f, 0.14, 'square', 0.045, 0, i * 0.11)),
    over: () => [392, 330, 262, 196].forEach((f, i) => beep(f, 0.28, 'sawtooth', 0.045, 0, i * 0.22))
  };
  const buzz = ms => { if (VIB && navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) {} } };

  // ---------- sprite low-poly (digambar sekali, lalu dipakai ulang) ----------
  const SP = {};
  function sprite(w, h, draw) {
    const k = 3, c = document.createElement('canvas'); c.width = w * k; c.height = h * k;
    const g = c.getContext('2d'); g.scale(k, k); g.translate(w / 2, h / 2); g.lineJoin = 'round';
    draw(g); return { c, w, h };
  }
  const poly = (g, col, pts) => { g.fillStyle = col; g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.closePath(); g.fill(); };
  const mir = pts => pts.map((v, i) => i % 2 ? v : -v);
  const both = (g, colL, colR, pts) => { poly(g, colL, pts); poly(g, colR, mir(pts)); };   // sisi kiri terang, kanan gelap
  const disc = (g, x, y, r, col) => { g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };

  function plane(g, c) {                                   // hidung menghadap ke atas
    both(g, c.wing, c.wingD, [-4, -5, -27, 6, -27, 12, -4, 8]);
    both(g, c.tip, c.tipD, [-20, 2, -27, 6, -27, 12, -20, 11]);
    both(g, c.wing, c.wingD, [-2, 12, -11, 20, -11, 23, -2, 21]);
    both(g, c.body, c.bodyD, [0, -24, -6, -13, -7, 10, -3, 23, 0, 24]);
    poly(g, c.glass, [0, -12, -3.5, -5, 0, 2, 3.5, -5]);
    poly(g, '#ffffff', [0, -12, -3.5, -5, 0, -4]);
    disc(g, 0, -22, 2.5, c.nose);
  }
  function buildSprites() {
    SP.player = sprite(66, 56, g => {
      both(g, '#2f8fe8', '#1c62b4', [-5, -6, -31, 5, -31, 15, -5, 11]);
      both(g, '#ffc933', '#d99a12', [-23, 2, -31, 5, -31, 15, -23, 14]);
      both(g, '#e8f1ff', '#b9c9e6', [-12, -9, -17, -4, -17, 17, -12, 22, -9, 17, -9, -4]);
      both(g, '#e23b45', '#a81f2b', [-13, -11, -17, -4, -9, -4]);
      both(g, '#2f8fe8', '#1c62b4', [-3, 13, -14, 21, -14, 25, -3, 23]);
      both(g, '#52b4ff', '#2475cf', [0, -27, -6, -14, -8, 11, -4, 23, 0, 25]);
      poly(g, '#10355f', [0, -15, -4, -6, -3, 4, 3, 4, 4, -6]);
      poly(g, '#8fe6ff', [0, -14, -3, -6, -2, 0, 0, 0]);
      poly(g, '#ffc933', [0, -27, -3.5, -19, 3.5, -19]);
    });
    SP.drone = sprite(26, 30, g => {
      both(g, '#2f8fe8', '#1c62b4', [-3, -2, -12, 5, -12, 9, -3, 8]);
      both(g, '#e8f1ff', '#9db3d8', [0, -13, -4, -5, -4, 10, 0, 13]);
      disc(g, 0, -2, 2.4, '#ffc933');
    });
    const turn = fn => g => { g.rotate(Math.PI); fn(g); };
    SP.kecil = sprite(56, 50, turn(g => plane(g, { body: '#9bd23c', bodyD: '#6a9a22', wing: '#86bd30', wingD: '#5b841d', tip: '#3d4436', tipD: '#2a3025', glass: '#d23c3c', nose: '#444' })));
    SP.merah = sprite(56, 50, turn(g => plane(g, { body: '#f4514f', bodyD: '#b82c33', wing: '#e23f43', wingD: '#9f2229', tip: '#f4f0ea', tipD: '#cbc5bc', glass: '#3bb6e8', nose: '#444' })));
    SP.kamikaze = sprite(40, 48, turn(g => {
      both(g, '#b05cf0', '#7431ad', [-3, -4, -18, 14, -17, 18, -3, 11]);
      both(g, '#e6d0ff', '#a77cd8', [0, -22, -5, -6, -5, 14, 0, 20]);
      disc(g, 0, -4, 3, '#ffd23b');
    }));
    SP.berat = sprite(112, 84, turn(g => {
      both(g, '#8c97a8', '#5f6879', [-9, -12, -54, 4, -54, 18, -9, 16]);
      both(g, '#e8573f', '#ab3320', [-44, 0, -54, 4, -54, 18, -44, 17]);
      both(g, '#8c97a8', '#5f6879', [-5, 24, -25, 34, -25, 39, -5, 37]);
      [-30, 30].forEach(x => { poly(g, '#454d5c', [x - 6, -8, x + 6, -8, x + 5, 18, x - 5, 18]); poly(g, '#ffc933', [x - 6, -8, x, -15, x + 6, -8]); });
      both(g, '#aeb9cc', '#6f7a8f', [0, -38, -11, -24, -13, 18, -6, 38, 0, 40]);
      poly(g, '#2b3a55', [0, -28, -7, -18, 7, -18]);
      disc(g, 0, 6, 6, '#d94b36'); disc(g, -1.5, 4.5, 2.4, '#ff9a80');
    }));
    SP.ranjau = sprite(40, 40, g => {
      for (let i = 0; i < 8; i++) { g.save(); g.rotate(i * TAU / 8); poly(g, '#c9ccd6', [-3, -11, 0, -19, 3, -11]); g.restore(); }
      disc(g, 0, 0, 13, '#3b4052'); disc(g, -3, -3, 8, '#585f76'); disc(g, 0, 0, 4.5, '#ff3b4d');
    });
    SP.tawon = sprite(46, 52, turn(g => {
      both(g, '#ffd23b', '#c99510', [-3, -6, -22, 12, -20, 17, -3, 9]);
      both(g, '#2b2b33', '#17171d', [-11, 3, -16, 7, -14, 13, -9, 11]);
      both(g, '#ffd23b', '#c99510', [0, -25, -6, -8, -6, 12, 0, 22]);
      poly(g, '#2b2b33', [-6, 0, 6, 0, 6, 5, -6, 5]); poly(g, '#2b2b33', [-5, 10, 5, 10, 3, 15, -3, 15]);
      disc(g, 0, -10, 3, '#e23b45');
    }));
    SP.meteor = sprite(48, 48, g => {
      poly(g, '#6d4a3a', [-20, -6, -10, -20, 8, -19, 21, -5, 17, 13, 2, 21, -15, 15]);
      poly(g, '#94664d', [-20, -6, -10, -20, 8, -19, 2, -2, -8, 6]);
      poly(g, '#b98566', [-13, -9, -8, -16, 2, -14, -4, -6]);
      disc(g, 7, 6, 4, '#4c3228'); disc(g, -7, 9, 2.5, '#4c3228');
    });
    SP.tank = sprite(44, 44, g => {
      poly(g, '#3c3a2c', [-18, -17, -9, -17, -9, 17, -18, 17]); poly(g, '#3c3a2c', [18, -17, 9, -17, 9, 17, 18, 17]);
      for (let y = -14; y < 16; y += 6) { g.fillStyle = '#6a6750'; g.fillRect(-18, y, 9, 2); g.fillRect(9, y, 9, 2); }
      poly(g, '#8a8c4a', [-11, -14, 11, -14, 13, 14, -13, 14]);
      poly(g, '#a6a95c', [-11, -14, 0, -14, 0, 14, -13, 14]);
    });
    SP.turret = sprite(40, 40, g => {                       // laras ke arah bawah (diputar ke pemain)
      g.fillStyle = '#2f3128'; g.fillRect(-2.5, 0, 5, 19);
      poly(g, '#b9bd68', [-8, -5, 0, -10, 8, -5, 8, 5, 0, 10, -8, 5]);
      poly(g, '#80833f', [0, -10, 8, -5, 8, 5, 0, 10]);
      disc(g, 0, 0, 3, '#d94b36');
    });
    SP.pod = sprite(48, 48, g => {
      poly(g, '#59606e', [-18, -9, -9, -19, 9, -19, 18, -9, 18, 9, 9, 19, -9, 19, -18, 9]);
      poly(g, '#7d8798', [-18, -9, -9, -19, 0, -19, 0, 19, -9, 19, -18, 9]);
      g.fillStyle = '#20242c'; g.fillRect(-7, 6, 4, 18); g.fillRect(3, 6, 4, 18);
      disc(g, 0, -1, 8, '#e23b45'); disc(g, -2, -3, 3, '#ff9aa0');
    });
    buildBosses();
  }
  function buildBosses() {
    const rivets = (g, ys, x, col) => ys.forEach(y => { disc(g, -x, y, 2, col); disc(g, x, y, 2, col); });
    SP.boss0 = sprite(220, 170, g => {                      // Kalajengking Baja: benteng capit
      both(g, '#b9772f', '#83501c', [-20, -30, -104, -8, -104, 18, -20, 24]);
      both(g, '#d99a42', '#9c6624', [-70, 10, -96, 30, -90, 70, -72, 52, -78, 70, -58, 44, -56, 18]);
      both(g, '#e0a64c', '#a26d28', [0, -80, -16, -66, -22, -40, -34, -20, -36, 28, -18, 54, 0, 62]);
      both(g, '#6e4a1e', '#4c3213', [-6, -80, -26, -78, -22, -58, -10, -62]);
      poly(g, '#40301c', [-18, -26, 18, -26, 24, 14, 0, 34, -24, 14]);
      disc(g, 0, 2, 14, '#c9302c'); disc(g, -4, -2, 5, '#ff8a7a');
      rivets(g, [-30, -14, 22, 38], 26, '#5a3d18');
    });
    SP.boss1 = sprite(230, 180, g => {                      // Hiu Samudra: pesawat induk bersirip
      both(g, '#4e86ad', '#2d5a7c', [-22, -20, -112, 34, -108, 52, -22, 30]);
      both(g, '#4e86ad', '#2d5a7c', [-12, -60, -46, -82, -40, -56, -18, -40]);
      both(g, '#7fb8d8', '#46789c', [0, 84, -16, 66, -30, 30, -30, -40, -18, -70, 0, -76]);
      both(g, '#eef7fb', '#bcd3df', [0, 80, -10, 62, -16, 20, -10, -30, 0, -36]);
      both(g, '#1b2f45', '#12202f', [-24, 28, -17, 38, -27, 44]);
      for (let i = 0; i < 5; i++) poly(g, '#fff', [-14 + i * 6, 62, -11 + i * 6, 71, -8 + i * 6, 62]);
      disc(g, 0, -6, 14, '#e23b45'); disc(g, -4, -10, 5, '#ff9aa0');
      rivets(g, [14, 26, 38], 52, '#1b2f45');
    });
    SP.boss2 = sprite(210, 180, g => {                      // Kumbang Raksasa: heli tempur lapis baja
      both(g, '#3f4a39', '#2a3226', [-30, -6, -100, -2, -100, 12, -30, 16]);
      both(g, '#3f4a39', '#2a3226', [-8, -50, -14, -86, -3, -86, 0, -60]);
      both(g, '#6fae3a', '#44761f', [0, 70, -24, 58, -46, 24, -48, -20, -30, -50, 0, -62]);
      both(g, '#8fd04d', '#5b9230', [-6, 36, -38, 16, -40, -18, -24, -42, -6, -48]);
      g.fillStyle = '#23301a'; g.fillRect(-2, -50, 4, 88);
      both(g, '#243448', '#16222f', [-4, 66, -22, 54, -26, 40, -6, 44]);
      disc(g, 0, -4, 15, '#f2b01e'); disc(g, -4, -9, 5, '#ffe59a');
      rivets(g, [-30, 4, 24], 30, '#26400f');
    });
    SP.boss3 = sprite(230, 180, g => {                      // Beruang Kutub: pembom benteng es
      both(g, '#c8dbea', '#8ea8bf', [-30, -48, -112, -22, -112, 24, -30, 34]);
      both(g, '#5d89b5', '#3b5f85', [-84, -31, -112, -22, -112, 24, -84, 28]);
      [-66, 66].forEach(x => { poly(g, '#44556b', [x - 11, -40, x + 11, -40, x + 9, 38, x - 9, 38]); disc(g, x, 40, 8, '#ff8a3b'); });
      both(g, '#f4faff', '#b9cddd', [0, 78, -24, 64, -38, 30, -38, -50, -22, -74, 0, -78]);
      both(g, '#44698f', '#2f4c6b', [-12, 66, -30, 44, -8, 40]);
      poly(g, '#2f4c6b', [-24, -40, 24, -40, 18, 22, -18, 22]);
      disc(g, 0, -8, 15, '#35c8ff'); disc(g, -4, -13, 5, '#d4f6ff');
      rivets(g, [-56, 34, 52], 22, '#44556b');
    });
    SP.boss4 = sprite(240, 190, g => {                      // Naga Hitam
      both(g, '#3a2c55', '#231a36', [-16, -30, -80, -60, -118, -30, -96, -26, -112, 6, -82, -4, -88, 34, -54, 14, -20, 24]);
      both(g, '#e0364a', '#97202f', [-20, -26, -78, -52, -52, -22, -86, -10, -40, -2, -20, 6]);
      both(g, '#544178', '#31254a', [0, 90, -14, 76, -26, 52, -20, 30, -30, -6, -22, -44, -8, -62, 0, -92]);
      both(g, '#f2b01e', '#b57d0c', [-12, 64, -34, 38, -22, 52, -20, 40]);
      for (let y = -48; y < 20; y += 17) poly(g, '#231a36', [-9, y, 0, y + 11, 9, y, 0, y + 4]);
      both(g, '#ffe14a', '#ffe14a', [-14, 62, -6, 68, -14, 70]);
      disc(g, 0, 30, 13, '#e0364a'); disc(g, -4, 26, 4.5, '#ff9aa0');
    });
    SP.boss5 = sprite(230, 180, g => {                      // Raja Magma: benteng batu lava
      both(g, '#5a3a34', '#3b2421', [-28, -40, -76, -62, -112, -20, -100, 30, -62, 46, -30, 24]);
      both(g, '#ff7a1f', '#d4480f', [-50, -36, -74, -20, -62, -10, -84, 18, -58, 2, -66, -8, -40, -24]);
      both(g, '#734a40', '#4c2d28', [0, 80, -28, 62, -44, 24, -38, -38, -18, -70, 0, -60]);
      both(g, '#3b2421', '#2a1816', [-18, -70, -40, -86, -34, -50]);
      poly(g, '#ff9a1f', [0, -52, -10, -20, 4, -2, -8, 28, 2, 62, 10, 24, -2, 4, 12, -22]);
      disc(g, 0, 4, 17, '#ffb52e'); disc(g, 0, 4, 9, '#fff2a8');
      both(g, '#ffe14a', '#ffe14a', [-24, 46, -9, 50, -20, 57]);
    });
    SP.boss6 = sprite(230, 180, g => {                      // Kepiting Baja
      for (let i = 0; i < 3; i++) both(g, '#9c2f2a', '#701d1a', [-40, -26 + i * 22, -88, -44 + i * 30, -104, -24 + i * 34, -84, -32 + i * 30, -40, -12 + i * 22]);
      both(g, '#e2503c', '#a93224', [-30, 20, -62, 34, -86, 58, -80, 80, -64, 62, -52, 84, -40, 54, -28, 40]);
      both(g, '#f06a48', '#bd4129', [0, 44, -36, 34, -62, 4, -52, -32, -22, -50, 0, -52]);
      both(g, '#ff9a6b', '#d9603c', [-8, 24, -36, 14, -42, -14, -20, -34, -8, -36]);
      [-14, 14].forEach(x => { disc(g, x, 40, 8, '#f4f4f5'); disc(g, x, 42, 4, '#1c1c22'); });
      disc(g, 0, -6, 14, '#f2b01e'); disc(g, -4, -10, 5, '#ffe59a');
    });
    SP.boss7 = sprite(240, 180, g => {                      // Pari Langit
      both(g, '#6a5fd0', '#463d96', [0, -50, -36, -42, -118, -8, -104, 6, -60, 18, -26, 52, 0, 66]);
      both(g, '#9a90f0', '#6c62c4', [0, -40, -30, -30, -84, -6, -40, 8, -14, 40, 0, 50]);
      both(g, '#463d96', '#2f2970', [-6, -44, -4, -88, 0, -90, 0, -44]);
      both(g, '#e8e6ff', '#c3bff0', [-10, 56, -26, 80, -18, 82, -4, 64]);
      for (let i = 1; i < 4; i++) { disc(g, -22 * i - 8, 8 - i * 4, 4, '#5ff5e6'); disc(g, 22 * i + 8, 8 - i * 4, 4, '#5ff5e6'); }
      disc(g, 0, 4, 15, '#e23b8a'); disc(g, -4, 0, 5, '#ffb0d4');
    });
    SP.boss8 = sprite(240, 190, g => {                      // Gergaji Maut
      both(g, '#6b7280', '#474d59', [-24, -24, -86, -14, -86, 14, -24, 24]);
      [-80, 80].forEach(x => {
        for (let i = 0; i < 12; i++) { g.save(); g.translate(x, 26); g.rotate(i * TAU / 12); poly(g, '#d7dbe3', [-7, -25, 6, -36, 7, -25]); g.restore(); }
        disc(g, x, 26, 27, '#aeb4bf'); disc(g, x, 26, 16, '#6b7280'); disc(g, x, 26, 6, '#2b2f38');
      });
      both(g, '#f2b01e', '#b98408', [0, 78, -26, 66, -40, 30, -40, -52, -22, -72, 0, -72]);
      for (let y = -60; y < -20; y += 18) both(g, '#2b2f38', '#2b2f38', [-40, y, -40, y + 8, 0, y + 20, 0, y + 12]);
      both(g, '#474d59', '#30343d', [-18, 70, -30, 88, -14, 86, -6, 74]);
      disc(g, 0, 16, 18, '#2b2f38'); disc(g, 0, 16, 11, '#ff3b4d'); disc(g, -3, 13, 4, '#ffb0b8');
    });
    SP.boss9 = sprite(240, 190, g => {                      // Induk Alien: piring raksasa
      const ring = (r, col) => { const pts = []; for (let i = 0; i < 14; i++) pts.push(Math.cos(i * TAU / 14) * r, Math.sin(i * TAU / 14) * r * 0.72); poly(g, col, pts); };
      ring(112, '#3d4a63'); ring(98, '#7d8cab'); ring(70, '#566480');
      for (let i = 0; i < 12; i++) disc(g, Math.cos(i * TAU / 12) * 84, Math.sin(i * TAU / 12) * 60, 5, i % 2 ? '#5ff56a' : '#ffe14a');
      ring(48, '#2f8f5a'); ring(36, '#46c97c');
      both(g, '#12352a', '#12352a', [-6, 2, -26, -12, -22, 8]);
      disc(g, -14, -16, 7, 'rgba(255,255,255,.55)'); disc(g, 0, 40, 10, '#e23b8a');
    });
  }

  // ---------- latar bergulir per tema (satu ubin yang disambung) ----------
  const TILE = 960;
  const BG = {};
  function buildBg(theme) {
    if (BG[theme]) return BG[theme];
    const kept = Object.keys(BG); if (kept.length > 1) delete BG[kept[0]];
    let seed = 7 + theme.length * 131;
    const r = (a, b) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); };
    const c = document.createElement('canvas'); c.width = VW * 2; c.height = TILE * 2;
    const g = c.getContext('2d'); g.scale(2, 2);
    const T = {
      desert: ['#d99a55', ['#e3aa63', '#cc8a49', '#dfa05a'], ['#a9573a', '#c06c46', '#8d4530', '#d48457']],
      sea:    ['#1f7fb0', ['#2b90c1', '#18719f', '#2788b8'], ['#d9b97c', '#4f9a4a', '#6bb55a', '#c9a465']],
      jungle: ['#3f7a38', ['#4a8a40', '#356a30', '#468339'], ['#1f5427', '#2f7433', '#17421f', '#48913f']],
      snow:   ['#dbe9f4', ['#e9f3fb', '#c8dbea', '#d4e4f0'], ['#8fabc4', '#ffffff', '#6f8ca8', '#c4d8ea']],
      night:  ['#141a2e', ['#192038', '#101526', '#171d33'], ['#252e4d', '#303b61', '#1d2540', '#3a4672']],
      volcano:['#2b1c1c', ['#372322', '#201414', '#31201f'], ['#4a302c', '#63403a', '#35221f', '#7a5247']],
      sawah:  ['#5f9c3c', ['#6aa944', '#569036', '#649f40'], ['#2f7a34', '#4a9a3e', '#8b5a32', '#d0653f']],
      sky:    ['#6fb7ee', ['#7dc1f2', '#62abe6', '#76bbf0'], ['#cfe6fa', '#ffffff', '#b4d6f4', '#e8f4ff']],
      factory:['#4a505c', ['#505763', '#434954', '#4d535f'], ['#69717f', '#868f9e', '#333843', '#b98a3a']],
      space:  ['#070a1c', ['#0c1030', '#05071a', '#120d2e'], ['#6b4a9c', '#8f6ac4', '#4a3272', '#b896e4']]
    }[theme];
    g.fillStyle = T[0]; g.fillRect(0, 0, VW, TILE);
    const wrap = (y, fn) => { fn(y); fn(y - TILE); fn(y + TILE); };          // supaya sambungan ubin mulus
    const blob = (x, y, rad, n, col) => {
      const pts = [], off = r(0, TAU);
      for (let i = 0; i < n; i++) { const a = off + i / n * TAU, d = rad * r(0.7, 1.15); pts.push(x + Math.cos(a) * d, y + Math.sin(a) * d); }
      wrap(0, dy => poly(g, col, pts.map((v, i) => i % 2 ? v + dy : v)));
    };
    for (let i = 0; i < 150; i++) { g.globalAlpha = 0.55; blob(r(0, VW), r(0, TILE), r(14, 46), 6, T[1][i % 3]); }
    g.globalAlpha = 1;
    const rock = (x, y, rad) => {
      blob(x + 7, y + 9, rad, 7, 'rgba(0,0,0,.22)');
      blob(x, y, rad, 7, T[2][0]); blob(x - rad * 0.14, y - rad * 0.16, rad * 0.7, 6, T[2][1]); blob(x - rad * 0.24, y - rad * 0.28, rad * 0.36, 5, T[2][3]);
    };
    if (theme === 'desert' || theme === 'snow') {
      for (let y = 0; y < TILE; y += 48) { rock(r(-8, 20), y + r(-8, 8), r(28, 44)); rock(VW - r(-8, 20), y + r(-8, 8), r(28, 44)); }
      for (let i = 0; i < 34; i++) {
        const x = r(55, VW - 55), y = r(0, TILE);
        if (theme === 'snow') wrap(y, yy => { poly(g, 'rgba(0,0,0,.16)', [x + 4, yy - 8, x + 15, yy + 12, x - 5, yy + 12]); poly(g, '#2f6b4f', [x, yy - 14, x + 9, yy + 8, x - 9, yy + 8]); poly(g, '#f4faff', [x, yy - 14, x + 4, yy - 4, x - 4, yy - 4]); });
        else if (i % 3) for (let k = 0; k < 6; k++) blob(x + r(-6, 6), y + r(-6, 6), r(3, 6), 4, k % 2 ? '#6f8f3a' : '#8aa947');
        else rock(x, y, r(5, 10));
      }
    } else if (theme === 'sea') {
      g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 2;
      for (let i = 0; i < 120; i++) { const x = r(0, VW), y = r(0, TILE), w = r(5, 14); g.beginPath(); g.moveTo(x - w, y); g.quadraticCurveTo(x, y - 5, x + w, y); g.stroke(); }
      for (let i = 0; i < 9; i++) {
        const x = i % 2 ? r(0, 80) : r(VW - 80, VW), y = i * (TILE / 9) + r(0, 40), s = r(26, 48);
        blob(x, y, s + 9, 9, 'rgba(160,235,235,.45)'); blob(x, y, s, 8, T[2][0]); blob(x - 2, y - 3, s * 0.68, 7, T[2][1]); blob(x - 5, y - 6, s * 0.34, 6, T[2][2]);
      }
    } else if (theme === 'jungle') {
      g.strokeStyle = '#3d93b5'; g.lineWidth = 36; g.beginPath(); g.moveTo(180, 0);
      g.bezierCurveTo(80, 240, 290, 480, 180, 640); g.bezierCurveTo(110, 750, 180, 870, 180, TILE); g.stroke();
      for (let i = 0; i < 300; i++) {
        const side = i % 5, x = side < 2 ? r(0, 75) : side < 4 ? r(VW - 75, VW) : r(0, VW), y = r(0, TILE), s = side < 4 ? r(10, 19) : r(5, 9);
        blob(x + 5, y + 6, s, 7, 'rgba(0,0,0,.22)'); blob(x, y, s, 7, T[2][i % 3]); blob(x - s * 0.25, y - s * 0.3, s * 0.45, 5, T[2][3]);
      }
    } else if (theme === 'volcano') {
      const river = (w, col, bx, amp) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(bx, 0); g.bezierCurveTo(bx + amp, TILE * 0.25, bx - amp, TILE * 0.7, bx, TILE); g.stroke(); };
      [[105, 80], [265, -60]].forEach(([x, a]) => { river(34, 'rgba(255,90,20,.35)', x, a); river(20, '#e8480f', x, a); river(9, '#ffb52e', x, a); });
      for (let i = 0; i < 6; i++) { const x = r(30, VW - 30), y = i * 160 + r(0, 60), s = r(22, 38); blob(x, y, s, 9, T[2][0]); blob(x, y, s * 0.6, 8, T[2][2]); blob(x, y, s * 0.42, 8, '#ff6a1f'); blob(x, y, s * 0.2, 6, '#ffd23b'); }
      for (let y = 0; y < TILE; y += 56) { rock(r(-8, 14), y, r(24, 38)); rock(VW - r(-8, 14), y + r(0, 20), r(24, 38)); }
      for (let i = 0; i < 90; i++) { g.fillStyle = i % 2 ? '#ff8a2e' : '#ffd23b'; g.fillRect(r(0, VW), r(0, TILE), 2, 2); }
    } else if (theme === 'sawah') {
      for (let row = 0; row < 8; row++) for (let col = 0; col < 3; col++) {          // petak sawah berpematang
        const y = row * 120, x = col * 120, water = (row * 5 + col * 3) % 4 === 0;
        g.fillStyle = water ? '#5aa9b8' : ['#7cbc46', '#93c84e', '#b9c653', '#6bae40'][(row + col * 2) % 4];
        g.beginPath(); g.moveTo(x + 6, y + 8); g.quadraticCurveTo(x + 60, y - 2 + r(0, 18), x + 114, y + 8); g.lineTo(x + 112, y + 110); g.quadraticCurveTo(x + 60, y + 100 + r(0, 16), x + 8, y + 112); g.closePath(); g.fill();
        g.strokeStyle = '#8b6a3a'; g.lineWidth = 3; g.stroke();
        g.fillStyle = water ? 'rgba(255,255,255,.35)' : 'rgba(40,90,20,.4)';
        for (let a = 16; a < 108; a += 12) for (let b = 20; b < 102; b += 14) g.fillRect(x + a, y + b, water ? 6 : 2, water ? 1 : 5);
      }
      const palm = (x, y) => wrap(y, yy => { disc(g, x + 9, yy + 11, 13, 'rgba(0,0,0,.2)'); for (let k = 0; k < 7; k++) { const a = k * TAU / 7; poly(g, k % 2 ? T[2][0] : T[2][1], [x, yy, x + Math.cos(a - 0.35) * 14, yy + Math.sin(a - 0.35) * 14, x + Math.cos(a) * 23, yy + Math.sin(a) * 23, x + Math.cos(a + 0.2) * 11, yy + Math.sin(a + 0.2) * 11]); } disc(g, x, yy, 4, '#8b5a32'); });
      for (let y = 20; y < TILE; y += 64) { palm(r(4, 28), y); palm(VW - r(4, 28), y + 30); }
      for (let i = 0; i < 5; i++) { const x = i % 2 ? 108 : 228, y = i * 192 + 108; g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x - 10, y - 8, 36, 28); poly(g, '#d0653f', [x - 16, y - 12, x + 16, y - 12, x + 16, y, x - 16, y]); poly(g, '#a34a2c', [x - 16, y, x + 16, y, x + 16, y + 12, x - 16, y + 12]); }
    } else if (theme === 'sky') {
      for (let i = 0; i < 26; i++) {
        const x = r(-10, VW + 10), y = r(0, TILE), s = r(18, 40);
        g.globalAlpha = i % 3 ? 0.92 : 0.55;
        [[0, 0, 1], [-0.9, 0.2, 0.68], [0.95, 0.15, 0.72], [0.25, -0.45, 0.7]].forEach(([dx, dy, k]) => blob(x + dx * s, y + dy * s + 7, s * k, 11, T[2][2]));
        [[0, 0, 1], [-0.9, 0.2, 0.68], [0.95, 0.15, 0.72], [0.25, -0.45, 0.7]].forEach(([dx, dy, k]) => blob(x + dx * s, y + dy * s, s * k, 11, T[2][0]));
        blob(x - s * 0.15, y - s * 0.3, s * 0.55, 9, T[2][1]);
        g.globalAlpha = 1;
      }
    } else if (theme === 'factory') {
      g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 2;
      for (let y = 0; y < TILE; y += 80) for (let x = 0; x < VW; x += 90) { g.strokeRect(x, y, 90, 80); [[6, 6], [82, 6], [6, 72], [82, 72]].forEach(([a, b]) => disc(g, x + a, y + b, 1.6, '#2b2f38')); }
      [64, 296].forEach(x => { g.fillStyle = '#333843'; g.fillRect(x - 9, 0, 18, TILE); g.fillStyle = '#868f9e'; g.fillRect(x - 6, 0, 5, TILE); for (let y = 30; y < TILE; y += 120) { g.fillStyle = '#b98a3a'; g.fillRect(x - 12, y, 24, 10); } });
      for (let i = 0; i < 8; i++) { const x = i % 2 ? 28 : 332, y = i * 120 + 50; disc(g, x + 8, y + 10, 25, 'rgba(0,0,0,.3)'); disc(g, x, y, 25, T[2][0]); disc(g, x - 4, y - 4, 17, T[2][1]); disc(g, x, y, 7, T[2][2]); }
      for (let i = 0; i < 5; i++) {
        const y = i * 192 + 90, x = i % 2 ? 95 : 185;
        g.fillStyle = '#e0b32e'; g.fillRect(x, y, 80, 56);
        g.save(); g.beginPath(); g.rect(x, y, 80, 56); g.clip(); g.strokeStyle = '#23262e'; g.lineWidth = 8; for (let k = -56; k < 90; k += 20) { g.beginPath(); g.moveTo(x + k, y + 56); g.lineTo(x + k + 56, y); g.stroke(); } g.restore();
        g.fillStyle = '#2b2f38'; g.fillRect(x + 8, y + 8, 64, 40); g.fillStyle = '#ff8a2e'; for (let k = 0; k < 4; k++) g.fillRect(x + 14 + k * 15, y + 14, 8, 28);
      }
    } else if (theme === 'space') {
      for (let i = 0; i < 14; i++) { g.globalAlpha = 0.09; blob(r(0, VW), r(0, TILE), r(50, 100), 10, i % 2 ? '#8a4ae0' : '#2f8fe8'); g.globalAlpha = 1; }
      for (let i = 0; i < 260; i++) { g.fillStyle = ['#ffffff', '#9fd8ff', '#ffe9a8', '#8a93c4'][i % 4]; const z = i % 17 ? 1.3 : 2.6; g.fillRect(r(0, VW), r(0, TILE), z, z); }
      [[60, 150, 38, 0], [300, 520, 56, 1], [90, 780, 22, 2]].forEach(([x, y, s, k]) => {
        const c = [['#c9603c', '#e8885a'], ['#4a3272', '#8f6ac4'], ['#2f7a8f', '#57b6c4']][k];
        blob(x, y, s, 16, c[0]); blob(x - s * 0.18, y - s * 0.2, s * 0.68, 12, c[1]);
        if (k === 1) { g.strokeStyle = 'rgba(230,200,140,.7)'; g.lineWidth = 6; g.beginPath(); g.ellipse(x, y, s * 1.6, s * 0.42, -0.3, 0, TAU); g.stroke(); }
      });
      for (let i = 0; i < 16; i++) rock(i % 2 ? r(0, 60) : r(VW - 60, VW), r(0, TILE), r(5, 11));
    } else {
      g.fillStyle = '#2b3350';
      [90, 270].forEach(x => g.fillRect(x - 11, 0, 22, TILE));
      g.fillStyle = '#c9a43a'; for (let y = 0; y < TILE; y += 40) { g.fillRect(89, y, 2, 18); g.fillRect(269, y, 2, 18); }
      for (let y = 0; y < TILE; y += 60) [8, 40, 116, 160, 204, 292, 324].forEach(x => {
        const w = r(24, 34), h = r(30, 48), top = T[2][Math.floor(r(0, 3.99))];
        g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x + 6, y + 8, w, h);
        g.fillStyle = top; g.fillRect(x, y, w, h);
        for (let wy = y + 5; wy < y + h - 4; wy += 8) for (let wx = x + 5; wx < x + w - 4; wx += 8) if (r(0, 1) < 0.3) { g.fillStyle = r(0, 1) < 0.7 ? '#ffd86b' : '#6be6ff'; g.fillRect(wx, wy, 3, 3); }
      });
    }
    return (BG[theme] = c);
  }

  // ---------- state ----------
  const S = {
    open: false, mode: 'menu', t: 0, scroll: 0, level: 0, stageT: 0, wave: 0, nextWave: 0, phase: 'wave', phaseT: 0,
    start: 0, pick: 0, score: 0, shownScore: -1, continues: 2, shake: 0, flash: 0, bombT: 0, banner: null, startBest: 0,
    p: { x: VW / 2, y: 540, weapon: 'v', lv: 1, lives: 3, bombs: 3, inv: 0, dead: 0, fire: 0, mis: 0, dfire: 0, shield: false, energy: 0 },
    lastP: -99, arcs: [], mega: 0, combo: 0, comboT: 0, event: null,
    pb: [], eb: [], en: [], items: [], parts: [], floats: [], boss: null
  };
  const diff = () => Math.floor(S.level - S.start * 0.65);  // mulai dari map jauh tidak langsung brutal
  const bspeed = () => 1 + Math.min(0.7, diff() * 0.09);

  // ---------- efek ----------
  function burst(x, y, n, size, cols) {
    for (let i = 0; i < n && S.parts.length < 260; i++) {
      const a = rnd(0, TAU), v = rnd(20, 190);
      S.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: rnd(0.25, 0.65), s: rnd(size * 0.4, size), col: cols || ['#fff2a8', '#ffb52e', '#ff6a1f', '#e8372a'][i % 4], a: rnd(0, TAU) });
    }
  }
  const float = (x, y, text, col) => { if (S.floats.length < 30) S.floats.push({ x, y, text, col: col || '#fff', t: 0 }); };
  function addScore(n) { S.score += n; if (S.score > best) { best = S.score; lsSet(LS.best, String(best)); } }
  const banner = (a, b, dur, col) => { S.banner = { a, b, t: 0, dur, col: col || '#ffe27a' }; };

  // ---------- musuh ----------
  const ETYPE = {
    kecil:    { hp: 2,  r: 17, score: 100,  fire: 2.6 },
    merah:    { hp: 5,  r: 18, score: 200,  fire: 1.9 },
    kamikaze: { hp: 3,  r: 13, score: 150,  fire: 99 },
    ranjau:   { hp: 7,  r: 16, score: 250,  fire: 99 },
    tawon:    { hp: 6,  r: 16, score: 350,  fire: 99 },
    meteor:   { hp: 9,  r: 20, score: 120,  fire: 99 },
    tank:     { hp: 12, r: 17, score: 400,  fire: 2.1, ground: true },
    berat:    { hp: 55, r: 34, score: 1200, fire: 1.7 }
  };
  let uid = 1;
  function spawn(type, x, y, extra) {
    const d = ETYPE[type];
    const e = Object.assign({ id: uid++, type, x, y, vx: 0, vy: 90, hp: d.hp * (1 + diff() * 0.22) * 1.3, r: d.r, t: 0, cd: rnd(0.5, d.fire), hit: 0, pat: 'lurus', drop: false, a: 0 }, extra || {});
    S.en.push(e); return e;
  }
  const WAVES = [
    () => { const x = rnd(90, VW - 90); [0, 1, -1, 2, -2].forEach(i => spawn('kecil', x + i * 36, -30 - Math.abs(i) * 30, { vy: 105 })); },
    () => { const left = Math.random() < 0.5; for (let i = 0; i < 5; i++) spawn('kecil', left ? -30 - i * 46 : VW + 30 + i * 46, 70 + i * 6, { vx: left ? 125 : -125, vy: 34, pat: 'sisi' }); },
    () => { [70, VW - 70].forEach(x => { for (let i = 0; i < 3; i++) spawn('kecil', x, -30 - i * 52, { vy: 90, pat: 'goyang', a: x < VW / 2 ? 0 : Math.PI }); }); },
    () => { [70, 180, 290].forEach((x, i) => spawn('merah', x, -40 - (i === 1 ? 40 : 0), { vy: 110, pat: 'berhenti', stop: rnd(90, 170) })); },
    () => { for (let i = 0; i < 3 + Math.min(4, diff()); i++) spawn('kamikaze', rnd(30, VW - 30), -30 - i * 70, { vy: 130, pat: 'seruduk' }); },
    () => { [rnd(60, 130), rnd(230, 300)].forEach((x, i) => spawn('tank', x, -30 - i * 80, { vy: 46 })); },
    () => { spawn('berat', rnd(90, VW - 90), -60, { vy: 70, pat: 'berhenti', stop: 130, drop: true }); },
    () => { [50, 135, 225, 310].forEach((x, i) => spawn('ranjau', x + rnd(-15, 15), -30 - (i % 2) * 70, { vy: 52, pat: 'goyang', a: i })); },
    () => { const n = 2 + Math.min(2, diff()); for (let i = 0; i < n; i++) { const left = i % 2 === 0; spawn('tawon', left ? -26 : VW + 26, 80 + i * 48, { vy: 0, pat: 'sengat', tx: left ? 55 + i * 25 : VW - 55 - i * 25, wait: -i * 0.35 }); } }
  ];
  const WAVE_ORDER = [0, 1, 8, 3, 7, 2, 5, 8, 6, 4, 7, 1, 3, 8, 5, 2, 6, 7];

  function shoot(x, y, ang, spd, kind) {
    if (S.eb.length > 220) return;
    const v = spd * bspeed();
    S.eb.push({ x, y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, r: kind === 'big' ? 7 : 4.2, kind: kind || 'orb' });
  }
  const aim = (x, y) => Math.atan2(S.p.y - y, S.p.x - x);
  const fan = (x, y, n, gap, spd, base, kind) => { const b = base == null ? aim(x, y) : base; for (let i = 0; i < n; i++) shoot(x, y, b + (i - (n - 1) / 2) * gap, spd, kind); };

  function updateEnemy(e, dt) {
    const p = S.p, def = ETYPE[e.type];
    e.t += dt; if (e.hit > 0) e.hit -= dt;
    if (e.stun > 0) { e.stun -= dt; return; }                 // tersengat petir: diam sesaat
    if (e.pat === 'sengat') {                                 // masuk dari samping, membidik, lalu menukik
      if (!e.dash) {
        e.x += (e.tx - e.x) * Math.min(1, dt * 3); e.wait += dt;
        if (e.wait > 1.3 && p.dead <= 0) { const a = aim(e.x, e.y); e.dash = true; e.vx = Math.cos(a) * 430; e.vy = Math.sin(a) * 430; }
        return;
      }
    }
    if (e.pat === 'goyang') e.x += Math.cos(e.t * 2.4 + e.a) * 85 * dt;
    else if (e.pat === 'sisi') e.vy += 22 * dt;
    else if (e.pat === 'berhenti' && e.y >= e.stop && !e.left) { e.vy = 0; e.wait = (e.wait || 0) + dt; e.x += Math.sin(e.t * 1.5) * 30 * dt; if (e.wait > (e.type === 'berat' ? 7 : 3)) { e.left = true; e.vy = 80; } }
    else if (e.pat === 'seruduk' && e.t < 1.5 && p.dead <= 0) {
      const a = aim(e.x, e.y), sp = 150 + diff() * 14;
      e.vx += (Math.cos(a) * sp - e.vx) * dt * 3; e.vy += (Math.max(90, Math.sin(a) * sp) - e.vy) * dt * 3;
    }
    e.x += e.vx * dt; e.y += e.vy * dt;
    e.cd -= dt;
    if (e.cd <= 0 && e.y > 10 && e.y < VH * 0.62 && p.dead <= 0) {
      e.cd = Math.max(0.7, def.fire - diff() * 0.12) * rnd(0.85, 1.3) * 0.85;
      if (e.type === 'kecil') { if (Math.random() < 0.5 + diff() * 0.08) shoot(e.x, e.y + 14, aim(e.x, e.y), 140); }
      else if (e.type === 'merah') fan(e.x, e.y + 14, diff() > 1 ? 3 : 1, 0.22, 155);
      else if (e.type === 'tank') { fan(e.x, e.y, 2, 0.12, 135); }
      else if (e.type === 'berat') { fan(e.x, e.y + 24, 5 + Math.min(4, diff()), 0.26, 125, Math.PI / 2); shoot(e.x - 30, e.y, aim(e.x - 30, e.y), 165); shoot(e.x + 30, e.y, aim(e.x + 30, e.y), 165); }
    }
  }

  const mult = () => Math.min(5, 1 + Math.floor(S.combo / 8));
  function charge(n) {
    const p = S.p;
    if (S.mega > 0 || p.energy >= 100) return;
    p.energy = Math.min(100, p.energy + n);
    if (p.energy >= 100) { sfx.item(); float(p.x, p.y - 40, 'MEGA LASER SIAP!', '#8ff7ff'); }
    hudButtons();
  }

  // ---------- petir: sambaran yang merambat ke musuh terdekat ----------
  function zapTargets() {
    const t = [];
    S.en.forEach(e => { if (!e.dead && e.y > 0 && e.y < VH) t.push({ x: e.x, y: e.y, e }); });
    const b = S.boss; if (b && b.ready && !b.dying) bossTargets(b).forEach(q => t.push({ x: q.x, y: q.y, boss: q }));
    return t;
  }
  function jag(x1, y1, x2, y2) {
    const pts = [x1, y1], n = Math.max(3, Math.round(Math.hypot(x2 - x1, y2 - y1) / 22));
    for (let i = 1; i < n; i++) { const k = i / n; pts.push(x1 + (x2 - x1) * k + rnd(-9, 9), y1 + (y2 - y1) * k + rnd(-9, 9)); }
    pts.push(x2, y2); return pts;
  }
  function zap() {
    const p = S.p, pool = zapTargets(), jumps = 1 + Math.ceil(p.lv * 0.8);
    let x = p.x, y = p.y - 24, dmg = 2.2 + p.lv * 0.45, range = Math.max(440, VH * 0.72);
    for (let j = 0; j < jumps; j++) {
      let bi = -1, bd = range * range;
      pool.forEach((t, i) => { if (j === 0 && t.y > p.y) return; const d = (t.x - x) ** 2 + (t.y - y) ** 2; if (d < bd) { bd = d; bi = i; } });
      if (bi < 0) break;
      const t = pool.splice(bi, 1)[0];
      S.arcs.push({ pts: jag(x, y, t.x, t.y), t: 0 });
      if (S.parts.length < 220) burst(t.x, t.y, 3, 5, '#e6d4ff');
      if (t.e) { if (t.e.type !== 'berat') t.e.stun = 0.22; t.e.hp -= dmg; t.e.hit = 0.07; if (t.e.hp <= 0 && !t.e.dead) killEnemy(t.e); }
      else if (S.boss && !S.boss.dying) { damageBoss(S.boss, t.boss, dmg * 1.3); charge(0.2); }
      x = t.x; y = t.y; dmg *= 0.75; range = 150;
    }
    if (y === p.y - 24) S.arcs.push({ pts: jag(x, y, x + rnd(-50, 50), y - rnd(60, 120)), t: 0 });
    sfx.zap();
  }

  // ---------- Mega Laser ----------
  const MEGA_W = 74;
  function useMega() {
    const p = S.p;
    if (S.mode !== 'play' || p.dead > 0 || p.energy < 100 || S.mega > 0) return;
    p.energy = 0; S.mega = 3; p.inv = Math.max(p.inv, 3.6); S.shake = 10; S.flash = 0.4; sfx.mega(); buzz([30, 30, 200]);
    hudButtons();
  }
  function updateMega(dt) {
    if (S.mega <= 0) return;
    const p = S.p; S.mega -= dt; S.shake = Math.max(S.shake, 4);
    const inBeam = (o, r) => o.y < p.y && Math.abs(o.x - p.x) < MEGA_W / 2 + r;
    S.en.forEach(e => { if (!e.dead && e.y > -20 && inBeam(e, e.r)) { e.hp -= 70 * dt; e.hit = 0.05; if (e.hp <= 0) killEnemy(e); } });
    S.eb.forEach(q => { if (inBeam(q, q.r)) q.dead = true; });
    const b = S.boss;
    if (b && b.ready && !b.dying) {
      b.pods.forEach(q => { if (q.hp > 0 && inBeam(q, 20)) damageBoss(b, q, 45 * dt); });
      if (inBeam(b, 48)) damageBoss(b, null, 55 * dt);
    }
    if (S.parts.length < 220) burst(p.x + rnd(-30, 30), p.y - rnd(20, VH * 0.7), 1, 5, '#bff8ff');
  }

  function killEnemy(e) {
    e.dead = true;
    const big = e.type === 'berat';
    S.combo++; S.comboT = 2.4;
    const sc = ETYPE[e.type].score * mult();
    burst(e.x, e.y, big ? 36 : 12, big ? 11 : 7, e.type === 'meteor' ? ['#b98566', '#94664d', '#6d4a3a', '#ffb52e'][e.id % 4] : null); sfx.boom(big); addScore(sc); float(e.x, e.y, '+' + sc);
    charge(big ? 18 : e.type === 'meteor' ? 2 : 4);
    if (e.type === 'ranjau') for (let i = 0; i < 8; i++) shoot(e.x, e.y, i * TAU / 8 + e.t, 95);
    if (S.combo % 10 === 0) float(VW / 2, VH * 0.5, 'COMBO ' + S.combo + '!', '#ffe27a');
    if (big) { S.shake = 8; buzz(40); }
    if (e.drop) dropItem(e.x, e.y, e.gift);
    else if (Math.random() < 0.055) dropItem(e.x, e.y);
  }

  // ---------- item ----------
  // Isi item acak mengikuti keadaan pemain: senjata lemah = lebih sering P, senjata kuat = lebih sering poin.
  // P acak dijeda minimal 9 detik supaya level tidak langsung penuh lagi setelah mati.
  function pickItem() {
    const lv = S.p.lv;
    const table = lv <= 2 ? { P: 46, z: 4, l: 4, m: 4, B: 8, T: 8, H: 3, S: 23 }
      : lv <= 3 ? { P: 28, v: 7, z: 8, l: 8, m: 8, B: 8, T: 8, H: 3, S: 22 }
      : { P: 10, v: 8, z: 9, l: 9, m: 9, B: 7, T: 7, H: 3, S: 38 };
    let q = Math.random() * Object.values(table).reduce((a, b) => a + b, 0), k = 'S';
    for (const key in table) { q -= table[key]; if (q <= 0) { k = key; break; } }
    if (k === 'P') { if (S.t - S.lastP < 9) return 'S'; S.lastP = S.t; }
    return k;
  }
  function dropItem(x, y, kind) {
    if (!kind) kind = pickItem();
    S.items.push({ x: clamp(x, 20, VW - 20), y, vx: Math.random() < 0.5 ? -42 : 42, vy: 52, kind, t: 0 });
  }
  function takeItem(it) {
    const p = S.p, k = it.kind;
    if (k === 'C') { addScore(200); charge(2); if (every('c', 60)) beep(1200, 0.08, 'square', 0.03, 1700); return; }
    sfx.item(); buzz(15);
    let msg = '';
    if (k === 'T') { p.shield = true; msg = 'PERISAI AKTIF'; }
    else if (k === 'P') { if (p.lv < MAXLV) { p.lv++; msg = 'POWER ' + p.lv; } else { addScore(2000); msg = '+2000'; } }
    else if (WEAPON[k]) {
      if (p.weapon === k) { if (p.lv < MAXLV) { p.lv++; msg = 'POWER ' + p.lv; } else { addScore(2000); msg = '+2000'; } }
      else { p.weapon = k; msg = WEAPON[k].name; }
    }
    else if (k === 'B') { if (p.bombs < 5) { p.bombs++; msg = 'BOM +1'; } else { addScore(1500); msg = '+1500'; } }
    else if (k === 'H') { if (p.lives < 5) { p.lives++; msg = 'NYAWA +1'; } else { addScore(3000); msg = '+3000'; } }
    else { addScore(1000); msg = '+1000'; }
    float(it.x, it.y - 12, msg, '#8ff7ff'); hudButtons();
  }

  // ---------- tembakan pemain ----------
  const bullet = (o) => { if (S.pb.length < 200) S.pb.push(o); };
  function playerFire(dt) {
    const p = S.p;
    p.fire -= dt; p.mis -= dt; p.dfire -= dt;
    if (p.fire <= 0) {
      if (p.weapon !== 'z') sfx.shot();
      if (p.weapon === 'z') {
        p.fire = 0.18; zap();
        [-8, 8].forEach(ox => bullet({ x: p.x + ox, y: p.y - 22, vx: 0, vy: -600, dmg: 0.8, r: 4, k: 'd' }));
      } else if (p.weapon === 'v') {
        p.fire = 0.12;
        const set = [[[-7, 0], [7, 0]], [[0, 0], [-10, -0.07], [10, 0.07]], [[-6, 0], [6, 0], [-12, -0.14], [12, 0.14]], [[0, 0], [-8, -0.07], [8, 0.07], [-14, -0.19], [14, 0.19]], [[-6, 0], [6, 0], [-10, -0.09], [10, 0.09], [-14, -0.2], [14, 0.2], [0, 0]]][p.lv - 1];
        set.forEach(([ox, a], i) => bullet({ x: p.x + ox, y: p.y - 24 - (i === 6 ? 8 : 0), vx: Math.sin(a) * 620, vy: -Math.cos(a) * 620, dmg: 1, r: 4, k: 'v' }));
      } else if (p.weapon === 'l') {
        p.fire = 0.11;
        const w = 4 + p.lv * 2.2;
        bullet({ x: p.x, y: p.y - 34, vx: 0, vy: -900, dmg: 1.5 + p.lv * 0.65, r: w / 2 + 1, w, k: 'l', hits: {} });
        if (p.lv >= 4) [-18, 18].forEach(ox => bullet({ x: p.x + ox, y: p.y - 14, vx: 0, vy: -900, dmg: 1, r: 3, w: 4, k: 'l', hits: {} }));
      } else {
        p.fire = 0.15;
        [-7, 7].forEach(ox => bullet({ x: p.x + ox, y: p.y - 22, vx: 0, vy: -600, dmg: 1, r: 4, k: 'v' }));
      }
    }
    if (p.weapon === 'm' && p.mis <= 0) {
      p.mis = 0.42;
      const n = 1 + Math.ceil(p.lv / 1.5);
      for (let i = 0; i < n; i++) { const side = i % 2 ? 1 : -1; bullet({ x: p.x + side * 16, y: p.y, vx: side * (70 + i * 30), vy: -180, dmg: 3, r: 5, k: 'm', t: 0 }); }
    }
    if (p.lv >= 3 && p.dfire <= 0) {
      p.dfire = 0.24;
      [-38, 38].forEach(ox => bullet({ x: p.x + ox, y: p.y, vx: ox > 0 ? 20 : -20, vy: -560, dmg: 0.8, r: 4, k: 'd' }));
    }
  }
  function nearestTarget(x, y) {
    let bt = null, bd = 1e9;
    const consider = (o) => { if (o.y < -10 || o.y > VH) return; const d = (o.x - x) ** 2 + (o.y - y) ** 2; if (d < bd) { bd = d; bt = o; } };
    S.en.forEach(e => { if (!e.dead) consider(e); });
    const b = S.boss; if (b && b.ready && !b.dying) bossTargets(b).forEach(consider);
    return bt;
  }

  // ---------- bos ----------
  const ATTACKS = [
    ['kipas', 'rentet', 'kipas', 'cincin'],
    ['cincin', 'panggil', 'kipas', 'hujan'],
    ['spiral', 'hujan', 'rentet', 'cincin'],
    ['sinar', 'cincin', 'kipas', 'sinar', 'hujan'],
    ['spiral', 'sinar', 'panggil', 'cincin', 'rentet', 'hujan'],
    ['hujan', 'kipas', 'cincin', 'sinar'],
    ['rentet', 'panggil', 'cincin', 'kipas', 'spiral'],
    ['kipas', 'spiral', 'rentet', 'hujan'],
    ['cincin', 'sinar', 'spiral', 'rentet', 'kipas'],
    ['spiral', 'cincin', 'sinar', 'panggil', 'hujan', 'rentet', 'kipas']
  ];
  function spawnBoss() {
    const i = S.level % NS, hp = (650 + Math.min(6, diff()) * 170) * (1 + Math.floor(S.level / NS) * 0.6) * 1.2;
    const podHp = 110 + Math.min(8, diff()) * 28;
    S.boss = { i, x: VW / 2, y: -110, hp, max: hp, t: 0, ready: false, dying: 0, hit: 0, atk: -1, at: 0, n: 0, cd: 1.2, spin: 0, beams: [], rage: false,
      pods: [-1, 1].map(s => ({ ox: s * 78, oy: 6, x: 0, y: 0, hp: podHp, hit: 0, cd: rnd(1, 2) })) };
  }
  function bossTargets(b) {
    const t = b.pods.filter(p => p.hp > 0);
    t.push({ x: b.x, y: b.y, isBody: true });
    return t;
  }
  function updateBoss(dt) {
    const b = S.boss; if (!b) return;
    b.t += dt; if (b.hit > 0) b.hit -= dt;
    if (b.dying > 0) {
      b.dying -= dt; b.y += 14 * dt;
      if (Math.random() < 0.5) { burst(b.x + rnd(-80, 80), b.y + rnd(-60, 60), 8, 11); sfx.boom(false); }
      if (b.dying <= 0) {
        burst(b.x, b.y, 90, 16); sfx.boom(true); S.shake = 16; S.flash = 0.5; buzz([60, 40, 120]);
        const sc = 8000 + diff() * 3000; addScore(sc); float(b.x, b.y, '+' + sc, '#ffe27a');
        dropItem(b.x - 40, b.y, 'P'); dropItem(b.x, b.y, 'B'); dropItem(b.x + 40, b.y, S.level % 2 ? 'H' : 'P');
        S.boss = null; S.phase = 'clear'; S.phaseT = 0; sfx.clear();
        banner('MAP ' + (S.level + 1) + ' SELESAI!', 'Ambil hadiahnya', 3.4);
      }
      return;
    }
    if (!b.ready) { b.y += 70 * dt; if (b.y >= 128) { b.y = 128; b.ready = true; b.t = 0; } }
    else { b.x = VW / 2 + Math.sin(b.t * (b.rage ? 0.95 : 0.62)) * 78; b.y = 128 + Math.sin(b.t * 1.4) * 12; }
    b.pods.forEach(p => { p.x = b.x + p.ox; p.y = b.y + p.oy; if (p.hit > 0) p.hit -= dt; });
    if (!b.ready || S.p.dead > 0) { b.beams.length = 0; return; }
    if (!b.rage && b.hp < b.max * 0.45) { b.rage = true; S.eb.length = 0; S.shake = 10; sfx.warn(); banner('BOS MENGAMUK!', '', 1.6, '#ff7a6b'); }
    // meriam samping
    b.pods.forEach(p => {
      if (p.hp <= 0) return;
      p.cd -= dt;
      if (p.cd <= 0) { p.cd = (b.rage ? 1.5 : 2.1) * rnd(0.85, 1.2); fan(p.x, p.y + 18, diff() > 1 ? 3 : 2, 0.18, 150); }
    });
    // sinar vertikal: ada garis peringatan dulu, baru menyala
    b.beams = b.beams.filter(z => { z.t += dt; return z.t < 1.7; });
    // pola serangan utama bergantian
    const list = ATTACKS[b.i], k = b.rage ? 0.72 : 1;
    b.at -= dt; b.cd -= dt * 1.12;
    if (b.at <= 0) { b.atk = (b.atk + 1) % list.length; b.at = 3.6; b.n = 0; b.cd = 0.7; return; }
    if (b.cd > 0 || b.at < 0.5) return;
    const a = list[b.atk], y = b.y + 40, more = Math.min(5, diff()) + (b.rage ? 2 : 0);
    b.n++;
    if (a === 'kipas') { fan(b.x, y, 5 + more, 0.19, 135, null, b.n % 2 ? 'orb' : 'big'); b.cd = 0.8 * k; }
    else if (a === 'rentet') { shoot(b.x - 22, y, aim(b.x - 22, y), 215, 'dart'); shoot(b.x + 22, y, aim(b.x + 22, y), 215, 'dart'); b.cd = (b.n % 6 ? 0.11 : 0.7) * k; }
    else if (a === 'cincin') { const n = 14 + more * 2; for (let j = 0; j < n; j++) shoot(b.x, b.y + 10, j / n * TAU + b.n * 0.14, 105); b.cd = 0.95 * k; }
    else if (a === 'spiral') { b.spin += 0.31; const arms = b.rage ? 4 : 3; for (let j = 0; j < arms; j++) shoot(b.x, b.y + 10, b.spin + j * TAU / arms, 112); b.cd = 0.11; }
    else if (a === 'hujan') { for (let j = 0; j < 2 + (b.rage ? 1 : 0); j++) shoot(rnd(14, VW - 14), -6, Math.PI / 2 + rnd(-0.1, 0.1), rnd(120, 175)); b.cd = 0.2 * k; }
    else if (a === 'sinar') { if (b.n <= 2) { b.beams.push({ x: S.p.x, t: 0 }); if (b.rage) b.beams.push({ x: clamp(S.p.x + (S.p.x > VW / 2 ? -90 : 90), 20, VW - 20), t: 0 }); } fan(b.x, y, 3, 0.5, 100, Math.PI / 2, 'big'); b.cd = 1.7; }
    else if (a === 'panggil') { if (b.n === 1) [40, VW - 40].forEach(x => { spawn('kamikaze', x, -20, { vy: 120, pat: 'seruduk' }); spawn('kecil', x, -80, { vy: 100, pat: 'goyang' }); }); fan(b.x, y, 3, 0.2, 160); b.cd = 0.9 * k; }
  }
  function damageBoss(b, target, dmg) {
    if (!b.ready || b.dying) return;
    if (target && !target.isBody) {
      target.hp -= dmg; target.hit = 0.07;
      if (target.hp <= 0) { burst(target.x, target.y, 30, 11); sfx.boom(true); S.shake = 8; addScore(1500); float(target.x, target.y, 'MERIAM HANCUR +1500', '#ffe27a'); dropItem(target.x, target.y, 'P'); }
    } else {
      b.hp -= dmg; b.hit = 0.06;
      if (b.hp <= 0) { b.hp = 0; b.dying = 2.2; b.beams.length = 0; S.eb.length = 0; S.en.forEach(e => { if (!e.dead) killEnemy(e); }); }
    }
  }

  // ---------- bom ----------
  function useBomb() {
    const p = S.p;
    if (S.mode !== 'play' || p.dead > 0 || p.bombs <= 0 || S.bombT > 0) return;
    p.bombs--; S.bombT = 1.1; p.inv = Math.max(p.inv, 1.9); S.flash = 0.8; S.shake = 14; sfx.bomb(); buzz([40, 30, 80]);
    S.eb.forEach((q, i) => { if (i % 3 === 0) burst(q.x, q.y, 2, 5, '#8ff7ff'); }); S.eb.length = 0;
    S.en.forEach(e => { if (e.y > -20) { e.hp -= 40; if (e.hp <= 0) killEnemy(e); } });
    const b = S.boss;
    if (b && b.ready && !b.dying) { b.beams.length = 0; b.pods.forEach(q => { if (q.hp > 0) damageBoss(b, q, 40); }); damageBoss(b, null, Math.min(120, b.max * 0.09)); }
    hudButtons();
  }

  // ---------- nyawa ----------
  // mati: kembali ke Meriam level 1, drone hilang, meter MEGA kosong
  function resetWeapon() {
    const p = S.p; p.weapon = 'v'; p.lv = 1; p.energy = 0; p.bombs = 2; S.lastP = S.t;
    S.pb.length = 0; S.arcs.length = 0;
  }
  function hurt() {
    const p = S.p;
    if (p.inv > 0 || p.dead > 0) return;
    if (p.shield) { p.shield = false; p.inv = 1.6; S.shake = 8; burst(p.x, p.y, 24, 8, '#8ff7ff'); sfx.boom(false); float(p.x, p.y - 30, 'PERISAI PECAH', '#8ff7ff'); buzz(60); return; }
    S.combo = 0; S.mega = 0;
    p.lives--;
    resetWeapon(); p.dead = 1.1; S.shake = 14; S.flash = 0.35; burst(p.x, p.y, 45, 12); sfx.die(); buzz([80, 50, 120]);
    S.eb.length = 0; if (S.boss) S.boss.beams.length = 0;
    hudButtons();
  }
  function revive() { const p = S.p; p.x = VW / 2; p.y = VH - 90; p.inv = 2.8; drag = null; hudButtons(); }

  // ---------- alur stage ----------
  function startStage(level) {
    S.level = level; S.stageT = 0; S.wave = 0; S.nextWave = 2.2; S.phase = 'wave'; S.phaseT = 0; S.boss = null; S.eb.length = 0; S.en.length = 0; S.event = null; S.eventDone = -1;
    const st = STAGES[level % NS];
    buildBg(st.theme);
    banner('MAP ' + (level + 1), st.name, 2.2);
    if (level + 1 > bestStage) { bestStage = level + 1; lsSet(LS.stage, String(bestStage)); }
  }
  const WAVES_PER_STAGE = () => 14 + Math.min(4, diff());
  function director(dt) {
    S.phaseT += dt;
    if (S.event) return runEvent(dt);
    if (S.phase === 'wave') {
      if ((S.wave === 5 || S.wave === 10) && S.eventDone !== S.wave) {
        if (S.en.length) return;                              // tunggu layar bersih dulu
        S.eventDone = S.wave;
        const meteor = (S.wave === 5) === (S.level % 2 === 0);
        S.event = { type: meteor ? 'meteor' : 'bintang', t: meteor ? 8 : 6, cd: 1.2 };
        if (meteor) { banner('HUJAN METEOR!', 'Hindari atau hancurkan', 2, '#ffb26b'); sfx.warn(); }
        else { banner('HUJAN BINTANG!', 'Raup bonusnya', 2, '#8ff7ff'); sfx.clear(); }
        return;
      }
      S.nextWave -= dt;
      if (S.wave < WAVES_PER_STAGE()) {
        if (S.nextWave <= 0 || (S.nextWave < 1.2 && !S.en.length && S.wave > 0)) {
          const w = WAVE_ORDER[(S.wave + S.level * 3) % WAVE_ORDER.length];
          WAVES[S.wave === 0 ? 0 : w === 5 && NO_GROUND[STAGES[S.level % NS].theme] ? 7 : w]();
          if (S.wave === 3 || S.wave === 8 || S.wave === 13) spawn('kecil', rnd(70, VW - 70), -90, { vy: 70, pat: 'goyang', drop: true, hp: 4, supply: true, gift: S.wave === 3 ? (S.level % 2 ? 'l' : 'z') : S.wave === 8 ? 'T' : null });
          S.wave++; S.nextWave = Math.max(1.5, 3.1 - diff() * 0.18);
        }
      } else if (!S.en.length) { S.phase = 'warn'; S.phaseT = 0; sfx.warn(); banner('⚠ AWAS BOS ⚠', STAGES[S.level % NS].boss, 2.6, '#ff6b5e'); }
    } else if (S.phase === 'warn') { if (S.phaseT > 2.6) { S.phase = 'boss'; spawnBoss(); } }
    else if (S.phase === 'clear' && S.phaseT > 3.8) startStage(S.level + 1);
  }

  function runEvent(dt) {
    const v = S.event; v.t -= dt; v.cd -= dt;
    if (v.t > 0 && v.cd <= 0) {
      if (v.type === 'meteor') { v.cd = Math.max(0.28, 0.48 - diff() * 0.03); spawn('meteor', rnd(20, VW - 20), -30, { vx: rnd(-45, 45), vy: rnd(130, 230), pat: 'jatuh', spin: rnd(-3, 3) }); }
      else { v.cd = 0.14; const x = VW / 2 + Math.sin(v.t * 2.6) * 130; S.items.push({ x, y: -14, vx: 0, vy: 190, kind: 'C', t: 0 }); }
    }
    if (v.t <= 0 && (v.type !== 'meteor' || !S.en.length)) { S.event = null; S.nextWave = 0.8; }
  }

  // ---------- update ----------
  function update(dt) {
    S.t += dt; S.scroll += dt * 62;
    if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * 36);
    if (S.flash > 0) S.flash = Math.max(0, S.flash - dt * 1.6);
    if (S.bombT > 0) S.bombT -= dt;
    if (S.banner) { S.banner.t += dt; if (S.banner.t >= S.banner.dur) S.banner = null; }
    const p = S.p;

    // pemain
    if (p.dead > 0) {
      p.dead -= dt;
      if (p.dead <= 0) { if (p.lives > 0) revive(); else return gameOver(); }
    } else {
      if (p.inv > 0) p.inv -= dt;
      const kx = (keys.ArrowRight || keys.d ? 1 : 0) - (keys.ArrowLeft || keys.a ? 1 : 0), ky = (keys.ArrowDown || keys.s ? 1 : 0) - (keys.ArrowUp || keys.w ? 1 : 0);
      p.x = clamp(p.x + kx * 300 * dt, 16, VW - 16); p.y = clamp(p.y + ky * 300 * dt, 60, VH - 28);
      playerFire(dt);
    }
    director(dt);

    if (S.comboT > 0) { S.comboT -= dt; if (S.comboT <= 0) S.combo = 0; }
    updateMega(dt);
    for (const a of S.arcs) a.t += dt;
    S.arcs = S.arcs.filter(a => a.t < 0.12);
    // peluru pemain
    for (const b of S.pb) {
      if (b.k === 'm') {
        b.t += dt;
        const tg = b.t > 0.14 && b.t < 1.6 ? nearestTarget(b.x, b.y) : null;
        let a = Math.atan2(b.vy, b.vx), sp = Math.min(620, Math.hypot(b.vx, b.vy) + 700 * dt);
        if (tg) { let d = Math.atan2(tg.y - b.y, tg.x - b.x) - a; d = Math.atan2(Math.sin(d), Math.cos(d)); a += clamp(d, -7 * dt, 7 * dt); }
        b.vx = Math.cos(a) * sp; b.vy = Math.sin(a) * sp;
        if (Math.random() < 0.35 && S.parts.length < 200) S.parts.push({ x: b.x, y: b.y, vx: 0, vy: 40, t: 0, life: 0.22, s: 4, col: '#dfe8f0', a: 0 });
        if (b.t > 3) b.dead = true;
      }
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.y < -40 || b.x < -30 || b.x > VW + 30 || b.y > VH + 40) b.dead = true;
      if (b.dead) continue;
      for (const e of S.en) {
        if (e.dead || e.y < -e.r * 0.5) continue;
        if ((b.x - e.x) ** 2 + (b.y - e.y) ** 2 < (e.r + b.r) ** 2) {
          if (b.hits) { if (b.hits[e.id]) continue; b.hits[e.id] = 1; } else b.dead = true;
          e.hp -= b.dmg; e.hit = 0.07; sfx.hit();
          if (e.hp <= 0) killEnemy(e); else if (S.parts.length < 220) burst(b.x, b.y, 2, 4);
          if (b.dead) break;
        }
      }
      const bs = S.boss;
      if (!b.dead && bs && bs.ready && !bs.dying) {
        let target = bs.pods.find(q => q.hp > 0 && (b.x - q.x) ** 2 + (b.y - q.y) ** 2 < (21 + b.r) ** 2);
        let key = target ? 'p' + target.ox : null;
        if (!target && ((b.x - bs.x) / (48 + b.r)) ** 2 + ((b.y - bs.y) / (66 + b.r)) ** 2 < 1) { target = { isBody: true }; key = 'boss'; }
        if (target && !(b.hits && b.hits[key])) {
          if (b.hits) b.hits[key] = 1; else b.dead = true;
          damageBoss(bs, target, b.dmg); sfx.hit();
          if (S.parts.length < 220 && Math.random() < 0.5) burst(b.x, b.y, 2, 4);
        }
      }
    }
    // musuh
    for (const e of S.en) {
      if (e.dead) continue;
      updateEnemy(e, dt);
      if (e.y > VH + 60 || e.x < -320 || e.x > VW + 320 || (e.pat !== 'sisi' && (e.x < -60 || e.x > VW + 60))) e.dead = true;
      else if (!ETYPE[e.type].ground && p.dead <= 0 && p.inv <= 0 && (p.x - e.x) ** 2 + (p.y - e.y) ** 2 < (e.r * 0.8 + 7) ** 2) { if (e.type !== 'berat') killEnemy(e); hurt(); }
    }
    updateBoss(dt);
    // peluru musuh (kotak kena pemain sengaja kecil, khas game arcade)
    for (const q of S.eb) {
      q.x += q.vx * dt; q.y += q.vy * dt;
      if (q.y > VH + 20 || q.y < -30 || q.x < -20 || q.x > VW + 20) q.dead = true;
      else if (p.dead <= 0 && p.inv <= 0 && (p.x - q.x) ** 2 + (p.y - q.y) ** 2 < (q.r * 0.7 + 4) ** 2) { q.dead = true; hurt(); break; }
    }
    const bs = S.boss;
    if (bs && p.dead <= 0 && p.inv <= 0) {
      if (bs.beams.some(z => z.t > 0.95 && Math.abs(p.x - z.x) < 15) && p.y > bs.y) hurt();
      else if (bs.ready && !bs.dying && ((p.x - bs.x) / 46) ** 2 + ((p.y - bs.y) / 62) ** 2 < 1) hurt();
    }
    // item
    for (const it of S.items) {
      it.t += dt; it.x += it.vx * dt; it.y += it.vy * dt;
      if (it.x < 16 || it.x > VW - 16) { it.vx *= -1; it.x = clamp(it.x, 16, VW - 16); }
      if (p.dead <= 0) {
        const dx = p.x - it.x, dy = p.y - it.y, d = Math.hypot(dx, dy);
        if (d < 28) { it.dead = true; takeItem(it); }
        else if (d < 75) { it.x += dx / d * 220 * dt; it.y += dy / d * 220 * dt; }
      }
      if (it.y > VH + 24) it.dead = true;
    }
    for (const q of S.parts) { q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.95; q.vy *= 0.95; }
    for (const f of S.floats) f.t += dt;
    S.pb = S.pb.filter(o => !o.dead); S.eb = S.eb.filter(o => !o.dead); S.en = S.en.filter(o => !o.dead);
    S.items = S.items.filter(o => !o.dead); S.parts = S.parts.filter(o => o.t < o.life); S.floats = S.floats.filter(o => o.t < 0.9);
  }

  // ---------- UI ----------
  const css = document.createElement('style');
  css.textContent = `
  #pw{position:fixed;inset:0;z-index:2147482000;display:none;background:#0b0e1a;color:#fff;font-family:"Plus Jakarta Sans",system-ui,sans-serif;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;overscroll-behavior:none}
  #pw.on{display:block}
  #pw-stage{position:absolute;left:0;right:0;top:env(safe-area-inset-top,0px);bottom:env(safe-area-inset-bottom,0px)}
  #pw-cv{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none}
  .pw-hb{position:absolute;z-index:3;border:0;padding:0;display:none;place-items:center;cursor:pointer;touch-action:manipulation;color:#fff;font-family:inherit}
  #pw.play .pw-hb{display:grid}
  #pw-pause{width:40px;height:40px;border-radius:12px;background:rgba(10,14,35,.55);font-size:15px;font-weight:900}
  #pw-bomb{width:68px;height:68px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#ff9a6b,#d92f2f 65%,#8a1420);border:3px solid rgba(255,255,255,.75);font-size:.72rem;font-weight:900;line-height:1.15}
  #pw-bomb b{display:block;font-size:1.35rem}
  #pw-bomb:active{transform:scale(.92)}
  #pw-bomb.empty{filter:grayscale(1);opacity:.5}
  #pw-mega{width:68px;height:68px;border-radius:50%;background:conic-gradient(#5ff0ff calc(var(--e,0)*1%),rgba(255,255,255,.2) 0)}
  #pw-mega span{display:grid;place-content:center;width:56px;height:56px;border-radius:50%;background:#14214a;font-size:.68rem;font-weight:900;line-height:1.15}
  #pw-mega b{display:block;font-size:1.25rem}
  #pw-mega.ready{box-shadow:0 0 18px 4px #46e6ff;animation:pwp .7s ease-in-out infinite alternate}
  #pw-mega.ready span{background:radial-gradient(circle at 35% 30%,#8ff7ff,#1667d9 70%)}
  @keyframes pwp{to{transform:scale(1.09)}}
  #pw-ov{position:absolute;inset:0;z-index:5;display:none;overflow:auto;padding:20px;background:rgba(8,10,30,.7)}
  #pw-ov.on{display:flex}
  .pw-pn{margin:auto;width:min(340px,100%);padding:20px 18px;border-radius:22px;text-align:center;background:linear-gradient(165deg,#27396f,#151d42);border:2px solid #ffb02e;box-shadow:0 24px 60px -16px rgba(0,0,0,.75)}
  #pw-ov.menu{background:rgba(8,10,30,.28)}
  .pw-map{display:flex;align-items:center;gap:8px;padding:6px;border-radius:14px;background:rgba(0,0,0,.32)}
  .pw-map button{flex:none;width:44px;height:44px;border:0;border-radius:11px;background:#46589c;color:#fff;font:900 1.7rem/1 system-ui,sans-serif;cursor:pointer;touch-action:manipulation}
  .pw-map span{flex:1;min-width:0}.pw-map small{display:block;font-size:.65rem;font-weight:800;letter-spacing:.08em;color:#9fe8ff}.pw-map b{display:block;font-size:.98rem}
  .pw-pn h3{margin:0 0 4px;font-size:1.7rem;font-weight:900;font-style:italic;color:#ffd34d;text-shadow:0 3px 0 #a8430c}
  .pw-sub{margin:0 0 10px;font-size:.85rem;font-weight:700;color:#aab8ee}
  .pw-big{font-size:2.8rem;font-weight:900;line-height:1.1}
  .pw-how{margin:10px 0 4px;padding:10px 12px;border-radius:14px;background:rgba(0,0,0,.28);text-align:left;font-size:.78rem;line-height:1.65;color:#dde5ff}
  .pw-how i{display:inline-block;width:19px;height:19px;margin-right:5px;border-radius:6px;font-style:normal;font-weight:900;text-align:center;line-height:19px;color:#14120a;font-size:.7rem}
  .pw-row{display:flex;align-items:center;justify-content:space-between;padding:9px 4px;font-weight:800;border-bottom:1px solid rgba(255,255,255,.1)}
  .pw-sw{position:relative;width:52px;height:29px;border-radius:99px;border:0;padding:0;background:#0e1435;cursor:pointer}
  .pw-sw::after{content:"";position:absolute;top:3px;left:3px;width:23px;height:23px;border-radius:50%;background:#fff;transition:transform .15s}
  .pw-sw.on{background:#34d17a}.pw-sw.on::after{transform:translateX(23px)}
  .pw-b{display:block;width:100%;height:48px;margin-top:11px;padding:0;border-radius:14px;border:0;font:900 1rem "Plus Jakarta Sans",system-ui,sans-serif;color:#2a1600;background:linear-gradient(180deg,#ffd75f,#f59a1d);box-shadow:0 4px 0 #a85a08;cursor:pointer;touch-action:manipulation}
  .pw-b:active{transform:translateY(3px);box-shadow:0 1px 0 #a85a08}
  .pw-b.dim{color:#dbe4ff;background:linear-gradient(180deg,#46589c,#313f7a);box-shadow:0 4px 0 #1f295a}
  #pw-card{display:flex;align-items:center;gap:14px;padding:14px 16px;border-radius:20px;background:linear-gradient(110deg,rgba(255,150,50,.22),rgba(60,150,255,.12));border:1px solid rgba(255,170,60,.4)}
  #pw-card .ic{flex:none;width:46px;height:46px;border-radius:14px;display:grid;place-items:center;font-size:24px;background:linear-gradient(120deg,#f59a1d,#e2463b)}
  #pw-card .tx{flex:1;min-width:0}#pw-card .tx b{display:block;font-size:.95rem;color:#fff}#pw-card .tx small{display:block;margin-top:2px;font-size:.74rem;color:#a1a1ab;line-height:1.4}
  #pw-card button{flex:none;height:38px;padding:0 18px;border-radius:999px;border:0;font-weight:800;font-size:.8rem;color:#2a1600;background:linear-gradient(100deg,#ffd75f,#ff9c4a);cursor:pointer}`;
  document.head.appendChild(css);

  const ui = document.createElement('div');
  ui.id = 'pw';
  ui.innerHTML = '<div id="pw-stage"><canvas id="pw-cv"></canvas>' +
    '<button type="button" class="pw-hb" id="pw-pause" aria-label="Jeda">II</button>' +
    '<button type="button" class="pw-hb" id="pw-bomb" aria-label="Bom"><span><b id="pw-bn">3</b>BOM</span></button>' +
    '<button type="button" class="pw-hb" id="pw-mega" aria-label="Mega Laser"><span><b>⚡</b>MEGA</span></button>' +
    '<div id="pw-ov"></div></div>';
  document.body.appendChild(ui);
  const cv = $('pw-cv'), g = cv.getContext('2d'), ov = $('pw-ov'), btnBomb = $('pw-bomb'), btnPause = $('pw-pause'), btnMega = $('pw-mega');
  ui.addEventListener('contextmenu', e => e.preventDefault());

  // ---------- layout: lebar dunia tetap 360, tinggi mengikuti layar ----------
  let CW = 360, CH = 640, DPR = 1, SC = 1, OX = 0, OY = 0;
  function fit() {
    const r = $('pw-stage').getBoundingClientRect();
    CW = Math.max(100, r.width); CH = Math.max(100, r.height);
    DPR = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(CW * DPR), h = Math.round(CH * DPR);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    SC = Math.min(CW / VW, CH / 560);
    VH = Math.min(820, CH / SC);
    OX = (CW - VW * SC) / 2; OY = (CH - VH * SC) / 2;
    S.p.x = clamp(S.p.x, 16, VW - 16); S.p.y = clamp(S.p.y, 60, VH - 28);
    btnPause.style.right = (OX + 8) + 'px'; btnPause.style.top = (OY + 36) + 'px';
    btnBomb.style.right = (OX + 10) + 'px'; btnBomb.style.bottom = (OY + 14) + 'px';
    btnMega.style.right = (OX + 10) + 'px'; btnMega.style.bottom = (OY + 94) + 'px';
  }
  window.addEventListener('resize', () => { if (S.open) { fit(); draw(); } });
  window.addEventListener('orientationchange', () => setTimeout(() => { if (S.open) { fit(); draw(); } }, 250));

  function hudButtons() { $('pw-bn').textContent = String(S.p.bombs); btnBomb.classList.toggle('empty', S.p.bombs <= 0);
    btnMega.style.setProperty('--e', Math.round(S.p.energy)); btnMega.classList.toggle('ready', S.p.energy >= 100); }

  // ---------- gambar ----------
  const blit = (s, x, y, scale) => { const k = scale || 1; g.drawImage(s.c, x - s.w * k / 2, y - s.h * k / 2, s.w * k, s.h * k); };
  function flashAt(x, y, r, a) { g.globalCompositeOperation = 'lighter'; disc(g, x, y, r, 'rgba(255,255,255,' + (a || 0.38) + ')'); g.globalCompositeOperation = 'source-over'; }
  function prop(x, y, len) {
    const w = len * Math.abs(Math.cos(S.t * 34 + x));
    g.fillStyle = 'rgba(40,40,45,.55)'; g.fillRect(x - w, y - 1.2, w * 2, 2.4);
    disc(g, x, y, 2, '#333');
  }
  function text(str, x, y, size, col, align) {
    g.font = '900 ' + size + 'px "Plus Jakarta Sans",system-ui,sans-serif'; g.textAlign = align || 'center'; g.textBaseline = 'middle';
    g.lineJoin = 'round'; g.lineWidth = Math.max(2.5, size * 0.22); g.strokeStyle = 'rgba(15,12,35,.85)';
    g.strokeText(str, x, y); g.fillStyle = col; g.fillText(str, x, y);
  }

  function drawWorld() {
    const st = STAGES[S.level % NS], tile = buildBg(st.theme);
    const off = S.scroll % TILE;
    for (let y = off - TILE; y < VH; y += TILE) g.drawImage(tile, 0, y, VW, TILE + 0.8);

    // tank di darat, lalu bayangan pesawat
    for (const e of S.en) if (e.type === 'tank') {
      blit(SP.tank, e.x, e.y);
      g.save(); g.translate(e.x, e.y); g.rotate(aim(e.x, e.y) - Math.PI / 2); blit(SP.turret, 0, 0); g.restore();
      if (e.hit > 0) flashAt(e.x, e.y, 15);
    }
    g.fillStyle = 'rgba(0,0,0,.2)';
    const shadow = (x, y, w, h) => { if (st.theme === 'space' || st.theme === 'sky') return; g.beginPath(); g.ellipse(x + 20, y + 32, w, h, 0, 0, TAU); g.fill(); };
    for (const e of S.en) if (e.type !== 'tank') shadow(e.x, e.y, e.r * 0.85, e.r * 0.55);
    if (S.boss) shadow(S.boss.x, S.boss.y, 70, 50);
    if (S.p.dead <= 0) shadow(S.p.x, S.p.y, 19, 12);

    for (const e of S.en) {
      if (e.type === 'tank') continue;
      if (e.pat === 'sengat' && !e.dash && e.wait > 0.6 && Math.floor(e.t * 14) % 2) { g.strokeStyle = 'rgba(255,50,60,.75)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(e.x, e.y); g.lineTo(S.p.x, S.p.y); g.stroke(); }
      if (e.type === 'meteor' || e.type === 'ranjau') { g.save(); g.translate(e.x, e.y); g.rotate(e.t * (e.spin || 1.4)); blit(SP[e.type], 0, 0); g.restore(); }
      else if (e.type === 'tawon') { g.save(); g.translate(e.x, e.y); g.rotate((e.dash ? Math.atan2(e.vy, e.vx) : aim(e.x, e.y)) - Math.PI / 2); blit(SP.tawon, 0, 0); g.restore(); }
      else blit(SP[e.type], e.x, e.y);
      if (e.stun > 0) { g.strokeStyle = '#d9c2ff'; g.lineWidth = 1.6; const q = jag(e.x - e.r, e.y + rnd(-8, 8), e.x + e.r, e.y + rnd(-8, 8)); g.beginPath(); g.moveTo(q[0], q[1]); for (let i = 2; i < q.length; i += 2) g.lineTo(q[i], q[i + 1]); g.stroke(); }
      if (e.type === 'kecil' || e.type === 'merah') prop(e.x, e.y + 23, 10);
      else if (e.type === 'berat') { prop(e.x - 30, e.y + 16, 13); prop(e.x + 30, e.y + 16, 13); }
      if (e.supply) text('★', e.x, e.y - 2, 15, '#ffe14a');
      if (e.hit > 0) flashAt(e.x, e.y, e.r * 0.85);
    }
    drawBoss();

    // item
    for (const it of S.items) {
      const k = it.kind;
      if (k === 'C') { g.save(); g.translate(it.x, it.y); g.scale(0.35 + 0.65 * Math.abs(Math.cos(it.t * 6)), 1); text('★', 0, 0, 20, '#ffe14a'); g.restore(); continue; }
      const col = WEAPON[k] ? WEAPON[k].col : k === 'T' ? '#27c9c0' : k === 'P' ? '#ff5a4a' : k === 'B' ? '#c77dff' : k === 'H' ? '#ff6fae' : '#ffe14a';
      const s = 1 + Math.sin(it.t * 7) * 0.08;
      g.save(); g.translate(it.x, it.y); g.scale(s, s);
      poly(g, '#fff', [0, -16, 14, -8, 14, 8, 0, 16, -14, 8, -14, -8]);
      poly(g, col, [0, -13, 11.5, -6.5, 11.5, 6.5, 0, 13, -11.5, 6.5, -11.5, -6.5]);
      text(k === 'v' ? 'M' : k === 'l' ? 'L' : k === 'm' ? 'R' : k === 'z' ? '⚡' : k === 'T' ? '◈' : k === 'H' ? '♥' : k === 'S' ? '★' : k, 0, 1, 14, '#fff');
      g.restore();
    }

    // peluru pemain
    for (const b of S.pb) {
      if (b.k === 'l') {
        g.fillStyle = 'rgba(40,190,255,.45)'; g.fillRect(b.x - b.w / 2 - 2, b.y - 16, b.w + 4, 36);
        g.fillStyle = '#eaffff'; g.fillRect(b.x - b.w / 4, b.y - 16, b.w / 2, 34);
      } else if (b.k === 'm') {
        g.save(); g.translate(b.x, b.y); g.rotate(Math.atan2(b.vy, b.vx) + Math.PI / 2);
        poly(g, '#ff9a2e', [-2.5, 7, 0, 15, 2.5, 7]); poly(g, '#e8f6e8', [0, -9, 3.5, -2, 3.5, 7, -3.5, 7, -3.5, -2]); poly(g, '#35b84a', [0, -9, 3.5, -2, -3.5, -2]);
        g.restore();
      } else {
        const c1 = b.k === 'd' ? '#8ff7ff' : '#ffb020';
        g.fillStyle = c1; g.fillRect(b.x - 2.6, b.y - 9, 5.2, 15); g.fillStyle = '#fffbe0'; g.fillRect(b.x - 1.1, b.y - 8, 2.2, 11);
      }
    }

    // petir: pendar ungu + inti putih
    if (S.arcs.length) {
      g.lineJoin = 'round'; g.lineCap = 'round';
      [[9, 'rgba(150,90,255,.35)'], [4, '#b98cff'], [1.6, '#fff']].forEach(([w, col]) => {
        g.lineWidth = w; g.strokeStyle = col; g.beginPath();
        S.arcs.forEach(a => { g.moveTo(a.pts[0], a.pts[1]); for (let i = 2; i < a.pts.length; i += 2) g.lineTo(a.pts[i], a.pts[i + 1]); });
        g.stroke();
      });
    }

    // pemain + drone
    const p = S.p;
    if (S.mega > 0 && p.dead <= 0) {
      const w = MEGA_W * Math.min(1, S.mega * 4, (3 - S.mega) * 6 + 0.15) * (1 + Math.sin(S.t * 40) * 0.06), top = p.y - 22;
      [[1.25, 'rgba(60,150,255,.35)'], [0.9, 'rgba(70,220,255,.75)'], [0.45, '#fff']].forEach(([k, col]) => { g.fillStyle = col; g.fillRect(p.x - w * k / 2, 0, w * k, top); disc(g, p.x, top, w * k / 2, col); });
      g.strokeStyle = '#fff'; g.lineWidth = 1.5;
      [-1, 1].forEach(side => { const q = jag(p.x + side * w * 0.55, top, p.x + side * w * 0.55, 0); g.beginPath(); g.moveTo(q[0], q[1]); for (let i = 2; i < q.length; i += 2) g.lineTo(q[i], q[i + 1]); g.stroke(); });
    }
    if (p.dead <= 0 && (p.inv <= 0 || Math.floor(S.t * 12) % 2)) {
      if (p.lv >= 3) [-38, 38].forEach(ox => blit(SP.drone, p.x + ox, p.y + 6 + Math.sin(S.t * 5 + ox) * 2));
      const fl = 8 + Math.random() * 7;
      [-13, 13].forEach(ox => { poly(g, '#ff9a2e', [p.x + ox - 3.5, p.y + 20, p.x + ox, p.y + 22 + fl, p.x + ox + 3.5, p.y + 20]); poly(g, '#fff2a8', [p.x + ox - 1.5, p.y + 20, p.x + ox, p.y + 20 + fl * 0.6, p.x + ox + 1.5, p.y + 20]); });
      blit(SP.player, p.x, p.y);
      prop(p.x - 13, p.y - 12, 9); prop(p.x + 13, p.y - 12, 9);
      disc(g, p.x, p.y, 3.6, '#fff'); disc(g, p.x, p.y, 2, '#ff2d55');                 // titik kena
      if (p.shield) { g.save(); g.translate(p.x, p.y); g.rotate(S.t * 1.5); g.beginPath(); for (let i = 0; i < 6; i++) g[i ? 'lineTo' : 'moveTo'](Math.cos(i * TAU / 6) * 40, Math.sin(i * TAU / 6) * 40); g.closePath(); g.fillStyle = 'rgba(40,220,210,.16)'; g.fill(); g.strokeStyle = '#5ff5e6'; g.lineWidth = 2; g.stroke(); g.restore(); }
      if (p.inv > 0) { g.strokeStyle = 'rgba(140,240,255,.85)'; g.lineWidth = 2; g.beginPath(); g.arc(p.x, p.y, 36, 0, TAU); g.stroke(); }
    }

    // partikel (pecahan low-poly)
    for (const q of S.parts) {
      const k = 1 - q.t / q.life, s = q.s * (0.4 + k * 0.8);
      g.globalAlpha = Math.min(1, k * 1.6);
      poly(g, q.col, [q.x + Math.cos(q.a) * s, q.y + Math.sin(q.a) * s, q.x + Math.cos(q.a + 2.1) * s, q.y + Math.sin(q.a + 2.1) * s, q.x + Math.cos(q.a + 4.2) * s, q.y + Math.sin(q.a + 4.2) * s]);
    }
    g.globalAlpha = 1;

    // peluru musuh selalu paling atas supaya jelas terlihat
    for (const q of S.eb) {
      if (q.kind === 'dart') {
        g.save(); g.translate(q.x, q.y); g.rotate(Math.atan2(q.vy, q.vx));
        poly(g, '#3a0618', [10, 0, -7, -5, -7, 5]); poly(g, '#ffef5c', [7, 0, -5, -3, -5, 3]); g.restore();
      } else {
        disc(g, q.x, q.y, q.r + 1.8, '#3a0618'); disc(g, q.x, q.y, q.r, q.kind === 'big' ? '#ff4fd8' : '#ff3b4d'); disc(g, q.x, q.y, q.r * 0.45, '#fff');
      }
    }
    for (const f of S.floats) { g.globalAlpha = 1 - Math.max(0, f.t - 0.5) / 0.4; text(f.text, clamp(f.x, 70, VW - 70), f.y - f.t * 34, 12, f.col); }
    g.globalAlpha = 1;
    if (S.bombT > 0) {
      const k = 1 - S.bombT / 1.1;
      g.strokeStyle = 'rgba(255,230,150,' + (1 - k).toFixed(3) + ')'; g.lineWidth = 22 * (1 - k) + 3;
      g.beginPath(); g.arc(p.x, p.y, 20 + k * VH, 0, TAU); g.stroke();
    }
  }

  function drawBoss() {
    const b = S.boss; if (!b) return;
    for (const z of b.beams) {
      if (z.t < 0.95) { if (Math.floor(z.t * 12) % 2) { g.fillStyle = 'rgba(255,60,60,.35)'; g.fillRect(z.x - 2, b.y, 4, VH - b.y); } }
      else {
        const w = 28 * Math.min(1, (1.7 - z.t) / 0.25);
        g.fillStyle = 'rgba(255,70,90,.6)'; g.fillRect(z.x - w / 2, b.y + 30, w, VH);
        g.fillStyle = '#fff'; g.fillRect(z.x - w / 5, b.y + 30, w / 2.5, VH);
      }
    }
    blit(SP['boss' + b.i], b.x, b.y);
    if (b.i === 2) {                                        // baling-baling utama heli
      g.save(); g.translate(b.x, b.y - 4); g.rotate(S.t * 13);
      g.fillStyle = 'rgba(30,35,40,.6)'; g.fillRect(-92, -4, 184, 8); g.fillRect(-4, -92, 8, 184);
      g.restore(); disc(g, b.x, b.y - 4, 8, '#f2b01e');
    } else if (b.i === 8) {                                 // gigi gergaji berputar
      [-80, 80].forEach(ox => { g.save(); g.translate(b.x + ox, b.y + 26); g.rotate(S.t * (b.rage ? 11 : 6) * Math.sign(ox)); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(-26, -2, 52, 4); g.fillRect(-2, -26, 4, 52); g.restore(); });
    } else if (b.i === 9) {
      for (let i = 0; i < 6; i++) { const a = S.t * 2 + i * TAU / 6; disc(g, b.x + Math.cos(a) * 62, b.y + Math.sin(a) * 44, 3.5, '#fff'); }
    } else if (b.i === 0 || b.i === 3) [-48, 48].forEach(ox => prop(b.x + ox, b.y - 36, 20));
    for (const q of b.pods) {
      if (q.hp > 0) { blit(SP.pod, q.x, q.y); if (q.hit > 0) flashAt(q.x, q.y, 14, 0.25); }
      else { disc(g, q.x, q.y, 13, 'rgba(30,25,25,.8)'); if (Math.random() < 0.25 && S.mode === 'play') burst(q.x, q.y, 1, 6); }
    }
    if (b.hit > 0) flashAt(b.x, b.y, 18, 0.16);
    if (b.rage && !b.dying) { g.strokeStyle = 'rgba(255,60,60,' + (0.35 + 0.3 * Math.sin(S.t * 9)).toFixed(3) + ')'; g.lineWidth = 4; g.beginPath(); g.arc(b.x, b.y, 26, 0, TAU); g.stroke(); }
  }

  function drawHud() {
    const p = S.p;
    const gr = g.createLinearGradient(0, 0, 0, 58); gr.addColorStop(0, 'rgba(8,10,30,.75)'); gr.addColorStop(1, 'rgba(8,10,30,0)');
    g.fillStyle = gr; g.fillRect(0, 0, VW, 58);
    text(String(S.score).padStart(7, '0'), 10, 17, 19, '#fff', 'left');
    text('HI ' + Math.max(best, S.score), VW / 2, 16, 11, '#ffd34d');
    text('MAP ' + (S.level + 1), VW - 10, 17, 13, '#9fe8ff', 'right');
    for (let i = 0; i < p.lives; i++) blit(SP.player, 17 + i * 22, 40, 0.3);
    // senjata & level
    const w = WEAPON[p.weapon], y = VH - 22;
    text(w.name, 10, y - 13, 11, w.col, 'left');
    for (let i = 0; i < MAXLV; i++) { g.fillStyle = i < p.lv ? w.col : 'rgba(255,255,255,.28)'; g.fillRect(10 + i * 13, y, 10, 8); }
    if (S.combo >= 3) {
      text('COMBO ' + S.combo + (mult() > 1 ? '  ×' + mult() : ''), 10, 68, 13, mult() > 1 ? '#ffe27a' : '#fff', 'left');
      g.fillStyle = '#ffb02e'; g.fillRect(10, 77, 70 * Math.max(0, S.comboT / 2.4), 3);
    }
    const b = S.boss;
    if (b && b.ready) {
      g.fillStyle = 'rgba(10,8,25,.7)'; g.fillRect(70, 38, 220, 9);
      g.fillStyle = b.rage ? '#ff4d4d' : '#ffb02e'; g.fillRect(71.5, 39.5, 217 * Math.max(0, b.hp / b.max), 6);
      text(STAGES[b.i].boss, VW / 2, 56, 10, '#fff');
    }
    const bn = S.banner;
    if (bn && S.mode === 'play') {
      const a = Math.min(1, bn.t * 5, (bn.dur - bn.t) * 3);
      g.globalAlpha = Math.max(0, a);
      g.fillStyle = 'rgba(8,10,30,.5)'; g.fillRect(0, VH * 0.38 - 30, VW, bn.b ? 72 : 56);
      text(bn.a, VW / 2, VH * 0.38 - 4, 26, bn.col);
      if (bn.b) text(bn.b, VW / 2, VH * 0.38 + 24, 13, '#fff');
      g.globalAlpha = 1;
    }
  }

  function draw() {
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    g.fillStyle = '#0b0e1a'; g.fillRect(0, 0, CW, CH);
    g.save();
    g.translate(OX, OY); g.scale(SC, SC);
    g.beginPath(); g.rect(0, 0, VW, VH); g.clip();
    g.save();
    if (S.shake > 0 && S.mode === 'play') g.translate(rnd(-1, 1) * S.shake * 0.5, rnd(-1, 1) * S.shake * 0.5);
    drawWorld();
    g.restore();
    if (S.flash > 0) { g.fillStyle = 'rgba(255,245,220,' + (S.flash * 0.7).toFixed(3) + ')'; g.fillRect(0, 0, VW, VH); }
    if (S.mode !== 'menu') drawHud();
    g.restore();
  }

  // ---------- loop ----------
  let raf = 0, lastT = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.034, Math.max(0, (now - (lastT || now)) / 1000)); lastT = now;
    if (S.mode === 'play') update(dt);
    else if (S.mode === 'menu') { S.t += dt; S.scroll += dt * 62; }
    else return;                                            // jeda / game over: gambar diam, hemat baterai
    draw();
  }
  function startLoop() { if (!raf) { lastT = 0; raf = requestAnimationFrame(frame); } }
  function stopLoop() { if (raf) cancelAnimationFrame(raf); raf = 0; }

  // ---------- layar menu / jeda / game over ----------
  const toggles = () =>
    '<div class="pw-row"><span>Suara</span><button type="button" class="pw-sw' + (SND ? ' on' : '') + '" data-a="snd" aria-label="Suara"></button></div>' +
    '<div class="pw-row"><span>Getar</span><button type="button" class="pw-sw' + (VIB ? ' on' : '') + '" data-a="vib" aria-label="Getar"></button></div>';
  function setMode(mode) {
    S.mode = mode; drag = null; for (const k in keys) delete keys[k];
    ui.classList.toggle('play', mode === 'play');
    let h = '';
    if (mode === 'menu') {
      h = '<h3>ELANG TEMPUR</h3><p class="pw-sub">Rekor ' + best + ' · Map terjauh ' + bestStage + '</p>' +
        '<div class="pw-map"><button type="button" data-a="prev" aria-label="Map sebelumnya">‹</button><span><small id="pw-mn"></small><b id="pw-mm"></b></span><button type="button" data-a="next" aria-label="Map berikutnya">›</button></div>' +
        '<div class="pw-how">Geser jari di layar untuk terbang, tembakan otomatis.<br>Titik merah di pesawat = bagian yang bisa kena.<br>' +
        '<i style="background:#ffb020">M</i>Meriam menyebar<br><i style="background:#35d6ff">L</i>Laser tembus<br><i style="background:#5ee06a">R</i>Rudal pengejar<br><i style="background:#b98cff">⚡</i>Petir menyengat &amp; merambat<br>' +
        '<i style="background:#ff5a4a">P</i>Naik level &nbsp;<i style="background:#c77dff">B</i>Bom &nbsp;<i style="background:#ff6fae">♥</i>Nyawa &nbsp;<i style="background:#27c9c0">◈</i>Perisai<br>Isi meter dengan menjatuhkan musuh, lalu tekan <b>MEGA</b>.<br><b style="color:#ff9c8a">Kalau mati, senjata kembali ke Meriam level 1.</b></div>' +
        toggles() + '<button type="button" class="pw-b" data-a="start">MULAI</button><button type="button" class="pw-b dim" data-a="exit">Keluar ke room</button>';
    } else if (mode === 'pause') {
      h = '<h3>JEDA</h3>' + toggles() + '<button type="button" class="pw-b" data-a="resume">Lanjut main</button>' +
        '<button type="button" class="pw-b dim" data-a="start">Mulai ulang</button><button type="button" class="pw-b dim" data-a="exit">Keluar ke room</button>';
    } else if (mode === 'over') {
      const nb = S.score > S.startBest && S.score > 0;
      h = '<h3>GAME OVER</h3><p class="pw-sub">Sampai map ' + (S.level + 1) + ' · ' + STAGES[S.level % NS].name + '</p><div class="pw-big">' + S.score + '</div>' +
        '<p class="pw-sub">' + (nb ? '🏆 Rekor baru!' : 'Rekor kamu: ' + best) + '</p>' +
        (S.continues > 0 ? '<button type="button" class="pw-b" data-a="continue">Lanjutkan (sisa ' + S.continues + ')</button>' : '') +
        '<button type="button" class="pw-b' + (S.continues > 0 ? ' dim' : '') + '" data-a="start">Main lagi dari awal</button><button type="button" class="pw-b dim" data-a="exit">Keluar ke room</button>';
    }
    ov.innerHTML = h ? '<div class="pw-pn">' + h + '</div>' : '';
    ov.classList.toggle('on', !!h);
    ov.classList.toggle('menu', mode === 'menu');
    if (mode === 'menu') showMap();
    if (S.open) draw();
  }
  // latar menu langsung menampilkan map yang sedang dipilih
  function showMap() {
    const a = $('pw-mn'); if (!a) return;
    S.level = S.pick; a.textContent = 'MAP ' + (S.pick + 1) + ' / ' + NS; $('pw-mm').textContent = STAGES[S.pick].name;
  }
  function resetRun() {
    S.score = 0; S.continues = 2; S.start = S.level = S.pick; S.t = 0; S.shake = S.flash = S.bombT = 0; S.startBest = best;
    S.pb.length = S.eb.length = S.en.length = S.items.length = S.parts.length = S.floats.length = S.arcs.length = 0; S.boss = null; S.mega = S.combo = S.comboT = 0; S.lastP = -99;
    Object.assign(S.p, { x: VW / 2, y: VH - 90, weapon: 'v', lv: 1, lives: 3, bombs: 3, inv: 2, dead: 0, fire: 0, mis: 0, dfire: 0, shield: false, energy: 40 });
    startStage(S.pick); hudButtons();
    if (S.pick >= 3) { S.p.lv = 2; S.p.bombs = 4; }          // bekal tambahan untuk map jauh
  }
  function gameOver() { setMode('over'); sfx.over(); }
  ov.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const a = b.dataset.a; ac();
    if (a === 'snd') { SND = !SND; lsSet(LS.snd, SND ? '1' : '0'); b.classList.toggle('on', SND); if (SND) sfx.item(); }
    else if (a === 'vib') { VIB = !VIB; lsSet(LS.vib, VIB ? '1' : '0'); b.classList.toggle('on', VIB); if (VIB) buzz(30); }
    else if (a === 'prev' || a === 'next') { S.pick = (S.pick + (a === 'next' ? 1 : NS - 1)) % NS; showMap(); draw(); sfx.item(); }
    else if (a === 'start') { resetRun(); setMode('play'); }
    else if (a === 'resume') setMode('play');
    else if (a === 'continue' && S.continues > 0) {
      // lanjut dari posisi terakhir (bos tetap dengan sisa darahnya), skor dipertahankan
      S.continues--; S.p.lives = 3; resetWeapon(); S.p.dead = 0; S.eb.length = 0; revive(); setMode('play');
    }
    else if (a === 'exit') closeGame();
  });
  btnMega.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); useMega(); });
  const pause = () => { if (S.open && S.mode === 'play') setMode('pause'); };
  btnPause.addEventListener('click', pause);
  btnBomb.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); useBomb(); });

  // ---------- buka / tutup ----------
  function openGame() {
    if (S.open) return;
    if (!SP.player) buildSprites();
    S.open = true; ui.classList.add('on'); fit();
    resetRun(); S.banner = null; S.p.inv = 0;
    setMode('menu'); startLoop();
  }
  function closeGame() {
    if (!S.open) return;
    S.open = false; ui.classList.remove('on'); setMode('menu'); stopLoop(); refreshCard();
    if (AC) { try { AC.suspend(); } catch (e) {} }
  }
  window.lnPesawatBack = () => {
    if (!S.open) return false;
    if (S.mode === 'play') pause(); else if (S.mode === 'pause') setMode('play'); else closeGame();
    return true;
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  window.addEventListener('blur', pause);

  // ---------- input ----------
  let drag = null;
  const keys = {};
  cv.addEventListener('pointerdown', e => {
    if (!S.open || S.mode !== 'play' || drag) return;
    e.preventDefault();
    try { cv.setPointerCapture(e.pointerId); } catch (x) {}
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  cv.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id || S.mode !== 'play') return;
    e.preventDefault();
    const p = S.p, k = 1.18 / SC;                          // geser relatif: jari tidak menutupi pesawat
    if (p.dead <= 0) { p.x = clamp(p.x + (e.clientX - drag.x) * k, 16, VW - 16); p.y = clamp(p.y + (e.clientY - drag.y) * k, 60, VH - 28); }
    drag.x = e.clientX; drag.y = e.clientY;
  });
  const release = e => { if (drag && e.pointerId === drag.id) drag = null; };
  cv.addEventListener('pointerup', release); cv.addEventListener('pointercancel', release); cv.addEventListener('lostpointercapture', release);
  window.addEventListener('keydown', e => {
    if (!S.open) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (k === 'Escape' || k === 'p') { e.preventDefault(); window.lnPesawatBack(); return; }
    if (S.mode !== 'play') return;
    if (k === 'x') { e.preventDefault(); e.stopPropagation(); useMega(); }
    else if (k === ' ' || k === 'b') { e.preventDefault(); e.stopPropagation(); if (!e.repeat) useBomb(); }
    else if (/^(Arrow(Up|Down|Left|Right)|[wasd])$/.test(k)) { e.preventDefault(); e.stopPropagation(); keys[k] = 1; }
  }, true);
  window.addEventListener('keyup', e => { delete keys[e.key.length === 1 ? e.key.toLowerCase() : e.key]; }, true);

  // ---------- kartu masuk di dalam room ----------
  function refreshCard() {
    const c = $('pw-card'); if (!c) return;
    const tx = c.querySelector('small'), m = c.querySelector('.gg-meta');
    tx.textContent = best > 0 ? 'Rekor kamu ' + best + '. Tembak jatuh armada musuh dan bosnya!' : 'Arcade pesawat jadul: 10 map, 10 bos, 4 senjata, dan Mega Laser. Main sendiri.';
    if (m) { const t = best > 0 ? 'Solo · Rekor ' + best : 'Solo · 10 map & bos'; if (m.textContent !== t) m.textContent = t; }
  }
  function ensureCard() {
    if ($('pw-card')) { refreshCard(); return; }
    const ra = $('room-active-area'); if (!ra || !ra.firstElementChild) return;
    const c = document.createElement('div'); c.id = 'pw-card';
    c.innerHTML = '<span class="ic">✈️</span><span class="tx"><b>Elang Tempur</b><small></small></span><button type="button">Main</button>';
    const ref = $('ld-card') || ra.firstElementChild; ref.insertAdjacentElement('afterend', c);
    c.querySelector('button').addEventListener('click', openGame);
    refreshCard();
  }
  lnPoll(ensureCard, 1500); ensureCard();
})();
