/* LNMusic — Flappy Face: adu terbang berdua (gaya arcade neon) di dalam room Bareng.
   Dua burung terbang di pipa yang SAMA (seed dibagi), skor dihitung dari pipa yang berhasil dilewati.
   Best of 3 (siapa menang 2 ronde duluan). Memakai koneksi room (PeerJS) yang sudah ada:
   pesan type "FLAPPY" otomatis diteruskan host ke semua peserta. Semua grafis digambar sendiri (canvas), tanpa aset luar. */
(function () {
  'use strict';
  if (window.__lnFlappy) return; window.__lnFlappy = 1;

  const $ = id => document.getElementById(id);
  const peerOpen = () => { try { return connections.filter(c => c.open); } catch (e) { return []; } };
  const myId = () => { try { return peer.id || ''; } catch (e) { return ''; } };
  const myName = () => { try { return String(myDisplayName || 'Pemain').slice(0, 14); } catch (e) { return 'Pemain'; } };
  const toast = t => { try { showToast(t); } catch (e) {} };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const send = m => { m.type = 'FLAPPY'; m.from = myId(); peerOpen().forEach(c => { try { c.send(m); } catch (e) {} }); };

  // ---------- konstanta dunia (SAMA di semua perangkat supaya adil) ----------
  const W = 640, H = 360, HOR = 262, GROUND = H - 26;
  const BX = 130, BR = 14, GRAV = 0.36, FLAP = -6.1, MAXV = 8.2;
  const SPEED = 2.5, SPACING = 200, FIRST = 560, PW = 46, NEED = 2, STEP = 1000 / 60;
  const COL = [
    { body: '#ffb3cf', shade: '#f58fb5', wing: '#ff8fb8', ring: '#ff9ad5' },   // role 0 = pink (pengundang)
    { body: '#a3d6ff', shade: '#6fb4f0', wing: '#78bff7', ring: '#7ecbff' }    // role 1 = biru (penerima)
  ];

  function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  // ---------- state ----------
  const S = {
    open: false, phase: 'idle',               // idle | wait | joining | count | play | between | end
    ov: null, invite: null, opp: null, role: 0, names: ['', ''], wins: [0, 0],
    base: 0, rid: 1, f: 0, seed: 0, rng: null, pipes: [], countEnd: 0, nextAt: 0, res: null, champ: -1, note: '',
    seen: {}, joinT: 0, waitT: 0
  };
  S.rng = mulberry(1);
  const me = { y: H / 2, vy: 0, alive: true, score: 0, next: 0, bf: 0, wing: 0 };
  const op = { y: H / 2, ty: H / 2, alive: true, score: 0, bf: 0, lf: 0, lat: 0, at: 0 };
  let particles = [], pops = [];

  function pipeAt(i) {
    while (S.pipes.length <= i) {
      const k = S.pipes.length, h = Math.max(104, 128 - k * 1.2);
      const lo = h / 2 + 34, hi = GROUND - 18 - h / 2;
      let y = lo + S.rng() * (hi - lo);
      if (k > 0) { const p = S.pipes[k - 1].y; y = Math.max(p - 105, Math.min(p + 105, y)); y = Math.max(lo, Math.min(hi, y)); }
      S.pipes.push({ y, h });
    }
    return S.pipes[i];
  }

  // ---------- suara kecil (bisa dimatikan) ----------
  let AC = null, SND = true; try { SND = localStorage.getItem('ln_flappy_snd') !== '0'; } catch (e) {}
  function beep(f, d, type, v, to) {
    if (!SND) return;
    try {
      AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume();
      const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime;
      o.type = type || 'square'; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
      g.gain.setValueAtTime(v || 0.03, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + d);
    } catch (e) {}
  }

  // ---------- UI ----------
  const css = document.createElement('style');
  css.textContent = `
  #fl{position:fixed;inset:0;z-index:2147482000;display:none;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:max(10px,env(safe-area-inset-top)) 10px max(10px,env(safe-area-inset-bottom));background:radial-gradient(120% 90% at 50% 0%,#1a1448 0%,#0a0b27 55%,#05061a 100%);color:#fff;font-family:inherit;touch-action:manipulation;-webkit-user-select:none;user-select:none}
  #fl.on{display:flex}
  .fl-dev{width:min(100%,880px,calc((100dvh - 190px) * 1.7778));min-width:min(100%,300px);border-radius:24px;padding:8px;background:linear-gradient(160deg,#171c4a,#0d1030);border:1.5px solid #2e3478;box-shadow:0 0 0 1px #0a0c28,0 18px 60px -18px rgba(255,120,200,.35),0 0 40px -10px rgba(120,200,255,.25)}
  .fl-top{display:flex;align-items:center;gap:8px;padding:2px 6px 8px;font-family:"Press Start 2P",ui-monospace,monospace}
  .fl-top .t{flex:1;min-width:0;font-size:clamp(10px,2.6vw,15px);color:#ffb3dd;text-shadow:0 0 10px rgba(255,120,200,.8),2px 2px 0 #5a1b4a;letter-spacing:.04em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .fl-top .g{font-size:clamp(6px,1.6vw,8px);color:#8d93c8;white-space:nowrap}
  .fl-ib{width:30px;height:30px;border-radius:10px;border:1px solid #343a82;background:#10143a;color:#cfd4ff;font-size:14px;line-height:1;display:grid;place-items:center;cursor:pointer;padding:0;flex:none}
  .fl-ib:active{transform:scale(.92)}
  .fl-scr{position:relative;border-radius:14px;overflow:hidden;aspect-ratio:16/9;background:#090a26;box-shadow:inset 0 0 0 1px #2b3070,inset 0 0 40px rgba(0,0,0,.55)}
  .fl-scr canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none}
  .fl-scr::after{content:"";position:absolute;inset:0;pointer-events:none;background:repeating-linear-gradient(0deg,rgba(0,0,0,.13) 0 1px,transparent 1px 3px),radial-gradient(120% 120% at 50% 50%,transparent 62%,rgba(0,0,0,.4) 100%)}
  .fl-ov{position:absolute;inset:0;z-index:3;display:none;flex-direction:column;align-items:center;justify-content:center;gap:clamp(6px,2vw,12px);padding:12px;text-align:center;background:rgba(6,7,28,.8);backdrop-filter:blur(2px);-webkit-backdrop-filter:blur(2px);font-family:"Press Start 2P",ui-monospace,monospace}
  .fl-ov.on{display:flex}
  .fl-ov h3{font-size:clamp(11px,3vw,18px);line-height:1.5;color:#ffd6ee;text-shadow:0 0 12px rgba(255,120,200,.85)}
  .fl-ov p{font-family:"Plus Jakarta Sans",system-ui,sans-serif;font-size:clamp(11px,2.3vw,14px);line-height:1.5;color:#c7cbf0;max-width:34ch}
  .fl-ov .row{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}
  .fl-btn{font-family:"Press Start 2P",ui-monospace,monospace;font-size:clamp(8px,2vw,11px);padding:clamp(9px,2.4vw,13px) clamp(14px,3.4vw,20px);border-radius:12px;border:2px solid #ff9ad5;background:rgba(255,154,213,.16);color:#ffe0f1;cursor:pointer;box-shadow:0 0 14px rgba(255,154,213,.35)}
  .fl-btn.alt{border-color:#7ef0c0;background:rgba(126,240,192,.14);color:#d9ffee;box-shadow:0 0 14px rgba(126,240,192,.3)}
  .fl-btn.dim{border-color:#4a5090;background:rgba(80,90,170,.15);color:#b9bfee;box-shadow:none}
  .fl-btn:active{transform:translateY(1px) scale(.97)}
  .fl-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 4px 2px;font-family:"Press Start 2P",ui-monospace,monospace}
  .fl-pill{display:flex;align-items:center;gap:10px;min-width:0;max-width:40%;padding:7px 14px;border-radius:999px;background:#0e1238;border:2px solid;font-size:clamp(8px,2.1vw,12px);white-space:nowrap}
  .fl-pill b{font-weight:400;overflow:hidden;text-overflow:ellipsis;min-width:0}
  .fl-pill i{font-style:normal;font-size:1.25em}
  .fl-pill.p0{border-color:#ff8fbf;color:#ffc2dd;box-shadow:0 0 14px rgba(255,120,190,.35)}
  .fl-pill.p1{border-color:#7ec2ff;color:#bfe3ff;box-shadow:0 0 14px rgba(110,180,255,.35)}
  .fl-pill.me{background:#171b4c}
  .fl-vs{display:flex;flex-direction:column;align-items:center;gap:5px;color:#8d93c8;font-size:clamp(8px,2vw,11px)}
  .fl-vs small{font-size:.7em;color:#6e75b4}
  .fl-hint{font:600 12px/1.4 "Plus Jakarta Sans",system-ui,sans-serif;color:#8d93c8;text-align:center}
  @media (orientation:landscape){.fl-hint.por{display:none}}
  @media (orientation:portrait){.fl-hint.lan{display:none}}
  @media (orientation:landscape) and (max-height:520px){#fl{gap:4px}.fl-dev{width:min(100%,880px,calc((100dvh - 24px) * 1.28));padding:5px}.fl-top{padding-bottom:5px}.fl-bar{padding-top:6px}.fl-hint{display:none}.fl-pill{padding:5px 12px}}
  #fl-card{display:flex;align-items:center;gap:14px;padding:14px 16px;border-radius:20px;background:linear-gradient(110deg,rgba(255,130,200,.2),rgba(120,190,255,.1));border:1px solid rgba(255,150,215,.35)}
  #fl-card.pulse{animation:flp 1.1s ease-in-out infinite}@keyframes flp{50%{box-shadow:0 0 0 6px rgba(255,150,215,.2)}}
  #fl-card .ic{flex:none;width:46px;height:46px;border-radius:14px;display:grid;place-items:center;font-size:24px;background:linear-gradient(120deg,#ff7ec0,#7ec2ff)}
  #fl-card .tx{flex:1;min-width:0}#fl-card .tx b{display:block;font-size:.95rem;color:#fff}#fl-card .tx small{display:block;margin-top:2px;font-size:.74rem;color:#a1a1ab;line-height:1.4}
  #fl-card button{flex:none;height:38px;padding:0 18px;border-radius:999px;border:0;font-weight:800;font-size:.8rem;color:#26102a;background:linear-gradient(100deg,#ff9ad5,#9ed4ff);cursor:pointer}`;
  document.head.appendChild(css);

  const ui = document.createElement('div');
  ui.id = 'fl';
  ui.innerHTML =
    '<div class="fl-dev">' +
    '<div class="fl-top"><div class="t">FLAPPY FACE</div><div class="g" id="fl-g">GAME 1/3</div>' +
    '<button class="fl-ib" id="fl-snd" type="button" aria-label="Suara">🔊</button><button class="fl-ib" id="fl-x" type="button" aria-label="Tutup">✕</button></div>' +
    '<div class="fl-scr" id="fl-scr"><canvas id="fl-cv"></canvas><div class="fl-ov" id="fl-ov"></div></div>' +
    '<div class="fl-bar"><div class="fl-pill p0" id="fl-p0"><b></b><i>0</i></div>' +
    '<div class="fl-vs">VS<small id="fl-w"></small></div>' +
    '<div class="fl-pill p1" id="fl-p1"><i>0</i><b></b></div></div></div>' +
    '<div class="fl-hint por">Ketuk di mana saja untuk terbang · putar HP ke landscape biar layar lebih besar</div>' +
    '<div class="fl-hint lan">Ketuk layar / tekan Spasi untuk terbang</div>';
  document.body.appendChild(ui);
  const cv = $('fl-cv'), g = cv.getContext('2d'), ov = $('fl-ov');
  let DPR = 1;
  function fit() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    const r = $('fl-scr').getBoundingClientRect(), w = Math.max(2, Math.round(r.width * DPR)), h = Math.max(2, Math.round(r.height * DPR));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  }
  window.addEventListener('resize', () => { if (S.open) fit(); });
  window.addEventListener('orientationchange', () => setTimeout(() => { if (S.open) fit(); }, 250));
  try { document.fonts && document.fonts.load('12px "Press Start 2P"'); } catch (e) {}

  // ---------- sprite & latar (digambar sekali) ----------
  function sprite(w, h, fn, glow, color) {
    const c = document.createElement('canvas'); c.width = w * 2; c.height = h * 2; const x = c.getContext('2d');
    x.scale(2, 2); x.translate(w / 2, h / 2); x.lineJoin = 'round'; x.lineCap = 'round';
    if (glow) { x.shadowColor = color; x.shadowBlur = glow; }
    fn(x); return { c, w, h };
  }
  const heartPath = (x, s) => { x.beginPath(); x.moveTo(0, s * 0.9); x.bezierCurveTo(-s * 1.5, -s * 0.2, -s * 0.7, -s * 1.15, 0, -s * 0.4); x.bezierCurveTo(s * 0.7, -s * 1.15, s * 1.5, -s * 0.2, 0, s * 0.9); x.closePath(); };
  const starPath = (x, R, r) => { x.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, d = i % 2 ? r : R; x.lineTo(Math.cos(a) * d, Math.sin(a) * d); } x.closePath(); };
  const ICONS = [
    { s: sprite(34, 34, x => { heartPath(x, 8); x.fillStyle = '#ff9fcf'; x.fill(); }, 10, '#ff7ec0'), x: 205, y: 100, p: 0 },
    { s: sprite(34, 34, x => { heartPath(x, 7); x.strokeStyle = '#ff9fcf'; x.lineWidth = 1.8; x.stroke(); }, 8, '#ff7ec0'), x: 505, y: 238, p: 1.7 },
    { s: sprite(34, 34, x => { heartPath(x, 7); x.fillStyle = '#9ff0cf'; x.fill(); }, 10, '#7ef0c0'), x: 462, y: 124, p: 3 },
    { s: sprite(36, 36, x => { starPath(x, 11, 4.6); x.fillStyle = '#a8ffd8'; x.fill(); }, 12, '#7ef0c0'), x: 100, y: 196, p: 2.2 },
    { s: sprite(34, 34, x => { starPath(x, 9, 4); x.strokeStyle = '#ff9fcf'; x.lineWidth = 1.6; x.stroke(); }, 8, '#ff7ec0'), x: 92, y: 120, p: 4 },
    { s: sprite(46, 36, x => { x.strokeStyle = '#8fd4ff'; x.lineWidth = 2; x.fillStyle = 'rgba(143,212,255,.16)'; x.beginPath(); x.rect(-14, -10, 10, 22); x.rect(-4, 2, 20, 10); x.fill(); x.stroke(); }, 9, '#6ec0ff'), x: 400, y: 80, p: 5 },
    { s: sprite(44, 30, x => { x.strokeStyle = '#8fd4ff'; x.lineWidth = 2; x.fillStyle = 'rgba(143,212,255,.16)'; x.beginPath(); x.rect(-16, -6, 10, 10); x.rect(-16, 4, 30, 10); x.fill(); x.stroke(); }, 9, '#6ec0ff'), x: 150, y: 232, p: 0.8 },
    { s: sprite(34, 44, x => { x.strokeStyle = '#d4b8ff'; x.lineWidth = 2; x.fillStyle = 'rgba(212,184,255,.16)'; x.beginPath(); x.ellipse(0, 12, 11, 5, 0, 0, 7); x.fill(); x.stroke(); x.beginPath(); x.moveTo(0, 10); x.lineTo(0, -6); x.stroke(); x.beginPath(); x.arc(0, -10, 4.4, 0, 7); x.stroke(); }, 9, '#b48cff'), x: 520, y: 188, p: 2.6 }
  ];
  const STARS = (() => { const r = mulberry(7), a = []; for (let i = 0; i < 46; i++) a.push({ x: r() * W, y: r() * (HOR - 20), s: r() < 0.2 ? 2 : 1, p: r() * 6, plus: r() < 0.25 }); return a; })();

  function cabinet(x, ox, oy, sc, flip, color) {
    x.save(); x.translate(ox, oy); x.scale(flip ? -sc : sc, sc);
    const poly = (pts, close) => { x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); if (close) x.closePath(); x.stroke(); };
    [[7, 0.28], [2.2, 1]].forEach(([lw, al]) => {
      x.globalAlpha = al; x.strokeStyle = color; x.lineWidth = lw; x.lineJoin = 'round';
      poly([[12, 0], [70, 0], [82, 24], [4, 24]], 1);
      poly([[16, 29], [66, 29], [72, 104], [10, 104]], 1);
      poly([[4, 108], [80, 108], [92, 134], [-2, 134]], 1);
      poly([[8, 134], [86, 134], [86, 210], [8, 210]], 1);
      poly([[30, 156], [58, 156], [58, 166], [30, 166]], 1);
      x.beginPath(); x.arc(24, 120, 4, 0, 7); x.stroke(); x.beginPath(); x.arc(52, 120, 3.2, 0, 7); x.stroke(); x.beginPath(); x.arc(64, 120, 3.2, 0, 7); x.stroke();
    });
    x.restore();
  }
  let BG = null;
  function buildBG() {
    const c = document.createElement('canvas'); c.width = W * 2; c.height = H * 2; const x = c.getContext('2d'); x.scale(2, 2);
    let gr = x.createLinearGradient(0, 0, 0, HOR); gr.addColorStop(0, '#080926'); gr.addColorStop(0.55, '#161047'); gr.addColorStop(1, '#4b2f7d');
    x.fillStyle = gr; x.fillRect(0, 0, W, HOR + 1);
    gr = x.createLinearGradient(0, HOR, 0, H); gr.addColorStop(0, '#5a3d9a'); gr.addColorStop(1, '#3a5fa6');
    x.fillStyle = gr; x.fillRect(0, HOR, W, H - HOR);
    gr = x.createRadialGradient(W / 2, HOR, 4, W / 2, HOR, 280); gr.addColorStop(0, 'rgba(255,170,230,.55)'); gr.addColorStop(1, 'rgba(255,170,230,0)');
    x.fillStyle = gr; x.fillRect(0, HOR - 130, W, 190);
    x.shadowBlur = 12;
    x.shadowColor = '#b9a8ff'; cabinet(x, -34, 84, 1.02, false, '#c2b2ff');
    x.shadowColor = '#7ef0c0'; cabinet(x, 22, 112, 0.84, false, '#8ef5c8');
    x.shadowColor = '#7ef0c0'; cabinet(x, W - 22, 84, 1.02, true, '#8ef5c8');
    x.shadowColor = '#ffe39a'; cabinet(x, W + 34, 108, 0.9, true, '#ffe9a8');
    BG = c;
  }
  buildBG();

  // ---------- gambar ----------
  function rr(x, px, py, w, h, r) { x.beginPath(); if (x.roundRect) x.roundRect(px, py, w, h, r); else x.rect(px, py, w, h); }
  function drawPipes(x, fv) {
    const sc = SPEED * fv, i0 = Math.max(0, Math.floor((sc - FIRST - PW) / SPACING));
    for (let i = i0; i < i0 + 5; i++) {
      const px = FIRST + i * SPACING - sc; if (px > W + 10) break;
      const p = pipeAt(i), top = p.y - p.h / 2, bot = p.y + p.h / 2;
      x.fillStyle = 'rgba(143,240,192,.16)'; rr(x, px - 4, -14, PW + 8, top + 14 + 4, [0, 0, 12, 12]); x.fill(); rr(x, px - 4, bot - 4, PW + 8, H - bot + 18, [12, 12, 0, 0]); x.fill();
      const lg = x.createLinearGradient(px, 0, px + PW, 0); lg.addColorStop(0, '#c4f6dc'); lg.addColorStop(0.45, '#93e3b6'); lg.addColorStop(1, '#63c595');
      x.fillStyle = lg; x.strokeStyle = 'rgba(225,255,240,.75)'; x.lineWidth = 1.5;
      rr(x, px, -14, PW, top + 14, [0, 0, 9, 9]); x.fill(); x.stroke();
      rr(x, px, bot, PW, H - bot + 14, [9, 9, 0, 0]); x.fill(); x.stroke();
      x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(px + 7, -14, 4, top + 6); x.fillRect(px + 7, bot + 8, 4, H - bot);
    }
  }
  function drawBird(x, sx, y, vy, c, alive, ph, mine) {
    x.save(); x.translate(sx, y); x.rotate(Math.max(-0.45, Math.min(1.0, vy * 0.075)) * (alive ? 1 : 1.1));
    x.lineJoin = 'round'; x.lineCap = 'round';
    x.fillStyle = c.shade; x.beginPath(); x.moveTo(-12, 0); x.lineTo(-22, -5); x.lineTo(-20, 1); x.lineTo(-22, 7); x.closePath(); x.fill();      // ekor
    x.fillStyle = c.body; x.beginPath(); x.arc(0, 0, 15, 0, 7); x.fill();                                                                         // badan
    x.fillStyle = '#fff4f8'; x.beginPath(); x.ellipse(3, 6, 10, 7, 0, 0, 7); x.fill();                                                            // perut
    x.strokeStyle = c.shade; x.lineWidth = 2.4; x.beginPath(); x.moveTo(-2, -14); x.quadraticCurveTo(-6, -22, -1, -21); x.moveTo(3, -14.5); x.quadraticCurveTo(4, -23, 9, -20); x.stroke(); // jambul
    x.save(); x.translate(-5, 3); x.rotate(alive ? Math.sin(ph) * 0.7 - 0.2 : 0.6); x.fillStyle = c.wing; x.beginPath(); x.ellipse(-2, 2, 9, 5.6, -0.3, 0, 7); x.fill(); x.restore(); // sayap
    x.fillStyle = '#ffb347'; x.beginPath(); x.moveTo(13, -1); x.quadraticCurveTo(22, 1, 14, 6.5); x.quadraticCurveTo(12, 3, 13, -1); x.fill();         // paruh
    x.fillStyle = 'rgba(255,110,160,.5)'; x.beginPath(); x.ellipse(5, 5, 3.6, 2.4, 0, 0, 7); x.fill();                                            // pipi
    if (alive) {
      x.fillStyle = '#fff'; x.beginPath(); x.arc(7, -4.5, 4.6, 0, 7); x.fill();
      x.fillStyle = '#1b1530'; x.beginPath(); x.arc(8.2, -4, 2.6, 0, 7); x.fill();
      x.fillStyle = '#fff'; x.beginPath(); x.arc(9, -5, 1, 0, 7); x.fill();
    } else {
      x.strokeStyle = '#1b1530'; x.lineWidth = 1.8; x.beginPath(); x.moveTo(4.6, -7); x.lineTo(9.6, -2); x.moveTo(9.6, -7); x.lineTo(4.6, -2); x.stroke();
    }
    x.restore();
    if (mine) { x.fillStyle = c.ring; x.beginPath(); x.moveTo(sx - 5, y - 32); x.lineTo(sx + 5, y - 32); x.lineTo(sx, y - 25); x.closePath(); x.fill(); }
  }
  function spawn(type, x, y, col, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, s = type === 'feather' ? 1 + Math.random() * 3 : 0.4 + Math.random() * 1.2;
      particles.push({ t: type, x, y, vx: Math.cos(a) * s - (type === 'spark' ? 1.2 : 0), vy: Math.sin(a) * s - (type === 'feather' ? 1.5 : 0), l: 0, m: type === 'feather' ? 900 : 480, c: col, r: 2 + Math.random() * 2.5 });
    }
  }
  function drawParticles(x, dt) {
    particles = particles.filter(p => (p.l += dt) < p.m);
    particles.forEach(p => {
      const k = 1 - p.l / p.m; p.x += p.vx * dt / 16; p.y += p.vy * dt / 16; if (p.t === 'feather') p.vy += 0.08 * dt / 16;
      x.globalAlpha = Math.max(0, k);
      x.fillStyle = p.c;
      if (p.t === 'feather') { x.save(); x.translate(p.x, p.y); x.rotate(p.l / 120); x.beginPath(); x.ellipse(0, 0, p.r + 1.5, p.r * 0.6, 0, 0, 7); x.fill(); x.restore(); }
      else { x.fillRect(p.x - p.r / 2, p.y - 0.7, p.r, 1.4); x.fillRect(p.x - 0.7, p.y - p.r / 2, 1.4, p.r); }
    });
    x.globalAlpha = 1;
    pops = pops.filter(p => (p.l += dt) < 700);
    pops.forEach(p => { x.globalAlpha = 1 - p.l / 700; x.fillStyle = p.c; x.font = '10px "Press Start 2P",monospace'; x.textAlign = 'center'; x.fillText('+1', p.x, p.y - p.l * 0.04); });
    x.globalAlpha = 1;
  }
  function drawGrid(x, fv) {
    x.lineWidth = 1.2; const off = (fv * SPEED * 0.012) % 1;
    for (let k = 0; k < 9; k++) { const t = (k + off) / 9, y = HOR + (H - HOR) * t * t; x.strokeStyle = 'rgba(255,160,220,' + (0.25 + t * 0.45) + ')'; x.beginPath(); x.moveTo(0, y); x.lineTo(W, y); x.stroke(); }
    x.strokeStyle = 'rgba(140,230,255,.5)';
    for (let i = -10; i <= 10; i++) { x.beginPath(); x.moveTo(W / 2 + i * 8, HOR); x.lineTo(W / 2 + i * 78, H); x.stroke(); }
  }
  function viewFrame() { return S.phase === 'play' || S.phase === 'between' || S.phase === 'end' ? S.f : 0; }
  function draw(now, dt) {
    if ((S._fc = (S._fc || 0) + 1) % 40 === 1) fit();
    const x = g;
    x.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0); x.clearRect(0, 0, W, H);
    x.drawImage(BG, 0, 0, W, H);
    const t = now / 1000, fv = viewFrame();
    STARS.forEach(s => { x.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.2 + s.p)); x.fillStyle = '#e8ecff'; if (s.plus) { x.fillRect(s.x - 3, s.y, 7, 1); x.fillRect(s.x, s.y - 3, 1, 7); } else x.fillRect(s.x, s.y, s.s, s.s); });
    x.globalAlpha = 1;
    ICONS.forEach(o => { const bob = Math.sin(t * 1.4 + o.p) * 4; x.drawImage(o.s.c, o.x - o.s.w / 2, o.y - o.s.h / 2 + bob, o.s.w, o.s.h); });
    drawGrid(x, fv);
    drawPipes(x, fv);
    // burung
    const opR = 1 - S.role, inM = S.phase === 'play' || S.phase === 'between' || S.phase === 'end';
    if (S.opp && S.phase !== 'idle' && S.phase !== 'wait' && S.phase !== 'joining') {
      op.y += (op.ty - op.y) * Math.min(1, dt / 55);
      let bf = op.alive ? op.lf + (now - op.lat) / STEP : op.bf; bf = Math.max(S.f - 45, Math.min(S.f + 45, bf)); if (!op.alive) bf = op.bf;
      drawBird(x, BX + SPEED * ((inM ? bf : 0) - fv), op.y, op.alive ? 0 : 6, COL[opR], op.alive, now / 55, false);
    }
    const mx = BX + SPEED * ((me.alive ? S.f : me.bf) - fv);
    drawBird(x, inM ? mx : BX, me.y, me.vy, COL[S.role], me.alive, now / 55, S.phase !== 'idle' && S.f < 150);
    drawParticles(x, dt);
    if (S.phase === 'count') {
      const n = Math.ceil((S.countEnd - now) / 1000), s = n > 0 ? String(n) : 'GO!', fr = ((S.countEnd - now) % 1000 + 1000) % 1000 / 1000;
      x.save(); x.translate(W / 2, H / 2 - 20); x.scale(1 + fr * 0.25, 1 + fr * 0.25); x.textAlign = 'center'; x.font = '44px "Press Start 2P",monospace';
      x.shadowColor = '#ff7ec0'; x.shadowBlur = 18; x.fillStyle = '#fff'; x.fillText(s, 0, 0); x.restore();
      if (n !== S._lastN) { S._lastN = n; beep(n > 0 ? 440 : 880, 0.12, 'square', 0.03); }
    }
  }

  // ---------- jalannya ronde ----------
  function resetBirds() {
    const oy = H / 2 + (S.role ? 22 : -22);
    Object.assign(me, { y: oy, vy: 0, alive: true, score: 0, next: 0, bf: 0, wing: 0 });
    Object.assign(op, { y: H - oy, ty: H - oy, alive: true, score: 0, bf: 0, lf: 0, lat: performance.now(), at: performance.now() });
    particles = []; pops = [];
  }
  function startCount() {
    S.seed = (S.base + S.rid * 7919) >>> 0; S.rng = mulberry(S.seed); S.pipes = []; S.f = 0; S.res = null;
    resetBirds(); S.phase = 'count'; S.countEnd = performance.now() + 3200; S._lastN = 9; S.ov = null; renderOv();
  }
  function beginSeries(oppId, oppName, role, base) {
    S.opp = { id: oppId, name: String(oppName || 'Lawan').slice(0, 14) }; S.role = role; S.names[role] = myName(); S.names[1 - role] = S.opp.name;
    S.wins = [0, 0]; S.rid = 1; S.base = base >>> 0; S.invite = null; S.champ = -1; S.note = ''; S.open = true;
    ui.classList.add('on'); fit(); startCount();
  }
  function startPlay(now) { S.phase = 'play'; S.f = 0; me.vy = FLAP; me.alive = true; op.lat = now; op.at = now; accT = 0; netT = 0; beep(880, 0.2, 'square', 0.04, 1200); }
  const flap = () => {
    if (S.phase !== 'play' || !me.alive) return;
    me.vy = FLAP; spawn('spark', BX - 10, me.y + 6, COL[S.role].ring, 3); beep(520, 0.09, 'square', 0.025, 780);
  };
  function die() {
    if (!me.alive) return; me.alive = false; me.bf = S.f; me.vy = -3;
    spawn('feather', BX, me.y, COL[S.role].body, 14); beep(320, 0.4, 'sawtooth', 0.05, 60);
    send({ k: 'dead', to: S.opp.id, r: S.rid, s: me.score, f: S.f }); evalRound();
  }
  function onScore() {
    pops.push({ x: BX + 4, y: me.y - 24, l: 0, c: '#9ff0cf' }); spawn('spark', BX, me.y, '#9ff0cf', 4); beep(880, 0.09, 'triangle', 0.045, 1320);
    evalRound();
  }
  function step() {
    me.vy = Math.min(MAXV, me.vy + GRAV); me.y += me.vy;
    if (me.y < BR) { me.y = BR; if (me.vy < 0) me.vy = 0; }
    if (me.alive) {
      const wx = BX + SPEED * S.f;
      if (me.y > GROUND - BR) { me.y = GROUND - BR; return die(); }
      for (let i = Math.max(0, me.next - 1); i < me.next + 3; i++) {
        const px = FIRST + i * SPACING;
        if (wx + BR - 3 > px && wx - BR + 3 < px + PW) { const p = pipeAt(i); if (me.y - BR + 4 < p.y - p.h / 2 || me.y + BR - 4 > p.y + p.h / 2) return die(); }
      }
      if (wx > FIRST + me.next * SPACING + PW) { me.score++; me.next++; onScore(); }
    } else if (me.y > GROUND - BR) { me.y = GROUND - BR; me.vy = 0; }
    S.f++;
  }
  // aturan: ronde selesai kalau dua-duanya jatuh, atau pemain yang masih hidup sudah melewati skor pemain yang jatuh
  function evalRound() {
    if (S.phase !== 'play') return;
    const sc = S.role === 0 ? [me.score, op.score] : [op.score, me.score];
    if (!me.alive && !op.alive) return finish(sc[0] === sc[1] ? -1 : sc[0] > sc[1] ? 0 : 1, sc);
    if (me.alive && !op.alive && me.score > op.score) { send({ k: 'end', to: S.opp.id, r: S.rid, w: S.role, sc }); finish(S.role, sc); }
  }
  function finish(win, sc) {
    if (S.phase !== 'play') return;
    me.score = sc[S.role]; op.score = sc[1 - S.role];   // samakan tampilan dengan skor resmi ronde
    S.res = { w: win, sc }; if (win >= 0) S.wins[win]++;
    const done = S.wins[0] >= NEED || S.wins[1] >= NEED;
    if (done) { S.phase = 'end'; S.champ = win; } else { S.phase = 'between'; S.nextAt = performance.now() + 3000; }
    beep(win === S.role ? 740 : win < 0 ? 440 : 260, 0.3, 'triangle', 0.05, win === S.role ? 1100 : 200);
    S.ov = null; renderOv();
  }
  function forfeit(msg) {
    if (S.phase === 'idle' || S.phase === 'wait' || S.phase === 'joining' || S.phase === 'end') return;
    S.phase = 'end'; S.champ = S.role; S.note = msg; S.ov = null; renderOv(); toast(msg);
  }
  let accT = 0, netT = 0, last = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(100, now - last); last = now;
    if (!S.open) return;
    if (S.phase === 'count') { const oy = H / 2 + (S.role ? 22 : -22); me.y = oy + Math.sin(now / 260) * 6; op.y = op.ty = H - oy + Math.sin(now / 260 + 1) * 6; if (now >= S.countEnd) startPlay(now); }
    else if (S.phase === 'idle' || S.phase === 'wait' || S.phase === 'joining') me.y = H / 2 + Math.sin(now / 260) * 6;
    if (S.phase === 'play') {
      accT += dt; while (accT >= STEP && S.phase === 'play') { accT -= STEP; step(); }
      netT += dt; if (netT >= 50) { netT = 0; send({ k: 'st', to: S.opp.id, r: S.rid, f: S.f, y: Math.round(me.y * 10) / 10, s: me.score }); }
      if (now - op.at > 7000) forfeit('Koneksi lawan terputus, kamu menang');
    } else if (S.phase === 'between') {
      accT = 0; if (!me.alive) step_idle();
      if (now >= S.nextAt) { S.rid++; startCount(); }
    }
    if (S.phase === 'wait' && now > S.waitT) { S.phase = 'idle'; renderOv(); }
    if (S.phase === 'joining' && now > S.joinT) { S.phase = 'idle'; toast('Ajakan sudah kedaluwarsa'); renderOv(); }
    const pn = peerOpen().length; if (pn !== S._n) { S._n = pn; if (S.phase === 'idle') renderOv(); }
    draw(now, dt); hud();
  }
  function step_idle() { me.vy = Math.min(MAXV, me.vy + GRAV); me.y = Math.min(GROUND - BR, me.y + me.vy); if (me.y >= GROUND - BR) me.vy = 0; }

  // ---------- HUD & overlay ----------
  let hc = {};
  function setT(el, key, v) { if (hc[key] !== v) { hc[key] = v; el.textContent = v; } }
  function hud() {
    const p0 = $('fl-p0'), p1 = $('fl-p1'), inG = S.phase !== 'idle' && S.phase !== 'wait' && S.phase !== 'joining';
    const sc = S.role === 0 ? [me.score, op.score] : [op.score, me.score];
    setT(p0.firstChild, 'n0', inG ? S.names[0] : '...'); setT(p0.lastChild, 's0', String(inG ? sc[0] : 0));
    setT(p1.lastChild, 'n1', inG ? S.names[1] : '...'); setT(p1.firstChild, 's1', String(inG ? sc[1] : 0));
    p0.classList.toggle('me', S.role === 0); p1.classList.toggle('me', S.role === 1);
    setT($('fl-g'), 'g', 'GAME ' + Math.min(3, S.wins[0] + S.wins[1] + 1) + '/3');
    setT($('fl-w'), 'w', inG ? S.wins[0] + ' - ' + S.wins[1] : '');
  }
  const btn = (id, label, cls) => '<button type="button" class="fl-btn ' + (cls || '') + '" data-a="' + id + '">' + label + '</button>';
  function renderOv() {
    let h = '';
    const n = peerOpen().length, nm = i => esc(S.names[i]);
    if (S.ov === 'confirm') h = '<h3>KELUAR GAME?</h3><p>Lawan otomatis menang kalau kamu keluar sekarang.</p><div class="row">' + btn('stay', 'LANJUT', 'alt') + btn('quit', 'KELUAR', 'dim') + '</div>';
    else if (S.phase === 'between') {
      const r = S.res, my = S.role;
      h = '<h3>' + (r.w < 0 ? 'SERI!' : (r.w === my ? 'KAMU MENANG RONDE!' : nm(r.w) + ' MENANG RONDE!')) + '</h3><p>Skor ronde ' + r.sc[0] + ' : ' + r.sc[1] + (r.w < 0 ? '. Ronde diulang.' : '') + '</p>';
    } else if (S.phase === 'end') {
      if (S.invite) h = '<h3>MAIN LAGI?</h3><p>' + esc(S.invite.name) + ' mengajak adu Flappy Face lagi.</p><div class="row">' + btn('acc', 'TERIMA', 'alt') + btn('close', 'TUTUP', 'dim') + '</div>';
      else h = '<h3>' + (S.champ === S.role ? '🏆 KAMU JUARA!' : nm(S.champ) + ' JUARA!') + '</h3><p>' + (S.note ? esc(S.note) : 'Hasil akhir ' + S.wins[0] + ' - ' + S.wins[1]) + '</p><div class="row">' + btn('inv', 'MAIN LAGI') + btn('close', 'TUTUP', 'dim') + '</div>';
    } else if (S.phase === 'wait') h = '<h3>MENUNGGU…</h3><p>Ajakan terkirim. Menunggu temanmu menerima.</p><div class="row">' + btn('cancel', 'BATAL', 'dim') + '</div>';
    else if (S.phase === 'joining') h = '<h3>MENYAMBUNG…</h3><p>Bersiap masuk ke arena.</p>';
    else if (S.phase === 'idle') {
      if (S.invite) h = '<h3>AJAKAN MAIN!</h3><p>' + esc(S.invite.name) + ' mengajak adu Flappy Face. Siapa lolos paling banyak pipa, menang.</p><div class="row">' + btn('acc', 'TERIMA', 'alt') + btn('close', 'NANTI', 'dim') + '</div>';
      else if (!n) h = '<h3>BELUM ADA LAWAN</h3><p>Masuk room bareng dulu, lalu ajak temanmu main.</p><div class="row">' + btn('close', 'TUTUP', 'dim') + '</div>';
      else h = '<h3>FLAPPY FACE</h3><p>Terbang lewati pipa yang sama dengan temanmu. Siapa lolos lebih banyak, menang. Best of 3.</p><div class="row">' + btn('inv', 'AJAK MAIN') + btn('close', 'TUTUP', 'dim') + '</div>';
    }
    ov.innerHTML = h; ov.classList.toggle('on', !!h);
  }
  ov.addEventListener('click', e => {
    const b = e.target.closest('button[data-a]'); if (!b) return; e.stopPropagation();
    const a = b.dataset.a;
    if (a === 'inv') invite(); else if (a === 'acc') accept(); else if (a === 'cancel') { send({ k: 'cx' }); S.phase = 'idle'; renderOv(); }
    else if (a === 'close') { if (S.invite && S.phase === 'end') S.invite = null; closeGame(true); }
    else if (a === 'stay') { S.ov = null; renderOv(); } else if (a === 'quit') closeGame(true);
  });
  function invite() { send({ k: 'inv', n: myName() }); S.phase = 'wait'; S.waitT = performance.now() + 25000; S.invite = null; renderOv(); }
  function accept() {
    const iv = S.invite; if (!iv) return;
    send({ k: 'acc', to: iv.id, n: myName() }); S.phase = 'joining'; S.joinT = performance.now() + 5000; renderOv();
  }

  // ---------- buka / tutup ----------
  const inMatch = () => ['count', 'play', 'between'].includes(S.phase);
  function openGame(autoAccept) {
    S.open = true; ui.classList.add('on'); fit(); if (S.phase === 'end' && !S.invite && !inMatch()) { /* tetap tampilkan hasil */ }
    if (S.phase !== 'idle' && S.phase !== 'end' && S.phase !== 'wait' && S.phase !== 'joining' && !inMatch()) S.phase = 'idle';
    renderOv(); if (autoAccept && S.invite && (S.phase === 'idle' || S.phase === 'end')) accept();
  }
  function closeGame(force) {
    if (!S.open) return;
    if (!force && (inMatch() || S.ov === 'confirm')) { S.ov = 'confirm'; renderOv(); return; }
    if (inMatch() && S.opp) send({ k: 'bye', to: S.opp.id, r: S.rid });
    if (S.phase === 'wait') send({ k: 'cx' });
    S.open = false; S.phase = 'idle'; S.ov = null; S.opp = null; S.wins = [0, 0]; S.champ = -1; S.note = ''; S.f = 0;
    ui.classList.remove('on'); resetBirds(); refreshCard();
  }
  window.lnFlappyBack = () => { if (!S.open) return false; if (S.ov === 'confirm') { S.ov = null; renderOv(); } else closeGame(false); return true; };
  $('fl-x').addEventListener('click', e => { e.stopPropagation(); closeGame(false); });
  $('fl-snd').addEventListener('click', e => { e.stopPropagation(); SND = !SND; try { localStorage.setItem('ln_flappy_snd', SND ? '1' : '0'); } catch (x) {} $('fl-snd').textContent = SND ? '🔊' : '🔇'; });
  $('fl-snd').textContent = SND ? '🔊' : '🔇';

  // ---------- input ----------
  ui.addEventListener('pointerdown', e => { if (e.target.closest('button') || ov.classList.contains('on')) return; e.preventDefault(); flap(); });
  window.addEventListener('keydown', e => {
    if (!S.open) return; const k = e.key;
    if (k === ' ' || k === 'ArrowUp' || k === 'w' || k === 'W') { if (S.phase === 'play') { e.preventDefault(); if (!e.repeat) flap(); } }
    else if (k === 'Escape') { e.preventDefault(); window.lnFlappyBack(); }
  }, true);

  // ---------- jaringan ----------
  window.lnFlappyRecv = function (d) {
    if (!d || d.from === myId()) return;
    const now = performance.now(), mine = !d.to || d.to === myId();
    if (d.k === 'inv') {
      if (S.phase === 'idle' || S.phase === 'end') {
        S.invite = { id: d.from, name: String(d.n || 'Teman').slice(0, 14), at: now };
        toast('🐦 ' + S.invite.name + ' mengajak main Flappy Face! Buka card di room'); if (S.open) renderOv(); refreshCard();
      }
      return;
    }
    if (d.k === 'cx') { if (S.invite && S.invite.id === d.from) { S.invite = null; if (S.open) renderOv(); refreshCard(); } return; }
    if (d.k === 'acc') { if (mine && S.phase === 'wait') { const base = (Math.random() * 4294967295) >>> 0; send({ k: 'beg', to: d.from, seed: base, n: myName() }); beginSeries(d.from, d.n, 0, base); } return; }
    if (d.k === 'beg') { if (mine && S.phase === 'joining') beginSeries(d.from, d.n, 1, d.seed); return; }
    if (d.k === 'st' && !mine) { S.seen[d.from] = now; return; }
    if (!mine || !S.opp || d.from !== S.opp.id) return;
    if (d.k === 'bye') { forfeit('Lawan keluar dari game, kamu menang'); return; }
    if (d.r !== S.rid) return;
    if (d.k === 'st') { op.ty = +d.y || 0; op.lf = +d.f || 0; op.lat = now; op.at = now; op.score = d.s | 0; if (op.alive && S.phase === 'count') op.y = op.ty; }
    else if (d.k === 'dead') { op.alive = false; op.score = d.s | 0; op.bf = +d.f || S.f; op.at = now; spawn('feather', BX + SPEED * (op.bf - S.f), op.y, COL[1 - S.role].body, 12); evalRound(); }
    else if (d.k === 'end') { if (S.phase === 'play') finish(d.w, d.sc); }
  };
  window.addEventListener('pagehide', () => { if (inMatch() && S.opp) send({ k: 'bye', to: S.opp.id, r: S.rid }); });

  // ---------- kartu masuk di dalam room ----------
  function busy() { const t = performance.now(); return Object.keys(S.seen).some(id => t - S.seen[id] < 3000); }
  function refreshCard() {
    const c = $('fl-card'); if (!c) return;
    if (S.invite && performance.now() - S.invite.at > 30000 && S.phase === 'idle') S.invite = null;
    const tx = c.querySelector('small'), bt = c.querySelector('button'), inG = inMatch() || S.phase === 'wait' || S.phase === 'joining';
    if (inG) { tx.textContent = 'Game sedang berjalan.'; bt.textContent = 'Lanjut'; }
    else if (S.invite) { tx.textContent = S.invite.name + ' mengajak main Flappy Face!'; bt.textContent = 'Gabung'; }
    else if (busy()) { tx.textContent = 'Temanmu sedang bertanding. Tunggu ronde selesai.'; bt.textContent = 'Ajak'; }
    else { tx.textContent = 'Adu terbang berdua, siapa lolos paling banyak pipa. Suara tetap nyala.'; bt.textContent = 'Main'; }
    c.classList.toggle('pulse', !inG && !!S.invite);
  }
  function ensureCard() {
    if ($('fl-card')) { refreshCard(); return; }
    const ra = $('room-active-area'); if (!ra || !ra.firstElementChild) return;
    const c = document.createElement('div'); c.id = 'fl-card';
    c.innerHTML = '<span class="ic">🐦</span><span class="tx"><b>Flappy Face</b><small></small></span><button type="button">Main</button>';
    const ref = $('ld-card') || ra.firstElementChild; ref.insertAdjacentElement('afterend', c);
    c.querySelector('button').addEventListener('click', () => openGame(!!S.invite));
    refreshCard();
  }
  setInterval(ensureCard, 1500); ensureCard();
  requestAnimationFrame(loop);
})();
