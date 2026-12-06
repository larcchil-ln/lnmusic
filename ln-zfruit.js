/* LNMusic — Z Fruit: game match-3 buah solo (gaya Candy Crush) di dalam room Bareng.
   Papan 8x8, geser/tukar dua buah bersebelahan. Sejajarkan 3+ buah sejenis untuk meledakkannya.
   Match 4 = buah Garis (Bom Baris/Kolom), match 5 = Pelangi (hapus satu jenis buah), bentuk L/T = Bom Jus (ledakan 3x3).
   Kombinasi booster, combo beruntun, target level (skor + kumpulkan buah), bintang 1-3, 30 level, hint otomatis, acak ulang bila buntu.
   Progres & rekor tersimpan di perangkat. Semua grafis digambar sendiri (canvas), tanpa aset luar. */
(function () {
  'use strict';
  if (window.__lnZFruit) return; window.__lnZFruit = 1;

  const $ = id => document.getElementById(id);
  const N = 8;
  const LS = { prog: 'ln_zf_prog', best: 'ln_zf_best', snd: 'ln_zf_snd', vib: 'ln_zf_vib' };
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };

  let SND = lsGet(LS.snd, '1') !== '0', VIB = lsGet(LS.vib, '1') !== '0';
  // prog: { unlocked:int (level tertinggi terbuka, mulai 1), stars:{lvl:n}, total:int }
  let prog = (() => { try { const p = JSON.parse(lsGet(LS.prog, '')); if (p && p.unlocked) return p; } catch (e) {} return { unlocked: 1, stars: {}, total: 0 }; })();
  const saveProg = () => lsSet(LS.prog, JSON.stringify(prog));

  // ---------- jenis buah ----------
  // 0 apel? pakai: stroberi, jeruk, lemon, anggur, semangka, blueberry
  const FRUITS = [
    { id: 'strawberry', name: 'Stroberi', c: '#ef3b4f', l: '#ff8a96', d: '#a8182b' },
    { id: 'orange', name: 'Jeruk', c: '#f78a1d', l: '#ffc069', d: '#b95a05' },
    { id: 'lemon', name: 'Lemon', c: '#f7d62a', l: '#fff08a', d: '#b89a0a' },
    { id: 'grape', name: 'Anggur', c: '#8a4fd0', l: '#c39bf0', d: '#552a92' },
    { id: 'melon', name: 'Semangka', c: '#33a853', l: '#85dc90', d: '#1b6b33' },
    { id: 'blue', name: 'Blueberry', c: '#3f6fe0', l: '#9db8ff', d: '#2043a3' }
  ];
  const NF = FRUITS.length;
  // jenis spesial pada sel: kind 0=biasa, 1=garis-baris, 2=garis-kolom, 3=bom jus, 4=pelangi
  const K = { N: 0, H: 1, V: 2, B: 3, R: 4 };

  // ---------- level ----------
  // goal: skor target; collect: {fruitIdx: jumlah}
  function levelDef(n) {
    const colors = n <= 3 ? 4 : n <= 8 ? 5 : 6;
    const moves = Math.max(14, 30 - Math.floor(n * 0.45));
    const score = 1800 + n * 520;
    const L = { n, colors, moves, score, collect: null, blocked: [] };
    if (n % 3 === 0) {
      const f1 = (n * 2) % colors, f2 = (n * 2 + 1 + (n % 2)) % colors;
      L.collect = {}; L.collect[f1] = 14 + Math.floor(n * 0.9);
      if (n >= 9) L.collect[f2 === f1 ? (f1 + 1) % colors : f2] = 12 + Math.floor(n * 0.7);
      L.score = Math.round(L.score * 0.6);
    }
    // bentuk papan: sudut dipotong makin banyak seiring level (seperti papan di contoh)
    const shape = n % 5;
    const cut = [];
    if (shape === 1 || shape === 3) cut.push([0, 0], [0, 7], [7, 0], [7, 7]);
    if (shape === 2) cut.push([0, 0], [0, 1], [1, 0], [0, 7], [0, 6], [1, 7], [7, 0], [7, 1], [6, 0], [7, 7], [7, 6], [6, 7]);
    if (shape === 3) cut.push([3, 0], [4, 0], [3, 7], [4, 7]);
    if (shape === 4) cut.push([0, 3], [0, 4], [7, 3], [7, 4], [3, 0], [4, 0], [3, 7], [4, 7]);
    L.blocked = cut;
    return L;
  }
  const MAX_LEVEL = 30;

  // ---------- state ----------
  const S = {
    open: false, scr: 'map', lvl: 1, L: null, g: null, hole: null, score: 0, disp: 0, moves: 0, collected: {},
    busy: false, sel: null, drag: null, combo: 0, over: false, won: false, hintAt: 0, hint: null, ov: null, lastAct: 0, shake: 0
  };
  const fx = { parts: [], floats: [], flash: [], beams: [] };
  let L = { ox: 0, oy: 0, cell: 40, w: 0, h: 0 };

  // ---------- util ----------
  const rnd = n => Math.floor(Math.random() * n);
  const inb = (r, c) => r >= 0 && c >= 0 && r < N && c < N;
  const mk = (t, k) => ({ t, k: k || 0, y: 0, x: 0, ay: 0, ax: 0, vy: 0, s: 1, born: 0 });
  const live = (r, c) => inb(r, c) && !S.hole[r][c];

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
  const sfxSel = () => beep(520, 0.05, 'triangle', 0.04, 700);
  const sfxSwap = () => beep(330, 0.07, 'triangle', 0.05, 440);
  const sfxBad = () => beep(160, 0.12, 'sawtooth', 0.03, 110);
  function sfxPop(chain) {
    const sc = [0, 2, 4, 7, 9, 12, 14, 16], n = Math.min(sc.length - 1, chain);
    beep(523 * Math.pow(2, sc[n] / 12), 0.14, 'sine', 0.06);
    beep(523 * Math.pow(2, (sc[n] + 7) / 12), 0.12, 'sine', 0.035, 0, 0.04);
  }
  const sfxBoom = () => { beep(120, 0.3, 'sawtooth', 0.06, 40); beep(700, 0.18, 'square', 0.025, 200, 0.02); };
  const sfxMake = () => { [0, 4, 7, 12].forEach((s, i) => beep(660 * Math.pow(2, s / 12), 0.12, 'triangle', 0.05, 0, i * 0.05)); };
  const sfxWin = () => { [0, 4, 7, 12, 16, 19, 24].forEach((s, i) => beep(523 * Math.pow(2, s / 12), 0.22, 'sine', 0.06, 0, i * 0.09)); };
  const sfxLose = () => { beep(392, 0.22, 'sawtooth', 0.04, 0, 0); beep(330, 0.22, 'sawtooth', 0.04, 0, 0.18); beep(262, 0.4, 'sawtooth', 0.045, 196, 0.36); };

  // ---------- UI ----------
  const css = document.createElement('style');
  css.textContent = `
  #zf{position:fixed;inset:0;z-index:2147482000;display:none;flex-direction:column;background:linear-gradient(180deg,#8fd6ff 0%,#c8f0a8 38%,#6cc24a 100%);color:#fff;font-family:"Plus Jakarta Sans",system-ui,sans-serif;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;overscroll-behavior:none}
  #zf.on{display:flex}
  #zf::before{content:"";position:absolute;inset:auto 0 0 0;height:34%;background:radial-gradient(60% 100% at 20% 100%,rgba(40,140,50,.55),transparent 70%),radial-gradient(60% 100% at 85% 100%,rgba(30,120,60,.5),transparent 70%);pointer-events:none}
  .zf-top{flex:none;position:relative;z-index:2;display:flex;align-items:center;gap:8px;padding:max(10px,env(safe-area-inset-top)) 12px 0}
  .zf-x{flex:none;width:42px;height:42px;border:0;border-radius:50%;display:grid;place-items:center;color:#fff;background:rgba(40,70,20,.45);cursor:pointer;padding:0;touch-action:manipulation}
  .zf-x svg{width:22px;height:22px;stroke:currentColor;fill:none;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}
  .zf-x:active{transform:scale(.92)}
  .zf-sign{flex:1;min-width:0;position:relative;border-radius:16px;padding:6px 12px 7px;text-align:center;background:linear-gradient(180deg,#e0a45f,#c07c35);border:3px solid #8a5524;box-shadow:0 4px 0 #6d3f15,0 10px 18px -8px rgba(60,30,0,.6)}
  .zf-lv{font-size:.7rem;font-weight:900;letter-spacing:.12em;color:#fff3d6;text-shadow:0 1px 0 #7a4513}
  .zf-score{display:block;margin:2px auto 0;min-width:60%;border-radius:12px;padding:1px 10px;font-weight:900;font-size:1.7rem;line-height:1.15;background:#9c6226;box-shadow:inset 0 2px 4px rgba(60,25,0,.45)}
  .zf-goal{margin-top:3px;font-size:.72rem;font-weight:800;color:#fff0cc;text-shadow:0 1px 0 #7a4513}
  .zf-bar{position:relative;height:12px;margin:5px 4px 0;border-radius:99px;background:#7a4513;overflow:hidden}
  .zf-bar i{position:absolute;left:0;top:0;bottom:0;width:0;background:linear-gradient(90deg,#ff5ca8,#ffb347);border-radius:99px;transition:width .25s}
  .zf-bar b{position:absolute;top:-2px;font-size:15px;line-height:16px;filter:grayscale(1) brightness(.7);transform:translateX(-50%)}
  .zf-bar b.on{filter:none}
  .zf-mv{flex:none;width:62px;border-radius:14px;padding:5px 0 6px;text-align:center;background:linear-gradient(180deg,#d19049,#b36a27);border:3px solid #8a5524;box-shadow:0 4px 0 #6d3f15}
  .zf-mv small{display:block;font-size:.58rem;font-weight:900;letter-spacing:.1em;color:#ffe2ad}
  .zf-mv b{display:block;font-size:1.55rem;font-weight:900;line-height:1.05}
  .zf-mv.low b{color:#ffd6d6;animation:zfpulse .8s infinite}
  @keyframes zfpulse{50%{transform:scale(1.15)}}
  .zf-col{flex:none;position:relative;z-index:2;display:flex;justify-content:center;gap:10px;padding:8px 12px 0;min-height:36px}
  .zf-chip{display:flex;align-items:center;gap:6px;padding:4px 12px 4px 6px;border-radius:99px;background:rgba(30,60,20,.5);font-weight:900;font-size:.95rem}
  .zf-chip canvas{width:26px;height:26px}
  .zf-chip.ok{background:#27a04a}
  .zf-stage{position:relative;z-index:1;flex:1;min-height:0}
  .zf-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none}
  .zf-pr{position:absolute;left:50%;top:6%;transform:translateX(-50%);pointer-events:none;text-align:center;white-space:nowrap;font-weight:900;font-size:clamp(1.9rem,9vw,3.2rem);line-height:1.1;color:#fff;-webkit-text-stroke:0;text-shadow:0 3px 0 #c2460f,0 0 18px rgba(255,170,40,.9);opacity:0;z-index:3}
  .zf-pr.go{animation:zfpr 1s ease-out forwards}
  @keyframes zfpr{0%{opacity:0;transform:translateX(-50%) scale(.3)}20%{opacity:1;transform:translateX(-50%) scale(1.18)}32%{transform:translateX(-50%) scale(1)}72%{opacity:1}100%{opacity:0;transform:translateX(-50%) translateY(-24px) scale(1.05)}}
  .zf-ban{position:relative;z-index:2;flex:none;margin-top:auto;padding:6px 14px max(12px,env(safe-area-inset-bottom));text-align:right;font-weight:900;font-style:italic;font-size:1.05rem;color:#fff;text-shadow:0 2px 0 #b3560f,0 0 12px rgba(255,255,255,.4);pointer-events:none}
  .zf-ov{position:absolute;inset:0;z-index:6;display:none;align-items:center;justify-content:center;padding:18px;background:rgba(20,50,20,.62);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);overflow:auto}
  .zf-ov.on{display:flex}
  .zf-pn{width:min(350px,100%);padding:20px 18px 18px;border-radius:26px;text-align:center;background:linear-gradient(180deg,#e9b06a,#c58038);border:4px solid #8a5524;box-shadow:0 8px 0 #6d3f15,0 24px 50px -14px rgba(0,0,0,.6);max-height:100%;overflow:auto}
  .zf-pn h3{margin:0 0 8px;font-size:1.4rem;font-weight:900;color:#fff;text-shadow:0 2px 0 #7a4513}
  .zf-em{font-size:46px;line-height:1;margin-bottom:4px}
  .zf-stars{display:flex;justify-content:center;gap:6px;margin:6px 0 8px}
  .zf-stars span{font-size:44px;line-height:1;filter:grayscale(1) brightness(.55);transform:scale(.6);opacity:.5}
  .zf-stars span.on{filter:none;opacity:1;animation:zfstar .5s forwards}
  @keyframes zfstar{0%{transform:scale(.2) rotate(-40deg)}70%{transform:scale(1.25) rotate(8deg)}100%{transform:scale(1)}}
  .zf-info{margin:4px 0 8px;font-weight:800;font-size:.95rem;color:#fff4d9;text-shadow:0 1px 0 #7a4513}
  .zf-info b{color:#fff}
  .zf-row{display:flex;align-items:center;justify-content:space-between;padding:10px 4px;font-weight:800;font-size:1rem;border-bottom:1px solid rgba(90,50,10,.3);color:#fff;text-shadow:0 1px 0 #7a4513}
  .zf-sw{position:relative;flex:none;width:54px;height:30px;border-radius:99px;border:0;padding:0;background:#8a5524;cursor:pointer;transition:background .15s}
  .zf-sw::after{content:"";position:absolute;top:3px;left:3px;width:24px;height:24px;border-radius:50%;background:#fff;transition:transform .15s}
  .zf-sw.on{background:#34c15f}.zf-sw.on::after{transform:translateX(24px)}
  .zf-b{display:block;width:100%;height:50px;margin-top:12px;padding:0;border-radius:16px;border:0;font:900 1rem "Plus Jakarta Sans",system-ui,sans-serif;color:#fff;text-shadow:0 2px 0 rgba(0,0,0,.25);background:linear-gradient(180deg,#7fe060,#3aaa2c);box-shadow:0 4px 0 #1e7a1b;cursor:pointer;touch-action:manipulation}
  .zf-b:active{transform:translateY(3px);box-shadow:0 1px 0 #1e7a1b}
  .zf-b.alt{background:linear-gradient(180deg,#ffb347,#f0801a);box-shadow:0 4px 0 #a9560a}.zf-b.alt:active{box-shadow:0 1px 0 #a9560a}
  .zf-b.dim{background:linear-gradient(180deg,#b88a5c,#946539);box-shadow:0 4px 0 #6d4620}.zf-b.dim:active{box-shadow:0 1px 0 #6d4620}
  .zf-map{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin:8px 0 2px}
  .zf-lvb{position:relative;aspect-ratio:1;border:0;border-radius:14px;padding:0;font:900 1.15rem "Plus Jakarta Sans",system-ui,sans-serif;color:#fff;text-shadow:0 2px 0 rgba(0,0,0,.28);background:linear-gradient(180deg,#7fe060,#3aaa2c);box-shadow:0 3px 0 #1e7a1b;cursor:pointer;touch-action:manipulation;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1}
  .zf-lvb small{font-size:.5rem;letter-spacing:1px;margin-top:3px;text-shadow:none;color:#fff7a8}
  .zf-lvb.cur{background:linear-gradient(180deg,#ffb347,#f0801a);box-shadow:0 3px 0 #a9560a;animation:zfpulse 1.2s infinite}
  .zf-lvb.lock{background:#8a6a45;box-shadow:0 3px 0 #5d4528;color:#d9c3a0;cursor:default}
  .zf-lvb:active:not(.lock){transform:translateY(2px)}
  .zf-sc{max-height:46vh;overflow:auto;margin:0 -6px;padding:0 6px;-webkit-overflow-scrolling:touch}
  #zf-card{display:flex;align-items:center;gap:14px;padding:14px 16px;border-radius:20px;background:linear-gradient(110deg,rgba(120,220,90,.22),rgba(255,120,150,.12));border:1px solid rgba(120,220,90,.4)}
  #zf-card .ic{flex:none;width:46px;height:46px;border-radius:14px;display:grid;place-items:center;font-size:24px;background:linear-gradient(120deg,#3ec24f,#f5b83a)}
  #zf-card .tx{flex:1;min-width:0}#zf-card .tx b{display:block;font-size:.95rem;color:#fff}#zf-card .tx small{display:block;margin-top:2px;font-size:.74rem;color:#a1a1ab;line-height:1.4}
  #zf-card button{flex:none;height:38px;padding:0 18px;border-radius:999px;border:0;font-weight:800;font-size:.8rem;color:#12330f;background:linear-gradient(100deg,#9cf07a,#ffd36b);cursor:pointer}`;
  document.head.appendChild(css);

  const ui = document.createElement('div');
  ui.id = 'zf';
  ui.innerHTML =
    '<div class="zf-top"><button class="zf-x" id="zf-menu" type="button" aria-label="Menu"><svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>' +
    '<div class="zf-sign"><div class="zf-lv" id="zf-lv">LEVEL 1</div><span class="zf-score" id="zf-score">0</span><div class="zf-goal" id="zf-goal"></div>' +
    '<div class="zf-bar"><i id="zf-fill"></i><b id="zf-s1">⭐</b><b id="zf-s2">⭐</b><b id="zf-s3">⭐</b></div></div>' +
    '<div class="zf-mv" id="zf-mv"><small>GERAK</small><b id="zf-moves">0</b></div></div>' +
    '<div class="zf-col" id="zf-col"></div>' +
    '<div class="zf-stage" id="zf-stage"><canvas id="zf-cv"></canvas><div class="zf-pr" id="zf-pr"></div></div>' +
    '<div class="zf-ban">Z Fruit 🍓</div>' +
    '<div class="zf-ov" id="zf-ov"></div>';
  document.body.appendChild(ui);
  const cv = $('zf-cv'), g2 = cv.getContext('2d'), ov = $('zf-ov');
  ui.addEventListener('contextmenu', e => e.preventDefault());

  // ---------- layout ----------
  let DPR = 1;
  function fit() {
    const st = $('zf-stage'); const r = st.getBoundingClientRect();
    DPR = Math.min(2.5, window.devicePixelRatio || 1);
    L.w = Math.max(1, r.width); L.h = Math.max(1, r.height);
    cv.width = Math.round(L.w * DPR); cv.height = Math.round(L.h * DPR);
    const pad = 8;
    L.cell = Math.floor(Math.min((L.w - pad * 2) / N, (L.h - pad * 2) / N));
    L.ox = Math.round((L.w - L.cell * N) / 2); L.oy = Math.round((L.h - L.cell * N) / 2);
  }
  window.addEventListener('resize', () => { if (S.open) fit(); });
  window.addEventListener('orientationchange', () => { if (S.open) setTimeout(fit, 250); });

  // ---------- menggambar buah ----------
  const spriteCache = {};
  function shade(ctx, r, f) {
    const gr = ctx.createRadialGradient(-r * .3, -r * .35, r * .1, 0, 0, r * 1.1);
    gr.addColorStop(0, f.l); gr.addColorStop(.55, f.c); gr.addColorStop(1, f.d); return gr;
  }
  function drawFruit(ctx, i, r) {
    const f = FRUITS[i]; ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const leaf = (x, y, rot, s, col) => { ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.fillStyle = col || '#3fae45'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(s * .5, -s * .55, s, 0); ctx.quadraticCurveTo(s * .5, s * .45, 0, 0); ctx.fill(); ctx.restore(); };
    if (i === 0) { // stroberi
      ctx.fillStyle = shade(ctx, r, f); ctx.beginPath();
      ctx.moveTo(0, r * .95); ctx.bezierCurveTo(-r * 1.15, r * .3, -r * 1.05, -r * .72, -r * .1, -r * .58);
      ctx.quadraticCurveTo(0, -r * .5, r * .1, -r * .58); ctx.bezierCurveTo(r * 1.05, -r * .72, r * 1.15, r * .3, 0, r * .95); ctx.fill();
      ctx.fillStyle = '#ffe9a0'; [[-.45, -.1], [.1, -.15], [.5, 0], [-.2, .3], [.3, .4], [-.55, .35], [0, .65]].forEach(p => { ctx.beginPath(); ctx.ellipse(p[0] * r, p[1] * r, r * .06, r * .09, 0, 0, 7); ctx.fill(); });
      [-1.2, -.6, 0, .6, 1.2].forEach(a => leaf(0, -r * .58, -1.57 + a, r * .55, '#2f9e3e'));
      ctx.strokeStyle = '#2f7a2f'; ctx.lineWidth = r * .1; ctx.beginPath(); ctx.moveTo(0, -r * .6); ctx.lineTo(r * .08, -r * .92); ctx.stroke();
    } else if (i === 1) { // jeruk
      ctx.fillStyle = shade(ctx, r, f); ctx.beginPath(); ctx.arc(0, r * .08, r * .9, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.18)'; [[-.35, -.1], [.25, .3], [.45, -.3], [-.1, .5]].forEach(p => { ctx.beginPath(); ctx.arc(p[0] * r, p[1] * r, r * .05, 0, 7); ctx.fill(); });
      leaf(0, -r * .78, -.5, r * .7, '#35a63d'); ctx.fillStyle = '#6b3f12'; ctx.beginPath(); ctx.arc(0, -r * .78, r * .09, 0, 7); ctx.fill();
    } else if (i === 2) { // lemon
      ctx.fillStyle = shade(ctx, r, f); ctx.beginPath();
      ctx.moveTo(-r * 1.05, r * .05); ctx.quadraticCurveTo(-r * .85, -r * .15, -r * .5, -r * .62); ctx.quadraticCurveTo(0, -r * .9, r * .5, -r * .62);
      ctx.quadraticCurveTo(r * .85, -r * .15, r * 1.05, -r * .05); ctx.quadraticCurveTo(r * .85, r * .2, r * .5, r * .66); ctx.quadraticCurveTo(0, r * .92, -r * .5, r * .66);
      ctx.quadraticCurveTo(-r * .85, r * .25, -r * 1.05, r * .05); ctx.fill();
      leaf(r * .3, -r * .72, -.9, r * .5, '#4cb04a');
    } else if (i === 3) { // anggur
      const pts = [[-.5, -.35], [.05, -.4], [.55, -.3], [-.3, .08], [.28, .08], [-.05, .5]];
      pts.forEach(p => { ctx.save(); ctx.translate(p[0] * r, p[1] * r); ctx.fillStyle = shade(ctx, r * .5, f); ctx.beginPath(); ctx.arc(0, 0, r * .46, 0, 7); ctx.fill(); ctx.restore(); });
      leaf(r * .1, -r * .78, -.4, r * .6, '#2f9e3e'); ctx.strokeStyle = '#5d3a14'; ctx.lineWidth = r * .09; ctx.beginPath(); ctx.moveTo(0, -r * .7); ctx.lineTo(-r * .05, -r * .95); ctx.stroke();
    } else if (i === 4) { // semangka
      ctx.fillStyle = '#1f6b34'; ctx.beginPath(); ctx.arc(0, r * .05, r * .93, 0, 7); ctx.fill();
      const gr = ctx.createRadialGradient(-r * .3, -r * .35, r * .1, 0, 0, r); gr.addColorStop(0, '#74d86a'); gr.addColorStop(1, '#2e9a45');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, r * .05, r * .86, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(20,90,40,.55)'; ctx.lineWidth = r * .1; [-.55, -.2, .2, .55].forEach(a => { ctx.beginPath(); ctx.moveTo(a * r, -r * .8); ctx.quadraticCurveTo(a * r * 1.5, r * .05, a * r, r * .9); ctx.stroke(); });
    } else { // blueberry
      ctx.fillStyle = shade(ctx, r, f); ctx.beginPath(); ctx.arc(0, r * .05, r * .88, 0, 7); ctx.fill();
      ctx.fillStyle = '#1c3a8a'; ctx.beginPath(); for (let k = 0; k < 5; k++) { const a = -1.57 + k * 1.2566; ctx.lineTo(Math.cos(a) * r * .3, -r * .62 + Math.sin(a) * r * .22); const a2 = a + .628; ctx.lineTo(Math.cos(a2) * r * .13, -r * .62 + Math.sin(a2) * r * .1); } ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.beginPath(); ctx.ellipse(-r * .35, -r * .25, r * .22, r * .12, -.7, 0, 7); ctx.fill();
    }
    // kilau umum + mata lucu kecil biar imut
    ctx.fillStyle = 'rgba(255,255,255,.42)'; ctx.beginPath(); ctx.ellipse(-r * .38, -r * .22, r * .17, r * .09, -.7, 0, 7); ctx.fill();
    ctx.restore();
  }
  function sprite(i, size) {
    const k = i + ':' + size;
    if (spriteCache[k]) return spriteCache[k];
    const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d');
    x.translate(size / 2, size / 2); drawFruit(x, i, size * .4);
    // bayangan halus di bawah
    spriteCache[k] = c; return c;
  }

  // ---------- papan ----------
  function newBoard(lv) {
    S.hole = Array.from({ length: N }, () => new Array(N).fill(false));
    lv.blocked.forEach(([r, c]) => { S.hole[r][c] = true; });
    const colors = lv.colors;
    for (let tries = 0; tries < 200; tries++) {
      const g = Array.from({ length: N }, () => new Array(N).fill(null));
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        if (S.hole[r][c]) continue;
        let t, guard = 0;
        do { t = rnd(colors); guard++; }
        while (guard < 20 && ((c >= 2 && g[r][c - 1] && g[r][c - 2] && g[r][c - 1].t === t && g[r][c - 2].t === t) || (r >= 2 && g[r - 1][c] && g[r - 2][c] && g[r - 1][c].t === t && g[r - 2][c].t === t)));
        g[r][c] = mk(t);
      }
      S.g = g;
      if (findMatches(g).length === 0 && findHint(g)) break;
    }
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const t = S.g[r][c]; if (t) { t.y = t.ay = r; t.x = t.ax = c; } }
  }

  // match: kembalikan daftar grup {cells:[[r,c]...], dir:'h'|'v', t}
  function findMatches(g) {
    const marks = Array.from({ length: N }, () => new Array(N).fill(0)); const runs = [];
    for (let r = 0; r < N; r++) {
      let c = 0;
      while (c < N) {
        const a = g[r][c]; if (!a || a.t < 0) { c++; continue; }
        let e = c + 1; while (e < N && g[r][e] && g[r][e].t === a.t && a.k !== K.R && g[r][e].k !== K.R) e++;
        if (e - c >= 3 && a.k !== K.R) { const cells = []; for (let k = c; k < e; k++) { cells.push([r, k]); marks[r][k] |= 1; } runs.push({ cells, dir: 'h', t: a.t }); }
        c = Math.max(e, c + 1);
      }
    }
    for (let c = 0; c < N; c++) {
      let r = 0;
      while (r < N) {
        const a = g[r][c]; if (!a || a.t < 0) { r++; continue; }
        let e = r + 1; while (e < N && g[e][c] && g[e][c].t === a.t && a.k !== K.R && g[e][c].k !== K.R) e++;
        if (e - r >= 3 && a.k !== K.R) { const cells = []; for (let k = r; k < e; k++) { cells.push([k, c]); marks[k][c] |= 2; } runs.push({ cells, dir: 'v', t: a.t }); }
        r = Math.max(e, r + 1);
      }
    }
    return runs;
  }
  // gabungkan run yang berpotongan (bentuk L/T/+)
  function groupRuns(runs) {
    const gs = [];
    runs.forEach(rn => {
      const hit = [];
      gs.forEach((G, i) => { if (G.t === rn.t && rn.cells.some(([r, c]) => G.set.has(r * N + c))) hit.push(i); });
      let G = { t: rn.t, set: new Set(), runs: [] };
      hit.sort((a, b) => b - a).forEach(i => { const o = gs.splice(i, 1)[0]; o.set.forEach(v => G.set.add(v)); G.runs.push(...o.runs); });
      rn.cells.forEach(([r, c]) => G.set.add(r * N + c)); G.runs.push(rn); gs.push(G);
    });
    return gs;
  }

  // ---------- hint ----------
  function swapCells(g, a, b) { const t = g[a[0]][a[1]]; g[a[0]][a[1]] = g[b[0]][b[1]]; g[b[0]][b[1]] = t; }
  function canSwap(g, a, b) { return live(a[0], a[1]) && live(b[0], b[1]) && g[a[0]][a[1]] && g[b[0]][b[1]]; }
  function findHint(g) {
    const dirs = [[0, 1], [1, 0]];
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) for (const [dr, dc] of dirs) {
      const r2 = r + dr, c2 = c + dc; if (!inb(r2, c2)) continue;
      const a = [r, c], b = [r2, c2]; if (!canSwap(g, a, b)) continue;
      if (g[r][c].k === K.R || g[r2][c2].k === K.R) return [a, b];
      if (g[r][c].k && g[r2][c2].k) return [a, b];
      swapCells(g, a, b); const m = findMatches(g).length > 0; swapCells(g, a, b);
      if (m) return [a, b];
    }
    return null;
  }
  function shuffleBoard() {
    const all = []; for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (S.g[r][c]) all.push(S.g[r][c]);
    for (let tries = 0; tries < 300; tries++) {
      for (let i = all.length - 1; i > 0; i--) { const j = rnd(i + 1); const t = all[i]; all[i] = all[j]; all[j] = t; }
      let k = 0; for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (S.g[r][c]) S.g[r][c] = all[k++];
      if (findMatches(S.g).length === 0 && findHint(S.g)) break;
    }
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const t = S.g[r][c]; if (t) { t.ay = r; t.ax = c; } }
  }

  // ---------- efek ----------
  function cellXY(r, c) { return [L.ox + c * L.cell + L.cell / 2, L.oy + r * L.cell + L.cell / 2]; }
  function burst(r, c, col, n, power) {
    const [x, y] = cellXY(r, c);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, v = (0.6 + Math.random()) * L.cell * (power || 5);
      fx.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - L.cell * 2, life: 0.55 + Math.random() * 0.4, t: 0, col, r: 2 + Math.random() * 3.5, g: L.cell * 12 });
    }
  }
  function floatTxt(r, c, txt, col) { const [x, y] = cellXY(r, c); fx.floats.push({ x, y, txt, col: col || '#fff', t: 0, life: 0.9 }); }
  function beam(r, c, dir) { const [x, y] = cellXY(r, c); fx.beams.push({ x, y, dir, t: 0, life: 0.45 }); }
  function popup(txt) {
    const p = $('zf-pr'); p.textContent = txt; p.classList.remove('go'); void p.offsetWidth; p.classList.add('go');
  }

  // ---------- giliran ----------
  const sleep = ms => new Promise(res => setTimeout(res, ms));
  let animRAF = 0, lastT = 0;
  function startLoop() { if (animRAF) return; lastT = performance.now(); animRAF = requestAnimationFrame(loop); }
  function stopLoop() { if (animRAF) cancelAnimationFrame(animRAF); animRAF = 0; }

  async function trySwap(a, b) {
    if (S.busy || S.over || S.ov || S.scr !== 'play') return;
    if (!canSwap(S.g, a, b)) return;
    S.busy = true; S.hint = null; S.sel = null;
    const A = S.g[a[0]][a[1]], B = S.g[b[0]][b[1]];
    // tukar visual
    S.g[a[0]][a[1]] = B; S.g[b[0]][b[1]] = A;
    A.ay = b[0]; A.ax = b[1]; B.ay = a[0]; B.ax = a[1];
    sfxSwap(); buzz(8); await sleep(190);
    const special = (A.k === K.R) || (B.k === K.R) || (A.k && B.k);
    const runs = findMatches(S.g);
    if (!runs.length && !special) {
      // batal: tukar balik
      S.g[a[0]][a[1]] = A; S.g[b[0]][b[1]] = B;
      A.ay = a[0]; A.ax = a[1]; B.ay = b[0]; B.ax = b[1]; sfxBad(); await sleep(190);
      S.busy = false; S.lastAct = performance.now(); return;
    }
    S.moves--; S.combo = 0; updHud();
    await resolve(special ? { a, b, A, B } : null, a, b);
    S.lastAct = performance.now();
    await afterTurn();
  }

  // proses berantai: hapus match, jatuhkan, isi ulang, ulangi
  async function resolve(combo, swapA, swapB) {
    let chain = 0, first = true;
    const kill = new Set();
    // booster kombinasi lewat tukar
    if (combo) {
      const { A, B } = combo; const pa = swapB, pb = swapA; // posisi sesudah tukar: A di swapB, B di swapA
      const posA = pa, posB = pb;
      if (A.k === K.R && B.k === K.R) { for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (S.g[r][c]) kill.add(r * N + c); popup('MEGA PELANGI!'); sfxBoom(); S.shake = 0.5; }
      else if (A.k === K.R || B.k === K.R) {
        const R = A.k === K.R ? A : B, O = A.k === K.R ? B : A, rp = A.k === K.R ? posA : posB, op = A.k === K.R ? posB : posA;
        R.t = O.t; kill.add(rp[0] * N + rp[1]);
        if (O.k === K.N) { for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (S.g[r][c] && S.g[r][c].t === O.t) kill.add(r * N + c); popup('Pelangi!'); }
        else { // ubah semua buah sejenis jadi booster O lalu ledakkan
          for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const t = S.g[r][c]; if (t && t.t === O.t) { if (t.k === K.N) t.k = (O.k === K.B ? K.B : (Math.random() < .5 ? K.H : K.V)); kill.add(r * N + c); } }
          popup('Pelangi Super!');
        }
        sfxBoom(); S.shake = 0.35;
      } else if (A.k === K.B && B.k === K.B) {
        const [r, c] = posA; for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) if (live(r + dr, c + dc) && S.g[r + dr][c + dc]) kill.add((r + dr) * N + c + dc);
        popup('Bom Jus Ganda!'); sfxBoom(); S.shake = 0.4;
      } else if ((A.k === K.B && (B.k === K.H || B.k === K.V)) || (B.k === K.B && (A.k === K.H || A.k === K.V))) {
        const [r, c] = posA; for (let d = -1; d <= 1; d++) { for (let k = 0; k < N; k++) { if (live(r + d, k) && S.g[r + d][k]) kill.add((r + d) * N + k); if (live(k, c + d) && S.g[k][c + d]) kill.add(k * N + c + d); } }
        popup('Jus Super!'); sfxBoom(); S.shake = 0.4;
      } else { // dua garis
        const [r, c] = posA; for (let k = 0; k < N; k++) { if (live(r, k) && S.g[r][k]) kill.add(r * N + k); if (live(k, c) && S.g[k][c]) kill.add(k * N + c); }
        popup('Silang!'); sfxBoom(); S.shake = 0.3;
      }
    }
    while (true) {
      const runs = findMatches(S.g), groups = groupRuns(runs);
      if (!groups.length && !kill.size) break;
      chain++; if (chain > 1) { S.combo = chain - 1; if (chain === 2) popup('Manis!'); else if (chain === 3) popup('Segar!'); else if (chain === 4) popup('Lezat!'); else if (chain >= 5) popup('Luar Biasa!'); }
      const make = []; // booster baru {r,c,t,k}
      groups.forEach(G => {
        G.set.forEach(v => kill.add(v));
        const size = G.set.size, hasH = G.runs.some(x => x.dir === 'h'), hasV = G.runs.some(x => x.dir === 'v');
        let kind = 0;
        if (G.runs.some(x => x.cells.length >= 5)) kind = K.R;
        else if (hasH && hasV && size >= 5) kind = K.B;
        else if (G.runs.some(x => x.cells.length === 4)) kind = G.runs.find(x => x.cells.length === 4).dir === 'h' ? K.V : K.H;
        if (kind) {
          // posisi: sel hasil tukar bila ada di grup, kalau tidak sel tengah
          let pos = null; const cand = [];
          G.set.forEach(v => cand.push([Math.floor(v / N), v % N]));
          if (first && swapA) pos = cand.find(p => (p[0] === swapA[0] && p[1] === swapA[1])) || cand.find(p => (p[0] === swapB[0] && p[1] === swapB[1]));
          if (!pos) pos = cand[Math.floor(cand.length / 2)];
          make.push({ r: pos[0], c: pos[1], t: G.t, k: kind });
        }
      });
      // sebar efek booster yang ikut terkena (rantai ledakan)
      let more = true; const exploded = new Set();
      while (more) {
        more = false;
        [...kill].forEach(v => {
          if (exploded.has(v)) return; const r = Math.floor(v / N), c = v % N, t = S.g[r][c]; if (!t) return;
          if (t.k === K.H) { exploded.add(v); more = true; beam(r, c, 'h'); for (let k = 0; k < N; k++) if (live(r, k) && S.g[r][k]) kill.add(r * N + k); sfxBoom(); S.shake = Math.max(S.shake, 0.18); }
          else if (t.k === K.V) { exploded.add(v); more = true; beam(r, c, 'v'); for (let k = 0; k < N; k++) if (live(k, c) && S.g[k][c]) kill.add(k * N + c); sfxBoom(); S.shake = Math.max(S.shake, 0.18); }
          else if (t.k === K.B) { exploded.add(v); more = true; for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if (live(r + dr, c + dc) && S.g[r + dr][c + dc]) kill.add((r + dr) * N + c + dc); sfxBoom(); S.shake = Math.max(S.shake, 0.22); burst(r, c, '#fff2a8', 16, 6); }
          else if (t.k === K.R) { exploded.add(v); more = true; const tt = Math.floor(Math.random() * NF); for (let rr = 0; rr < N; rr++) for (let cc = 0; cc < N; cc++) if (S.g[rr][cc] && S.g[rr][cc].t === (S.g[r][c].t >= 0 ? S.g[r][c].t : tt)) kill.add(rr * N + cc); }
        });
      }
      // skor + kumpulkan + efek
      let n = 0;
      kill.forEach(v => {
        const r = Math.floor(v / N), c = v % N, t = S.g[r][c]; if (!t) return; n++;
        const f = FRUITS[t.t % NF]; burst(r, c, f.l, 6, 4); burst(r, c, f.c, 4, 3);
        if (S.L.collect && S.L.collect[t.t] != null) S.collected[t.t] = (S.collected[t.t] || 0) + 1;
        S.g[r][c] = null; t.dead = 1;
      });
      const gain = Math.round(n * 60 * (1 + 0.5 * (chain - 1)) + (n > 3 ? (n - 3) * 40 : 0));
      S.score += gain; if (n) { const any = [...kill][0]; floatTxt(Math.floor(any / N), any % N, '+' + gain, '#fff7b0'); }
      sfxPop(chain - 1); buzz(chain > 1 ? 18 : 10); updHud();
      // munculkan booster baru
      make.forEach(m => { if (!live(m.r, m.c)) return; const t = mk(m.t, m.k); t.y = t.ay = m.r; t.x = t.ax = m.c; t.born = performance.now(); S.g[m.r][m.c] = t; sfxMake(); burst(m.r, m.c, '#ffffff', 12, 5); });
      kill.clear(); first = false;
      await sleep(260);
      await gravity();
    }
    S.combo = 0;
  }

  // jatuhkan buah, isi dari atas
  async function gravity() {
    const colors = S.L.colors;
    for (let c = 0; c < N; c++) {
      // kolom bisa punya lubang di tengah (sel diblokir): proses per segmen
      let r = N - 1;
      while (r >= 0) {
        if (S.hole[r][c]) { r--; continue; }
        // segmen dari r naik sampai lubang
        let top = r; while (top - 1 >= 0 && !S.hole[top - 1][c]) top--;
        // kumpulkan buah yang ada
        const items = []; for (let k = r; k >= top; k--) if (S.g[k][c]) items.push(S.g[k][c]);
        let w = r;
        items.forEach(t => { S.g[w][c] = t; t.ay = w; t.ax = c; w--; });
        let spawn = 0;
        for (let k = w; k >= top; k--) {
          const t = mk(rnd(colors)); S.g[k][c] = t; spawn++;
          t.y = top - spawn - 0.2; t.x = c; t.ay = k; t.ax = c;
        }
        // kosongkan sisanya
        for (let k = w; k >= top; k--) { /* diisi di atas */ }
        r = top - 1;
      }
    }
    await sleep(330);
  }

  async function afterTurn() {
    // cek menang / kalah
    const goalOk = S.score >= S.L.score && (!S.L.collect || Object.keys(S.L.collect).every(k => (S.collected[k] || 0) >= S.L.collect[k]));
    if (goalOk) {
      // sisa gerakan jadi bonus booster ledakan? sederhana: skor bonus
      const bonus = Math.max(0, S.moves) * 120; S.score += bonus; S.bonus = bonus; updHud(); return finish(true);
    }
    if (S.moves <= 0) { return finish(false); }
    // buntu? acak ulang
    if (!findHint(S.g)) { popup('Acak ulang!'); await sleep(350); shuffleBoard(); await sleep(400); }
    S.busy = false;
  }

  function stars() {
    const t = S.score / S.L.score; let s = 1; if (t >= 1.35) s = 2; if (t >= 1.8) s = 3; return s;
  }
  function finish(win) {
    S.busy = true; S.over = true; S.won = win;
    if (win) {
      sfxWin(); buzz([30, 40, 30]);
      const st = stars(); const prev = prog.stars[S.lvl] || 0;
      if (st > prev) { prog.total += (st - prev); prog.stars[S.lvl] = st; }
      if (S.lvl >= prog.unlocked && S.lvl < MAX_LEVEL) prog.unlocked = S.lvl + 1;
      const b = parseInt(lsGet(LS.best, '0'), 10) || 0; if (S.score > b) lsSet(LS.best, String(S.score));
      saveProg(); refreshCard();
    } else { sfxLose(); buzz(80); }
    setTimeout(() => { if (S.open && S.over) showOv(win ? 'win' : 'lose'); }, 650);
  }

  // ---------- HUD ----------
  function goalText() {
    const t = ['Skor ' + S.L.score]; return t.join(' · ');
  }
  function updHud() {
    $('zf-lv').textContent = 'LEVEL ' + S.lvl;
    $('zf-score').textContent = String(Math.round(S.disp));
    $('zf-moves').textContent = String(Math.max(0, S.moves));
    $('zf-mv').classList.toggle('low', S.moves <= 5);
    $('zf-goal').textContent = 'Target skor ' + S.L.score;
    const f = Math.min(1, S.score / (S.L.score * 1.8)); $('zf-fill').style.width = (f * 100) + '%';
    [['zf-s1', 1 / 1.8 * 0 + (S.L.score / (S.L.score * 1.8))], ['zf-s2', 1.35 / 1.8], ['zf-s3', 1]].forEach(([id, pos]) => { const e = $(id); e.style.left = (pos * 100) + '%'; e.classList.toggle('on', S.score >= S.L.score * (id === 'zf-s1' ? 1 : id === 'zf-s2' ? 1.35 : 1.8)); });
    const col = $('zf-col'); const L2 = S.L.collect;
    if (!L2) { if (col.innerHTML) col.innerHTML = ''; return; }
    const sig = Object.keys(L2).map(k => k + ':' + Math.min(L2[k], S.collected[k] || 0)).join('|');
    if (col.dataset.sig === sig) return; col.dataset.sig = sig;
    col.innerHTML = '';
    Object.keys(L2).forEach(k => {
      const have = Math.min(L2[k], S.collected[k] || 0), ok = have >= L2[k];
      const chip = document.createElement('div'); chip.className = 'zf-chip' + (ok ? ' ok' : '');
      const ic = document.createElement('canvas'); ic.width = ic.height = 52; const x = ic.getContext('2d'); x.translate(26, 26); drawFruit(x, +k, 20);
      chip.appendChild(ic); const sp = document.createElement('span'); sp.textContent = ok ? '✓' : have + '/' + L2[k]; chip.appendChild(sp); col.appendChild(chip);
    });
  }

  // ---------- render ----------
  function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function drawBoard(now) {
    const ctx = g2; ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.clearRect(0, 0, L.w, L.h);
    if (S.scr !== 'play' || !S.g) return;
    let sx = 0, sy = 0; if (S.shake > 0) { sx = (Math.random() - .5) * S.shake * 14; sy = (Math.random() - .5) * S.shake * 14; }
    ctx.save(); ctx.translate(sx, sy);
    const cs = L.cell;
    // papan: sel gelap kotak-kotak
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      if (S.hole[r][c]) continue;
      ctx.fillStyle = (r + c) % 2 ? 'rgba(18,60,90,.9)' : 'rgba(26,76,108,.9)';
      ctx.fillRect(L.ox + c * cs, L.oy + r * cs, cs, cs);
    }
    // bingkai emas tipis di sekeliling sel yang aktif
    ctx.strokeStyle = '#b98a2a'; ctx.lineWidth = 3;
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      if (S.hole[r][c]) continue; const x = L.ox + c * cs, y = L.oy + r * cs;
      ctx.beginPath();
      if (!live(r - 1, c)) { ctx.moveTo(x, y); ctx.lineTo(x + cs, y); }
      if (!live(r + 1, c)) { ctx.moveTo(x, y + cs); ctx.lineTo(x + cs, y + cs); }
      if (!live(r, c - 1)) { ctx.moveTo(x, y); ctx.lineTo(x, y + cs); }
      if (!live(r, c + 1)) { ctx.moveTo(x + cs, y); ctx.lineTo(x + cs, y + cs); }
      ctx.stroke();
    }
    // pilihan
    const selC = S.sel || (S.drag && S.drag.from);
    if (selC) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(L.ox + selC[1] * cs, L.oy + selC[0] * cs, cs, cs); ctx.strokeRect(L.ox + selC[1] * cs + 1.5, L.oy + selC[0] * cs + 1.5, cs - 3, cs - 3); }
    // hint berkedip
    if (S.hint && !S.busy) {
      const p = 0.5 + 0.5 * Math.sin(now / 160);
      S.hint.forEach(([r, c]) => { ctx.fillStyle = 'rgba(255,240,120,' + (0.15 + p * 0.3) + ')'; ctx.fillRect(L.ox + c * cs, L.oy + r * cs, cs, cs); });
    }
    // buah
    const size = Math.round(cs * 1.05 * DPR / 4) * 4;
    ctx.save(); ctx.beginPath();
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (!S.hole[r][c]) ctx.rect(L.ox + c * cs - 2, L.oy + r * cs - 2, cs + 4, cs + 4);
    ctx.clip();
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const t = S.g[r][c]; if (!t) continue;
      const x = L.ox + t.x * cs + cs / 2, y = L.oy + t.y * cs + cs / 2;
      if (t.y < -0.5 + 0 && false) continue;
      ctx.save(); ctx.translate(x, y);
      let sc = 1; if (t.born) { const a = Math.min(1, (now - t.born) / 260); sc = 0.4 + 0.6 * (1 - Math.pow(1 - a, 3)) * 1 + Math.sin(a * Math.PI) * 0.2; if (a >= 1) t.born = 0; }
      if (S.sel && S.sel[0] === r && S.sel[1] === c) sc *= 1.08 + 0.04 * Math.sin(now / 110);
      if (t.k) sc *= 1 + 0.035 * Math.sin(now / 220 + r + c);
      ctx.scale(sc, sc);
      // bayangan
      ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.beginPath(); ctx.ellipse(0, cs * .34, cs * .3, cs * .09, 0, 0, 7); ctx.fill();
      if (t.k === K.R) {
        // buah pelangi: bola warna-warni
        const cols = ['#ff4d6d', '#ffb02e', '#ffe14d', '#47d16c', '#3fa0ff', '#a259ff'];
        cols.forEach((col, i) => { const a = i * 1.047 + now / 1200; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(Math.cos(a) * cs * .2, Math.sin(a) * cs * .2, cs * .2, 0, 7); ctx.fill(); });
        ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.arc(-cs * .1, -cs * .12, cs * .08, 0, 7); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, cs * .42 + Math.sin(now / 200) * 1.5, 0, 7); ctx.stroke();
      } else {
        ctx.drawImage(sprite(t.t % NF, size), -cs * .525, -cs * .525, cs * 1.05, cs * 1.05);
        if (t.k) {
          // lencana booster
          ctx.globalAlpha = .95; ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(2, cs * .06); ctx.fillStyle = 'rgba(255,255,255,.9)';
          if (t.k === K.H || t.k === K.V) {
            const h = t.k === K.H; ctx.fillStyle = 'rgba(255,255,255,.92)';
            ctx.save(); if (!h) ctx.rotate(1.5708);
            ctx.beginPath(); ctx.moveTo(-cs * .42, 0); ctx.lineTo(-cs * .2, -cs * .12); ctx.lineTo(-cs * .2, cs * .12); ctx.closePath(); ctx.fill();
            ctx.beginPath(); ctx.moveTo(cs * .42, 0); ctx.lineTo(cs * .2, -cs * .12); ctx.lineTo(cs * .2, cs * .12); ctx.closePath(); ctx.fill(); ctx.restore();
            ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.beginPath(); ctx.arc(0, 0, cs * .44, 0, 7); ctx.stroke();
          } else if (t.k === K.B) {
            ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = Math.max(2, cs * .05);
            const p = 0.5 + 0.5 * Math.sin(now / 150); ctx.beginPath(); ctx.arc(0, 0, cs * (.4 + p * .06), 0, 7); ctx.stroke();
            ctx.fillStyle = '#fff'; for (let i = 0; i < 6; i++) { const a = i * 1.047 + now / 500; ctx.beginPath(); ctx.arc(Math.cos(a) * cs * .42, Math.sin(a) * cs * .42, cs * .035, 0, 7); ctx.fill(); }
          }
          ctx.globalAlpha = 1;
        }
      }
      ctx.restore();
    }
    ctx.restore();
    // balok sinar garis
    fx.beams.forEach(b => {
      const a = 1 - b.t / b.life; ctx.save(); ctx.globalAlpha = Math.max(0, a); const gr = b.dir === 'h' ? ctx.createLinearGradient(0, b.y - cs * .5, 0, b.y + cs * .5) : ctx.createLinearGradient(b.x - cs * .5, 0, b.x + cs * .5, 0);
      gr.addColorStop(0, 'rgba(120,200,255,0)'); gr.addColorStop(.5, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(120,200,255,0)');
      ctx.fillStyle = gr; if (b.dir === 'h') ctx.fillRect(L.ox, b.y - cs * .5, cs * N, cs); else ctx.fillRect(b.x - cs * .5, L.oy, cs, cs * N); ctx.restore();
    });
    // partikel
    fx.parts.forEach(p => { const a = 1 - p.t / p.life; ctx.globalAlpha = Math.max(0, a); ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (0.4 + a * 0.6), 0, 7); ctx.fill(); });
    ctx.globalAlpha = 1;
    // teks melayang
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    fx.floats.forEach(f => { const a = f.t / f.life; ctx.globalAlpha = Math.max(0, 1 - a * a); ctx.font = '900 ' + Math.round(cs * .46) + 'px "Plus Jakarta Sans",system-ui,sans-serif'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(120,50,0,.85)'; ctx.fillStyle = f.col; const y = f.y - a * cs * 1.1; ctx.strokeText(f.txt, f.x, y); ctx.fillText(f.txt, f.x, y); });
    ctx.globalAlpha = 1; ctx.restore();
  }

  function loop(now) {
    animRAF = 0; if (!S.open) return;
    const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
    // gerak buah menuju posisi target
    if (S.g) {
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        const t = S.g[r][c]; if (!t) continue;
        const dy = t.ay - t.y, dx = t.ax - t.x;
        if (Math.abs(dx) > 0.001) { t.x += dx * Math.min(1, dt * 22); if (Math.abs(t.ax - t.x) < 0.01) t.x = t.ax; }
        if (Math.abs(dy) > 0.001) {
          if (dy > 0 && Math.abs(dy) > 0.3 && t.vy !== undefined) { t.vy = (t.vy || 0) + dt * 70; t.y = Math.min(t.ay, t.y + t.vy * dt); if (t.y >= t.ay) { t.y = t.ay; t.vy = 0; } }
          else { t.y += dy * Math.min(1, dt * 22); if (Math.abs(t.ay - t.y) < 0.01) { t.y = t.ay; t.vy = 0; } }
        }
      }
    }
    // partikel
    for (let i = fx.parts.length - 1; i >= 0; i--) { const p = fx.parts[i]; p.t += dt; if (p.t >= p.life) { fx.parts.splice(i, 1); continue; } p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
    for (let i = fx.floats.length - 1; i >= 0; i--) { const f = fx.floats[i]; f.t += dt; if (f.t >= f.life) fx.floats.splice(i, 1); }
    for (let i = fx.beams.length - 1; i >= 0; i--) { const b = fx.beams[i]; b.t += dt; if (b.t >= b.life) fx.beams.splice(i, 1); }
    if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * 1.6);
    // skor berjalan
    if (S.disp !== S.score) { const d = S.score - S.disp; S.disp += Math.sign(d) * Math.max(1, Math.abs(d) * Math.min(1, dt * 8)); if (Math.abs(S.score - S.disp) < 1) S.disp = S.score; $('zf-score').textContent = String(Math.round(S.disp)); }
    // hint setelah diam beberapa detik
    if (S.scr === 'play' && !S.busy && !S.over && !S.ov && !S.hint && now - S.lastAct > 5000) { S.hint = findHint(S.g); }
    drawBoard(now);
    animRAF = requestAnimationFrame(loop);
  }

  // ---------- input ----------
  const pt = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  function cellAt(x, y) { const c = Math.floor((x - L.ox) / L.cell), r = Math.floor((y - L.oy) / L.cell); return live(r, c) ? [r, c] : null; }
  cv.addEventListener('pointerdown', e => {
    if (!S.open || S.scr !== 'play' || S.busy || S.over || S.ov) return;
    e.preventDefault(); const [x, y] = pt(e), cl = cellAt(x, y); if (!cl) return;
    try { cv.setPointerCapture(e.pointerId); } catch (x2) {}
    S.lastAct = performance.now(); S.hint = null;
    if (S.sel && (Math.abs(S.sel[0] - cl[0]) + Math.abs(S.sel[1] - cl[1])) === 1) { const a = S.sel; S.sel = null; S.drag = null; trySwap(a, cl); return; }
    S.sel = cl; sfxSel(); S.drag = { id: e.pointerId, x, y, from: cl };
  });
  cv.addEventListener('pointermove', e => {
    const d = S.drag; if (!d || e.pointerId !== d.id || S.busy) return; e.preventDefault();
    const [x, y] = pt(e), dx = x - d.x, dy = y - d.y, th = L.cell * 0.4;
    if (Math.abs(dx) < th && Math.abs(dy) < th) return;
    let to; if (Math.abs(dx) > Math.abs(dy)) to = [d.from[0], d.from[1] + (dx > 0 ? 1 : -1)]; else to = [d.from[0] + (dy > 0 ? 1 : -1), d.from[1]];
    const from = d.from; S.drag = null; S.sel = null; try { cv.releasePointerCapture(e.pointerId); } catch (x2) {}
    if (live(to[0], to[1])) trySwap(from, to);
  });
  function up(e) { const d = S.drag; if (!d || e.pointerId !== d.id) return; S.drag = null; try { cv.releasePointerCapture(e.pointerId); } catch (x) {} }
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);

  // ---------- overlay: peta level, jeda, menang, kalah ----------
  function showOv(kind) {
    S.ov = kind;
    if (!kind) { ov.classList.remove('on'); ov.innerHTML = ''; return; }
    let h = '';
    if (kind === 'map') {
      let cells = ''; for (let i = 1; i <= MAX_LEVEL; i++) {
        const lock = i > prog.unlocked, st = prog.stars[i] || 0;
        cells += '<button type="button" class="zf-lvb' + (lock ? ' lock' : (i === prog.unlocked ? ' cur' : '')) + '" data-a="play" data-n="' + i + '">' + (lock ? '🔒' : i) + (lock ? '' : '<small>' + '★'.repeat(st) + '☆'.repeat(3 - st) + '</small>') + '</button>';
      }
      h = '<div class="zf-pn"><div class="zf-em">🍓</div><h3>Z Fruit</h3><div class="zf-info">Total bintang <b>' + prog.total + '</b> · Level terbuka <b>' + prog.unlocked + '</b></div><div class="zf-sc"><div class="zf-map">' + cells + '</div></div>' +
        '<button class="zf-b alt" data-a="exit" type="button">Keluar</button></div>';
    } else if (kind === 'pause') {
      h = '<div class="zf-pn"><div class="zf-em">⏸️</div><h3>Jeda</h3>' +
        '<div class="zf-row"><span>Suara</span><button class="zf-sw' + (SND ? ' on' : '') + '" data-a="snd" type="button" aria-label="Suara"></button></div>' +
        '<div class="zf-row"><span>Getar</span><button class="zf-sw' + (VIB ? ' on' : '') + '" data-a="vib" type="button" aria-label="Getar"></button></div>' +
        '<button class="zf-b" data-a="resume" type="button">Lanjut main</button><button class="zf-b alt" data-a="restart" type="button">Ulang level</button><button class="zf-b dim" data-a="map" type="button">Pilih level</button></div>';
    } else if (kind === 'win') {
      const st = stars(), nx = S.lvl < MAX_LEVEL;
      h = '<div class="zf-pn"><div class="zf-em">🎉</div><h3>Level ' + S.lvl + ' selesai!</h3><div class="zf-stars">' + [1, 2, 3].map(i => '<span data-s="' + i + '">⭐</span>').join('') + '</div>' +
        '<div class="zf-info">Skor <b>' + Math.round(S.score) + '</b>' + (S.bonus ? ' · bonus sisa gerak <b>+' + S.bonus + '</b>' : '') + '</div>' +
        (nx ? '<button class="zf-b" data-a="next" type="button">Level berikutnya</button>' : '<div class="zf-info">Kamu tamatkan semua level! 🏆</div>') +
        '<button class="zf-b alt" data-a="restart" type="button">Main lagi</button><button class="zf-b dim" data-a="map" type="button">Pilih level</button></div>';
    } else if (kind === 'lose') {
      h = '<div class="zf-pn"><div class="zf-em">😢</div><h3>Gerak habis</h3><div class="zf-info">Skor <b>' + Math.round(S.score) + '</b> dari target <b>' + S.L.score + '</b></div>' +
        '<button class="zf-b" data-a="restart" type="button">Coba lagi</button><button class="zf-b dim" data-a="map" type="button">Pilih level</button></div>';
    }
    ov.innerHTML = h; ov.classList.add('on');
    if (kind === 'win') { const st = stars(); ov.querySelectorAll('.zf-stars span').forEach((s, i) => { if (i < st) setTimeout(() => { s.classList.add('on'); beep(700 + i * 160, .15, 'triangle', .05); }, 300 + i * 320); }); }
  }
  ov.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a;
    if (a === 'snd') { SND = !SND; lsSet(LS.snd, SND ? '1' : '0'); b.classList.toggle('on', SND); if (SND) sfxSel(); }
    else if (a === 'vib') { VIB = !VIB; lsSet(LS.vib, VIB ? '1' : '0'); b.classList.toggle('on', VIB); if (VIB) buzz(30); }
    else if (a === 'play') { const n = +b.dataset.n; if (n <= prog.unlocked) startLevel(n); else { sfxBad(); } }
    else if (a === 'resume') showOv(null);
    else if (a === 'restart') startLevel(S.lvl);
    else if (a === 'next') startLevel(Math.min(MAX_LEVEL, S.lvl + 1));
    else if (a === 'map') { S.scr = 'map'; showOv('map'); }
    else if (a === 'exit') closeGame();
  });
  $('zf-menu').addEventListener('click', e => { e.stopPropagation(); if (S.scr === 'play' && !S.over && !S.busy) showOv('pause'); else if (S.scr === 'play' && !S.over && S.busy) { /* tunggu animasi */ } });

  function startLevel(n) {
    S.lvl = n; S.L = levelDef(n); S.scr = 'play'; S.score = 0; S.disp = 0; S.moves = S.L.moves; S.collected = {}; S.over = false; S.won = false; S.bonus = 0;
    S.busy = false; S.sel = null; S.drag = null; S.hint = null; S.combo = 0; S.lastAct = performance.now(); S.shake = 0;
    fx.parts.length = 0; fx.floats.length = 0; fx.beams.length = 0;
    $('zf-col').dataset.sig = '';
    showOv(null); fit(); newBoard(S.L); updHud(); popup('Level ' + n);
  }

  // ---------- buka / tutup ----------
  function openGame() {
    if (S.open) return;
    S.open = true; ui.classList.add('on'); fit();
    S.scr = 'map'; S.g = null; S.L = levelDef(prog.unlocked);
    showOv('map'); startLoop();
  }
  function closeGame() {
    if (!S.open) return;
    S.open = false; S.drag = null; ui.classList.remove('on'); showOv(null); stopLoop(); refreshCard();
  }
  window.lnZFruitBack = () => {
    if (!S.open) return false;
    if (S.ov === 'pause') showOv(null);
    else if (S.ov === 'map') closeGame();
    else if (S.ov) { S.scr = 'map'; showOv('map'); }
    else if (S.scr === 'play' && !S.over && !S.busy) showOv('pause');
    else if (S.scr === 'play' && S.busy && !S.over) { /* sedang animasi, abaikan */ }
    else closeGame();
    return true;
  };
  window.addEventListener('keydown', e => {
    if (!S.open) return;
    if (e.key === 'Escape') { e.preventDefault(); window.lnZFruitBack(); }
  }, true);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopLoop(); else if (S.open) startLoop(); });

  // ---------- kartu masuk di dalam room ----------
  function refreshCard() {
    const c = $('zf-card'); if (!c) return;
    const tx = c.querySelector('small'), m = c.querySelector('.gg-meta');
    tx.textContent = prog.total > 0 ? 'Level ' + prog.unlocked + ' terbuka · ' + prog.total + ' bintang. Cocokkan buah, ledakkan booster!' : 'Cocokkan 3 buah atau lebih, buat booster, selesaikan 30 level. Main sendiri.';
    if (m) { const t = prog.total > 0 ? 'Solo · Level ' + prog.unlocked + ' · ⭐ ' + prog.total : 'Solo · 30 level'; if (m.textContent !== t) m.textContent = t; }
  }
  function ensureCard() {
    if ($('zf-card')) { refreshCard(); return; }
    const ra = $('room-active-area'); if (!ra || !ra.firstElementChild) return;
    const c = document.createElement('div'); c.id = 'zf-card';
    c.innerHTML = '<span class="ic">🍓</span><span class="tx"><b>Z Fruit</b><small></small></span><button type="button">Main</button>';
    const ref = $('bb-card') || $('ld-card') || ra.firstElementChild; ref.insertAdjacentElement('afterend', c);
    c.querySelector('button').addEventListener('click', openGame);
    refreshCard();
  }
  lnPoll(ensureCard, 1500); ensureCard();
})();
