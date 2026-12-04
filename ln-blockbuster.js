/* LNMusic — Block Buster: game puzzle blok solo (terinspirasi Block Blast) di dalam room Bareng.
   Papan 8x8, 3 blok per giliran, seret blok ke papan (tanpa rotasi). Penuhi baris/kolom untuk meledakkannya.
   Skor, combo beruntun, perfect clear, dan game over saat tidak ada blok yang muat.
   Progres & rekor tersimpan otomatis di perangkat. Semua grafis digambar sendiri (canvas), tanpa aset luar. */
(function () {
  'use strict';
  if (window.__lnBlockBuster) return; window.__lnBlockBuster = 1;

  const $ = id => document.getElementById(id);
  const N = 8;
  const LS = { best: 'ln_bb_best', state: 'ln_bb_state', snd: 'ln_bb_snd', vib: 'ln_bb_vib', hint: 'ln_bb_hint' };
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let SND = lsGet(LS.snd, '1') !== '0', VIB = lsGet(LS.vib, '1') !== '0';
  let best = parseInt(lsGet(LS.best, '0'), 10) || 0;

  // ---------- warna blok (face, bevel terang, bevel gelap kanan, bevel gelap bawah) ----------
  const PAL = [
    { f: '#2bb8e6', l: '#8be3fb', d: '#0f86b3', k: '#0b6c91' },   // cyan
    { f: '#8a5ae0', l: '#b48cf5', d: '#5d36ad', k: '#482788' },   // ungu
    { f: '#f3b83a', l: '#ffd778', d: '#c98a12', k: '#a36d08' },   // emas
    { f: '#3ccf6e', l: '#86f0a6', d: '#1f9a4a', k: '#17773a' },   // hijau
    { f: '#ef4d5e', l: '#ff8f9a', d: '#b52a3a', k: '#8f1f2d' },   // merah
    { f: '#f58a3a', l: '#ffba7c', d: '#c2601a', k: '#9a4a10' },   // oranye
    { f: '#ee6fb8', l: '#ffa3d7', d: '#b8438a', k: '#93346e' },   // pink
    { f: '#4a79f2', l: '#8aabff', d: '#2c4fc0', k: '#223f9c' }    // biru
  ];

  // ---------- bentuk blok (semua rotasi dibuat otomatis, tanpa duplikat) ----------
  const rotM = m => { const h = m.length, w = m[0].length, o = []; for (let c = 0; c < w; c++) { let s = ''; for (let r = h - 1; r >= 0; r--) s += m[r][c]; o.push(s); } return o; };
  const mirM = m => m.map(r => r.split('').reverse().join(''));
  const SHAPES = [], seenK = {};
  function addShape(m, wt, rots, mirror) {
    const list = [m]; if (mirror) list.push(mirM(m));
    list.forEach(b => {
      let x = b;
      for (let i = 0; i < (rots ? 4 : 1); i++) {
        const k = x.join('/');
        if (!seenK[k]) {
          seenK[k] = 1;
          const cells = []; x.forEach((row, r) => { for (let c = 0; c < row.length; c++) if (row[c] === '1') cells.push([r, c]); });
          SHAPES.push({ rows: x.length, cols: x[0].length, cells, n: cells.length, wt });
        }
        x = rotM(x);
      }
    });
  }
  addShape(['1'], 0.5, false, false);
  addShape(['11'], 2.2, true, false);
  addShape(['111'], 2.2, true, false);
  addShape(['1111'], 1.5, true, false);
  addShape(['11111'], 1.1, true, false);
  addShape(['11', '11'], 3, false, false);
  addShape(['111', '111', '111'], 1.1, false, false);
  addShape(['111', '111'], 1.6, true, false);
  addShape(['10', '11'], 2.4, true, false);
  addShape(['100', '100', '111'], 1.5, true, false);
  addShape(['111', '010'], 1.7, true, false);
  addShape(['011', '110'], 1.7, true, true);
  addShape(['100', '111'], 1.5, true, true);

  // ---------- logika papan ----------
  const newGrid = () => Array.from({ length: N }, () => new Array(N).fill(0));
  function fits(g, p, gx, gy) {
    for (let i = 0; i < p.cells.length; i++) {
      const y = gy + p.cells[i][0], x = gx + p.cells[i][1];
      if (y < 0 || x < 0 || y >= N || x >= N || g[y][x]) return false;
    }
    return true;
  }
  function canFitAny(g, ps) {
    for (const p of ps) { if (!p) continue; for (let y = 0; y <= N - p.rows; y++) for (let x = 0; x <= N - p.cols; x++) if (fits(g, p, x, y)) return true; }
    return false;
  }
  function simPlace(g, p, gx, gy) {
    const h = g.map(r => r.slice());
    p.cells.forEach(([r, c]) => { h[gy + r][gx + c] = 1; });
    const rows = [], cols = [];
    for (let r = 0; r < N; r++) if (h[r].every(Boolean)) rows.push(r);
    for (let c = 0; c < N; c++) { let ok = true; for (let r = 0; r < N; r++) if (!h[r][c]) { ok = false; break; } if (ok) cols.push(c); }
    rows.forEach(r => h[r].fill(0)); cols.forEach(c => h.forEach(row => { row[c] = 0; }));
    return h;
  }
  let budget = 0;
  function solvable(g, ps) {
    if (!ps.length) return true;
    if (--budget < 0) return true;                  // terlalu mahal dicek: anggap aman
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i], rest = ps.filter((_, j) => j !== i);
      for (let y = 0; y <= N - p.rows; y++) for (let x = 0; x <= N - p.cols; x++) {
        if (fits(g, p, x, y) && solvable(simPlace(g, p, x, y), rest)) return true;
      }
    }
    return false;
  }
  const filled = g => { let n = 0; g.forEach(r => r.forEach(v => { if (v) n++; })); return n; };

  function pickShape(fill) {
    let tot = 0;
    const ws = SHAPES.map(s => {
      let w = s.wt;
      if (fill > 0.5) { if (s.n <= 3) w *= 1 + (fill - 0.5) * 5; else if (s.n >= 6) w *= Math.max(0.25, 1 - (fill - 0.5) * 2); }
      tot += w; return w;
    });
    let x = Math.random() * tot;
    for (let i = 0; i < ws.length; i++) { x -= ws[i]; if (x <= 0) return SHAPES[i]; }
    return SHAPES[0];
  }
  function genTray(g) {
    const fill = filled(g) / (N * N);
    let fallback = null, last = null;
    for (let t = 0; t < 60; t++) {
      const cols = PAL.map((_, i) => i).sort(() => Math.random() - 0.5);
      const ps = [0, 1, 2].map(i => { const s = pickShape(fill); return { rows: s.rows, cols: s.cols, cells: s.cells, n: s.n, color: cols[i], born: 0 }; });
      last = ps; budget = 40000;
      if (solvable(g, ps)) return ps;
      if (!fallback && canFitAny(g, ps)) fallback = ps;
    }
    return fallback || last;
  }

  // ---------- state ----------
  const S = {
    open: false, ov: null, grid: newGrid(), tray: [null, null, null], score: 0, disp: 0, combo: 0, miss: 0, moves: 0,
    over: false, overAt: 0, startBest: 0, drag: null, shake: null, trayAt: 0
  };
  const fx = { cells: [], lines: [], parts: [], floats: [] };

  // ---------- suara & getar ----------
  let AC = null;
  function beep(f, d, type, v, to, delay) {
    if (!SND) return;
    try {
      AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume();
      const o = AC.createOscillator(), gn = AC.createGain(), t = AC.currentTime + (delay || 0);
      o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
      gn.gain.setValueAtTime(v || 0.05, t); gn.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(gn); gn.connect(AC.destination); o.start(t); o.stop(t + d + 0.02);
    } catch (e) {}
  }
  const buzz = ms => { if (VIB && navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) {} } };
  const sfxPick = () => beep(420, 0.05, 'triangle', 0.04, 560);
  const sfxPlace = () => beep(240, 0.09, 'triangle', 0.08, 150);
  const sfxBad = () => beep(150, 0.1, 'sawtooth', 0.03, 110);
  function sfxClear(n, combo) {
    const semis = [0, 4, 7, 12, 16, 19, 24, 28, 31], k = Math.min(semis.length, 2 + n + Math.min(combo, 3));
    for (let i = 0; i < k; i++) beep(523 * Math.pow(2, semis[i] / 12), 0.16, 'sine', 0.06, 0, i * 0.055);
  }
  const sfxOver = () => { beep(392, 0.22, 'sawtooth', 0.04, 0, 0); beep(330, 0.22, 'sawtooth', 0.04, 0, 0.18); beep(262, 0.4, 'sawtooth', 0.045, 196, 0.36); };

  // ---------- UI ----------
  const css = document.createElement('style');
  css.textContent = `
  #bb{position:fixed;inset:0;z-index:2147482000;display:none;flex-direction:column;background:radial-gradient(120% 80% at 50% 0%,#4a5da3 0%,#384c8f 48%,#2d3e7a 100%);color:#fff;font-family:"Plus Jakarta Sans",system-ui,sans-serif;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;overscroll-behavior:contain}
  #bb.on{display:flex}
  .bb-top{flex:none;display:flex;align-items:center;justify-content:space-between;padding:max(12px,env(safe-area-inset-top)) 16px 0 18px}
  .bb-best{display:flex;align-items:center;gap:8px;font-weight:900;font-size:1.55rem;letter-spacing:-.01em;color:#f6b845;text-shadow:0 2px 0 rgba(20,25,70,.35)}
  .bb-best svg{width:36px;height:36px;filter:drop-shadow(0 2px 0 rgba(20,25,70,.35))}
  .bb-gear{width:48px;height:48px;border:0;background:transparent;color:#cde0ff;padding:0;display:grid;place-items:center;cursor:pointer;touch-action:manipulation}
  .bb-gear svg{width:34px;height:34px;stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
  .bb-gear:active{transform:scale(.9)}
  .bb-sc{flex:none;position:relative;display:grid;place-items:center;height:clamp(64px,12vh,108px);margin-top:4px;pointer-events:none}
  .bb-dia{position:absolute;left:50%;top:50%;width:clamp(50px,9vh,80px);aspect-ratio:1;transform:translate(-50%,-50%) rotate(45deg);border-radius:16%;background:linear-gradient(135deg,#79adff,#2f60e2);box-shadow:0 8px 26px -6px rgba(30,70,220,.7),inset 0 0 0 2px rgba(255,255,255,.18)}
  .bb-num{position:relative;font-weight:900;font-size:clamp(2.8rem,9.5vh,5rem);line-height:1;letter-spacing:-.02em;text-shadow:0 4px 0 rgba(20,30,100,.4);will-change:transform}
  .bb-stage{position:relative;flex:1;min-height:0}
  .bb-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none}
  .bb-pr{position:absolute;left:50%;transform:translateX(-50%);pointer-events:none;text-align:center;white-space:nowrap;font-weight:900;font-size:clamp(1.7rem,8vw,2.8rem);line-height:1.1;color:#ffe27a;text-shadow:0 3px 0 #b3560f,0 0 20px rgba(255,200,60,.75);opacity:0;z-index:3}
  .bb-pr small{display:block;margin-top:2px;font-size:.5em;color:#a5ecff;text-shadow:0 2px 0 #0b5b86,0 0 14px rgba(80,200,255,.7);letter-spacing:.04em}
  .bb-pr.go{animation:bbpr 1.15s ease-out forwards}
  @keyframes bbpr{0%{opacity:0;transform:translateX(-50%) scale(.3)}18%{opacity:1;transform:translateX(-50%) scale(1.18)}30%{transform:translateX(-50%) scale(1)}72%{opacity:1;transform:translateX(-50%) scale(1)}100%{opacity:0;transform:translateX(-50%) translateY(-22px) scale(1.06)}}
  .bb-hint{flex:none;text-align:center;padding:2px 18px max(10px,env(safe-area-inset-bottom));font-size:.78rem;font-weight:600;line-height:1.4;color:#b9c8f7;opacity:.9}
  .bb-hint.off{display:none}
  .bb-ov{position:absolute;inset:0;z-index:5;display:none;align-items:center;justify-content:center;padding:20px;background:rgba(14,20,58,.72);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px)}
  .bb-ov.on{display:flex}
  .bb-pn{width:min(340px,100%);padding:22px 20px 20px;border-radius:26px;text-align:center;background:linear-gradient(160deg,#3f529c,#2b3b7b);border:1.5px solid #5a6dc0;box-shadow:0 24px 60px -16px rgba(0,0,20,.7)}
  .bb-pn h3{margin:0 0 10px;font-size:1.35rem;font-weight:900;letter-spacing:-.01em}
  .bb-em{font-size:46px;line-height:1;margin-bottom:6px}
  .bb-big{font-size:3.4rem;font-weight:900;line-height:1.05;letter-spacing:-.02em;color:#fff;text-shadow:0 4px 0 rgba(20,30,100,.4)}
  .bb-sub{margin:4px 0 8px;font-size:.92rem;font-weight:700;color:#ffd36b}
  .bb-row{display:flex;align-items:center;justify-content:space-between;padding:10px 4px;font-weight:800;font-size:1rem;border-bottom:1px solid rgba(255,255,255,.1)}
  .bb-sw{position:relative;flex:none;width:54px;height:30px;border-radius:99px;border:0;padding:0;background:#25306a;cursor:pointer;transition:background .15s}
  .bb-sw::after{content:"";position:absolute;top:3px;left:3px;width:24px;height:24px;border-radius:50%;background:#fff;transition:transform .15s}
  .bb-sw.on{background:#34d17a}.bb-sw.on::after{transform:translateX(24px)}
  .bb-b{display:block;width:100%;height:50px;margin-top:12px;padding:0;border-radius:16px;border:0;font:900 1rem "Plus Jakarta Sans",system-ui,sans-serif;color:#2a1c00;background:linear-gradient(180deg,#ffd75f,#f2a91d);box-shadow:0 4px 0 #b9760a;cursor:pointer;touch-action:manipulation}
  .bb-b:active{transform:translateY(3px);box-shadow:0 1px 0 #b9760a}
  .bb-b.alt{color:#fff;background:linear-gradient(180deg,#5f93ff,#3566e0);box-shadow:0 4px 0 #223f9c}.bb-b.alt:active{box-shadow:0 1px 0 #223f9c}
  .bb-b.dim{color:#dbe4ff;background:linear-gradient(180deg,#4c5fa8,#3a4b90);box-shadow:0 4px 0 #26356e}.bb-b.dim:active{box-shadow:0 1px 0 #26356e}
  @media (orientation:landscape) and (max-height:520px){.bb-sc{height:56px;margin-top:0}.bb-dia{display:none}.bb-num{font-size:2.6rem}.bb-hint{display:none}.bb-best{font-size:1.2rem}.bb-best svg{width:26px;height:26px}.bb-top{position:absolute;left:0;right:0;z-index:2}}
  #bb-card{display:flex;align-items:center;gap:14px;padding:14px 16px;border-radius:20px;background:linear-gradient(110deg,rgba(80,150,255,.22),rgba(255,190,60,.1));border:1px solid rgba(90,160,255,.4)}
  #bb-card .ic{flex:none;width:46px;height:46px;border-radius:14px;display:grid;place-items:center;font-size:24px;background:linear-gradient(120deg,#3b82f6,#f5b83a)}
  #bb-card .tx{flex:1;min-width:0}#bb-card .tx b{display:block;font-size:.95rem;color:#fff}#bb-card .tx small{display:block;margin-top:2px;font-size:.74rem;color:#a1a1ab;line-height:1.4}
  #bb-card button{flex:none;height:38px;padding:0 18px;border-radius:999px;border:0;font-weight:800;font-size:.8rem;color:#10204a;background:linear-gradient(100deg,#7cb8ff,#ffd36b);cursor:pointer}`;
  document.head.appendChild(css);

  const ui = document.createElement('div');
  ui.id = 'bb';
  ui.innerHTML =
    '<div class="bb-top"><div class="bb-best"><svg viewBox="0 0 48 40"><path d="M5 12l9 9 10-15 10 15 9-9-3 24H8z" fill="#f6b845"/><path d="M5 12l9 9 10-15 10 15 9-9-3 24H8z" fill="none" stroke="#ffd980" stroke-width="2" stroke-linejoin="round"/><rect x="8" y="33" width="32" height="4" rx="1.5" fill="#d98e1a"/></svg><span id="bb-best">0</span></div>' +
    '<button class="bb-gear" id="bb-gear" type="button" aria-label="Pengaturan"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg></button></div>' +
    '<div class="bb-sc"><div class="bb-dia"></div><div class="bb-num" id="bb-num">0</div></div>' +
    '<div class="bb-stage" id="bb-stage"><canvas id="bb-cv"></canvas><div class="bb-pr" id="bb-pr"></div></div>' +
    '<div class="bb-hint" id="bb-hint">Seret blok ke papan. Penuhi satu baris atau kolom untuk meledakkannya!</div>' +
    '<div class="bb-ov" id="bb-ov"></div>';
  document.body.appendChild(ui);
  const cv = $('bb-cv'), g = cv.getContext('2d'), numEl = $('bb-num'), bestEl = $('bb-best'), ov = $('bb-ov');
  ui.addEventListener('contextmenu', e => e.preventDefault());

  // ---------- layout ----------
  let W = 0, H = 0, DPR = 1, L = { cell: 20, pad: 6, bs: 160, ox: 0, oy: 0, bx: 0, by: 0, ty: 0, th: 0, sw: 0, tc: 10 };
  function layout() {
    const pad = Math.max(4, Math.min(W, H) * 0.012), m = 10;
    let c = Math.min((W - 2 * m - 2 * pad) / N, (H - 2 * pad - 8) / (N + 0.5 + 3.3));
    c = Math.floor(Math.max(14, Math.min(c, 62)));
    const bs = c * N + 2 * pad, total = bs + c * 0.5 + c * 3.3, top = Math.max(2, (H - total) * 0.3);
    const ox = (W - bs) / 2, oy = top;
    L = { cell: c, pad, bs, ox, oy, bx: ox + pad, by: oy + pad, ty: oy + bs + c * 0.5, th: c * 3.3, sw: bs / 3, tc: c * 0.5 };
  }
  function fit() {
    const r = $('bb-stage').getBoundingClientRect();
    DPR = Math.min(2.5, window.devicePixelRatio || 1);
    W = Math.max(100, r.width); H = Math.max(100, r.height);
    const w = Math.round(W * DPR), h = Math.round(H * DPR);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    layout();
  }
  window.addEventListener('resize', () => { if (S.open) fit(); });
  window.addEventListener('orientationchange', () => setTimeout(() => { if (S.open) fit(); }, 250));
  try { if (window.ResizeObserver) new ResizeObserver(() => { if (S.open) fit(); }).observe($('bb-stage')); } catch (e) {}

  // ---------- gambar ----------
  function poly(pts, col) { g.fillStyle = col; g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.closePath(); g.fill(); }
  function block(x, y, s, ci, a) {
    const P = PAL[ci]; if (!P || s < 1) return;
    const gp = s * 0.035; x += gp; y += gp; s -= 2 * gp;
    const t = s * 0.15; if (a != null) g.globalAlpha = a;
    poly([x, y, x + s, y, x + s - t, y + t, x + t, y + t], P.l);
    poly([x, y, x + t, y + t, x + t, y + s - t, x, y + s], P.l);
    poly([x + s, y, x + s, y + s, x + s - t, y + s - t, x + s - t, y + t], P.d);
    poly([x, y + s, x + s, y + s, x + s - t, y + s - t, x + t, y + s - t], P.k);
    g.fillStyle = P.f; g.fillRect(x + t, y + t, s - 2 * t, s - 2 * t);
    g.fillStyle = 'rgba(255,255,255,.13)'; g.fillRect(x + t, y + t, s - 2 * t, (s - 2 * t) * 0.45);
    if (a != null) g.globalAlpha = 1;
  }
  function rr(x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  const cellX = c => L.bx + c * L.cell, cellY = r => L.by + r * L.cell;
  const ease = t => 1 - Math.pow(1 - t, 3);
  const backOut = t => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };

  function drawPiece(p, cx, cy, size, alpha) {
    const x0 = cx - p.cols * size / 2, y0 = cy - p.rows * size / 2;
    p.cells.forEach(([r, c]) => block(x0 + c * size, y0 + r * size, size, p.color, alpha));
  }
  const slotCenter = i => [L.ox + i * L.sw + L.sw / 2, L.ty + L.th / 2];

  function draw(now) {
    g.setTransform(DPR, 0, 0, DPR, 0, 0); g.clearRect(0, 0, W, H);
    const cell = L.cell;
    g.save();
    if (S.shake) {
      const p = (now - S.shake.t0) / 380;
      if (p >= 1) S.shake = null; else { const a = S.shake.amp * (1 - p); g.translate((Math.random() - 0.5) * a, (Math.random() - 0.5) * a); }
    }
    // papan
    rr(L.ox, L.oy, L.bs, L.bs, 14); g.fillStyle = '#161b44'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#2b3573'; g.stroke();
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const x = cellX(c), y = cellY(r), v = S.grid[r][c];
      if (v) block(x, y, cell, v - 1);
      else { rr(x + 1.5, y + 1.5, cell - 3, cell - 3, 4); g.fillStyle = '#212959'; g.fill(); }
    }
    // pratinjau
    const d = S.drag, dp = d ? S.tray[d.i] : null;
    if (d && !d.ret && d.ok && dp) {
      const pc = PAL[dp.color];
      if (d.lines) {
        const hl = (r, c) => {
          const x = cellX(c), y = cellY(r);
          if (S.grid[r][c]) { g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(x + 1, y + 1, cell - 2, cell - 2); }
          else { rr(x + 1.5, y + 1.5, cell - 3, cell - 3, 4); g.fillStyle = pc.f; g.globalAlpha = 0.45; g.fill(); g.globalAlpha = 1; }
        };
        d.lines.rows.forEach(r => { for (let c = 0; c < N; c++) hl(r, c); });
        d.lines.cols.forEach(c => { for (let r = 0; r < N; r++) hl(r, c); });
      }
      dp.cells.forEach(([r, c]) => block(cellX(d.gx + c), cellY(d.gy + r), cell, dp.color, 0.5));
    }
    // efek: sel meledak
    fx.cells = fx.cells.filter(e => {
      const p = (now - e.t0 - e.delay) / 460, x = cellX(e.c), y = cellY(e.r);
      if (p >= 1) return false;
      if (p < 0) { block(x, y, cell, e.ci); return true; }
      const sc = p < 0.2 ? 1 + 0.22 * (p / 0.2) : 1.22 * (1 - (p - 0.2) / 0.8), s = cell * Math.max(sc, 0), o = (cell - s) / 2;
      block(x + o, y + o, s, e.ci);
      g.fillStyle = 'rgba(255,255,255,' + (0.85 * (1 - p)).toFixed(3) + ')'; g.fillRect(x + o + 1, y + o + 1, s - 2, s - 2);
      return true;
    });
    // efek: garis pelangi
    fx.lines = fx.lines.filter(e => {
      const p = (now - e.t0) / 720; if (p >= 1) return false;
      const a = p < 0.2 ? p / 0.2 : 1 - (p - 0.2) / 0.8, grow = 1 + p * 0.35;
      const len = cell * N, th = cell * grow, off = (th - cell) / 2;
      const x = e.h ? L.bx : L.bx + e.i * cell - off, y = e.h ? L.by + e.i * cell - off : L.by, w = e.h ? len : th, h = e.h ? th : len;
      const gr = e.h ? g.createLinearGradient(x, 0, x + w, 0) : g.createLinearGradient(0, y, 0, y + h);
      for (let k = 0; k <= 6; k++) gr.addColorStop(k / 6, 'hsla(' + ((now / 3 + k * 50) % 360 | 0) + ',100%,62%,' + (a * 0.85).toFixed(3) + ')');
      g.save(); g.globalCompositeOperation = 'lighter'; g.shadowColor = 'rgba(255,255,255,.85)'; g.shadowBlur = cell * 0.6; g.fillStyle = gr; g.fillRect(x, y, w, h); g.restore();
      return true;
    });
    // game over: papan meredup
    if (S.over) { const p = Math.min(1, (now - S.overAt) / 600); rr(L.ox, L.oy, L.bs, L.bs, 14); g.fillStyle = 'rgba(18,22,60,' + (0.55 * p).toFixed(3) + ')'; g.fill(); }
    // partikel
    const dt = Math.min(40, now - (draw.t || now)); draw.t = now;
    fx.parts = fx.parts.filter(q => {
      const age = now - q.t0; if (age >= q.life) return false;
      q.vy += 0.0011 * dt; q.x += q.vx * dt; q.y += q.vy * dt;
      g.globalAlpha = 1 - age / q.life; g.fillStyle = q.col; g.fillRect(q.x - q.s / 2, q.y - q.s / 2, q.s, q.s); g.globalAlpha = 1;
      return true;
    });
    // teks melayang
    fx.floats = fx.floats.filter(f => {
      const p = (now - f.t0) / 950; if (p >= 1) return false;
      g.save(); g.globalAlpha = p < 0.65 ? 1 : 1 - (p - 0.65) / 0.35;
      g.font = '900 ' + Math.round(cell * f.sz) + 'px "Plus Jakarta Sans",system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = Math.max(3, cell * 0.14); g.strokeStyle = 'rgba(20,25,80,.85)'; g.lineJoin = 'round';
      const yy = f.y - ease(p) * cell * 1.3; g.strokeText(f.text, f.x, yy); g.fillStyle = f.col; g.fillText(f.text, f.x, yy);
      g.restore(); return true;
    });
    g.restore();
    // tray
    for (let i = 0; i < 3; i++) {
      const p = S.tray[i]; if (!p || (d && d.i === i)) continue;
      const [cx, cy] = slotCenter(i), t = (now - p.born) / 320;
      if (t < 0) continue;
      const sc = t >= 1 ? 1 : Math.max(0.01, backOut(t));
      drawPiece(p, cx, cy, L.tc * sc, null);
    }
    // blok yang sedang diseret
    if (d && dp) {
      g.save(); g.shadowColor = 'rgba(8,12,50,.45)'; g.shadowBlur = cell * 0.5; g.shadowOffsetY = cell * 0.25;
      drawPiece(dp, d.x, d.y, cell * d.s, null); g.restore();
    }
  }

  // ---------- update ----------
  let lastShown = -1;
  function previewLines(p, gx, gy) {
    const occ = {}; p.cells.forEach(([r, c]) => { occ[(gy + r) * N + gx + c] = 1; });
    const has = (r, c) => S.grid[r][c] || occ[r * N + c];
    const rows = [], cols = [];
    for (let r = 0; r < N; r++) { let ok = true; for (let c = 0; c < N; c++) if (!has(r, c)) { ok = false; break; } if (ok) rows.push(r); }
    for (let c = 0; c < N; c++) { let ok = true; for (let r = 0; r < N; r++) if (!has(r, c)) { ok = false; break; } if (ok) cols.push(c); }
    return rows.length || cols.length ? { rows, cols } : null;
  }
  function snap(d, p) {
    const cell = L.cell, fx0 = (d.tx - p.cols * cell / 2 - L.bx) / cell, fy0 = (d.ty - p.rows * cell / 2 - L.by) / cell;
    let bestC = null, bd = 9;
    [Math.floor(fx0), Math.ceil(fx0)].forEach(gx => [Math.floor(fy0), Math.ceil(fy0)].forEach(gy => {
      const dd = Math.hypot(gx - fx0, gy - fy0);
      if (dd < bd && dd <= 0.8 && fits(S.grid, p, gx, gy)) { bd = dd; bestC = [gx, gy]; }
    }));
    d.ok = !!bestC; d.gx = bestC ? bestC[0] : 0; d.gy = bestC ? bestC[1] : 0;
    d.lines = bestC ? previewLines(p, d.gx, d.gy) : null;
  }
  function update(now, dt) {
    const d = S.drag;
    if (d) {
      const p = S.tray[d.i];
      if (!p) { S.drag = null; }
      else {
        if (!d.ret) {
          const lift = d.touch ? L.cell * (1.1 + p.rows / 2) : 0;
          d.tx = d.px; d.ty = d.py - lift; d.ts = 1; snap(d, p);
        } else { const sc = slotCenter(d.i); d.tx = sc[0]; d.ty = sc[1]; d.ts = L.tc / L.cell; }
        const k = Math.min(1, dt / 16 * 0.38);
        d.x += (d.tx - d.x) * k; d.y += (d.ty - d.y) * k; d.s += (d.ts - d.s) * k;
        if (d.ret && Math.hypot(d.tx - d.x, d.ty - d.y) < 2 && Math.abs(d.ts - d.s) < 0.02) S.drag = null;
      }
    }
    if (S.disp !== S.score) {
      S.disp += (S.score - S.disp) * Math.min(1, dt / 110);
      if (Math.abs(S.score - S.disp) < 1) S.disp = S.score;
    }
    const v = Math.round(S.disp); if (v !== lastShown) { lastShown = v; numEl.textContent = String(v); }
    const bv = String(Math.max(best, S.score)); if (bestEl.textContent !== bv) bestEl.textContent = bv;
  }
  let raf = 0, lastT = 0;
  function frame(now) { raf = requestAnimationFrame(frame); const dt = Math.min(50, now - (lastT || now) || 16); lastT = now; update(now, dt); draw(now); }
  function startLoop() { if (!raf) { lastT = performance.now(); draw.t = 0; raf = requestAnimationFrame(frame); } }
  function stopLoop() { if (raf) cancelAnimationFrame(raf); raf = 0; }

  // ---------- aturan main ----------
  function praise(txt, sub) {
    const el = $('bb-pr'); el.innerHTML = esc(txt) + (sub ? '<small>' + esc(sub) + '</small>' : '');
    el.style.top = (L.oy + L.bs * 0.3) + 'px'; el.classList.remove('go'); void el.offsetWidth; el.classList.add('go');
  }
  function bumpScore() { try { numEl.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.16)' }, { transform: 'scale(1)' }], { duration: 240, easing: 'ease-out' }); } catch (e) {} }
  function setBest() { if (S.score > best) { best = S.score; lsSet(LS.best, String(best)); } }
  function fillTray(now) { S.tray = genTray(S.grid); S.tray.forEach((p, i) => { p.born = now + i * 90; }); }

  function place(i, gx, gy) {
    const p = S.tray[i], now = performance.now(), cell = L.cell;
    p.cells.forEach(([r, c]) => { S.grid[gy + r][gx + c] = p.color + 1; });
    let pts = p.n;
    const rows = [], cols = [], mark = newGrid();
    for (let r = 0; r < N; r++) if (S.grid[r].every(Boolean)) rows.push(r);
    for (let c = 0; c < N; c++) { let ok = true; for (let r = 0; r < N; r++) if (!S.grid[r][c]) { ok = false; break; } if (ok) cols.push(c); }
    rows.forEach(r => { for (let c = 0; c < N; c++) mark[r][c] = 1; });
    cols.forEach(c => { for (let r = 0; r < N; r++) mark[r][c] = 1; });
    const n = rows.length + cols.length, mx = gx + p.cols / 2, my = gy + p.rows / 2;
    if (n) {
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (mark[r][c]) {
        const ci = S.grid[r][c] - 1, dist = Math.hypot(c + 0.5 - mx, r + 0.5 - my);
        fx.cells.push({ r, c, ci, t0: now, delay: Math.min(260, dist * 24) });
        for (let k = 0; k < 2; k++) {
          const a = Math.random() * Math.PI * 2, sp = 0.06 + Math.random() * 0.3 * (cell / 34 + 0.3);
          fx.parts.push({ x: cellX(c) + cell / 2, y: cellY(r) + cell / 2, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.12, t0: now + Math.min(260, dist * 24), life: 520 + Math.random() * 400, col: Math.random() < 0.35 ? '#fff' : PAL[ci].l, s: cell * (0.1 + Math.random() * 0.12) });
        }
      }
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (mark[r][c]) S.grid[r][c] = 0;
      rows.forEach(r => fx.lines.push({ h: true, i: r, t0: now })); cols.forEach(c => fx.lines.push({ h: false, i: c, t0: now }));
      S.combo++; S.miss = 0;
      let add = 10 * n * n; if (S.combo >= 2) add = Math.round(add * (1 + 0.25 * (S.combo - 1)));
      pts += add;
      const perfect = S.grid.every(r => r.every(v => !v));
      if (perfect) pts += 200;
      const word = perfect ? 'PERFECT!' : n >= 5 ? 'GILA!' : n === 4 ? 'Luar Biasa!' : n === 3 ? 'Hebat!' : n === 2 ? 'Keren!' : S.combo >= 2 ? 'Bagus!' : '';
      if (word) praise(word, S.combo >= 2 ? 'COMBO ×' + S.combo : '');
      if (n >= 3 || perfect) S.shake = { t0: now, amp: Math.min(18, 6 + n * 2) };
      sfxClear(n, S.combo); buzz(n >= 3 ? [20, 30, 40] : 28);
    } else {
      S.miss++; if (S.miss >= 3) S.combo = 0;
      sfxPlace(); buzz(8);
    }
    S.score += pts; setBest(); bumpScore();
    fx.floats.push({ x: cellX(gx) + p.cols * cell / 2, y: cellY(gy) + p.rows * cell / 2 - cell * 0.4, text: '+' + pts, col: n ? '#ffe27a' : '#ffffff', sz: n ? 0.8 : 0.6, t0: now });
    S.tray[i] = null; S.moves++;
    if (lsGet(LS.hint, '') !== '1') { lsSet(LS.hint, '1'); $('bb-hint').classList.add('off'); }
    if (S.tray.every(x => !x)) fillTray(now);
    if (!canFitAny(S.grid, S.tray)) endGame(); else saveState();
  }

  function endGame() {
    S.over = true; S.overAt = performance.now(); setBest(); lsSet(LS.state, '');
    sfxOver(); buzz([60, 40, 140]);
    setTimeout(() => { if (S.open && S.over) showOv('over'); }, 950);
  }

  function newGame() {
    S.grid = newGrid(); S.score = 0; S.disp = 0; S.combo = 0; S.miss = 0; S.moves = 0; S.over = false; S.drag = null; S.shake = null;
    S.startBest = best; fx.cells.length = fx.lines.length = fx.parts.length = fx.floats.length = 0; lastShown = -1;
    fillTray(performance.now()); saveState();
  }
  function saveState() {
    try {
      lsSet(LS.state, JSON.stringify({ g: S.grid, t: S.tray.map(p => p ? { c: p.cells, r: p.rows, w: p.cols, n: p.n, k: p.color } : null), s: S.score, cb: S.combo, ms: S.miss, mv: S.moves, sb: S.startBest }));
    } catch (e) {}
  }
  function loadState() {
    try {
      const raw = lsGet(LS.state, ''); if (!raw) return false;
      const o = JSON.parse(raw);
      if (!o || !Array.isArray(o.g) || o.g.length !== N || !Array.isArray(o.t) || o.t.length !== 3) return false;
      const grid = o.g.map(row => { if (!Array.isArray(row) || row.length !== N) throw 0; return row.map(v => { v = v | 0; if (v < 0 || v > PAL.length) throw 0; return v; }); });
      const tray = o.t.map(p => {
        if (!p) return null;
        if (!Array.isArray(p.c) || !p.c.length || p.k < 0 || p.k >= PAL.length) throw 0;
        const cells = p.c.map(q => { const r = q[0] | 0, c = q[1] | 0; if (r < 0 || c < 0 || r > 4 || c > 4) throw 0; return [r, c]; });
        return { cells, rows: Math.max(...cells.map(q => q[0])) + 1, cols: Math.max(...cells.map(q => q[1])) + 1, n: cells.length, color: p.k | 0, born: 0 };
      });
      if (tray.every(x => !x) || !canFitAny(grid, tray)) return false;
      S.grid = grid; S.tray = tray; S.score = o.s | 0; S.disp = S.score; S.combo = o.cb | 0; S.miss = o.ms | 0; S.moves = o.mv | 0; S.startBest = o.sb | 0;
      S.over = false; S.drag = null; S.shake = null; fx.cells.length = fx.lines.length = fx.parts.length = fx.floats.length = 0; lastShown = -1;
      const now = performance.now(); S.tray.forEach((p, i) => { if (p) p.born = now + i * 90; });
      return true;
    } catch (e) { return false; }
  }

  // ---------- overlay (pengaturan / game over) ----------
  function showOv(mode) {
    S.ov = mode || null;
    if (!mode) { ov.classList.remove('on'); ov.innerHTML = ''; return; }
    if (mode === 'pause') {
      ov.innerHTML = '<div class="bb-pn"><h3>Pengaturan</h3>' +
        '<div class="bb-row"><span>Suara</span><button type="button" class="bb-sw' + (SND ? ' on' : '') + '" data-a="snd" aria-label="Suara"></button></div>' +
        '<div class="bb-row"><span>Getar</span><button type="button" class="bb-sw' + (VIB ? ' on' : '') + '" data-a="vib" aria-label="Getar"></button></div>' +
        '<button type="button" class="bb-b" data-a="resume">Lanjut main</button>' +
        '<button type="button" class="bb-b alt" data-a="restart">Mulai ulang</button>' +
        '<button type="button" class="bb-b dim" data-a="exit">Keluar ke room</button></div>';
    } else {
      const nb = S.score > S.startBest && S.score > 0;
      ov.innerHTML = '<div class="bb-pn"><div class="bb-em">' + (nb ? '🏆' : '💥') + '</div><h3>Game Over</h3><div class="bb-big">' + S.score + '</div>' +
        '<div class="bb-sub">' + (nb ? 'Rekor baru!' : 'Rekor kamu: ' + best) + '</div>' +
        '<button type="button" class="bb-b" data-a="restart">Main lagi</button><button type="button" class="bb-b dim" data-a="exit">Keluar ke room</button></div>';
    }
    ov.classList.add('on');
  }
  ov.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const a = b.dataset.a;
    if (a === 'snd') { SND = !SND; lsSet(LS.snd, SND ? '1' : '0'); b.classList.toggle('on', SND); if (SND) sfxPick(); }
    else if (a === 'vib') { VIB = !VIB; lsSet(LS.vib, VIB ? '1' : '0'); b.classList.toggle('on', VIB); if (VIB) buzz(30); }
    else if (a === 'resume') showOv(null);
    else if (a === 'restart') { showOv(null); newGame(); }
    else if (a === 'exit') closeGame();
  });
  $('bb-gear').addEventListener('click', e => { e.stopPropagation(); if (!S.over) showOv('pause'); });

  // ---------- buka / tutup ----------
  function openGame() {
    if (S.open) return;
    S.open = true; ui.classList.add('on'); showOv(null);
    $('bb-hint').classList.toggle('off', lsGet(LS.hint, '') === '1');
    fit();
    if (!loadState()) newGame();
    bestEl.textContent = String(Math.max(best, S.score));
    startLoop();
  }
  function closeGame() {
    if (!S.open) return;
    if (!S.over) saveState();
    S.open = false; S.drag = null; ui.classList.remove('on'); showOv(null); stopLoop(); refreshCard();
  }
  window.lnBlockBusterBack = () => {
    if (!S.open) return false;
    if (S.ov === 'pause') showOv(null); else closeGame();
    return true;
  };
  window.addEventListener('pagehide', () => { if (S.open && !S.over) saveState(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && S.open && !S.over) saveState(); });
  window.addEventListener('keydown', e => {
    if (!S.open) return;
    if (e.key === 'Escape') { e.preventDefault(); window.lnBlockBusterBack(); }
  }, true);

  // ---------- input (seret blok) ----------
  const pt = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  function hitSlot(x, y) {
    if (y < L.ty - L.cell * 0.8 || y > L.ty + L.th + L.cell * 1.6) return -1;
    let bi = -1, bd = 1e9;
    for (let i = 0; i < 3; i++) {
      if (!S.tray[i]) continue;
      const cx = L.ox + i * L.sw + L.sw / 2, dd = Math.abs(x - cx);
      if (dd <= L.sw * 0.62 && dd < bd) { bd = dd; bi = i; }
    }
    return bi;
  }
  cv.addEventListener('pointerdown', e => {
    if (!S.open || S.over || S.ov) return;
    e.preventDefault();
    const [x, y] = pt(e), i = hitSlot(x, y); if (i < 0) return;
    try { cv.setPointerCapture(e.pointerId); } catch (x2) {}
    const sc = slotCenter(i);
    S.drag = { i, id: e.pointerId, touch: e.pointerType !== 'mouse', px: x, py: y, x: sc[0], y: sc[1], s: L.tc / L.cell, tx: x, ty: y, ts: 1, ok: false, gx: 0, gy: 0, lines: null, ret: false };
    sfxPick(); buzz(6);
  });
  cv.addEventListener('pointermove', e => {
    const d = S.drag; if (!d || d.ret || e.pointerId !== d.id) return;
    e.preventDefault(); const [x, y] = pt(e); d.px = x; d.py = y;
  });
  function release(e, cancel) {
    const d = S.drag; if (!d || d.ret || e.pointerId !== d.id) return;
    try { cv.releasePointerCapture(e.pointerId); } catch (x) {}
    if (!cancel && d.ok && S.tray[d.i]) { const i = d.i, gx = d.gx, gy = d.gy; S.drag = null; place(i, gx, gy); }
    else { if (!cancel && d.py < L.ty - L.cell && d.py > 0) { sfxBad(); } d.ret = true; }
  }
  cv.addEventListener('pointerup', e => release(e, false));
  cv.addEventListener('pointercancel', e => release(e, true));
  cv.addEventListener('lostpointercapture', e => { const d = S.drag; if (d && !d.ret && e.pointerId === d.id) release(e, true); });

  // ---------- kartu masuk di dalam room ----------
  function refreshCard() {
    const c = $('bb-card'); if (!c) return;
    const tx = c.querySelector('small'), m = c.querySelector('.gg-meta');
    tx.textContent = best > 0 ? 'Rekor kamu ' + best + '. Seret blok, penuhi baris atau kolom!' : 'Seret blok ke papan, penuhi baris atau kolom untuk meledakkannya. Main sendiri, tanpa batas waktu.';
    if (m) { const t = best > 0 ? 'Solo · Rekor ' + best : 'Solo · Tanpa batas waktu'; if (m.textContent !== t) m.textContent = t; }
  }
  function ensureCard() {
    if ($('bb-card')) { refreshCard(); return; }
    const ra = $('room-active-area'); if (!ra || !ra.firstElementChild) return;
    const c = document.createElement('div'); c.id = 'bb-card';
    c.innerHTML = '<span class="ic">🧱</span><span class="tx"><b>Block Buster</b><small></small></span><button type="button">Main</button>';
    const ref = $('ld-card') || ra.firstElementChild; ref.insertAdjacentElement('afterend', c);
    c.querySelector('button').addEventListener('click', openGame);
    refreshCard();
  }
  lnPoll(ensureCard, 1500); ensureCard();
})();
