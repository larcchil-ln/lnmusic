/* LNMusic — Air Hockey: duel puck berdua realtime di dalam voice room Bareng (+ mode latihan lawan Bot).
   Gaya neon glass: separuh meja biru, separuh merah, puck bercahaya, pemukul glossy, kartu skor di tengah.
   Arsitektur jaringan (autoritatif):
     - Pengundang = "host game" (role 0, merah). Dia yang menjalankan fisika puck 60 Hz dan mengirim snapshot ~30 Hz.
     - Penerima = role 1 (biru). Dia mengirim posisi pemukulnya ~30 Hz, memprediksi puck secara lokal
       (tabrakan dengan pemukul sendiri terasa instan), lalu dikoreksi halus oleh snapshot (RTT diukur otomatis).
     - Layar penerima diputar 180° sehingga SELALU melihat dirinya di bawah.
   Pesan type "HOCKEY" otomatis diteruskan host room ke semua peserta (sama seperti game lain).
   Semua grafis digambar sendiri (canvas), tanpa aset luar. Suara room tetap nyala selama game terbuka. */
(function () {
  'use strict';
  if (window.__lnHockey) return; window.__lnHockey = 1;

  const $ = id => document.getElementById(id);
  const peerOpen = () => { try { return connections.filter(c => c.open); } catch (e) { return []; } };
  const myId = () => { try { return peer.id || ''; } catch (e) { return ''; } };
  const myName = () => { try { return String(myDisplayName || 'Pemain').slice(0, 14); } catch (e) { return 'Pemain'; } };
  const toast = t => { try { showToast(t); } catch (e) {} };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const r1 = v => Math.round(v * 10) / 10;
  // vol = pesan beruntun (posisi/snapshot): dilewati kalau antrean kirim sedang penuh, supaya tidak menumpuk & lag
  const send = (m, vol) => {
    m.type = 'HOCKEY'; m.from = myId();
    peerOpen().forEach(c => { try { if (vol && c.dataChannel && c.dataChannel.bufferedAmount > 14000) return; c.send(m); } catch (e) {} });
  };

  // ---------- dunia (SAMA di semua perangkat; koordinat = sudut pandang host game) ----------
  const W = 360, H = 640, PR = 15, MR = 31, GW = 138, GL = (W - GW) / 2, GR = (W + GW) / 2, POST = 6;
  const WIN = 7, MAXV = 22, WALL_E = 0.93, PAD_E = 0.92, SUB = 3, STEP = 1000 / 60, FRIC = Math.pow(0.9988, 1 / SUB);
  const CNT = 1800, GOALMS = 1700, POSTS = [[GL, 0], [GR, 0], [GL, H], [GR, H]];
  const COL = [
    { a: '#ff7b82', b: '#d72638', c: '#7d1223', glow: '255,70,95', hex: '#ff4d68' },    // role 0 = merah (bawah bagi host game)
    { a: '#9bd6ff', b: '#2f86e8', c: '#123b86', glow: '70,150,255', hex: '#4aa3ff' }     // role 1 = biru
  ];

  // ---------- state ----------
  const S = {
    open: false, phase: 'idle',               // idle | wait | joining | count | play | goal | end
    ov: null, invite: null, opp: null, role: 0, bot: false, names: ['', ''], score: [0, 0], rid: 1,
    countEnd: 0, goalEnd: 0, goAt: 0, goalRole: -1, winner: -1, note: '', seen: {}, joinT: 0, waitT: 0,
    last: 0, rm: [false, false], lastSeq: -1, rtt: 120, echoTs: 0, sv: 0, help: false
  };
  const P = { x: W / 2, y: H / 2, vx: 0, vy: 0, vis: true, tr: [] };
  const mkPad = r => { const y = r ? H * 0.14 : H * 0.86; return { x: W / 2, y, sx: W / 2, sy: y, vx: 0, vy: 0, tx: W / 2, ty: y }; };
  const PD = [mkPad(0), mkPad(1)];
  const FX = { rings: [], parts: [], flash: 0, flashRole: 0, shake: 0 };
  let aiAim = 0, nf = 0, lastPd = '', seq = 0, echoAt = 0; const lastHitAt = [0, 0];

  const inMatch = () => ['count', 'play', 'goal'].includes(S.phase);
  const online = () => !S.bot && !!S.opp;
  const to = () => S.opp ? S.opp.id : undefined;

  // ---------- suara ----------
  let AC = null, SND = true; try { SND = localStorage.getItem('ln_hockey_snd') !== '0'; } catch (e) {}
  function beep(f, d, type, v, toF, delay) {
    if (!SND) return;
    try {
      AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume();
      const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime + (delay || 0);
      o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (toF) o.frequency.exponentialRampToValueAtTime(toF, t + d);
      g.gain.setValueAtTime(v || 0.05, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + d + 0.02);
    } catch (e) {}
  }
  const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };
  const sfx = {
    hit: s => beep(180 + Math.min(s, 22) * 11, 0.11, 'triangle', 0.05 + Math.min(s, 22) * 0.003, 90),
    wall: s => beep(300 + Math.min(s, 20) * 6, 0.05, 'sine', 0.025 + Math.min(s, 20) * 0.0015, 180),
    tick: () => beep(520, 0.1, 'square', 0.03),
    go: () => beep(880, 0.28, 'square', 0.04, 1320),
    goalWin: () => [523, 659, 784, 1047].forEach((f, i) => beep(f, 0.2, 'triangle', 0.05, 0, i * 0.09)),
    goalLose: () => [392, 330, 262].forEach((f, i) => beep(f, 0.22, 'triangle', 0.045, 0, i * 0.11)),
    win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => beep(f, 0.3, 'triangle', 0.05, 0, i * 0.11)),
    lose: () => [330, 294, 262, 196].forEach((f, i) => beep(f, 0.32, 'triangle', 0.045, 0, i * 0.14))
  };

  // ---------- UI ----------
  const css = document.createElement('style');
  css.textContent = `
  #hk{position:fixed;inset:0;z-index:2147482000;display:none;flex-direction:column;color:#fff;font-family:"Plus Jakarta Sans",system-ui,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;
    background:radial-gradient(70% 55% at 0% 58%,rgba(32,104,255,.34),transparent 70%),radial-gradient(70% 55% at 100% 72%,rgba(255,56,86,.30),transparent 70%),linear-gradient(180deg,#10102f,#07071a 70%)}
  #hk.on{display:flex}
  .hk-top{flex:none;display:flex;align-items:center;gap:10px;padding:max(10px,env(safe-area-inset-top)) 14px 8px;min-height:56px}
  .hk-ib{flex:none;width:40px;height:40px;border-radius:50%;border:0;background:rgba(255,255,255,.1);color:#fff;display:grid;place-items:center;cursor:pointer;padding:0;touch-action:manipulation;transition:transform .12s,background .15s}
  .hk-ib:active{transform:scale(.9);background:rgba(255,255,255,.18)}
  .hk-ib svg{width:20px;height:20px;stroke:currentColor;fill:none;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
  .hk-ttl{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
  .hk-ttl b{font-size:1.18rem;font-weight:800;letter-spacing:-.01em;line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .hk-ttl small{font-size:.7rem;font-weight:700;color:#a9afdc;letter-spacing:.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .hk-ttl small i{font-style:normal;display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:6px;background:#34d399;box-shadow:0 0 8px #34d399;vertical-align:1px}
  .hk-ttl small i.bad{background:#fbbf24;box-shadow:0 0 8px #fbbf24}.hk-ttl small i.off{background:#94a3b8;box-shadow:none}
  .hk-stage{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;padding:4px 12px max(10px,env(safe-area-inset-bottom))}
  .hk-rink{position:relative;flex:none;border-radius:30px;overflow:hidden;touch-action:none;cursor:crosshair;background:#141a44;
    box-shadow:0 0 0 3px rgba(176,186,255,.3),0 0 0 8px rgba(86,96,210,.12),-34px 0 90px -34px rgba(40,112,255,.7),34px 0 90px -34px rgba(255,64,96,.6),0 24px 60px -20px rgba(0,0,0,.7)}
  .hk-rink canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none}
  .hk-ov{position:absolute;inset:0;z-index:3;display:none;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:18px;text-align:center;background:rgba(7,8,28,.78);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);cursor:default}
  .hk-ov.on{display:flex}
  .hk-ov.fin{background:rgba(7,8,28,.6);backdrop-filter:blur(2px);-webkit-backdrop-filter:blur(2px)}
  .hk-ov .em{font-size:clamp(34px,10vw,52px);line-height:1;filter:drop-shadow(0 6px 18px rgba(120,150,255,.5))}
  .hk-ov h3{font-size:clamp(1.15rem,5.2vw,1.55rem);font-weight:800;letter-spacing:-.01em;line-height:1.2;margin:0}
  .hk-ov h3 em{font-style:normal;background:linear-gradient(90deg,#7cb8ff,#ff7d92);-webkit-background-clip:text;background-clip:text;color:transparent}
  .hk-ov p{margin:0;font-size:.84rem;line-height:1.5;color:#b9bfe6;max-width:30ch}
  .hk-ov p.note{color:#fbbf24;font-weight:700}
  .hk-ov .col{display:flex;flex-direction:column;gap:9px;width:min(100%,260px)}
  .hk-btn{height:46px;padding:0 20px;border-radius:999px;border:0;font:800 .9rem/1 "Plus Jakarta Sans",system-ui,sans-serif;color:#fff;cursor:pointer;touch-action:manipulation;transition:transform .12s,filter .15s}
  .hk-btn:active{transform:scale(.96)}
  .hk-btn.p{background:linear-gradient(100deg,#2f86e8,#d72638);box-shadow:0 8px 24px -8px rgba(215,38,56,.7),0 0 0 1px rgba(255,255,255,.18) inset}
  .hk-btn.s{background:rgba(255,255,255,.12);box-shadow:0 0 0 1px rgba(255,255,255,.14) inset}
  .hk-btn.g{background:transparent;color:#a9afdc;height:38px}
  .hk-btn[disabled]{opacity:.5;pointer-events:none}
  .hk-sp{width:30px;height:30px;border-radius:50%;border:3px solid rgba(255,255,255,.18);border-top-color:#7cb8ff;animation:hksp .8s linear infinite}@keyframes hksp{to{transform:rotate(360deg)}}
  .hk-sc{display:flex;align-items:center;gap:14px;font-weight:800;font-size:2.1rem;letter-spacing:-.02em}
  .hk-sc span{min-width:1.4ch}.hk-sc i{font-style:normal;font-size:.9rem;color:#8d93c8;font-weight:700}
  .hk-ft{flex:none;text-align:center;font-size:.72rem;font-weight:600;color:#8d93c8;padding:0 16px 6px}
  @media (max-height:560px){.hk-ft{display:none}.hk-top{min-height:44px;padding-top:max(6px,env(safe-area-inset-top))}.hk-ib{width:34px;height:34px}}
  #hk-card{display:flex;align-items:center;gap:14px;padding:14px 16px;border-radius:20px;background:linear-gradient(110deg,rgba(60,130,255,.2),rgba(255,70,100,.14));border:1px solid rgba(110,160,255,.38)}
  #lnGG #hk-card{align-items:stretch}
  #hk-card.pulse{animation:hkp 1.1s ease-in-out infinite}@keyframes hkp{50%{box-shadow:0 0 0 6px rgba(90,150,255,.25)}}
  #hk-card .ic{flex:none;width:46px;height:46px;border-radius:14px;display:grid;place-items:center;font-size:24px;background:linear-gradient(120deg,#2f86e8,#d72638)}
  #hk-card .tx{flex:1;min-width:0}#hk-card .tx b{display:block;font-size:.95rem;color:#fff}#hk-card .tx small{display:block;margin-top:2px;font-size:.74rem;color:#a1a1ab;line-height:1.4}
  #hk-card button{flex:none;height:38px;padding:0 18px;border-radius:999px;border:0;font-weight:800;font-size:.8rem;color:#fff;background:linear-gradient(100deg,#2f86e8,#d72638);cursor:pointer}`;
  document.head.appendChild(css);

  const ICO = {
    back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
    help: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.2.9-1.2 1.7M12 17h.01"/></svg>',
    on: '<svg viewBox="0 0 24 24"><path d="M11 5L6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.3 5.7a9 9 0 0 1 0 12.6"/></svg>',
    off: '<svg viewBox="0 0 24 24"><path d="M11 5L6 9H3v6h3l5 4z"/><path d="M22 9l-6 6M16 9l6 6"/></svg>'
  };
  const ui = document.createElement('div');
  ui.id = 'hk';
  ui.innerHTML =
    '<div class="hk-top"><button class="hk-ib" id="hk-x" type="button" aria-label="Kembali">' + ICO.back + '</button>' +
    '<div class="hk-ttl"><b>Air Hockey</b><small id="hk-sub"></small></div>' +
    '<button class="hk-ib" id="hk-snd" type="button" aria-label="Suara"></button>' +
    '<button class="hk-ib" id="hk-help" type="button" aria-label="Cara main">' + ICO.help + '</button></div>' +
    '<div class="hk-stage" id="hk-stage"><div class="hk-rink" id="hk-rink"><canvas id="hk-cv"></canvas><div class="hk-ov" id="hk-ov"></div></div></div>' +
    '<div class="hk-ft" id="hk-ft">Geser jarimu untuk menggerakkan pemukul · pertama cetak ' + WIN + ' gol menang</div>';
  document.body.appendChild(ui);
  const cv = $('hk-cv'), g = cv.getContext('2d'), ov = $('hk-ov'), rink = $('hk-rink'), subEl = $('hk-sub');
  const setSndIcon = () => { $('hk-snd').innerHTML = SND ? ICO.on : ICO.off; };
  setSndIcon();

  // ---------- ukuran & sprite (digambar sekali per ukuran) ----------
  let DPR = 1, SC = 1, bgC = null; const SPR = {};
  const rr = (x, px, py, w, h, r) => { x.beginPath(); if (x.roundRect) x.roundRect(px, py, w, h, r); else x.rect(px, py, w, h); };
  function fit() {
    const st = $('hk-stage'), r = st.getBoundingClientRect();
    const w = Math.max(120, r.width - 24), h = Math.max(160, r.height - 8);
    const rw = Math.floor(Math.min(w, h * W / H)), rh = Math.floor(rw * H / W);
    rink.style.width = rw + 'px'; rink.style.height = rh + 'px';
    DPR = Math.min(2.5, window.devicePixelRatio || 1);
    const cw = Math.max(2, Math.round(rw * DPR)), ch = Math.max(2, Math.round(rh * DPR));
    if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
    const sc = cw / W; if (Math.abs(sc - SC) > 0.001 || !bgC) { SC = sc; buildBG(); buildSprites(); }
  }
  function buildBG() {
    const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height;
    const x = c.getContext('2d'); x.scale(SC, SC);
    let gr = x.createLinearGradient(0, 0, 0, H / 2);                          // setengah atas = biru (role 1)
    gr.addColorStop(0, '#2068c4'); gr.addColorStop(0.6, '#1f4796'); gr.addColorStop(1, '#1c2f72'); x.fillStyle = gr; x.fillRect(0, 0, W, H / 2 + 1);
    gr = x.createLinearGradient(0, H / 2, 0, H);                              // setengah bawah = merah (role 0)
    gr.addColorStop(0, '#4d2150'); gr.addColorStop(0.5, '#7a2a4c'); gr.addColorStop(1, '#b13852'); x.fillStyle = gr; x.fillRect(0, H / 2, W, H / 2);
    let rg = x.createRadialGradient(W / 2, H * 0.12, 8, W / 2, H * 0.12, 230); rg.addColorStop(0, 'rgba(90,170,255,.34)'); rg.addColorStop(1, 'rgba(90,170,255,0)'); x.fillStyle = rg; x.fillRect(0, 0, W, H / 2);
    rg = x.createRadialGradient(W / 2, H * 0.9, 8, W / 2, H * 0.9, 230); rg.addColorStop(0, 'rgba(255,100,120,.32)'); rg.addColorStop(1, 'rgba(255,100,120,0)'); x.fillStyle = rg; x.fillRect(0, H / 2, W, H / 2);
    // garis & lingkaran tengah
    x.lineWidth = 2; const lg = x.createLinearGradient(0, 0, W, 0); lg.addColorStop(0, 'rgba(200,210,255,.15)'); lg.addColorStop(0.5, 'rgba(220,228,255,.75)'); lg.addColorStop(1, 'rgba(200,210,255,.15)');
    x.strokeStyle = lg; x.beginPath(); x.moveTo(0, H / 2); x.lineTo(W, H / 2); x.stroke();
    x.strokeStyle = 'rgba(255,255,255,.2)'; x.beginPath(); x.arc(W / 2, H / 2, 58, 0, Math.PI * 2); x.stroke();
    x.fillStyle = 'rgba(255,255,255,.28)'; x.beginPath(); x.arc(W / 2, H / 2, 4, 0, Math.PI * 2); x.fill();
    // busur gawang + garis gawang + tiang + jaring
    x.save(); x.shadowBlur = 12; x.lineWidth = 2.2;
    x.shadowColor = 'rgba(80,160,255,.9)'; x.strokeStyle = 'rgba(90,168,255,.8)'; x.beginPath(); x.arc(W / 2, 0, 112, 0, Math.PI); x.stroke();
    x.shadowColor = 'rgba(255,80,110,.9)'; x.strokeStyle = 'rgba(255,92,120,.8)'; x.beginPath(); x.arc(W / 2, H, 112, Math.PI, Math.PI * 2); x.stroke();
    x.lineWidth = 4.5; x.lineCap = 'round';
    x.shadowColor = '#4aa3ff'; x.strokeStyle = '#5db0ff'; x.beginPath(); x.moveTo(GL, 5); x.lineTo(GR, 5); x.stroke();
    x.shadowColor = '#ff4d68'; x.strokeStyle = '#ff6a82'; x.beginPath(); x.moveTo(GL, H - 5); x.lineTo(GR, H - 5); x.stroke();
    x.restore();
    x.strokeStyle = 'rgba(255,255,255,.2)'; x.lineWidth = 1.4;
    for (let px = GL + 7; px < GR - 3; px += 6) { x.beginPath(); x.moveTo(px, 0); x.lineTo(px, 13); x.moveTo(px, H); x.lineTo(px, H - 13); x.stroke(); }
    [[GL, 5, '#5db0ff'], [GR, 5, '#5db0ff'], [GL, H - 5, '#ff6a82'], [GR, H - 5, '#ff6a82']].forEach(p => {
      x.fillStyle = '#fff'; x.beginPath(); x.arc(p[0], p[1], 5.2, 0, Math.PI * 2); x.fill(); x.strokeStyle = p[2]; x.lineWidth = 2.2; x.stroke();
    });
    // titik pembuka
    x.strokeStyle = 'rgba(255,255,255,.34)'; x.lineWidth = 1.8;
    [[W * 0.2, H * 0.27], [W * 0.8, H * 0.27], [W * 0.2, H * 0.73], [W * 0.8, H * 0.73]].forEach(p => { x.beginPath(); x.arc(p[0], p[1], 5, 0, Math.PI * 2); x.stroke(); });
    // kilau kaca
    const sh = x.createLinearGradient(0, 0, W, H * 0.5); sh.addColorStop(0, 'rgba(255,255,255,.1)'); sh.addColorStop(0.45, 'rgba(255,255,255,0)'); x.fillStyle = sh; x.fillRect(0, 0, W, H);
    // bingkai dalam
    x.strokeStyle = 'rgba(255,255,255,.2)'; x.lineWidth = 2; rr(x, 3, 3, W - 6, H - 6, 28); x.stroke();
    bgC = c;
  }
  function mkSprite(rad, fn) {
    const pad = 28, s = Math.ceil((rad + pad) * 2 * SC), c = document.createElement('canvas'); c.width = s; c.height = s;
    const x = c.getContext('2d'); x.scale(SC, SC); x.translate(rad + pad, rad + pad); fn(x);
    return { c, off: rad + pad, w: s / SC };
  }
  function buildSprites() {
    SPR.puck = mkSprite(PR, x => {
      x.shadowColor = 'rgba(150,190,255,.95)'; x.shadowBlur = 18;
      let gr = x.createRadialGradient(-PR * 0.3, -PR * 0.35, 1, 0, 0, PR); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.45, '#bcd0ff'); gr.addColorStop(1, '#6f86d6');
      x.fillStyle = gr; x.beginPath(); x.arc(0, 0, PR, 0, Math.PI * 2); x.fill(); x.shadowBlur = 0;
      x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 1.6; x.beginPath(); x.arc(0, 0, PR - 1, 0, Math.PI * 2); x.stroke();
      x.strokeStyle = 'rgba(70,90,170,.55)'; x.lineWidth = 2; x.beginPath(); x.arc(0, 0, PR * 0.52, 0, Math.PI * 2); x.stroke();
      x.fillStyle = 'rgba(70,90,170,.55)'; x.beginPath(); x.arc(0, 0, 2.4, 0, Math.PI * 2); x.fill();
    });
    [0, 1].forEach(r => {
      const C = COL[r];
      SPR['pad' + r] = mkSprite(MR, x => {
        x.save(); x.shadowColor = 'rgba(' + C.glow + ',.75)'; x.shadowBlur = 20;
        let gr = x.createRadialGradient(-MR * 0.3, -MR * 0.4, 2, 0, 0, MR); gr.addColorStop(0, C.a); gr.addColorStop(0.55, C.b); gr.addColorStop(1, C.c);
        x.fillStyle = gr; x.beginPath(); x.arc(0, 0, MR, 0, Math.PI * 2); x.fill(); x.restore();
        x.strokeStyle = 'rgba(255,255,255,.88)'; x.lineWidth = 3; x.beginPath(); x.arc(0, 0, MR - 1.5, 0, Math.PI * 2); x.stroke();
        gr = x.createRadialGradient(-MR * 0.15, -MR * 0.2, 1, 0, 0, MR * 0.55); gr.addColorStop(0, C.a); gr.addColorStop(1, C.c);
        x.fillStyle = gr; x.beginPath(); x.arc(0, 0, MR * 0.52, 0, Math.PI * 2); x.fill();
        x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = 1.5; x.stroke();
        x.fillStyle = 'rgba(255,255,255,.6)'; x.beginPath(); x.ellipse(-MR * 0.3, -MR * 0.42, MR * 0.3, MR * 0.15, -0.6, 0, Math.PI * 2); x.fill();
      });
    });
  }
  window.addEventListener('resize', () => { if (S.open) fit(); });
  window.addEventListener('orientationchange', () => setTimeout(() => { if (S.open) fit(); }, 250));
  try { if (window.ResizeObserver) new ResizeObserver(() => { if (S.open) fit(); }).observe($('hk-stage')); } catch (e) {}
  try { document.fonts && document.fonts.load('800 20px "Plus Jakarta Sans"'); } catch (e) {}

  // ---------- fisika ----------
  function clampPad(role, x, y) {
    return { x: clamp(x, MR, W - MR), y: role === 0 ? clamp(y, H / 2 + MR, H - MR) : clamp(y, MR, H / 2 - MR) };
  }
  function movePad(p, maxStep, ease) {
    p.sx = p.x; p.sy = p.y;
    const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy);
    if (d > 0.01) { const st = Math.min(d * ease, maxStep); p.x += dx / d * st; p.y += dy / d * st; }
    p.vx = clamp(p.x - p.sx, -40, 40); p.vy = clamp(p.y - p.sy, -40, 40);
  }
  function simFrame(auth) {
    const ev = [];
    for (let i = 1; i <= SUB; i++) {
      const k = i / SUB, dt = 1 / SUB;
      P.x += P.vx * dt; P.y += P.vy * dt; P.vx *= FRIC; P.vy *= FRIC;
      if (P.x < PR) { P.x = PR; P.vx = Math.abs(P.vx) * WALL_E; ev.push({ t: 'wall', s: Math.abs(P.vx) }); }
      else if (P.x > W - PR) { P.x = W - PR; P.vx = -Math.abs(P.vx) * WALL_E; ev.push({ t: 'wall', s: Math.abs(P.vx) }); }
      if (!(P.x > GL && P.x < GR)) {
        if (P.y < PR) { P.y = PR; P.vy = Math.abs(P.vy) * WALL_E; ev.push({ t: 'wall', s: Math.abs(P.vy) }); }
        else if (P.y > H - PR) { P.y = H - PR; P.vy = -Math.abs(P.vy) * WALL_E; ev.push({ t: 'wall', s: Math.abs(P.vy) }); }
      }
      for (let q = 0; q < 4; q++) {
        const dx = P.x - POSTS[q][0], dy = P.y - POSTS[q][1], md = PR + POST, d = Math.hypot(dx, dy);
        if (d < md && d > 0.0001) {
          const nx = dx / d, ny = dy / d; P.x = POSTS[q][0] + nx * md; P.y = POSTS[q][1] + ny * md;
          const vn = P.vx * nx + P.vy * ny; if (vn < 0) { P.vx -= (1 + WALL_E) * vn * nx; P.vy -= (1 + WALL_E) * vn * ny; ev.push({ t: 'wall', s: -vn }); }
        }
      }
      for (let r = 0; r < 2; r++) {
        const p = PD[r], px = p.sx + (p.x - p.sx) * k, py = p.sy + (p.y - p.sy) * k;
        let dx = P.x - px, dy = P.y - py, d = Math.hypot(dx, dy); const md = PR + MR;
        if (d < md) {
          if (d < 0.001) { dx = 0; dy = r ? 1 : -1; d = 1; }
          const nx = dx / d, ny = dy / d; P.x = px + nx * md; P.y = py + ny * md;
          const vn = (P.vx - p.vx) * nx + (P.vy - p.vy) * ny;
          if (vn < 0) {
            P.vx -= (1 + PAD_E) * vn * nx; P.vy -= (1 + PAD_E) * vn * ny;
            let sp = Math.hypot(P.vx, P.vy); if (sp > MAXV) { P.vx *= MAXV / sp; P.vy *= MAXV / sp; sp = MAXV; }
            if (-vn > 1.2) ev.push({ t: 'hit', r, x: px + nx * MR, y: py + ny * MR, s: sp });
          }
        }
      }
    }
    if (auth) { if (P.y < -PR * 0.6) ev.push({ t: 'goal', w: 0 }); else if (P.y > H + PR * 0.6) ev.push({ t: 'goal', w: 1 }); }
    else P.y = clamp(P.y, -PR * 2, H + PR * 2);
    return ev;
  }

  // ---------- efek ----------
  function ring(x, y, col, big) { FX.rings.push({ x, y, r: 6, a: 0.85, col, d: big ? 2.6 : 1.7 }); if (FX.rings.length > 14) FX.rings.shift(); }
  function burst(x, y, cols, n, spd, life) {
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, s = (0.3 + Math.random()) * spd; FX.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, l: life * (0.6 + Math.random() * 0.6), m: life, c: cols[i % cols.length], s: 1.5 + Math.random() * 3 }); }
    if (FX.parts.length > 160) FX.parts.splice(0, FX.parts.length - 160);
  }
  function confetti(role) {
    const cols = [COL[role].hex, '#ffffff', '#ffd166', '#7cffb2', COL[role].a];
    for (let i = 0; i < 70; i++) FX.parts.push({ x: Math.random() * W, y: -10 - Math.random() * 120, vx: (Math.random() - 0.5) * 2.4, vy: 1.2 + Math.random() * 2.6, l: 160 + Math.random() * 60, m: 220, c: cols[i % cols.length], s: 2 + Math.random() * 3.4, g: 0.03 });
  }
  function handleEv(ev, now) {
    let hit = null, wall = null;
    for (const e of ev) {
      if (e.t === 'hit') {
        if (now - lastHitAt[e.r] < 110) continue; lastHitAt[e.r] = now;
        if (!hit || e.s > hit.s) hit = e; ring(e.x, e.y, COL[e.r].hex, e.s > 14); burst(e.x, e.y, [COL[e.r].a, '#fff'], 5, 2.2, 22); FX.shake = Math.max(FX.shake, Math.min(5, e.s * 0.22));
        if (S.bot && e.r === 1) aiAim = (Math.random() - 0.5) * 120; if (e.r === S.role) buzz(e.s > 14 ? 18 : 9);
      }
      else if (e.t === 'wall') { if (e.s > 3 && (!wall || e.s > wall.s)) wall = e; }
      else if (e.t === 'goal') onGoal(e.w, now);
    }
    if (hit) sfx.hit(hit.s); else if (wall) sfx.wall(wall.s);
  }

  // ---------- alur game ----------
  function resetPads() {
    PD.forEach((p, r) => { const y = r ? H * 0.14 : H * 0.86; p.x = p.sx = p.tx = W / 2; p.y = p.sy = p.ty = y; p.vx = p.vy = 0; });
  }
  function startCount(sv, now) {
    S.phase = 'count'; S.sv = sv; S.countEnd = now + CNT; S.goAt = 0; S.ov = null;
    P.x = W / 2; P.y = sv === 0 ? H * 0.64 : H * 0.36; P.vx = P.vy = 0; P.vis = true; P.tr = [];
    FX.flash = 0; lastCnt = 4; renderOv();
  }
  function beginMatch(oppId, oppName, role, sv, rid) {
    S.bot = !oppId; S.opp = oppId ? { id: oppId, name: String(oppName || 'Teman').slice(0, 14) } : null;
    S.role = role; S.rid = rid; S.score = [0, 0]; S.winner = -1; S.note = ''; S.rm = [false, false]; S.invite = null; S.help = false;
    S.names[role] = myName(); S.names[1 - role] = S.bot ? 'Bot' : S.opp.name; S.last = performance.now(); S.lastSeq = -1; S.rtt = 120;
    FX.rings = []; FX.parts = []; resetPads(); startCount(sv, performance.now()); refreshCard(); updateSub();
  }
  function onGoal(w, now) {
    if (S.phase !== 'play') return;
    S.score[w]++; S.phase = 'goal'; S.goalRole = w; S.goalEnd = now + GOALMS;
    goalFx(w);
    if (online()) send({ k: 'goal', to: to(), r: S.rid, w, s: S.score.slice() });
  }
  function goalFx(w) {
    P.vis = false; FX.flash = 1; FX.flashRole = w; FX.shake = 7;
    const gy = w === 0 ? 4 : H - 4; burst(clamp(P.x, GL, GR), gy, [COL[w].hex, COL[w].a, '#fff', '#ffd166'], 46, 4.4, 50);
    if (w === S.role) { sfx.goalWin(); buzz([30, 40, 70]); } else { sfx.goalLose(); buzz(60); }
  }
  function endMatch(w) {
    S.phase = 'end'; S.winner = w; S.rm = [false, false]; S.ov = null; P.vis = false;
    confetti(w); (w === S.role ? sfx.win : sfx.lose)(); if (w === S.role) buzz([40, 50, 40, 50, 120]);
    renderOv(); refreshCard();
  }
  function forfeit(msg) {
    if (!inMatch()) return;
    S.phase = 'end'; S.winner = S.role; S.note = msg; S.rm = [false, false]; S.ov = null; P.vis = false;
    confetti(S.role); sfx.win(); renderOv(); refreshCard();
  }
  function rematch() {                                           // dipanggil host game saat kedua pihak setuju
    S.rid++; const sv = Math.random() < 0.5 ? 0 : 1;
    send({ k: 'beg', to: to(), n: myName(), sv, rid: S.rid });
    beginMatch(S.opp.id, S.opp.name, 0, sv, S.rid);
  }

  // ---------- Bot ----------
  function aiThink() {
    const b = PD[1]; let tx = W / 2, ty = H * 0.15;
    if (S.phase === 'play') {
      const inMine = P.y < H * 0.52, sp = Math.hypot(P.vx, P.vy);
      if (inMine && sp < 15) {
        let dx = (W / 2 + aiAim) - P.x, dy = H - P.y; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
        const bx = clamp(P.x - dx * (PR + MR + 8), MR, W - MR), by = clamp(P.y - dy * (PR + MR + 8), MR, H / 2 - MR);
        if (Math.hypot(b.x - bx, b.y - by) > 26 && b.y > by - 6 && P.y > MR + 40) { tx = bx; ty = by; }
        else { tx = P.x + dx * 36; ty = P.y + dy * 36; }
      } else {
        tx = P.vy < -1 ? P.x : W / 2 + (P.x - W / 2) * 0.55; ty = H * 0.15 + (P.vy < -6 ? 0 : 14);
      }
    }
    const c = clampPad(1, tx, ty); b.tx = c.x; b.ty = c.y;
  }

  // ---------- loop ----------
  let acc = 0, lastT = 0, raf = 0, lastCnt = 4, nextSub = 0;
  function tick(now) {
    nf++;
    const ph = S.phase, me = PD[S.role], op = PD[1 - S.role];
    if (ph === 'count' || ph === 'play' || ph === 'goal') {
      movePad(me, 34, 1);
      if (S.role === 0) { if (S.bot) { aiThink(); movePad(op, 9.5, 1); } else movePad(op, 80, 0.4); }
      else movePad(op, 80, 0.45);
    }
    if (ph === 'count' && now >= S.countEnd) { S.phase = 'play'; S.goAt = now; sfx.go(); }
    if (S.phase === 'play') {
      const ev = simFrame(S.role === 0); handleEv(ev, now);
      if (P.vis) { const sp = Math.hypot(P.vx, P.vy); if (sp > 5) { P.tr.push({ x: P.x, y: P.y, s: sp }); if (P.tr.length > 9) P.tr.shift(); } else if (P.tr.length) P.tr.shift(); }
    } else if (P.tr.length) P.tr.shift();
    if (S.phase === 'goal' && S.role === 0 && now >= S.goalEnd) {
      const w = S.goalRole;
      if (S.score[w] >= WIN) { if (online()) send({ k: 'end', to: to(), r: S.rid, w, s: S.score.slice() }); endMatch(w); }
      else { const sv = 1 - w; if (online()) send({ k: 'cnt', to: to(), r: S.rid, sv }); startCount(sv, now); }
    }
    // jaringan
    if (online() && (S.phase === 'count' || S.phase === 'play' || S.phase === 'goal')) {
      if (S.role === 0) {
        if (nf % 2 === 0) send({ k: 'st', to: to(), r: S.rid, n: ++seq, x: r1(P.x), y: r1(P.y), vx: r1(P.vx), vy: r1(P.vy), ax: r1(PD[0].x), ay: r1(PD[0].y), e: S.echoTs, h: S.echoTs ? Math.round(now - echoAt) : 0, ph: S.phase === 'play' ? 1 : 0 }, true);
      } else if (nf % 2 === 0) {
        const key = r1(PD[1].x) + ',' + r1(PD[1].y);
        if (key !== lastPd || nf % 10 === 0) { lastPd = key; send({ k: 'pd', to: to(), r: S.rid, x: r1(PD[1].x), y: r1(PD[1].y), ts: Math.round(now) }, true); }
      }
      if (now - S.last > 7000) forfeit('Koneksi lawan terputus, kamu menang');
    }
  }
  function loop(now) {
    raf = 0; if (!S.open) return;
    const dt = Math.min(120, now - (lastT || now)); lastT = now; acc += dt;
    let n = 0; while (acc >= STEP && n < 6) { tick(now); acc -= STEP; n++; } if (n === 6) acc = 0;
    if (S.phase === 'wait' && now > S.waitT) { S.phase = 'idle'; S.note = 'Belum ada yang menerima ajakan.'; renderOv(); refreshCard(); }
    if (S.phase === 'joining' && now > S.joinT) { S.phase = 'idle'; S.note = 'Gagal tersambung. Coba lagi.'; renderOv(); }
    draw(now, acc / STEP, dt);
    raf = requestAnimationFrame(loop);
  }
  function startLoop() { if (!raf) { lastT = 0; acc = 0; raf = requestAnimationFrame(loop); } }

  // ---------- gambar ----------
  function drawCard(now) {
    const cw = 158, ch = 92, cx = W / 2, cy = H / 2, x0 = cx - cw / 2, y0 = cy - ch / 2, me = S.role, op = 1 - S.role;
    g.save(); g.fillStyle = 'rgba(9,11,36,.5)'; rr(g, x0, y0, cw, ch, 18); g.fill(); g.strokeStyle = 'rgba(255,255,255,.1)'; g.lineWidth = 1.2; g.stroke();
    const row = (role, y, mine) => {
      const tile = 32, tx = mine ? x0 + 11 : x0 + cw - 11 - tile;
      const gr = g.createLinearGradient(tx, y, tx, y + tile); gr.addColorStop(0, COL[role].a); gr.addColorStop(1, COL[role].b);
      g.fillStyle = gr; rr(g, tx, y, tile, tile, 9); g.fill();
      g.fillStyle = '#fff'; g.font = '800 19px "Plus Jakarta Sans",system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(S.score[role]), tx + tile / 2, y + tile / 2 + 1);
      const lx = mine ? tx + tile + 9 : tx - 9;
      g.textAlign = mine ? 'left' : 'right'; g.textBaseline = 'alphabetic'; g.fillStyle = 'rgba(255,255,255,.82)'; g.font = '800 9.5px "Plus Jakarta Sans",system-ui,sans-serif';
      let nm = String(S.names[role] || '').toUpperCase(); if (nm.length > 11) nm = nm.slice(0, 10) + '…'; g.fillText(nm, lx, y + 13);
      for (let i = 0; i < WIN; i++) { const px = mine ? lx + i * 10.5 : lx - 9 - i * 10.5; g.fillStyle = i < S.score[role] ? COL[role].hex : 'rgba(255,255,255,.2)'; rr(g, px, y + 19, 9, 3.2, 1.6); g.fill(); }
    };
    row(op, y0 + 8, false); row(me, y0 + ch - 8 - 32, true);
    g.restore();
  }
  function bigText(txt, y, size, col, a, sc) {
    g.save(); g.globalAlpha = clamp(a, 0, 1); g.translate(W / 2, y); g.scale(sc, sc); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '800 ' + size + 'px "Plus Jakarta Sans",system-ui,sans-serif'; g.lineWidth = size * 0.09; g.strokeStyle = 'rgba(8,10,40,.65)'; g.lineJoin = 'round'; g.strokeText(txt, 0, 0);
    g.shadowColor = col; g.shadowBlur = 26; g.fillStyle = '#fff'; g.fillText(txt, 0, 0); g.restore();
  }
  function draw(now, alpha, dt) {
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
    if (bgC) g.drawImage(bgC, 0, 0);
    let ox = 0, oy = 0; if (FX.shake > 0.25) { ox = (Math.random() - 0.5) * FX.shake; oy = (Math.random() - 0.5) * FX.shake; FX.shake *= 0.85; } else FX.shake = 0;
    const base = () => g.setTransform(SC, 0, 0, SC, ox * SC, oy * SC);
    base();
    // kartu skor (sudut pandang layar, tidak diputar)
    drawCard(now);
    // dunia (diputar 180° untuk role 1 supaya pemain selalu di bawah)
    g.save(); if (S.role === 1) { g.translate(W, H); g.rotate(Math.PI); }
    if (FX.flash > 0.01) {                                               // kilatan di gawang yang kebobolan
      const top = FX.flashRole === 0, gr = g.createLinearGradient(0, top ? 0 : H, 0, top ? H * 0.4 : H * 0.6);
      gr.addColorStop(0, 'rgba(' + COL[FX.flashRole].glow + ',' + (0.6 * FX.flash) + ')'); gr.addColorStop(1, 'rgba(' + COL[FX.flashRole].glow + ',0)');
      g.fillStyle = gr; g.fillRect(0, top ? 0 : H * 0.6, W, H * 0.4); FX.flash *= 0.94;
    }
    for (let i = FX.rings.length - 1; i >= 0; i--) {
      const q = FX.rings[i]; q.r += q.d * (dt / 16.7) * 2.2; q.a -= 0.035 * (dt / 16.7);
      if (q.a <= 0) { FX.rings.splice(i, 1); continue; }
      g.strokeStyle = q.col; g.globalAlpha = q.a; g.lineWidth = 2.4; g.beginPath(); g.arc(q.x, q.y, q.r, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1;
    }
    if (P.vis && P.tr.length > 1) {                                       // jejak puck
      for (let i = 0; i < P.tr.length; i++) { const t = P.tr[i], f = (i + 1) / P.tr.length; g.fillStyle = 'rgba(170,200,255,' + (0.05 + 0.2 * f * Math.min(1, t.s / 16)) + ')'; g.beginPath(); g.arc(t.x, t.y, PR * (0.45 + 0.5 * f), 0, Math.PI * 2); g.fill(); }
    }
    // bayangan & pemukul
    for (let r = 0; r < 2; r++) {
      const p = PD[r], spr = SPR['pad' + r]; if (!spr) continue;
      if (r === S.role) { g.fillStyle = 'rgba(' + COL[r].glow + ',.16)'; g.beginPath(); g.arc(p.x, p.y, MR + 9 + Math.sin(now / 260) * 1.5, 0, Math.PI * 2); g.fill(); }
      g.drawImage(spr.c, p.x - spr.off, p.y - spr.off, spr.w, spr.w);
    }
    if (P.vis && SPR.puck) {
      const k = S.phase === 'play' ? alpha : 0, px = clamp(P.x + P.vx * k, PR, W - PR), py = P.y + P.vy * k;
      g.drawImage(SPR.puck.c, px - SPR.puck.off, py - SPR.puck.off, SPR.puck.w, SPR.puck.w);
      if (S.phase === 'count') { g.strokeStyle = 'rgba(255,255,255,' + (0.35 + 0.25 * Math.sin(now / 150)) + ')'; g.lineWidth = 1.6; g.beginPath(); g.arc(px, py, PR + 7 + Math.sin(now / 200) * 2, 0, Math.PI * 2); g.stroke(); }
    }
    for (let i = FX.parts.length - 1; i >= 0; i--) {
      const q = FX.parts[i]; q.x += q.vx * (dt / 16.7); q.y += q.vy * (dt / 16.7); if (q.g) q.vy += q.g; else { q.vx *= 0.97; q.vy *= 0.97; } q.l -= dt / 16.7;
      if (q.l <= 0) { FX.parts.splice(i, 1); continue; }
      g.globalAlpha = clamp(q.l / q.m * 1.4, 0, 1); g.fillStyle = q.c; g.beginPath(); g.arc(q.x, q.y, q.s, 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = 1; g.restore(); base();
    // teks status (sudut pandang layar)
    if (S.phase === 'count') {
      const rem = S.countEnd - now, n = Math.max(1, Math.ceil(rem / (CNT / 3))), f = (rem % (CNT / 3)) / (CNT / 3);
      if (n !== lastCnt) { lastCnt = n; sfx.tick(); }
      bigText(String(n), H * 0.5 - 4, 112, 'rgba(120,170,255,.95)', 0.35 + f * 0.65, 0.8 + (1 - f) * 0.35);
      const mineServe = S.sv === S.role; bigText(mineServe ? 'Kamu servis' : (S.bot ? 'Bot servis' : 'Lawan servis'), H * 0.5 + 74, 17, 'rgba(255,255,255,.4)', 0.85, 1);
    } else if (S.phase === 'play' && S.goAt && now - S.goAt < 650) {
      const f = (now - S.goAt) / 650; bigText('GO!', H * 0.5 - 4, 96, 'rgba(120,255,190,.95)', 1 - f, 0.9 + f * 0.5);
    } else if (S.phase === 'goal') {
      const f = clamp((now - (S.goalEnd - GOALMS)) / 260, 0, 1), mineG = S.goalRole === S.role;
      bigText('GOAL!', H * 0.27, 78, 'rgba(' + COL[S.goalRole].glow + ',1)', f, 0.6 + f * 0.4);
      bigText(mineG ? 'Gol untukmu 🎉' : (S.names[S.goalRole] || 'Lawan') + ' mencetak gol', H * 0.27 + 54, 16, 'rgba(255,255,255,.4)', f, 1);
    }
  }

  // ---------- overlay menu ----------
  const btn = (a, label, cls, extra) => '<button class="hk-btn ' + (cls || 'p') + '" type="button" data-a="' + a + '"' + (extra || '') + '>' + label + '</button>';
  function renderOv() {
    let h = '';
    const ph = S.phase;
    if (S.help) {
      h = '<div class="em">🏒</div><h3>Cara <em>main</em></h3><p>Geser jarimu di layar untuk menggerakkan pemukul. Pukul puck ke gawang lawan (di atas), jaga gawangmu (di bawah).</p><p>Pemukul tidak bisa melewati garis tengah. Pertama yang cetak ' + WIN + ' gol menang. Suara room tetap nyala, ngobrol aja sambil main!</p><div class="col">' + btn('helpx', 'Mengerti', 'p') + '</div>';
    } else if (S.ov === 'confirm') {
      h = '<div class="em">⏸️</div><h3>Keluar dari game?</h3><p>' + (online() ? 'Lawanmu akan dianggap menang.' : 'Latihan akan dihentikan.') + '</p><div class="col">' + btn('stay', 'Lanjut main', 'p') + btn('quit', 'Keluar', 's') + '</div>';
    } else if (ph === 'idle') {
      const iv = S.invite;
      h = '<div class="em">🏒</div><h3>Air <em>Hockey</em></h3><p>' + (iv ? esc(iv.name) + ' mengajakmu duel Air Hockey!' : 'Duel puck berdua, realtime. Pertama yang cetak ' + WIN + ' gol menang.') + '</p>' +
        (S.note ? '<p class="note">' + esc(S.note) + '</p>' : '') +
        '<div class="col">' + (iv ? btn('acc', 'Terima ajakan', 'p') + btn('inv', 'Ajak ulang', 's') : btn('inv', 'Ajak teman di room', 'p')) + btn('bot', 'Latihan lawan Bot', 's') + btn('close', 'Tutup', 'g') + '</div>';
    } else if (ph === 'wait') {
      h = '<div class="hk-sp"></div><h3>Menunggu teman…</h3><p>Ajakan sudah dikirim ke semua orang di room. Game mulai begitu ada yang menerima.</p><div class="col">' + btn('cancel', 'Batal', 's') + '</div>';
    } else if (ph === 'joining') {
      h = '<div class="hk-sp"></div><h3>Menyambungkan…</h3>';
    } else if (ph === 'end') {
      const win = S.winner === S.role, rmMe = S.rm[S.role], rmOp = S.rm[1 - S.role];
      h = '<div class="em">' + (win ? '🏆' : '🥈') + '</div><h3>' + (win ? 'Kamu <em>menang!</em>' : esc(S.names[S.winner] || 'Lawan') + ' <em>menang</em>') + '</h3>' +
        '<div class="hk-sc"><span style="color:' + COL[S.role].a + '">' + S.score[S.role] + '</span><i>VS</i><span style="color:' + COL[1 - S.role].a + '">' + S.score[1 - S.role] + '</span></div>' +
        (S.note ? '<p class="note">' + esc(S.note) + '</p>' : (rmOp && !rmMe ? '<p class="note">' + esc(S.names[1 - S.role]) + ' ingin main lagi!</p>' : '')) +
        '<div class="col">' + (S.note ? '' : btn('rm', rmMe ? 'Menunggu lawan…' : 'Main lagi', 'p', rmMe && !S.bot ? ' disabled' : '')) + btn('close', 'Keluar', S.note ? 'p' : 's') + '</div>';
    }
    ov.innerHTML = h; ov.classList.toggle('on', !!h); ov.classList.toggle('fin', ph === 'end' && !S.help && S.ov !== 'confirm');
  }
  ov.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a;
    if (a === 'inv') invite();
    else if (a === 'acc') accept();
    else if (a === 'bot') { beginMatch(null, null, 0, Math.random() < 0.5 ? 0 : 1, S.rid + 1); }
    else if (a === 'cancel') { send({ k: 'cx' }); S.phase = 'idle'; renderOv(); refreshCard(); }
    else if (a === 'rm') {
      if (S.bot) { beginMatch(null, null, 0, Math.random() < 0.5 ? 0 : 1, S.rid + 1); return; }
      S.rm[S.role] = true; send({ k: 'rm', to: to(), r: S.rid }); if (S.role === 0 && S.rm[1]) rematch(); else renderOv();
    }
    else if (a === 'close') { if (S.invite && S.phase === 'end') S.invite = null; closeGame(true); }
    else if (a === 'stay') { S.ov = null; renderOv(); }
    else if (a === 'quit') closeGame(true);
    else if (a === 'helpx') { S.help = false; renderOv(); }
  });
  function invite() { send({ k: 'inv', n: myName() }); S.phase = 'wait'; S.waitT = performance.now() + 25000; S.invite = null; S.note = ''; S.help = false; renderOv(); refreshCard(); }
  function accept() {
    const iv = S.invite; if (!iv) return;
    send({ k: 'acc', to: iv.id, n: myName() }); S.phase = 'joining'; S.joinT = performance.now() + 5000; S.note = ''; renderOv();
  }
  function updateSub() {
    let h;
    if (S.bot) h = '<i class="off"></i>Latihan lawan Bot';
    else if (online() && inMatch()) h = S.role === 1 ? '<i class="' + (S.rtt > 220 ? 'bad' : '') + '"></i>Online · ' + Math.round(S.rtt) + ' ms' : '<i></i>Online · kamu host game';
    else if (S.phase === 'end' && S.opp) h = '<i class="off"></i>vs ' + esc(S.opp.name);
    else h = '<i class="off"></i>Arcade 1 lawan 1';
    if (subEl._h !== h) { subEl._h = h; subEl.innerHTML = h; }
  }
  setInterval(() => { if (S.open) updateSub(); }, 1000);

  // ---------- buka / tutup ----------
  function openGame(autoAccept) {
    S.open = true; ui.classList.add('on'); fit();
    if (S.phase !== 'idle' && S.phase !== 'end' && S.phase !== 'wait' && S.phase !== 'joining' && !inMatch()) S.phase = 'idle';
    renderOv(); updateSub(); startLoop();
    if (autoAccept && S.invite && (S.phase === 'idle' || S.phase === 'end')) accept();
    setTimeout(fit, 60);
  }
  function closeGame(force) {
    if (!S.open) return;
    if (!force && (inMatch() || S.ov === 'confirm')) { S.ov = 'confirm'; renderOv(); return; }
    if (inMatch() && online()) send({ k: 'bye', to: to(), r: S.rid });
    if (S.phase === 'wait') send({ k: 'cx' });
    S.open = false; S.phase = 'idle'; S.ov = null; S.opp = null; S.bot = false; S.score = [0, 0]; S.winner = -1; S.note = ''; S.help = false;
    FX.parts = []; FX.rings = []; P.vis = true; P.tr = []; resetPads();
    ui.classList.remove('on'); refreshCard();
  }
  window.lnHockeyBack = () => {
    if (!S.open) return false;
    if (S.help) { S.help = false; renderOv(); } else if (S.ov === 'confirm') { S.ov = null; renderOv(); } else closeGame(false);
    return true;
  };
  $('hk-x').addEventListener('click', e => { e.stopPropagation(); window.lnHockeyBack(); });
  $('hk-help').addEventListener('click', e => { e.stopPropagation(); S.help = !S.help; renderOv(); });
  $('hk-snd').addEventListener('click', e => { e.stopPropagation(); SND = !SND; try { localStorage.setItem('ln_hockey_snd', SND ? '1' : '0'); } catch (x) {} setSndIcon(); if (SND) sfx.tick(); });

  // ---------- input (sentuh / mouse) ----------
  let activePtr = null;
  function ptr(e) {
    const r = cv.getBoundingClientRect(); if (!r.width) return;
    let x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.height * H;
    if (e.pointerType && e.pointerType !== 'mouse') y -= 46;             // pemukul sedikit di atas jari supaya tidak tertutup
    if (S.role === 1) { x = W - x; y = H - y; }
    const c = clampPad(S.role, x, y), p = PD[S.role]; p.tx = c.x; p.ty = c.y;
  }
  rink.addEventListener('pointerdown', e => {
    if (!S.open || ov.classList.contains('on') || e.target.closest('button')) return;
    activePtr = e.pointerId; try { rink.setPointerCapture(e.pointerId); } catch (x) {} e.preventDefault(); ptr(e);
  });
  rink.addEventListener('pointermove', e => {
    if (!S.open || ov.classList.contains('on')) return;
    if (e.pointerType === 'mouse') ptr(e); else if (e.pointerId === activePtr) { e.preventDefault(); ptr(e); }
  });
  const up = e => { if (e.pointerId === activePtr) activePtr = null; };
  rink.addEventListener('pointerup', up); rink.addEventListener('pointercancel', up);
  window.addEventListener('keydown', e => { if (S.open && e.key === 'Escape') { e.preventDefault(); window.lnHockeyBack(); } }, true);

  // ---------- jaringan ----------
  function applySnap(d, now) {
    if (d.n <= S.lastSeq) return; S.lastSeq = d.n;
    if (d.e) { const rtt = now - d.e - (+d.h || 0); if (rtt > 0 && rtt < 3000) S.rtt = S.rtt * 0.8 + clamp(rtt, 15, 800) * 0.2; }
    const lat = clamp(S.rtt / 2 / STEP, 0, 12), sx = clamp((+d.x || 0) + (+d.vx || 0) * lat, PR, W - PR), sy = (+d.y || 0) + (+d.vy || 0) * lat;
    if (S.phase === 'play' && d.ph) {
      const dist = Math.hypot(sx - P.x, sy - P.y);
      if (dist > 90) { P.x = sx; P.y = sy; } else { P.x += (sx - P.x) * 0.5; P.y += (sy - P.y) * 0.5; }
      P.vx = +d.vx || 0; P.vy = +d.vy || 0;
    } else if (S.phase === 'count' || S.phase === 'play') { P.x = +d.x || 0; P.y = +d.y || 0; P.vx = P.vy = 0; }
    const a = PD[0]; a.tx = clamp(+d.ax || 0, MR, W - MR); a.ty = clamp(+d.ay || 0, H / 2 + MR, H - MR);
  }
  window.lnHockeyRecv = function (d) {
    if (!d || d.from === myId()) return;
    const now = performance.now(), mine = !d.to || d.to === myId();
    if (d.k === 'inv') {
      if (S.phase === 'idle' || S.phase === 'end') {
        S.invite = { id: d.from, name: String(d.n || 'Teman').slice(0, 14), at: now }; S.note = '';
        toast('🏒 ' + S.invite.name + ' mengajak main Air Hockey! Buka card di room'); if (S.open) renderOv(); refreshCard();
      }
      return;
    }
    if (d.k === 'cx') { if (S.invite && S.invite.id === d.from) { S.invite = null; if (S.open) renderOv(); refreshCard(); } return; }
    if (d.k === 'acc') {
      if (mine && S.phase === 'wait') { const sv = Math.random() < 0.5 ? 0 : 1, rid = (Date.now() % 100000) * 10 + 1; send({ k: 'beg', to: d.from, n: myName(), sv, rid }); beginMatch(d.from, d.n, 0, sv, rid); }
      return;
    }
    if (d.k === 'beg') {
      if (!mine) return;
      if (S.phase === 'joining' || (S.phase === 'end' && S.opp && d.from === S.opp.id)) beginMatch(d.from, d.n || (S.opp && S.opp.name), 1, d.sv, d.rid);
      return;
    }
    if ((d.k === 'st' || d.k === 'pd') && !mine) { S.seen[d.from] = now; return; }
    if (!mine || !S.opp || d.from !== S.opp.id) return;
    S.last = now;
    if (d.k === 'bye') { forfeit('Lawan keluar dari game, kamu menang'); return; }
    if (d.r !== S.rid) return;
    if (d.k === 'pd') { if (S.role === 0) { const c = clampPad(1, +d.x || 0, +d.y || 0); PD[1].tx = c.x; PD[1].ty = c.y; S.echoTs = +d.ts || 0; echoAt = now; } }
    else if (d.k === 'st') { if (S.role === 1) applySnap(d, now); }
    else if (d.k === 'goal') { if (S.role === 1 && (S.phase === 'play' || S.phase === 'count')) { S.score = [d.s[0] | 0, d.s[1] | 0]; S.phase = 'goal'; S.goalRole = d.w; S.goalEnd = now + GOALMS; goalFx(d.w); } }
    else if (d.k === 'cnt') { if (S.role === 1 && (S.phase === 'goal' || S.phase === 'play')) startCount(d.sv, now); }
    else if (d.k === 'end') { if (S.role === 1 && S.phase !== 'end') { S.score = [d.s[0] | 0, d.s[1] | 0]; endMatch(d.w); } }
    else if (d.k === 'rm') { S.rm[1 - S.role] = true; if (S.role === 0 && S.rm[0]) rematch(); else if (S.open) renderOv(); }
  };
  window.addEventListener('pagehide', () => { if (inMatch() && online()) send({ k: 'bye', to: to(), r: S.rid }); });

  // ---------- kartu masuk di dalam room ----------
  function busy() { const t = performance.now(); return Object.keys(S.seen).some(id => t - S.seen[id] < 3000); }
  function refreshCard() {
    const c = $('hk-card'); if (!c) return;
    if (S.invite && performance.now() - S.invite.at > 30000 && S.phase === 'idle') S.invite = null;
    const tx = c.querySelector('small'), bt = c.querySelector('button'), inG = inMatch() || S.phase === 'wait' || S.phase === 'joining';
    let a, b;
    if (inG) { a = 'Game sedang berjalan.'; b = 'Lanjut'; }
    else if (S.invite) { a = S.invite.name + ' mengajak main Air Hockey!'; b = 'Gabung'; }
    else if (busy()) { a = 'Temanmu lagi main Air Hockey. Tunggu ronde selesai.'; b = 'Ajak'; }
    else { a = 'Duel puck berdua, siapa cetak ' + WIN + ' gol duluan. Suara tetap nyala.'; b = 'Main'; }
    if (tx.textContent !== a) tx.textContent = a; if (bt.textContent !== b) bt.textContent = b;
    c.classList.toggle('pulse', !inG && !!S.invite);
  }
  function ensureCard() {
    if ($('hk-card')) { refreshCard(); return; }
    const ra = $('room-active-area'); if (!ra || !ra.firstElementChild) return;
    const c = document.createElement('div'); c.id = 'hk-card';
    c.innerHTML = '<span class="ic">🏒</span><span class="tx"><b>Air Hockey</b><small></small></span><button type="button">Main</button>';
    const ref = $('ut-card') || $('td-card') || $('pn-card') || $('fl-card') || $('ld-card') || ra.firstElementChild; ref.insertAdjacentElement('afterend', c);
    c.querySelector('button').addEventListener('click', () => openGame(!!S.invite));
    refreshCard();
  }
  setInterval(ensureCard, 1500); ensureCard();

  // untuk pengujian otomatis
  if (window.__lnHockeyExpose) window.__lnHockeyExpose({ S, P, PD, simFrame, movePad, clampPad, W, H, PR, MR, GL, GR, startCount, beginMatch, tick, openGame, WIN });
})();
