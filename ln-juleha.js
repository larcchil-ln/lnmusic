/* LNMusic — Juleha Yapping: kucing ngoceh (solo) di dalam room Bareng.
   Juleha mendengarkan kamu bicara lewat mikrofon, lalu mengulanginya dengan suara lucu
   (imut, cempreng, berat, robot, alien) sambil mulutnya ikut bergerak. Bisa disentuh (kepala, perut, tangan, kaki, ekor),
   dikasih makan, dan didandani di lemari. Total "yapping" kamu dihitung jadi pangkat.
   Rekaman hanya diproses di perangkat dan tidak pernah dikirim ke mana pun.
   Semua grafis digambar sendiri (canvas) dan suara dibuat dengan WebAudio, tanpa aset luar. */
(function () {
  'use strict';
  if (window.__lnJuleha) return; window.__lnJuleha = 1;

  const $ = id => document.getElementById(id);
  const LS = { voice: 'ln_jy_voice', outfit: 'ln_jy_outfit', eye: 'ln_jy_eye', acc: 'ln_jy_acc', yap: 'ln_jy_yap', snd: 'ln_jy_snd', ptt: 'ln_jy_ptt', seen: 'ln_jy_seen' };
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const pick = a => a[Math.floor(Math.random() * a.length)];

  // ---------- data ----------
  const VOICES = [
    { id: 'imut', name: 'Imut', ico: '🐱', rate: 1.55 },
    { id: 'chip', name: 'Cempreng', ico: '🐿️', rate: 1.95 },
    { id: 'berat', name: 'Berat', ico: '👴', rate: 0.74 },
    { id: 'robot', name: 'Robot', ico: '🤖', rate: 1.0, ring: 55 },
    { id: 'alien', name: 'Alien', ico: '👽', rate: 1.25, wob: 7 }
  ];
  const OUTFITS = [
    { name: 'Unicorn', ico: '🦄', body: '#f4a6d0', trim: '#e873b4', hood: 1 },
    { name: 'Kaos Biru', ico: '👕', body: '#5aa9ff', trim: '#2d78d6' },
    { name: 'Gaun', ico: '👗', body: '#ff7aa8', trim: '#d93d77', dress: 1 },
    { name: 'Koki', ico: '👨‍🍳', body: '#ffffff', trim: '#cfd6e4', chef: 1 },
    { name: 'Superhero', ico: '🦸', body: '#e84b4b', trim: '#ffd34d', cape: 1 },
    { name: 'Hoodie', ico: '🌼', body: '#ffd24d', trim: '#e0a417', hoodDown: 1 }
  ];
  const EYES = ['#2f8fe8', '#2fbf71', '#9b5de5', '#e8903a'];
  const ACCS = [{ name: 'Polos', ico: '✖️' }, { name: 'Kacamata', ico: '👓' }, { name: 'Kacamata Hitam', ico: '🕶️' }, { name: 'Mahkota', ico: '👑' }, { name: 'Bunga', ico: '🌸' }];
  const CAPS = ['Wkwkwk! 😹', 'Hah? Beneran?? 😳', 'Juleha denger kok~ 🐾', 'Cerita lagi dong 🙈', 'Ih seru, lanjut! ✨', 'Yapping terus yaa 🎤', 'Hihihi lucu banget 🥰', 'Hmm masuk akal sih 🤔'];
  const RANKS = [[0, 'Yapper Pemula'], [30, 'Tukang Ngoceh'], [120, 'Ratu Yapping'], [400, 'Legenda Yapping']];

  const S = {
    open: false, t: 0, state: 'idle',            // idle | hear | talk | wait
    voice: Math.min(VOICES.length - 1, parseInt(lsGet(LS.voice, '0'), 10) || 0),
    outfit: Math.min(OUTFITS.length - 1, parseInt(lsGet(LS.outfit, '0'), 10) || 0),
    eye: Math.min(EYES.length - 1, parseInt(lsGet(LS.eye, '0'), 10) || 0),
    acc: Math.min(ACCS.length - 1, parseInt(lsGet(LS.acc, '0'), 10) || 0),
    yap: parseFloat(lsGet(LS.yap, '0')) || 0,
    snd: lsGet(LS.snd, '1') !== '0', ptt: lsGet(LS.ptt, '0') === '1', muted: false,
    mouth: 0, mouthT: 0, blink: 0, nextBlink: 2, bounce: 0, tilt: 0, tiltT: 0, wave: 0, eat: 0, happy: 0, yawn: 0,
    lookX: 0, lookY: 0, cap: null, pre: [], hot: 0, silent: 0, capN: 0, floor: 0.008, lv: 0,
    caption: '', capUntil: 0, lastAct: 0, mic: null, playing: null
  };

  // ---------- suara sintetis ----------
  let AC = null, an = null, anBuf = null;
  function ac() {
    try {
      if (!AC) { AC = new (window.AudioContext || window.webkitAudioContext)(); an = AC.createAnalyser(); an.fftSize = 512; an.connect(AC.destination); anBuf = new Float32Array(an.fftSize); }
      if (AC.state === 'suspended') AC.resume();
    } catch (e) {}
    return AC;
  }
  function tone(f, d, type, v, to, delay, out) {
    if (!S.snd || !ac()) return;
    try {
      const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime + (delay || 0);
      o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v || 0.12, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(out || an); o.start(t); o.stop(t + d + 0.03);
    } catch (e) {}
  }
  function meow() {
    if (!S.snd || !ac()) return;
    try {
      const t = AC.currentTime, o = AC.createOscillator(), f = AC.createBiquadFilter(), g = AC.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(430, t); o.frequency.linearRampToValueAtTime(820, t + 0.14); o.frequency.linearRampToValueAtTime(560, t + 0.55);
      f.type = 'bandpass'; f.Q.value = 3.2; f.frequency.setValueAtTime(700, t); f.frequency.linearRampToValueAtTime(1900, t + 0.2); f.frequency.linearRampToValueAtTime(900, t + 0.55);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.06); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
      o.connect(f); f.connect(g); g.connect(an); o.start(t); o.stop(t + 0.65);
    } catch (e) {}
  }
  const giggle = () => { for (let i = 0; i < 6; i++) tone(620 + (i % 2) * 220 + i * 40, 0.09, 'triangle', 0.14, null, i * 0.085); };
  const munch = () => { for (let i = 0; i < 4; i++) tone(210, 0.1, 'square', 0.07, 110, i * 0.2); };
  const squeak = () => tone(900, 0.12, 'sine', 0.16, 1500);
  const hai = () => { tone(800, 0.13, 'triangle', 0.15, 1100); tone(1100, 0.16, 'triangle', 0.15, 1500, 0.15); };
  const yawnSnd = () => { tone(520, 0.9, 'triangle', 0.1, 210); tone(530, 0.9, 'sine', 0.06, 200, 0.02); };
  const vib = ms => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} };

  // ---------- mikrofon & rekaman ----------
  function micStart() {
    if (S.mic) return Promise.resolve(true);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { micFail('Perangkat ini belum mendukung mikrofon.'); return Promise.resolve(false); }
    return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }).then(stream => {
      if (!S.open) { stream.getTracks().forEach(t => t.stop()); return false; }
      const ctx = ac(), src = ctx.createMediaStreamSource(stream), proc = ctx.createScriptProcessor(2048, 1, 1), mute = ctx.createGain();
      mute.gain.value = 0; proc.onaudioprocess = onAudio; src.connect(proc); proc.connect(mute); mute.connect(ctx.destination);
      S.mic = { stream, src, proc, mute }; S.pre = []; S.cap = null; S.hot = 0; S.silent = 0;
      lsSet(LS.seen, '1'); showPanel('');
      return true;
    }).catch(() => { micFail('Mikrofon belum diizinkan. Izinkan akses mikrofon supaya Juleha bisa dengar kamu.'); return false; });
  }
  function micStop() {
    const m = S.mic; if (!m) return; S.mic = null;
    try { m.proc.onaudioprocess = null; m.src.disconnect(); m.proc.disconnect(); m.mute.disconnect(); } catch (e) {}
    try { m.stream.getTracks().forEach(t => t.stop()); } catch (e) {}
    S.cap = null; S.pre = [];
  }
  function micFail(msg) { $('jy-pn-t').textContent = msg; $('jy-pn-b').textContent = 'Coba lagi'; showPanel('intro'); }

  function onAudio(e) {
    if (!S.open || S.muted || S.state === 'talk' || S.state === 'wait') return;
    const d = e.inputBuffer.getChannelData(0), n = d.length;
    let sum = 0; for (let i = 0; i < n; i++) sum += d[i] * d[i];
    const rms = Math.sqrt(sum / n), copy = new Float32Array(d);
    S.lv = rms;
    if (S.ptt) { if (S.cap) { S.cap.push(copy); S.capN++; if (S.capN * n / AC.sampleRate > 12) pttUp(); } return; }
    const thr = Math.max(0.022, S.floor * 3.2), loud = rms > thr, frameMs = n / AC.sampleRate * 1000;
    if (!S.cap) {
      S.pre.push(copy); if (S.pre.length > 6) S.pre.shift();
      if (loud) { if (++S.hot >= 2) { S.cap = S.pre.slice(); S.pre = []; S.capN = S.cap.length; S.silent = 0; setState('hear'); } }
      else { S.hot = 0; S.floor = S.floor * 0.96 + rms * 0.04; }
    } else {
      S.cap.push(copy); S.capN++;
      if (loud) S.silent = 0; else S.silent++;
      if (S.silent * frameMs > 650 || S.capN * frameMs > 12000) finishCap();
    }
  }
  function finishCap() {
    const chunks = S.cap; S.cap = null; S.pre = []; S.hot = 0;
    if (!chunks || !chunks.length || !AC) { setState('idle'); return; }
    const keep = S.ptt ? chunks.length : Math.max(1, chunks.length - Math.max(0, S.silent - 4));
    let len = 0; for (let i = 0; i < keep; i++) len += chunks[i].length;
    const pcm = new Float32Array(len); let o = 0; for (let i = 0; i < keep; i++) { pcm.set(chunks[i], o); o += chunks[i].length; }
    S.silent = 0;
    if (len / AC.sampleRate < 0.3) { setState('idle'); return; }
    reply(pcm);
  }
  function pttDown() { if (!S.ptt || !S.mic || S.state === 'talk' || S.cap) return; S.cap = []; S.capN = 0; setState('hear'); }
  function pttUp() { if (S.ptt && S.cap) finishCap(); }

  function reply(pcm) {
    const ctx = ac(); if (!ctx) { setState('idle'); return; }
    const v = VOICES[S.voice];
    let peak = 0; for (let i = 0; i < pcm.length; i += 7) { const a = Math.abs(pcm[i]); if (a > peak) peak = a; }
    const gain = clamp(0.85 / Math.max(peak, 0.02), 1, 6);
    const buf = ctx.createBuffer(1, pcm.length, ctx.sampleRate); buf.copyToChannel(pcm, 0);
    const src = ctx.createBufferSource(); src.buffer = buf; src.playbackRate.value = v.rate;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 140;
    const comp = ctx.createDynamicsCompressor(), mg = ctx.createGain(); mg.gain.value = S.snd ? gain : 0;
    let node = src; const extra = [];
    if (v.ring) { const rg = ctx.createGain(); rg.gain.value = 0; const lo = ctx.createOscillator(); lo.frequency.value = v.ring; lo.connect(rg.gain); src.connect(rg); node = rg; lo.start(); extra.push(lo); }
    if (v.wob) { const lf = ctx.createOscillator(), lg = ctx.createGain(); lf.frequency.value = v.wob; lg.gain.value = v.rate * 0.16; lf.connect(lg); lg.connect(src.playbackRate); lf.start(); extra.push(lf); }
    node.connect(hp); hp.connect(comp); comp.connect(mg); mg.connect(an);
    const sec = pcm.length / ctx.sampleRate; S.yap += sec; lsSet(LS.yap, String(S.yap)); refreshRank();
    const dur = sec / v.rate;
    S.playing = { src, extra };
    src.onended = () => { extra.forEach(x => { try { x.stop(); } catch (e) {} }); S.playing = null; setState('wait'); setTimeout(() => { if (S.state === 'wait') { S.pre = []; S.hot = 0; setState('idle'); } }, 400); };
    setState('talk'); setCaption(dur > 3.5 ? pick(CAPS.slice(0, 4)) : pick(CAPS), 2600 + dur * 700);
    src.start();
  }
  function stopPlay() { const p = S.playing; if (!p) return; S.playing = null; try { p.src.onended = null; p.src.stop(); } catch (e) {} p.extra.forEach(x => { try { x.stop(); } catch (e) {} }); }
  function setState(s) {
    S.state = s; S.lastAct = S.t;
    S.tiltT = s === 'hear' ? 0.12 : 0;
    const b = $('jy-mic'); if (b) b.dataset.st = s;
    const hint = $('jy-hint'); if (hint) hint.textContent = hintText();
  }
  function hintText() {
    if (!S.mic) return 'Mikrofon mati';
    if (S.ptt) return S.state === 'hear' ? 'Merekam... lepas kalau selesai' : S.state === 'talk' ? 'Juleha lagi ngoceh...' : 'Tahan tombol mic untuk bicara';
    if (S.muted) return 'Mic dimatikan (ketuk untuk nyalakan)';
    return S.state === 'hear' ? 'Juleha dengerin...' : S.state === 'talk' ? 'Juleha lagi ngoceh...' : 'Ngomong aja, Juleha dengerin';
  }
  function getLevel() {
    if (!an || !S.playing) return 0;
    an.getFloatTimeDomainData(anBuf); let s = 0; for (let i = 0; i < anBuf.length; i++) s += anBuf[i] * anBuf[i];
    return Math.sqrt(s / anBuf.length);
  }

  // ---------- gambar karakter ----------
  const TAU = Math.PI * 2;
  function ell(g, x, y, rx, ry, fill, stroke, lw) { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.lineWidth = lw || 2; g.strokeStyle = stroke; g.stroke(); } }
  function poly(g, pts, fill) { g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.closePath(); g.fillStyle = fill; g.fill(); }
  function rrect(g, x, y, w, h, r, fill) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); g.fillStyle = fill; g.fill(); }

  function drawBg(g, W, H) {
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#5b2f8f'); gr.addColorStop(0.62, '#b95fa8'); gr.addColorStop(1, '#e8a06a');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    const fy = H * 0.74;
    g.fillStyle = '#d99a62'; g.fillRect(0, fy, W, H - fy);
    g.fillStyle = 'rgba(255,255,255,.08)'; for (let x = -20; x < W; x += 64) g.fillRect(x, fy, 3, H - fy);
    const aw = Math.min(W * 0.78, 340), ax = W / 2 - aw / 2;                     // cermin lengkung
    g.beginPath(); g.moveTo(ax, fy); g.lineTo(ax, H * 0.3); g.arc(W / 2, H * 0.3, aw / 2, Math.PI, 0); g.lineTo(ax + aw, fy); g.closePath();
    const mg = g.createLinearGradient(0, H * 0.1, 0, fy); mg.addColorStop(0, '#9a7bd8'); mg.addColorStop(1, '#6a4bb0'); g.fillStyle = mg; g.fill();
    g.lineWidth = 8; g.strokeStyle = '#7a3f7e'; g.stroke();
    ell(g, W / 2, fy + (H - fy) * 0.55, Math.min(W * 0.42, 190), 34, 'rgba(160,50,120,.55)');
  }

  function drawChar(g) {
    const o = OUTFITS[S.outfit], eyeCol = EYES[S.eye], t = S.t, bc = '#fdfbfb', sh = '#e9dfe8';
    const breath = Math.sin(t * 2) * 2, bn = S.bounce;
    g.save();
    g.translate(180, 560); g.scale(1 + bn * 0.07, 1 - bn * 0.07); g.translate(-180, -560 - bn * 10);
    ell(g, 180, 562, 88, 13, 'rgba(0,0,0,.25)');
    // ekor
    g.save(); g.lineCap = 'round'; g.lineWidth = 22; g.strokeStyle = bc; g.beginPath(); const sw = Math.sin(t * 2.4) * 18;
    g.moveTo(236, 470); g.bezierCurveTo(300, 470 + sw * 0.4, 310, 380 + sw, 285, 330 + sw); g.stroke();
    g.lineWidth = 8; g.strokeStyle = '#f2a8cf'; g.beginPath(); g.moveTo(289, 340 + sw); g.lineTo(284, 331 + sw); g.stroke(); g.restore();
    // jubah
    if (o.cape) { g.beginPath(); g.moveTo(125, 335); g.quadraticCurveTo(60, 470, 78, 545); g.lineTo(282, 545); g.quadraticCurveTo(300, 470, 235, 335); g.closePath(); g.fillStyle = '#b81f3a'; g.fill(); }
    // kaki
    const legCol = o.dress ? bc : o.body;
    rrect(g, 138, 450, 36, 96, 16, legCol); rrect(g, 186, 450, 36, 96, 16, legCol);
    if (!o.dress) { g.fillStyle = o.trim; g.fillRect(138, 520, 36, 12); g.fillRect(186, 520, 36, 12); }
    ell(g, 154, 548, 27, 13, bc, sh, 2); ell(g, 206, 548, 27, 13, bc, sh, 2);
    // badan
    ell(g, 180, 395 + breath * 0.5, 62, 96, o.body);
    if (o.dress) { g.beginPath(); g.moveTo(128, 430); g.lineTo(232, 430); g.lineTo(258, 520); g.quadraticCurveTo(180, 540, 102, 520); g.closePath(); g.fillStyle = o.body; g.fill(); g.lineWidth = 6; g.strokeStyle = o.trim; g.stroke(); }
    if (!o.dress && !o.chef) ell(g, 180, 400 + breath * 0.5, 38, 66, '#fff4f9');
    if (o.chef) { ell(g, 180, 400, 50, 82, '#fff'); g.fillStyle = '#7a8aa8'; for (let i = 0; i < 3; i++) ell(g, 180, 360 + i * 36, 4, 4, '#7a8aa8'); }
    if (o.cape) { g.font = '30px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('⭐', 180, 395); }
    // lengan
    function arm(side, up) {
      const sx = 180 + side * 62, sy = 345, a = up ? -2.2 + Math.sin(t * 9) * 0.35 : 0.22;
      g.save(); g.translate(sx, sy); g.rotate(side * (up ? -a - 0.2 : a));
      rrect(g, -14, -6, 28, 92, 14, o.dress ? bc : o.body);
      if (!o.dress) { g.fillStyle = o.trim; g.fillRect(-14, 66, 28, 10); }
      ell(g, 0, 92, 17, 17, bc, sh, 2); g.restore();
    }
    arm(-1, 0); arm(1, S.wave > 0);
    // kepala
    g.save(); g.translate(180, 300); g.rotate(S.tilt + Math.sin(t * 1.3) * 0.02); g.translate(-180, -300);
    if (o.hood) ell(g, 180, 205, 116, 112, o.body, o.trim, 5);
    if (o.hoodDown) ell(g, 180, 320, 78, 22, o.body, o.trim, 4);
    if (!o.hood) {
      poly(g, [108, 190, 104, 98, 160, 150], bc); poly(g, [252, 190, 256, 98, 200, 150], bc);
      poly(g, [117, 168, 114, 118, 146, 150], '#f6b3d2'); poly(g, [243, 168, 246, 118, 214, 150], '#f6b3d2');
    } else { poly(g, [100, 150, 96, 92, 140, 118], o.body); poly(g, [260, 150, 264, 92, 220, 118], o.body); poly(g, [108, 140, 107, 108, 130, 124], '#f6b3d2'); poly(g, [252, 140, 253, 108, 230, 124], '#f6b3d2'); }
    ell(g, 180, 224, 94, 84, bc, sh, 2);
    ell(g, 180, 240, 70, 52, '#fff');
    if (o.hood) {
      g.save(); g.lineCap = 'round'; ['#ff5d6c', '#ffb84d', '#58d68d', '#5aa9ff'].forEach((c, i) => { g.strokeStyle = c; g.lineWidth = 9; g.beginPath(); g.moveTo(200, 108); g.quadraticCurveTo(250 + i * 2, 70 + i * 10, 238, 150 - i * 2); g.stroke(); }); g.restore();
      poly(g, [180, 40, 164, 118, 196, 118], '#f7d56a'); g.strokeStyle = '#d8a93a'; g.lineWidth = 2; g.beginPath(); g.moveTo(170, 92); g.lineTo(190, 86); g.moveTo(168, 106); g.lineTo(192, 100); g.stroke();
    }
    if (o.chef) { rrect(g, 138, 96, 84, 40, 6, '#fff'); [[150, 86, 26], [180, 74, 30], [210, 86, 26]].forEach(a => ell(g, a[0], a[1], a[2], a[2] * 0.9, '#fff', '#dfe4ee', 2)); }
    if (o.dress) { g.save(); g.translate(236, 138); g.rotate(0.3); ell(g, -14, 0, 15, 11, '#ff4f8b'); ell(g, 14, 0, 15, 11, '#ff4f8b'); ell(g, 0, 0, 7, 7, '#d82b6c'); g.restore(); }
    // pipi
    ell(g, 118, 258, 15, 9, 'rgba(255,140,175,.5)'); ell(g, 242, 258, 15, 9, 'rgba(255,140,175,.5)');
    // mata
    const lx = S.lookX * 4, ly = S.lookY * 3, bl = 1 - S.blink;
    [-1, 1].forEach(sd => {
      const ex = 180 + sd * 38, ey = 226;
      if (S.happy > 0) { g.lineWidth = 7; g.strokeStyle = '#2b2233'; g.lineCap = 'round'; g.beginPath(); g.arc(ex, ey + 8, 18, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); return; }
      g.save(); g.translate(ex, ey); g.scale(1, Math.max(0.08, bl));
      ell(g, 0, 0, 24, 29, '#fff', '#2b2233', 2);
      ell(g, lx, ly, 17, 20, eyeCol); ell(g, lx, ly + 1, 9, 12, '#17142a'); ell(g, lx - 6, ly - 8, 5, 5, '#fff'); ell(g, lx + 5, ly + 7, 2.6, 2.6, 'rgba(255,255,255,.85)');
      g.lineWidth = 6; g.lineCap = 'round'; g.strokeStyle = '#17142a'; g.beginPath(); g.arc(0, 2, 27, Math.PI * 1.08, Math.PI * 1.92); g.stroke();
      g.lineWidth = 4; g.beginPath(); g.moveTo(sd * 24, -14); g.lineTo(sd * 36, -22); g.stroke();
      g.restore();
    });
    // hidung & kumis
    poly(g, [172, 256, 188, 256, 180, 266], '#f08aae');
    g.lineWidth = 2; g.strokeStyle = 'rgba(80,60,90,.45)'; g.beginPath();
    [-1, 1].forEach(sd => { g.moveTo(180 + sd * 56, 262); g.lineTo(180 + sd * 94, 254); g.moveTo(180 + sd * 56, 270); g.lineTo(180 + sd * 94, 272); }); g.stroke();
    // mulut
    const mo = S.mouth, chew = S.eat > 0 ? (Math.sin(t * 22) * 0.5 + 0.5) * 0.4 : 0, m = Math.max(mo, chew);
    if (m < 0.08) { g.lineWidth = 3; g.lineCap = 'round'; g.strokeStyle = '#8a4a5e'; g.beginPath(); g.moveTo(180, 266); g.lineTo(180, 270); g.moveTo(160, 270); g.quadraticCurveTo(170, 284, 180, 272); g.quadraticCurveTo(190, 284, 200, 270); g.stroke(); }
    else { const ry = 4 + m * 22, rx = 13 + m * 8; ell(g, 180, 276 + ry * 0.35, rx, ry, '#5a1830'); g.save(); g.beginPath(); g.ellipse(180, 276 + ry * 0.35, rx, ry, 0, 0, TAU); g.clip(); ell(g, 180, 276 + ry * 1.0, rx * 0.65, ry * 0.5, '#ff7f9c'); g.restore(); }
    if (S.yawn > 0) { ell(g, 180, 282, 15, 20, '#5a1830'); }
    // aksesori
    const ac = S.acc;
    if (ac === 1) { g.lineWidth = 4; g.strokeStyle = '#2b2233'; [-1, 1].forEach(sd => { g.beginPath(); g.arc(180 + sd * 38, 226, 29, 0, TAU); g.stroke(); }); g.beginPath(); g.moveTo(180 - 9, 226); g.lineTo(180 + 9, 226); g.stroke(); }
    if (ac === 2) { [-1, 1].forEach(sd => rrect(g, 180 + sd * 38 - 29 + (sd < 0 ? 0 : 0), 204, 58, 42, 14, '#17142a')); g.fillStyle = '#17142a'; g.fillRect(172, 212, 16, 6); ell(g, 160, 216, 8, 4, 'rgba(255,255,255,.3)'); ell(g, 218, 216, 8, 4, 'rgba(255,255,255,.3)'); }
    if (ac === 3) { g.beginPath(); g.moveTo(130, 148); g.lineTo(136, 100); g.lineTo(158, 128); g.lineTo(180, 92); g.lineTo(202, 128); g.lineTo(224, 100); g.lineTo(230, 148); g.closePath(); g.fillStyle = '#ffd34d'; g.fill(); g.strokeStyle = '#d8a017'; g.lineWidth = 3; g.stroke(); ell(g, 180, 130, 6, 6, '#ff4f6d'); }
    if (ac === 4) { g.save(); g.translate(122, 150); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; ell(g, Math.cos(a) * 11, Math.sin(a) * 11, 8, 8, '#ff9ccf'); } ell(g, 0, 0, 6, 6, '#ffe36a'); g.restore(); }
    // makanan
    if (S.eat > 0) { const p = 1 - S.eat / 1.6; g.font = (46 - p * 28) + 'px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🍰', 180 + 90 * (1 - Math.min(1, p * 1.8)), 280 + 20 * (1 - Math.min(1, p * 1.8))); }
    g.restore();
    g.restore();
  }

  // ---------- UI ----------
  const css = document.createElement('style');
  css.textContent = `
  #jy{position:fixed;inset:0;z-index:2147482000;display:none;background:#2a1450;color:#fff;font-family:"Plus Jakarta Sans",system-ui,sans-serif;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}
  #jy.on{display:block}
  #jy-cv{position:absolute;inset:0;width:100%;height:100%;display:block}
  #jy button{font-family:inherit;color:inherit;cursor:pointer;touch-action:manipulation;border:0}
  #jy-top{position:absolute;left:0;right:0;top:0;padding:calc(env(safe-area-inset-top,0px) + 10px) 12px 8px;display:flex;align-items:center;gap:10px;pointer-events:none}
  #jy-top>*{pointer-events:auto}
  #jy-top .rb{flex:none;width:42px;height:42px;border-radius:50%;background:rgba(30,10,60,.55);font-size:1.15rem;font-weight:900}
  #jy-top .t{flex:1;min-width:0;text-align:center;text-shadow:0 2px 6px rgba(0,0,0,.45)}#jy-top .t b{display:block;font-size:1.05rem;font-weight:900}#jy-top .t small{display:block;font-size:.72rem;font-weight:700;color:#ffd6f0}
  #jy-cap{position:absolute;left:50%;top:calc(env(safe-area-inset-top,0px) + 62px);transform:translateX(-50%) scale(.9);max-width:86%;padding:9px 16px;border-radius:18px;background:#fff;color:#4a1f66;font-weight:800;font-size:.92rem;text-align:center;opacity:0;transition:opacity .2s,transform .2s;pointer-events:none}
  #jy-cap.on{opacity:1;transform:translateX(-50%) scale(1)}
  #jy-bar{position:absolute;left:0;right:0;bottom:0;padding:10px 12px calc(env(safe-area-inset-bottom,0px) + 12px);background:linear-gradient(180deg,rgba(30,10,60,0),rgba(30,10,60,.82) 38%)}
  #jy-hint{text-align:center;font-size:.76rem;font-weight:700;color:#ffe9f6;margin:0 0 8px;text-shadow:0 1px 4px rgba(0,0,0,.5)}
  #jy-vs{display:flex;gap:8px;overflow-x:auto;padding:2px 2px 10px;scrollbar-width:none}#jy-vs::-webkit-scrollbar{display:none}
  .jy-chip{flex:none;height:36px;padding:0 13px;border-radius:999px;background:rgba(255,255,255,.16);font-weight:800;font-size:.8rem;white-space:nowrap}
  .jy-chip.on{background:linear-gradient(100deg,#ff9bd2,#ffb86b);color:#42123a}
  #jy-row{display:flex;align-items:flex-end;justify-content:space-around;gap:8px}
  .jy-ab{display:flex;flex-direction:column;align-items:center;gap:3px;width:62px;background:none;font-size:.68rem;font-weight:800}
  .jy-ab i{display:grid;place-items:center;width:50px;height:50px;border-radius:50%;background:rgba(255,255,255,.18);font-style:normal;font-size:1.5rem}
  .jy-ab:active i{transform:scale(.92)}
  #jy-mic{--lv:0;position:relative;flex:none;width:78px;height:78px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#ff9bd2,#e0399a 70%);font-size:2rem;box-shadow:0 0 0 calc(var(--lv)*18px) rgba(255,140,205,.35),0 6px 18px rgba(0,0,0,.4)}
  #jy-mic[data-st=hear]{background:radial-gradient(circle at 35% 30%,#8ff7c0,#16a05a 70%)}
  #jy-mic[data-st=talk]{background:radial-gradient(circle at 35% 30%,#ffe08a,#f08a1d 70%)}
  #jy-mic.off{filter:grayscale(1);opacity:.7}
  .jy-pn{position:absolute;inset:0;z-index:5;display:none;overflow:auto;padding:20px;background:rgba(20,6,45,.72)}
  .jy-pn.on{display:flex}
  .jy-card{margin:auto;width:min(340px,100%);padding:20px 18px;border-radius:22px;text-align:center;background:linear-gradient(165deg,#5a2f93,#2c1459);border:2px solid #ff9bd2;box-shadow:0 24px 60px -16px rgba(0,0,0,.75)}
  .jy-card h3{margin:0 0 6px;font-size:1.5rem;font-weight:900;color:#ffd6f0}
  .jy-card p{margin:0 0 10px;font-size:.84rem;line-height:1.55;color:#eadcff}
  .jy-card .tip{padding:9px 12px;border-radius:12px;background:rgba(0,0,0,.25);font-size:.76rem;text-align:left}
  .jy-b{display:block;width:100%;height:48px;margin-top:12px;border-radius:14px;font-weight:900;font-size:1rem;color:#42123a;background:linear-gradient(180deg,#ffc2e4,#ff8fc8);box-shadow:0 4px 0 #b24a8c}
  .jy-b:active{transform:translateY(3px);box-shadow:0 1px 0 #b24a8c}
  .jy-b.dim{color:#fff;background:linear-gradient(180deg,#6d4aa8,#4a2f82);box-shadow:0 4px 0 #2c1859}
  .jy-sec{margin:12px 0 6px;text-align:left;font-size:.72rem;font-weight:900;letter-spacing:.08em;color:#ffb8e2}
  .jy-opts{display:flex;flex-wrap:wrap;gap:8px}
  .jy-opt{min-width:46px;height:44px;padding:0 10px;border-radius:13px;background:rgba(255,255,255,.14);font-size:1.3rem;border:2px solid transparent}
  .jy-opt.on{border-color:#ffd34d;background:rgba(255,211,77,.2)}
  .jy-eye{width:44px;padding:0}.jy-eye span{display:block;width:24px;height:24px;margin:auto;border-radius:50%;border:2px solid #fff}
  #jy-card{display:flex;align-items:center;gap:14px;padding:14px 16px;border-radius:20px;background:linear-gradient(110deg,rgba(255,122,190,.24),rgba(143,124,255,.14));border:1px solid rgba(255,140,205,.42)}
  #jy-card .ic{flex:none;width:46px;height:46px;border-radius:14px;display:grid;place-items:center;font-size:24px;background:linear-gradient(120deg,#ff7ac0,#9b6dff)}
  #jy-card .tx{flex:1;min-width:0}#jy-card .tx b{display:block;font-size:.95rem;color:#fff}#jy-card .tx small{display:block;margin-top:2px;font-size:.74rem;color:#a1a1ab;line-height:1.4}
  #jy-card button{flex:none;height:38px;padding:0 18px;border-radius:999px;border:0;font-weight:800;font-size:.8rem;color:#42123a;background:linear-gradient(100deg,#ffc2e4,#ff9bd2);cursor:pointer}`;
  document.head.appendChild(css);

  const ui = document.createElement('div');
  ui.id = 'jy';
  ui.innerHTML = '<canvas id="jy-cv"></canvas>' +
    '<div id="jy-top"><button type="button" class="rb" id="jy-back" aria-label="Kembali">←</button><div class="t"><b>Juleha Yapping</b><small id="jy-rank"></small></div><button type="button" class="rb" id="jy-snd" aria-label="Suara">🔊</button></div>' +
    '<div id="jy-cap"></div>' +
    '<div id="jy-bar"><p id="jy-hint"></p><div id="jy-vs"></div>' +
    '<div id="jy-row"><button type="button" class="jy-ab" id="jy-wd"><i>👗</i>Lemari</button><button type="button" class="jy-ab" id="jy-food"><i>🍰</i>Makan</button>' +
    '<button type="button" id="jy-mic" aria-label="Mikrofon">🎤</button>' +
    '<button type="button" class="jy-ab" id="jy-laugh"><i>😹</i>Ketawa</button><button type="button" class="jy-ab" id="jy-mode"><i id="jy-mode-i">🎙️</i><span id="jy-mode-t">Auto</span></button></div></div>' +
    '<div class="jy-pn" id="jy-intro"><div class="jy-card"><h3>Juleha Yapping 🐱</h3><p id="jy-pn-t">Ngomong apa aja ke Juleha, nanti dia ulangi dengan suara lucu! Sentuh kepala, perut, tangan, atau kakinya juga bisa.</p><div class="tip">💡 Kalau lagi ada musik, pakai mode <b>Tahan</b> (tombol di kanan bawah) supaya Juleha tidak ikut menirukan lagunya. Rekaman suaramu tidak dikirim ke mana pun.</div><button type="button" class="jy-b" id="jy-pn-b">Mulai ngobrol</button><button type="button" class="jy-b dim" id="jy-pn-x">Nanti dulu</button></div></div>' +
    '<div class="jy-pn" id="jy-wdp"><div class="jy-card"><h3>Lemari Juleha 👗</h3><div class="jy-sec">BAJU</div><div class="jy-opts" id="jy-o-outfit"></div><div class="jy-sec">WARNA MATA</div><div class="jy-opts" id="jy-o-eye"></div><div class="jy-sec">AKSESORI</div><div class="jy-opts" id="jy-o-acc"></div><button type="button" class="jy-b" id="jy-wd-x">Selesai</button></div></div>';
  document.body.appendChild(ui);
  const cv = $('jy-cv'), g = cv.getContext('2d');
  ui.addEventListener('contextmenu', e => e.preventDefault());

  function buildOpts() {
    const mk = (id, arr, key, html) => { const el = $(id); el.innerHTML = ''; arr.forEach((a, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'jy-opt' + (S[key] === i ? ' on' : '') + (key === 'eye' ? ' jy-eye' : ''); b.innerHTML = html(a); b.setAttribute('aria-label', a.name || ''); b.addEventListener('click', () => { S[key] = i; lsSet(LS[key], String(i)); buildOpts(); S.happy = 0.8; S.bounce = 1; tone(900 + i * 60, 0.12, 'triangle', 0.13, 1300); }); el.appendChild(b); }); };
    mk('jy-o-outfit', OUTFITS, 'outfit', a => a.ico); mk('jy-o-acc', ACCS, 'acc', a => a.ico);
    mk('jy-o-eye', EYES.map(c => ({ c })), 'eye', a => '<span style="background:' + a.c + '"></span>');
  }
  function buildVoices() {
    const el = $('jy-vs'); el.innerHTML = '';
    VOICES.forEach((v, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'jy-chip' + (S.voice === i ? ' on' : ''); b.textContent = v.ico + ' ' + v.name; b.addEventListener('click', () => { S.voice = i; lsSet(LS.voice, String(i)); buildVoices(); tone(500 * v.rate, 0.14, 'triangle', 0.14, 700 * v.rate); }); el.appendChild(b); });
  }
  function showPanel(which) { $('jy-intro').classList.toggle('on', which === 'intro'); $('jy-wdp').classList.toggle('on', which === 'wd'); }
  function rankName() { let n = RANKS[0][1]; RANKS.forEach(r => { if (S.yap >= r[0]) n = r[1]; }); return n; }
  function refreshRank() { const el = $('jy-rank'); if (el) el.textContent = '🎤 ' + Math.round(S.yap) + ' dtk ngoceh · ' + rankName(); }
  function setCaption(txt, ms) { S.caption = txt; S.capUntil = S.t + (ms || 2200) / 1000; const c = $('jy-cap'); c.textContent = txt; c.classList.add('on'); }
  function refreshControls() {
    $('jy-snd').textContent = S.snd ? '🔊' : '🔇';
    $('jy-mode-i').textContent = S.ptt ? '👆' : '🎙️'; $('jy-mode-t').textContent = S.ptt ? 'Tahan' : 'Auto';
    const m = $('jy-mic'); m.textContent = S.muted && !S.ptt ? '🔇' : '🎤'; m.classList.toggle('off', (S.muted && !S.ptt) || !S.mic);
    const h = $('jy-hint'); if (h) h.textContent = hintText();
  }

  // ---------- layout & loop ----------
  let W = 360, H = 640, DPR = 1, SC = 1, OX = 0, OY = 0, raf = 0, last = 0;
  function fit() {
    W = ui.clientWidth || window.innerWidth; H = ui.clientHeight || window.innerHeight; DPR = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    const top = 70 + (parseFloat(getComputedStyle(ui).paddingTop) || 0), bar = $('jy-bar').offsetHeight || 190;
    const availH = Math.max(200, H - top - bar + 30);
    SC = Math.min(W / 360, availH / 600); OX = (W - 360 * SC) / 2; OY = top + (availH - 600 * SC) / 2 - 10;
  }
  function frame(ts) {
    raf = 0; if (!S.open) return;
    const dt = Math.min(0.05, (ts - (last || ts)) / 1000); last = ts; S.t += dt;
    // animasi
    S.nextBlink -= dt; if (S.nextBlink <= 0) { S.blink = 1; S.nextBlink = 2 + Math.random() * 3; }
    if (S.blink > 0) S.blink = Math.max(0, S.blink - dt * 7);
    S.bounce = Math.max(0, S.bounce - dt * 2.4); S.wave = Math.max(0, S.wave - dt); S.eat = Math.max(0, S.eat - dt);
    S.happy = Math.max(0, S.happy - dt); S.yawn = Math.max(0, S.yawn - dt);
    S.tilt += (S.tiltT - S.tilt) * Math.min(1, dt * 8);
    S.lookX *= 1 - Math.min(1, dt * 1.5); S.lookY *= 1 - Math.min(1, dt * 1.5);
    const lv = S.playing ? getLevel() : 0;
    S.mouthT = S.playing ? clamp(lv * 7, 0, 1) : 0; S.mouth += (S.mouthT - S.mouth) * Math.min(1, dt * 22);
    if (S.state === 'talk' && S.playing) S.tiltT = Math.sin(S.t * 6) * 0.05;
    if (S.state === 'hear') S.lookY = -0.4;
    const mlv = clamp((S.mic && !S.muted && !S.ptt ? S.lv : 0) * 8, 0, 1) * 0.6 + (S.playing ? lv * 4 : 0);
    const mic = $('jy-mic'); const v = mlv.toFixed(2); if (mic.dataset.lv !== v) { mic.dataset.lv = v; mic.style.setProperty('--lv', v); }
    if (S.capUntil && S.t > S.capUntil) { S.capUntil = 0; $('jy-cap').classList.remove('on'); }
    // iseng kalau didiamkan
    if (S.state === 'idle' && S.t - S.lastAct > 22) { S.lastAct = S.t; S.yawn = 1.1; yawnSnd(); setCaption('Ayo ngomong dong~ 🥱', 2400); }
    // gambar
    g.setTransform(DPR, 0, 0, DPR, 0, 0); drawBg(g, W, H);
    g.save(); g.translate(OX, OY); g.scale(SC, SC); drawChar(g); g.restore();
    raf = requestAnimationFrame(frame);
  }
  const startLoop = () => { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } };
  const stopLoop = () => { if (raf) { cancelAnimationFrame(raf); raf = 0; } };

  // ---------- sentuhan ----------
  cv.addEventListener('pointerdown', e => {
    if (!S.open) return; e.preventDefault();
    const r = cv.getBoundingClientRect(), x = (e.clientX - r.left - OX) / SC, y = (e.clientY - r.top - OY) / SC;
    S.lastAct = S.t; S.lookX = clamp((x - 180) / 120, -1, 1); S.lookY = clamp((y - 240) / 160, -1, 1);
    if (S.state === 'talk') return;
    const dh = Math.hypot((x - 180) / 100, (y - 215) / 100);
    if (dh < 1) { meow(); S.happy = 0.9; S.bounce = 1; vib(18); setCaption('Meooow~ 😸', 1400); }
    else if (y > 505) { giggle(); S.bounce = 1; S.happy = 0.9; vib(18); setCaption('Gelii! Hihihi 🤭', 1400); }
    else if (y > 320 && x < 120 || y > 320 && y < 460 && x > 240) { hai(); S.wave = 1.6; setCaption('Haii! 👋', 1400); }
    else if (y > 330 && y < 500 && Math.abs(x - 180) < 66) { giggle(); S.bounce = 1; S.happy = 1.1; vib(18); setCaption('Hihihi, geli perutnya! 😹', 1600); }
    else if (x > 240 && y > 440) { squeak(); S.bounce = 0.7; setCaption('Ekorku jangan ditarik! 🙀', 1600); }
  });

  // ---------- tombol ----------
  $('jy-back').addEventListener('click', () => window.lnJulehaBack());
  $('jy-snd').addEventListener('click', () => { S.snd = !S.snd; lsSet(LS.snd, S.snd ? '1' : '0'); if (!S.snd) stopPlay(); refreshControls(); });
  $('jy-wd').addEventListener('click', () => { buildOpts(); showPanel('wd'); });
  $('jy-wd-x').addEventListener('click', () => showPanel(''));
  $('jy-food').addEventListener('click', () => { if (S.state === 'talk') return; S.eat = 1.6; S.lastAct = S.t; munch(); setTimeout(giggle, 900); setCaption('Nyam nyam, enak! 🍰', 1800); });
  $('jy-laugh').addEventListener('click', () => { if (S.state === 'talk') return; giggle(); S.happy = 1.2; S.bounce = 1; S.lastAct = S.t; setCaption('Wkwkwkwk 😹', 1500); });
  $('jy-mode').addEventListener('click', () => { S.ptt = !S.ptt; lsSet(LS.ptt, S.ptt ? '1' : '0'); S.cap = null; S.pre = []; setState('idle'); refreshControls(); setCaption(S.ptt ? 'Mode Tahan: tahan tombol mic buat bicara' : 'Mode Auto: Juleha dengerin terus', 2200); });
  $('jy-pn-b').addEventListener('click', () => { ac(); micStart().then(ok => { if (ok) { showPanel(''); refreshControls(); } }); });
  $('jy-pn-x').addEventListener('click', () => { showPanel(''); refreshControls(); });
  const micBtn = $('jy-mic');
  micBtn.addEventListener('pointerdown', e => { e.preventDefault(); ac(); if (!S.mic) { micStart().then(refreshControls); return; } if (S.ptt) { try { micBtn.setPointerCapture(e.pointerId); } catch (x) {} pttDown(); } });
  micBtn.addEventListener('pointerup', () => { if (S.ptt) pttUp(); });
  micBtn.addEventListener('pointercancel', () => { if (S.ptt) pttUp(); });
  micBtn.addEventListener('click', () => { if (S.ptt || !S.mic) return; S.muted = !S.muted; S.cap = null; S.pre = []; refreshControls(); setCaption(S.muted ? 'Mic dimatikan 🔇' : 'Juleha dengerin lagi 🎤', 1500); });

  // ---------- buka / tutup ----------
  function openGame() {
    if (S.open) return;
    S.open = true; S.muted = false; S.state = 'idle'; S.lastAct = S.t; ui.classList.add('on');
    buildVoices(); refreshRank(); fit(); refreshControls(); startLoop(); ac();
    if (lsGet(LS.seen, '0') === '1') micStart().then(refreshControls); else showPanel('intro');
    setTimeout(() => { if (S.open) { fit(); hai(); S.wave = 1.6; setCaption('Haii! Ayo ngobrol sama Juleha~ 🐱', 2600); } }, 250);
  }
  function closeGame() {
    if (!S.open) return;
    S.open = false; ui.classList.remove('on'); showPanel(''); stopLoop(); stopPlay(); micStop(); refreshCard();
    if (AC) { try { AC.suspend(); } catch (e) {} }
  }
  window.lnJulehaBack = () => {
    if (!S.open) return false;
    if ($('jy-wdp').classList.contains('on') || $('jy-intro').classList.contains('on')) showPanel(''); else closeGame();
    return true;
  };
  window.addEventListener('resize', () => { if (S.open) fit(); });
  document.addEventListener('visibilitychange', () => {
    if (!S.open) return;
    if (document.hidden) { stopPlay(); micStop(); refreshControls(); } else if (lsGet(LS.seen, '0') === '1') { micStart().then(refreshControls); }
  });

  // ---------- kartu masuk di dalam room ----------
  function refreshCard() {
    const c = $('jy-card'); if (!c) return;
    const tx = c.querySelector('small'), m = c.querySelector('.gg-meta');
    tx.textContent = S.yap >= 1 ? 'Kamu sudah ngoceh ' + Math.round(S.yap) + ' detik. Pangkat: ' + rankName() + '.' : 'Kucing ngoceh: ngomong apa aja, Juleha ulangi dengan suara lucu!';
    if (m) { const t = S.yap >= 1 ? 'Solo · ' + rankName() : 'Solo · Mic nyala'; if (m.textContent !== t) m.textContent = t; }
  }
  function ensureCard() {
    if ($('jy-card')) { refreshCard(); return; }
    const ra = $('room-active-area'); if (!ra || !ra.firstElementChild) return;
    const c = document.createElement('div'); c.id = 'jy-card';
    c.innerHTML = '<span class="ic">🐱</span><span class="tx"><b>Juleha Yapping</b><small></small></span><button type="button">Main</button>';
    const ref = $('pw-card') || $('ld-card') || ra.firstElementChild; ref.insertAdjacentElement('afterend', c);
    c.querySelector('button').addEventListener('click', openGame);
    refreshCard();
  }
  lnPoll(ensureCard, 1500); ensureCard();
})();
