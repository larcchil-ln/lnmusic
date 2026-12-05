/* LNMusic — LUDOW: Ludo realtime 2–4 pemain di dalam voice room Bareng.
   Aturan klasik: butuh angka 6 untuk keluar kandang, angka 6 = lempar lagi (3x berturut-turut hangus),
   makan bidak lawan = kirim pulang + lempar lagi, bintang & kotak start aman, finis harus pas.
   Sinkron lewat koneksi room (PeerJS): pesan type "LUDOW" otomatis diteruskan host ke semua peserta.
   Yang melempar mengirim angka dadu, yang memilih bidak mengirim nomor bidak; semua layar menjalankan aturan yang sama.
   Suara voice room tetap menyala selama game terbuka. */
(function () {
  'use strict';
  if (window.__lnLudow) return; window.__lnLudow = 1;

  const $ = id => document.getElementById(id);
  const peerOpen = () => { try { return connections.filter(c => c.open); } catch (e) { return []; } };
  const myId = () => { try { return peer.id || ''; } catch (e) { return ''; } };
  const myName = () => { try { return String(myDisplayName || 'Pemain').slice(0, 14); } catch (e) { return 'Pemain'; } };
  const toast = t => { try { showToast(t); } catch (e) {} };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const send = m => { if (S.solo) return; m.type = 'LUDOW'; m.from = myId(); peerOpen().forEach(c => { try { c.send(m); } catch (e) {} }); };
  const rint = n => Math.floor(Math.random() * n);
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  // ---------- data papan 15x15 ----------
  const PATH = (() => {
    const a = [], add = (x, y) => a.push([x, y]);
    for (let x = 1; x <= 5; x++) add(x, 6); for (let y = 5; y >= 0; y--) add(6, y); add(7, 0); add(8, 0);
    for (let y = 1; y <= 5; y++) add(8, y); for (let x = 9; x <= 14; x++) add(x, 6); add(14, 7); add(14, 8);
    for (let x = 13; x >= 9; x--) add(x, 8); for (let y = 9; y <= 14; y++) add(8, y); add(7, 14); add(6, 14);
    for (let y = 13; y >= 9; y--) add(6, y); for (let x = 5; x >= 0; x--) add(x, 8); add(0, 7); add(0, 6);
    return a;
  })();                                                       // 52 kotak, searah jarum jam
  const START = [0, 13, 26, 39];                              // indeks kotak start: biru, kuning, hijau, merah
  const SAFE = new Set([0, 13, 26, 39, 8, 21, 34, 47]);
  const HOME = [k => [1 + k, 7], k => [7, 1 + k], k => [13 - k, 7], k => [7, 13 - k]];
  const BASE = [[0, 0], [9, 0], [9, 9], [0, 9]], SPOT = [[1.9, 1.9], [4.1, 1.9], [1.9, 4.1], [4.1, 4.1]];
  const DIR = [[-1, 0], [0, -1], [1, 0], [0, 1]];
  const CL = [
    { n: 'Biru', c: '#1e9bff', l: '#9bd8ff', d: '#0a5fb5' }, { n: 'Kuning', c: '#ffcc12', l: '#fff08a', d: '#b08200' },
    { n: 'Hijau', c: '#14a84a', l: '#86e8a2', d: '#0a6a2c' }, { n: 'Merah', c: '#f0282d', l: '#ff9fa2', d: '#a30f14' }
  ];
  const SEATS = { 2: [0, 2], 3: [0, 1, 2], 4: [0, 1, 2, 3] };
  const MAXP = 4, DONE = 56, EMOS = ['😂', '😭', '🔥', '❤️', '👏', '😎', '😡', '🤡', '💀', '🙏'];

  function xyOf(ci, rel, i) {
    if (rel < 0) return [BASE[ci][0] + SPOT[i][0], BASE[ci][1] + SPOT[i][1]];
    if (rel <= 50) { const c = PATH[(START[ci] + rel) % 52]; return [c[0] + .5, c[1] + .5]; }
    if (rel <= 55) { const h = HOME[ci](rel - 51); return [h[0] + .5, h[1] + .5]; }
    const d = DIR[ci], o = (i - 1.5) * .26; return [7.5 + d[0] * .85 + (d[1] ? o : 0), 7.5 + d[1] * .85 + (d[0] ? o : 0)];
  }

  const S = {
    open: false, phase: 'idle', gid: '', host: '', players: [], turn: 0, stage: 'roll', v: 1, legal: [], q: [], busy: false, done: {},
    invite: null, solo: false, nb: 1, diff: 'hard', myci: 0, botDue: 0, lastIdle: 0, target: '', seen: {}, other: 0, winner: null, msg: '', snd: true, ov: null, tok: 0, lastLob: 0, startAt: 0, idleAt: 0
  };
  S.mus = true; try { S.snd = localStorage.getItem('ln_lw_snd') !== '0'; S.mus = localStorage.getItem('ln_lw_mus') !== '0'; } catch (e) {}
  const inGame = () => S.phase === 'play';
  const cur = () => S.players[S.turn];
  const myTurn = () => inGame() && cur() && cur().id === myId();
  const alive = () => S.players.filter(p => !p.left);
  const auth = () => { if (S.solo) return myId(); const a = alive()[0]; return a ? a.id : ''; };
  const pct = p => Math.round(p.tk.reduce((s, r) => s + r + 1, 0) / (4 * (DONE + 1)) * 100);

  // ---------- suara ----------
  let AC = null;
  function ctx() { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); return AC; } catch (e) { return null; } }
  function ac() { return S.snd ? ctx() : null; }
  function tone(f, d, type, v, to, at) {
    const a = ac(); if (!a) return; const t = a.currentTime + (at || 0), o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v || .12, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + d);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + d + .03);
  }
  const SFX = {
    roll() { for (let i = 0; i < 8; i++) tone(180 + Math.random() * 300, .05, 'square', .04, null, i * .09); },
    hop() { tone(520, .08, 'triangle', .1, 800); },
    cap() { tone(420, .3, 'sawtooth', .09, 90); tone(210, .3, 'square', .06, 60, .05); },
    home() { [523, 659, 784, 1047].forEach((f, i) => tone(f, .14, 'triangle', .12, null, i * .08)); },
    win() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, .24, 'triangle', .14, null, i * .12)); },
    turn() { tone(880, .12, 'sine', .08); tone(1175, .14, 'sine', .07, null, .1); },
    pop() { tone(700, .08, 'sine', .08, 1000); }
  };


  // ---------- musik latar: lagu ceria ala Ludo, disintesis lewat WebAudio (looping tanpa henti, tanpa file) ----------
  const MUS = (() => {
    const BPM = 112, E8 = 60 / BPM / 2, LOOK = .45, VOL = .55;
    const MEL = [[76, 0, 79, 76, 72, 0, 74, 76], [81, 0, 79, 76, 72, 0, 76, 0], [77, 0, 81, 77, 72, 0, 74, 77], [79, 0, 83, 79, 74, 0, 71, 74],
      [76, 0, 79, 84, 79, 0, 76, 72], [81, 0, 84, 81, 76, 0, 72, 76], [77, 0, 81, 77, 74, 0, 77, 81], [79, 0, 83, 0, 79, 74, 71, 0]];
    const BASS = [48, 45, 41, 43, 48, 45, 50, 43];                                              // C  Am F  G  C  Am Dm G
    const CH = [[60, 64, 67], [57, 60, 64], [57, 60, 65], [59, 62, 67], [60, 64, 67], [57, 60, 64], [57, 62, 65], [59, 62, 67]];
    let g = null, nb = null, timer = 0, next = 0, step = 0, on = false;
    const hz = m => 440 * Math.pow(2, (m - 69) / 12);
    function note(t, m, d, type, v, dec) {
      const o = AC.createOscillator(), e = AC.createGain(), end = t + (dec || d); o.type = type; o.frequency.value = hz(m);
      e.gain.setValueAtTime(.0001, t); e.gain.linearRampToValueAtTime(v, t + .006); e.gain.exponentialRampToValueAtTime(.0001, end);
      o.connect(e); e.connect(g); o.start(t); o.stop(end + .05);
    }
    function noise(t, d, v, f, type) {
      const s = AC.createBufferSource(), e = AC.createGain(), fl = AC.createBiquadFilter(); s.buffer = nb; fl.type = type; fl.frequency.value = f;
      e.gain.setValueAtTime(v, t); e.gain.exponentialRampToValueAtTime(.0001, t + d); s.connect(fl); fl.connect(e); e.connect(g); s.start(t); s.stop(t + d + .02);
    }
    function kick(t) {
      const o = AC.createOscillator(), e = AC.createGain(); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(45, t + .12);
      e.gain.setValueAtTime(.2, t); e.gain.exponentialRampToValueAtTime(.0001, t + .16); o.connect(e); e.connect(g); o.start(t); o.stop(t + .2);
    }
    function sched(t, st) {
      const bar = (st >> 3) & 7, i = st & 7, ch = CH[bar], w = i & 1 ? t + E8 * .1 : t, m = MEL[bar][i];   // sedikit swing biar lincah
      if (m) { note(w, m, E8 * .9, 'triangle', .07, .32); note(w, m + 12, E8 * .5, 'sine', .018, .18); }
      note(w, ch[i % 3] + (i & 1 ? 12 : 0), E8 * .8, 'triangle', .028, .16);
      if (!(i & 1)) note(t, BASS[bar] + (i === 2 || i === 6 ? 7 : 0), E8 * 1.6, 'sine', .11, .4);
      if (i === 0 || i === 4) kick(t); if (i === 2 || i === 6) noise(t, .12, .05, 1800, 'bandpass'); noise(w, .04, .018, 7000, 'highpass');
    }
    function tick() { if (!AC) return; while (next < AC.currentTime + LOOK) { sched(next, step); next += E8; step = (step + 1) & 63; } }
    return {
      get on() { return on; },
      start() {
        if (on) return; const a = ctx(); if (!a) return; on = true;
        if (!g) { g = a.createGain(); g.connect(a.destination); nb = a.createBuffer(1, a.sampleRate, a.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
        g.gain.cancelScheduledValues(a.currentTime); g.gain.setValueAtTime(.0001, a.currentTime); g.gain.linearRampToValueAtTime(VOL, a.currentTime + 1.2);
        next = a.currentTime + .1; step = 0; clearInterval(timer); timer = setInterval(tick, 120); tick();
      },
      stop() {
        if (!on) return; on = false; clearInterval(timer);
        if (g && AC) { g.gain.cancelScheduledValues(AC.currentTime); g.gain.setTargetAtTime(.0001, AC.currentTime, .15); }
      }
    };
  })();
  function musicSync() { (S.open && S.mus && !document.hidden) ? MUS.start() : MUS.stop(); }
  document.addEventListener('visibilitychange', musicSync);

  // ---------- papan (SVG) ----------
  function boardSVG() {
    const C = 10;
    let s = '<svg viewBox="0 0 150 150" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet"><defs>' +
      '<linearGradient id="lwpm" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff"/><stop offset=".5" stop-color="#d7dcea"/><stop offset="1" stop-color="#8d97ad"/></linearGradient>' +
      '<linearGradient id="lwgl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></linearGradient>';
    CL.forEach((k, i) => { s += '<radialGradient id="lwsp' + i + '" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="' + k.l + '"/><stop offset=".55" stop-color="' + k.c + '"/><stop offset="1" stop-color="' + k.d + '"/></radialGradient>'; });
    s += '</defs><rect width="150" height="150" fill="#fff"/>';
    CL.forEach((k, i) => {
      const b = BASE[i], x = b[0] * C, y = b[1] * C;
      s += '<rect x="' + x + '" y="' + y + '" width="60" height="60" fill="' + k.c + '"/><rect x="' + x + '" y="' + y + '" width="60" height="60" fill="url(#lwgl)"/>' +
        '<rect x="' + (x + 9) + '" y="' + (y + 9) + '" width="42" height="42" rx="4" fill="#fff"/><rect x="' + (x + 9) + '" y="' + (y + 9) + '" width="42" height="42" rx="4" fill="none" stroke="' + k.d + '" stroke-opacity=".35" stroke-width="1"/>';
      SPOT.forEach(q => { const cx = (b[0] + q[0]) * C, cy = (b[1] + q[1]) * C; s += '<circle cx="' + cx + '" cy="' + cy + '" r="6" fill="' + k.c + '"/><circle cx="' + cx + '" cy="' + cy + '" r="6" fill="none" stroke="' + k.d + '" stroke-opacity=".5" stroke-width="1"/>'; });
    });
    const cell = (x, y, f) => '<rect x="' + x * C + '" y="' + y * C + '" width="10" height="10" fill="' + f + '" stroke="#98a2bd" stroke-width=".5"/>';
    PATH.forEach((c, i) => { const si = START.indexOf(i); s += cell(c[0], c[1], si >= 0 ? CL[si].c : '#fff'); });
    CL.forEach((k, i) => { for (let j = 0; j < 5; j++) { const h = HOME[i](j); s += cell(h[0], h[1], k.c); } });
    const star = (cx, cy, f, st, r1) => { let p = ''; for (let i = 0; i < 10; i++) { const r = i % 2 ? r1 * .46 : r1, a = -Math.PI / 2 + i * Math.PI / 5; p += (cx + Math.cos(a) * r).toFixed(1) + ',' + (cy + Math.sin(a) * r).toFixed(1) + ' '; } return '<polygon points="' + p + '" fill="' + f + '" stroke="' + st + '" stroke-linejoin="round" stroke-width=".9"/>'; };
    SAFE.forEach(i => { const c = PATH[i], si = START.indexOf(i); s += si >= 0 ? star(c[0] * C + 5, c[1] * C + 5, '#fff', '#fff', 3.8) : star(c[0] * C + 5, c[1] * C + 5, '#eef1f8', '#7f8aa8', 4.4); });
    s += '<polygon points="60,60 60,90 75,75" fill="' + CL[0].c + '"/><polygon points="60,60 90,60 75,75" fill="' + CL[1].c + '"/><polygon points="90,60 90,90 75,75" fill="' + CL[2].c + '"/><polygon points="60,90 90,90 75,75" fill="' + CL[3].c + '"/>' +
      '<g stroke="#fff" stroke-width=".8" opacity=".85"><line x1="60" y1="60" x2="90" y2="90"/><line x1="90" y1="60" x2="60" y2="90"/></g>';
    const ar = (x, y, r, f) => '<path d="M-2.6 -3.2 L2.6 0 L-2.6 3.2Z" fill="' + f + '" transform="translate(' + (x * C + 5) + ' ' + (y * C + 5) + ') rotate(' + r + ')"/>';
    return s + ar(0, 7, 0, CL[0].c) + ar(7, 0, 90, CL[1].c) + ar(14, 7, 180, CL[2].c) + ar(7, 14, 270, CL[3].c) + '</svg>';
  }
  // bidak 3D: pin perak dengan bola berwarna mengilap di atas cincin warna (gradien ada di <defs> papan)
  const tokSVG = ci => { const k = CL[ci]; return '<svg viewBox="0 0 40 54"><ellipse cx="20" cy="49.5" rx="15" ry="4" fill="#000" opacity=".3"/>' +
    '<ellipse cx="20" cy="45.5" rx="15" ry="6.6" fill="' + k.d + '"/><ellipse cx="20" cy="44" rx="15" ry="6.2" fill="' + k.c + '"/><ellipse cx="20" cy="44" rx="9.6" ry="3.6" fill="none" stroke="' + k.d + '" stroke-width="1.8"/>' +
    '<path d="M20 46 C13 35 6 29 6 18 a14 14 0 0 1 28 0 C34 29 27 35 20 46Z" fill="url(#lwpm)" stroke="#5d6679" stroke-width=".9"/>' +
    '<circle cx="20" cy="18" r="9" fill="url(#lwsp' + ci + ')"/><ellipse cx="16.6" cy="13.6" rx="3.8" ry="2.3" fill="#fff" opacity=".75" transform="rotate(-30 16.6 13.6)"/></svg>'; };
  const DOTS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  const faceHTML = v => { let h = ''; for (let i = 0; i < 9; i++) h += '<i' + (DOTS[v].indexOf(i) >= 0 ? ' class="on"' : '') + '></i>'; return h; };

  // ---------- gaya ----------
  const css = document.createElement('style');
  css.textContent = `
  #lwl{position:fixed;inset:0;z-index:2147482000;display:none;flex-direction:column;align-items:center;color:#fff;font-family:inherit;overflow:hidden;-webkit-user-select:none;user-select:none;background:linear-gradient(160deg,#101a4d 0,#2a1b6b 55%,#4a1f7a)}
  #lwl,#lwl *{box-sizing:border-box}
  #lwl.on{display:flex}#lwl button{font-family:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
  .lw-glow{position:absolute;border-radius:50%;filter:blur(70px);opacity:.55;pointer-events:none}.lw-glow.a{width:300px;height:300px;left:-90px;top:8%;background:#2f7bff}.lw-glow.b{width:320px;height:320px;right:-110px;bottom:6%;background:#e5469a}
  .lw-top,.lw-main,.lw-foot{position:relative;z-index:2}
  .lw-top{z-index:30}
  .lw-top{width:min(100%,560px);display:flex;align-items:center;gap:8px;padding:max(10px,env(safe-area-inset-top)) 12px 2px}
  .lw-ib{flex:none;height:38px;min-width:38px;padding:0 14px;border-radius:999px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.1);backdrop-filter:blur(10px);color:#fff;font-weight:700;font-size:.78rem;transition:transform .15s}
  #lwl .lw-ib{display:inline-flex;align-items:center;justify-content:center;gap:6px;width:auto;height:38px;min-width:38px;padding:0 14px;white-space:nowrap;line-height:1;box-sizing:border-box}
  #lwl #lw-snd,#lwl #lw-mus{width:40px;padding:0}.lw-ig{display:flex;gap:6px;flex:none}.lw-ib svg{display:block;flex:none}
  .lw-ib:active{transform:scale(.92)}
  .lw-logo{flex:1;text-align:center;line-height:1}.lw-logo b{display:block;font-size:1.5rem;font-weight:900;letter-spacing:.08em;background:linear-gradient(90deg,#8ec5ff,#ff8fd0,#ffe27a);-webkit-background-clip:text;background-clip:text;color:transparent}
  .lw-logo small{font-size:.58rem;letter-spacing:.28em;font-weight:700;color:#b8c3f5}
  .lw-main{flex:1;min-height:0;width:min(100%,560px);display:flex;flex-direction:column;justify-content:center;gap:8px;padding:0 10px}
  .lw-row{display:flex;justify-content:space-between;gap:8px}
  .lw-av{flex:none;width:42px;height:42px;border-radius:50%;background:var(--c);display:grid;place-items:center;font-weight:800;color:#fff;border:2.5px solid #fff;overflow:hidden;box-shadow:0 3px 8px rgba(0,0,0,.3)}.lw-av img{width:100%;height:100%;object-fit:cover}
  .lw-bar{height:6px;border-radius:9px;background:rgba(0,0,0,.3);margin:4px 0 2px;overflow:hidden}.lw-bar i{display:block;height:100%;width:0;border-radius:9px;background:linear-gradient(90deg,var(--l),var(--c));transition:width .45s}
  .lw-pc{position:relative;display:flex;gap:7px;max-width:50%;transition:opacity .25s}
  #lw-p0,#lw-p1{flex-direction:column}#lw-p3,#lw-p2{flex-direction:column-reverse}
  #lw-p1,#lw-p2{align-items:flex-end}#lw-p0,#lw-p3{align-items:flex-start}
  .lw-pc.off{visibility:hidden}.lw-pc.gone{opacity:.4}
  .lw-ord{position:absolute;left:-3px;top:-7px;min-width:17px;height:17px;padding:0 3px;border-radius:99px;background:#fff;color:#1b2250;font:900 .62rem/17px inherit;font-style:normal;text-align:center;box-shadow:0 2px 5px rgba(0,0,0,.4);z-index:2}
  .lw-nm{position:relative;display:flex;align-items:center;gap:7px;padding:4px 11px 4px 4px;border-radius:999px;background:rgba(255,255,255,.1);border:1.5px solid rgba(255,255,255,.14);backdrop-filter:blur(12px);transition:border-color .25s,box-shadow .25s,background .25s}
  .lw-pc:not(.me) .lw-nm{cursor:pointer}
  .lw-pc.cur .lw-nm{border-color:var(--c);background:rgba(255,255,255,.18);box-shadow:0 0 0 1px var(--c),0 6px 20px -6px var(--c)}
  .lw-pc.tg .lw-nm{border-color:#ff8fd0;box-shadow:0 0 0 2px #ff8fd0,0 0 16px -2px #ff5aa8}
  .lw-nm .lw-av{width:32px;height:32px;border-width:2px;font-size:.8rem}.lw-nm .t{width:62px;min-width:0}
  .lw-nm b{display:block;font-size:.76rem;font-weight:800;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.lw-nm small{font-size:.66rem;font-weight:800;color:#cfd8ff}
  .lw-dp{position:relative;display:flex;align-items:stretch;border-radius:16px;border:3px solid #f2c94c;background:#1b3f9a;box-shadow:0 0 0 2px rgba(0,0,0,.35),0 8px 16px -4px rgba(0,0,0,.55);transition:transform .2s,box-shadow .25s}
  .lw-pn{flex:none;width:38px;display:grid;place-items:center;border-radius:12px 0 0 12px;background:linear-gradient(135deg,var(--c),var(--d));padding:3px 3px}.lw-pn svg{width:100%;height:auto;display:block;filter:drop-shadow(0 2px 2px rgba(0,0,0,.45))}
  .lw-dt{display:grid;place-items:center;padding:6px;border-radius:12px;background:linear-gradient(#ffd9d9,#e7a2a2);box-shadow:inset 0 0 0 2px rgba(255,255,255,.55);margin-left:-2px}
  .lw-md{width:46px;height:46px;border-radius:11px;background:linear-gradient(#fdfdfd,#c2c2c2);box-shadow:inset 0 -3px 0 rgba(0,0,0,.2),0 2px 0 #7a7a7a;display:grid;grid-template:repeat(3,1fr)/repeat(3,1fr);padding:8px}
  .lw-md i{border-radius:50%}.lw-md i.on{background:#111;box-shadow:inset 0 1px 1px rgba(255,255,255,.25)}.lw-md.roll{animation:lwr .8s}@keyframes lwr{0%{transform:rotate(0)}100%{transform:rotate(540deg)}}
  .lw-pc.me .lw-dp{cursor:pointer}.lw-pc.cur .lw-dp{box-shadow:0 0 0 2px rgba(0,0,0,.35),0 0 22px 4px rgba(255,214,90,.85)}
  .lw-dp.can{animation:lwg .9s ease-in-out infinite}@keyframes lwg{50%{transform:scale(1.08)}}
  .lw-dp.can::after{content:"GO";position:absolute;top:-10px;right:-6px;padding:1px 11px;border-radius:99px;background:linear-gradient(#ff8fd0,#e5469a);font-size:.68rem;font-weight:900;letter-spacing:.08em;color:#fff;box-shadow:0 3px 8px rgba(0,0,0,.35);pointer-events:none}
  .lw-pc .lw-em{animation-name:lwem2}.lw-pc .lw-em::after{left:22px;right:auto;transform:rotate(45deg)}
  #lw-p0 .lw-em,#lw-p3 .lw-em{left:0;right:auto}#lw-p1 .lw-em,#lw-p2 .lw-em{left:auto;right:0}#lw-p1 .lw-em::after,#lw-p2 .lw-em::after{left:auto;right:22px}
  .lw-box{max-height:94%;overflow-y:auto}.lw-sg{display:flex;justify-content:center;gap:8px}
  .lw-sg button{min-width:58px;height:38px;padding:0 16px;border-radius:99px;border:1.5px solid rgba(255,255,255,.25);background:rgba(255,255,255,.1);color:#fff;font-weight:800;font-size:.85rem}
  .lw-sg button.on{background:linear-gradient(90deg,#2f7bff,#a24dff);border-color:transparent;box-shadow:0 6px 16px -6px rgba(110,90,255,.9)}
  .lw-cp{margin:0 0 6px}.lw-cp small{display:block;margin-bottom:9px;font-size:.74rem;font-weight:800;color:#cfd8ff}.lw-cp div{display:flex;justify-content:center;gap:12px}
  .lw-cs{width:52px;height:52px;border-radius:50%;border:3px solid #fff;background:radial-gradient(circle at 35% 28%,var(--l),var(--c) 60%,var(--d));color:#fff;font-weight:900;font-size:1.1rem;box-shadow:0 5px 0 var(--d),0 8px 16px rgba(0,0,0,.4);transition:transform .15s}
  .lw-cs.me{transform:scale(1.14);box-shadow:0 0 0 4px rgba(255,255,255,.5),0 5px 0 var(--d)}.lw-cs.tk{opacity:.4}.lw-cs:active:not(:disabled){transform:scale(.92)}
  .lw-bwp{flex:1 1 0;min-height:0;min-width:0;width:100%;display:flex;align-items:center;justify-content:center;container-type:size}
  .lw-bw{flex:none;position:relative;width:min(100%,max(230px,calc(100dvh - 450px)));aspect-ratio:1/1;border-radius:12px;padding:0;box-shadow:0 0 0 3px #f2c25b,0 0 0 8px #0c2a7a,0 24px 50px -10px rgba(0,0,0,.75);overflow:hidden;background:#fff}
  @supports (width:1cqw){.lw-bw{width:min(100cqw,100cqh) !important;height:min(100cqw,100cqh) !important;aspect-ratio:auto}}
  .lw-bw>svg{position:absolute;inset:0;width:100%;height:100%;display:block}#lw-tk{position:absolute;inset:0}
  .lw-t{position:absolute;width:7.2%;aspect-ratio:40/54;transform:translate(-50%,-83%) scale(var(--k,1));transform-origin:50% 83%;transition:left .17s linear,top .17s linear,transform .2s;filter:drop-shadow(0 2px 2px rgba(0,0,0,.4))}
  .lw-t svg{display:block;width:100%;height:100%;overflow:visible}
  .lw-t::before{content:"";position:absolute;inset:-8% -30%}
  .lw-t.mv{cursor:pointer;animation:lwb .55s ease-in-out infinite}
  @keyframes lwb{0%,100%{margin-top:0;filter:drop-shadow(0 2px 2px rgba(0,0,0,.4))}50%{margin-top:-3.2%;filter:drop-shadow(0 0 9px var(--c)) drop-shadow(0 0 3px #fff)}}
  .lw-t.hop{animation:lwh .17s}@keyframes lwh{50%{margin-top:-4.2%}}
  .lw-foot{width:min(100%,560px);display:flex;flex-direction:column;align-items:center;gap:7px;padding:2px 10px max(10px,env(safe-area-inset-bottom))}
  .lw-cap{--c:#2f7bff;min-height:1.5em;padding:4px 16px;border-radius:999px;font-size:.84rem;font-weight:800;text-align:center;color:#fff;background:var(--c);box-shadow:0 4px 14px -4px var(--c);text-shadow:0 1px 2px rgba(0,0,0,.35);transition:background .25s}.lw-cap:empty{visibility:hidden}
  .lw-er{display:flex;align-items:center;gap:8px;width:100%}
  #lw-tg{flex:none;height:36px;padding:0 12px;border-radius:999px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.1);color:#fff;font-weight:800;font-size:.72rem;max-width:42%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  #lw-tg.on{background:linear-gradient(#ff8fd0,#e5469a);border-color:transparent}
  .lw-rx{flex:1;display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;padding:2px 0}.lw-rx::-webkit-scrollbar{display:none}
  .lw-rx button{flex:none;width:42px;height:38px;border-radius:13px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.1);font-size:1.15rem;transition:transform .12s}.lw-rx button:active{transform:scale(.8)}
  .lw-em{position:absolute;left:50%;bottom:calc(100% + 8px);display:flex;align-items:center;gap:6px;padding:5px 12px;border-radius:999px;background:#fff;color:#1b2250;font-size:1.55rem;line-height:1.1;box-shadow:0 8px 20px rgba(0,0,0,.4);white-space:nowrap;animation:lwem 2.3s ease-out forwards;pointer-events:none;z-index:30}
  .lw-em::after{content:"";position:absolute;left:50%;bottom:-6px;width:12px;height:12px;background:inherit;transform:translateX(-50%) rotate(45deg);border-radius:3px}
  .lw-em small{font-size:.64rem;font-weight:800;opacity:.75}.lw-em.me{background:linear-gradient(#ffe9a0,#ffc93c)}.lw-em.to{background:linear-gradient(#ff9bd0,#ff5aa8);color:#fff}
  @keyframes lwem{0%{opacity:0;transform:translate(-50%,10px) scale(.5)}12%{opacity:1;transform:translate(-50%,0) scale(1.12)}20%{transform:translate(-50%,0) scale(1)}85%{opacity:1}100%{opacity:0;transform:translate(-50%,-18px)}}
  @keyframes lwem2{0%{opacity:0;transform:translateY(10px) scale(.5)}12%{opacity:1;transform:translateY(0) scale(1.12)}20%{transform:scale(1)}85%{opacity:1}100%{opacity:0;transform:translateY(-18px)}}
  .lw-ov{position:absolute;inset:0;z-index:20;display:none;align-items:center;justify-content:center;background:rgba(8,10,40,.6);backdrop-filter:blur(8px)}.lw-ov.on{display:flex}
  .lw-box{width:min(350px,90%);padding:22px 18px;border-radius:28px;text-align:center;background:rgba(255,255,255,.12);border:1.5px solid rgba(255,255,255,.22);backdrop-filter:blur(20px);box-shadow:0 30px 70px -16px rgba(0,0,0,.8)}
  .lw-box h3{margin:0 0 6px;font-size:1.45rem;font-weight:900;background:linear-gradient(90deg,#8ec5ff,#ff8fd0,#ffe27a);-webkit-background-clip:text;background-clip:text;color:transparent}.lw-box p{margin:0 0 12px;font-size:.84rem;line-height:1.5;color:#dbe3ff}
  .lw-sl{display:grid;gap:7px;margin-bottom:14px}.lw-s{display:flex;align-items:center;gap:10px;height:46px;padding:0 10px;border-radius:16px;background:rgba(255,255,255,.12);font-weight:700;font-size:.9rem;text-align:left}
  .lw-s.e{opacity:.5;border:1px dashed rgba(255,255,255,.35);background:none}.lw-s .lw-av{width:32px;height:32px;border-width:2px;font-size:.8rem}
  .lw-btn{display:block;width:100%;height:46px;margin-top:8px;border:0;border-radius:999px;font-weight:900;font-size:.95rem;color:#fff;background:linear-gradient(90deg,#2f7bff,#a24dff);box-shadow:0 8px 20px -6px rgba(110,90,255,.8)}.lw-btn.alt{background:rgba(255,255,255,.14);box-shadow:none}.lw-btn:disabled{opacity:.45}
  .lw-rk{display:grid;gap:6px;margin:0 0 6px}.lw-rk div{display:flex;align-items:center;gap:8px;padding:7px 11px;border-radius:14px;background:rgba(255,255,255,.12);font-size:.85rem;font-weight:700}.lw-rk em{margin-left:auto;font-style:normal;color:#ffe27a}
  .lw-cf{position:fixed;top:-10px;width:9px;height:14px;z-index:2147483000;pointer-events:none;animation:lwcf 2.6s ease-in forwards}
  @keyframes lwcf{to{transform:translate(var(--dx),105vh) rotate(var(--r));opacity:.9}}
  #lw-card{display:flex;align-items:center;gap:14px;padding:14px 16px;border-radius:20px;background:linear-gradient(110deg,rgba(255,255,255,.1),rgba(47,123,255,.2));border:1px solid rgba(120,170,255,.45)}
  #lw-card.pulse{animation:lwcp 1.1s ease-in-out infinite}@keyframes lwcp{50%{box-shadow:0 0 0 6px rgba(80,140,255,.28)}}
  #lw-card .ic{flex:none;width:46px;height:46px;border-radius:14px;display:grid;place-items:center;font-size:24px;background:linear-gradient(120deg,#2f7bff,#22b24c)}
  #lw-card .tx{flex:1;min-width:0}#lw-card .tx b{display:block;font-size:.95rem;color:#fff}#lw-card .tx small{display:block;margin-top:2px;font-size:.74rem;color:#a9b8d8;line-height:1.4}
  #lw-card button{flex:none;height:38px;padding:0 18px;border-radius:999px;border:0;font-weight:800;font-size:.8rem;color:#0c2260;background:linear-gradient(100deg,#d8e6ff,#a9c8ff);cursor:pointer}`;
  document.head.appendChild(css);

  // ---------- kerangka UI ----------
  const ui = document.createElement('div');
  ui.id = 'lwl';   // bukan 'lw': id itu dipakai layar Nonton Bareng (ln-sync-video.js)
  const pc = ci => '<div class="lw-pc off" id="lw-p' + ci + '" data-ci="' + ci + '" style="--c:' + CL[ci].c + ';--l:' + CL[ci].l + ';--d:' + CL[ci].d + '"><div class="lw-nm"><i class="lw-ord"></i><span class="lw-av"></span><div class="t"><b></b><div class="lw-bar"><i></i></div></div><small>0%</small></div>' +
    '<div class="lw-dp"><span class="lw-pn">' + tokSVG(ci) + '</span><span class="lw-dt"><span class="lw-md">' + faceHTML(1) + '</span></span></div></div>';
  ui.innerHTML =
    '<div class="lw-glow a"></div><div class="lw-glow b"></div>' +
    '<div class="lw-top"><button class="lw-ib" id="lw-x" type="button"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg><span>Keluar</span></button><div class="lw-logo"><b>LUDOW</b><small>CLASSIC MODE</small></div><div class="lw-ig"><button class="lw-ib" id="lw-mus" type="button" aria-label="Musik"></button><button class="lw-ib" id="lw-snd" type="button" aria-label="Efek suara"></button></div></div>' +
    '<div class="lw-main"><div class="lw-row">' + pc(0) + pc(1) + '</div>' +
    '<div class="lw-bwp"><div class="lw-bw">' + boardSVG() + '<div id="lw-tk"></div></div></div>' +
    '<div class="lw-row">' + pc(3) + pc(2) + '</div></div>' +
    '<div class="lw-foot"><div class="lw-cap" id="lw-cap"></div>' +
    '<div class="lw-er"><button id="lw-tg" type="button">Emote: Semua</button><div class="lw-rx" id="lw-rx">' + EMOS.map(e => '<button type="button" data-e="' + e + '">' + e + '</button>').join('') + '</div></div></div>' +
    '<div class="lw-ov" id="lw-ov"></div>';
  document.body.appendChild(ui);
  const MUS_ON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5" fill="currentColor"/><circle cx="16.5" cy="16" r="2.5" fill="currentColor"/></svg>', MUS_OFF = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" opacity=".55"><path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5" fill="currentColor"/><circle cx="16.5" cy="16" r="2.5" fill="currentColor"/><path d="M3 3l18 18" stroke="#ff6b8a"/></svg>';
  const SPK_ON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" fill="none" stroke-linecap="round"/></svg>', SPK_OFF = '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9l5 6M22 9l-5 6" fill="none" stroke-linecap="round"/></svg>';
  const tk = $('lw-tk'), ov = $('lw-ov');
  const setFace = v => { S.v = v; document.querySelectorAll('#lwl .lw-md').forEach(m => { m.innerHTML = faceHTML(v); }); };
  // dadu tiap pemain: mini di kartunya; dadu besar di bawah milik kita sendiri
  function faceTo(p, v) {
    p.face = v; const m = document.querySelector('#lw-p' + p.ci + ' .lw-md'); if (m) m.innerHTML = faceHTML(v);
    S.v = v;
  }

  // ---------- avatar ----------
  function avOf(id, name, col) {
    if (String(id).indexOf('bot:') === 0) return '<span class="lw-av" style="--c:' + col + '">🤖</span>';
    let src = '';
    try { src = id === myId() ? (myProfile && myProfile.avatar) : (profiles[id] && profiles[id].avatar); } catch (e) {}
    return '<span class="lw-av" style="--c:' + col + '">' + (src ? '<img src="' + src + '" alt="">' : esc((name || '?').charAt(0).toUpperCase())) + '</span>';
  }

  // ---------- render ----------
  function renderPanels() {
    for (let ci = 0; ci < 4; ci++) {
      const el = $('lw-p' + ci), p = S.players.find(x => x.ci === ci), on = !!p && (inGame() || S.phase === 'end');
      el.classList.toggle('off', !on); if (!on) continue;
      el.classList.toggle('cur', inGame() && cur() === p); el.classList.toggle('gone', !!p.left);
      el.classList.toggle('me', p.id === myId()); el.classList.toggle('tg', !!S.target && S.target === p.id);
      el.querySelector('.lw-av').outerHTML = avOf(p.id, p.n, CL[ci].c);
      el.querySelector('.lw-ord').textContent = S.players.indexOf(p) + 1;
      el.querySelector('b').textContent = p.n + (p.left ? ' (keluar)' : ''); const v = pct(p);
      el.querySelector('.lw-bar i').style.width = v + '%'; el.querySelector('small').textContent = v + '%';
    }
    const mp = S.players.find(x => x.id === myId());
    ui.querySelectorAll('.lw-row').forEach(r => { r.style.display = r.querySelector('.lw-pc:not(.off)') ? '' : 'none'; });
    const tp = S.target && S.players.find(x => x.id === S.target && !x.left), tg = $('lw-tg');
    if (S.target && !tp) S.target = '';
    const tt = tp ? 'Emote → ' + tp.n : 'Emote: Semua'; if (tg.textContent !== tt) tg.textContent = tt; tg.classList.toggle('on', !!tp);
  }
  function renderFoot() {
    const p = cur(), mine = myTurn(), can = mine && S.stage === 'roll' && !S.busy && !S.q.length;
    document.querySelectorAll('#lwl .lw-dp.can').forEach(d => d.classList.remove('can'));
    if (can) { const mp = S.players.find(x => x.id === myId()), d = mp && document.querySelector('#lw-p' + mp.ci + ' .lw-dp'); if (d) d.classList.add('can'); }
    let t = '';
    if (inGame() && p) {
      if (S.msg) t = S.msg;
      else if (mine) t = S.stage === 'pick' ? 'Pilih bidak yang mau jalan 👆' : 'Giliranmu! Ketuk dadu';
      else t = 'Giliran ' + p.n + '…';
    }
    if (p && p.ci != null) $('lw-cap').style.setProperty('--c', CL[p.ci].c);
    if ($('lw-cap').textContent !== t) $('lw-cap').textContent = t;
    $('lw-snd').innerHTML = S.snd ? SPK_ON : SPK_OFF; $('lw-mus').innerHTML = S.mus ? MUS_ON : MUS_OFF;
  }
  const btn = (a, label, alt, dis) => '<button type="button" class="lw-btn' + (alt ? ' alt' : '') + '" data-a="' + a + '"' + (dis ? ' disabled' : '') + '>' + label + '</button>';
  function slotsHTML(pl, solo) {
    const cs = SEATS[Math.max(2, pl.length)] || SEATS[2]; let h = '<div class="lw-sl">';
    for (let i = 0; i < (solo ? pl.length : MAXP); i++) { const p = pl[i]; h += p ? '<div class="lw-s">' + avOf(p.id, p.n, p.ci != null && CL[p.ci] ? CL[p.ci].c : '#5b8cff') + '<span>' + esc(p.n) + (p.bot ? ' 🤖' : p.id === S.host && !S.solo ? ' 👑' : '') + '</span></div>' : '<div class="lw-s e">Menunggu pemain…</div>'; }
    return h + '</div>';
  }
  function colorsHTML() {
    let h = '<div class="lw-cp"><small>Pilih warnamu</small><div>';
    for (let c = 0; c < 4; c++) {
      const t = S.players.find(x => x.ci === c), mine = !!t && t.id === myId(), k = CL[c], blk = !!t && !mine && !t.bot;
      h += '<button type="button" class="lw-cs' + (mine ? ' me' : blk ? ' tk' : '') + '" data-c="' + c + '" aria-label="' + k.n + '" style="--c:' + k.c + ';--l:' + k.l + ';--d:' + k.d + '"' + (blk ? ' disabled' : '') + '>' + (mine ? '✓' : t ? (t.bot ? '🤖' : esc(t.n.charAt(0).toUpperCase())) : '') + '</button>';
    }
    return h + '</div></div>';
  }
  function renderOv() {
    let h = '', n = peerOpen().length;
    if (S.ov === 'confirm') h = '<div class="lw-box"><h3>Keluar game?</h3><p>Bidakmu akan dianggap menyerah.</p>' + btn('stay', 'Lanjut main') + btn('quit', 'Ya, keluar', 1) + '</div>';
    else if (S.phase === 'idle') {
      if (S.invite) h = '<div class="lw-box"><h3>🎲 LUDOW</h3><p><b>' + esc(S.invite.name) + '</b> mengajak main Ludo!</p>' + slotsHTML(S.invite.pl) + btn('join', 'Gabung') + btn('close', 'Nanti dulu', 1) + '</div>';
      else h = '<div class="lw-box"><h3>🎲 LUDOW</h3><p>Ludo klasik 2–4 pemain. Keluarkan 4 bidak ke finis duluan, makan bidak lawan, dan jangan lupa angka 6!</p>' +
        (n ? '' : '<p>Belum ada teman lain di room ini.</p>') + btn('mk', 'Buat game online', 0, !n) + btn('solo', '🤖 Lawan Bot', 1) + btn('close', 'Tutup', 1) + '</div>';
    } else if (S.phase === 'lobby' && S.solo) {
      const seg = (a, it, cu) => '<div class="lw-sg">' + it.map(x => '<button type="button" class="' + (x[0] === cu ? 'on' : '') + '" data-' + a + '="' + x[0] + '">' + x[1] + '</button>').join('') + '</div>';
      h = '<div class="lw-box"><h3>Lawan Bot 🤖</h3><p>Main sendiri melawan komputer. Pilih jumlah bot, tingkat, dan warnamu.</p>' + slotsHTML(S.players, 1) +
        '<div class="lw-cp"><small>Jumlah bot</small>' + seg('nb', [[1, '1'], [2, '2'], [3, '3']], S.nb) + '</div>' +
        '<div class="lw-cp"><small>Tingkat bot</small>' + seg('df', [['easy', 'Mudah'], ['hard', 'Sulit']], S.diff) + '</div>' + colorsHTML() + btn('go', 'Mulai') + btn('cancel', 'Kembali', 1) + '</div>';
    } else if (S.phase === 'lobby') {
      const host = S.host === myId();
      h = '<div class="lw-box"><h3>Lobi LUDOW</h3><p>' + (host ? 'Mulai kalau teman sudah masuk (min. 2 pemain).' : 'Menunggu host memulai…') + '</p>' + slotsHTML(S.players) + colorsHTML() +
        (host ? btn('go', 'Mulai (' + S.players.length + '/4)', 0, S.players.length < 2) + btn('cancel', 'Batalkan', 1) : btn('cancel', 'Keluar', 1)) + '</div>';
    } else if (S.phase === 'end') {
      const rk = S.players.slice().sort((a, b) => (b === S.winner) - (a === S.winner) || pct(b) - pct(a));
      h = '<div class="lw-box"><h3>' + (S.winner ? (S.winner.id === myId() ? '🏆 Kamu menang!' : '🏆 ' + esc(S.winner.n) + ' menang!') : 'Game selesai') + '</h3><p>' + esc(S.msg || '') + '</p><div class="lw-rk">' +
        rk.map((p, i) => '<div>' + (i + 1) + '. ' + esc(p.n) + '<em>' + pct(p) + '%</em></div>').join('') + '</div>' +
        (S.solo ? btn('rs', 'Main lagi') : S.host === myId() ? btn('mk', 'Main lagi') : '') + btn('close', 'Keluar', 1) + '</div>';
    }
    ov.classList.toggle('on', !!h); if (ov.innerHTML !== h) ov.innerHTML = h;
  }
  function render() { renderPanels(); renderFoot(); renderOv(); layout(); markLegal(); }

  // ---------- bidak ----------
  function clearTokens() { tk.innerHTML = ''; }
  function buildTokens() {
    clearTokens();
    S.players.forEach((p, pi) => { for (let i = 0; i < 4; i++) {
      const c = CL[p.ci], el = document.createElement('div'); el.className = 'lw-t'; el.id = 'lw-t' + pi + '-' + i; el.dataset.p = pi; el.dataset.i = i;
      el.style.cssText = '--c:' + c.c; el.innerHTML = tokSVG(p.ci); tk.appendChild(el);
    } });
    layout();
  }
  function layout() {
    const g = {};
    S.players.forEach((p, pi) => (p.vis || []).forEach((r, i) => { const xy = xyOf(p.ci, r, i), k = xy[0].toFixed(2) + ',' + xy[1].toFixed(2); (g[k] = g[k] || []).push([pi, i, xy]); }));
    Object.keys(g).forEach(k => { const a = g[k], n = a.length; a.forEach((t, j) => {
      const el = $('lw-t' + t[0] + '-' + t[1]); if (!el) return; let dx = 0, dy = 0;
      if (n > 1) { dx = (j % 2 ? .22 : -.22) * (n > 2 ? 1 : 1); dy = n > 2 ? (j > 1 ? .22 : -.22) : 0; }
      el.style.left = ((t[2][0] + dx) / 15 * 100).toFixed(2) + '%'; el.style.top = ((t[2][1] + dy) / 15 * 100).toFixed(2) + '%'; el.style.setProperty('--k', n > 1 ? '.78' : '1'); el.style.zIndex = 3 + Math.round((t[2][1] + dy) * 3);
    }); });
  }
  function markLegal() {
    tk.querySelectorAll('.lw-t.mv').forEach(e => e.classList.remove('mv'));
    if (S.stage !== 'pick' || !myTurn() || S.busy) return;
    S.legal.forEach(i => { const e = $('lw-t' + S.turn + '-' + i); if (e) { e.classList.add('mv'); e.style.zIndex = 60; } });
  }

  // ---------- aturan ----------
  const legalOf = (p, v) => { const r = []; p.tk.forEach((rel, i) => { if (rel < 0 ? v === 6 : rel + v <= DONE) r.push(i); }); return r; };
  function advance() {
    const n = S.players.length; for (let i = 0; i < n; i++) { S.turn = (S.turn + 1) % n; if (!S.players[S.turn].left) break; }
    S.stage = 'roll'; S.legal = []; S.idleAt = performance.now(); if (myTurn()) SFX.turn();
  }
  async function rollAnim(v, tok) {
    const p = cur(), md = document.querySelector('#lw-p' + p.ci + ' .lw-md'), dp = document.querySelector('#lw-p' + p.ci + ' .lw-dp');
    SFX.roll(); if (dp) dp.classList.remove('can'); if (md) { md.classList.remove('roll'); void md.offsetWidth; md.classList.add('roll'); }
    const t0 = performance.now(); while (performance.now() - t0 < 800) { faceTo(p, 1 + rint(6)); await sleep(80); if (S.tok !== tok) return; }
    faceTo(p, v); await sleep(120); if (md) md.classList.remove('roll');
  }
  async function doRoll(a, tok) {
    const p = cur(); if (!p || p.id !== a.id || S.stage !== 'roll') return;
    S.stage = 'busy'; S.msg = ''; renderFoot(); await rollAnim(a.v, tok); if (S.tok !== tok) return;
    const v = a.v;
    if (v === 6) { p.six++; if (p.six >= 3) { p.six = 0; S.msg = p.n + ' dapat 6 tiga kali. Giliran hangus!'; advance(); render(); return; } } else p.six = 0;
    const lg = legalOf(p, v);
    if (!lg.length) { S.msg = p.n + ' dapat ' + v + '. Tidak ada bidak yang bisa jalan.'; await sleep(700); if (S.tok !== tok) return; advance(); render(); return; }
    S.legal = lg; S.v = v;
    if (lg.length === 1) { await doMove(p, lg[0], v, tok); return; }
    S.stage = 'pick'; S.idleAt = performance.now(); S.msg = ''; render();
  }
  async function doMove(p, i, v, tok) {
    S.stage = 'busy'; S.legal = []; markLegal();
    const from = p.tk[i], steps = []; if (from < 0) steps.push(0); else for (let k = 1; k <= v; k++) steps.push(from + k);
    const dest = steps[steps.length - 1]; p.tk[i] = dest; S.msg = p.n + ' jalan ' + (from < 0 ? 'keluar kandang 🎉' : v + ' langkah');
    renderFoot(); const el = $('lw-t' + S.players.indexOf(p) + '-' + i); if (el) el.style.zIndex = 12;
    for (const st of steps) { p.vis[i] = st; layout(); if (el) { el.classList.remove('hop'); void el.offsetWidth; el.classList.add('hop'); } SFX.hop(); await sleep(from < 0 ? 260 : 175); if (S.tok !== tok) return; }
    if (el) el.style.zIndex = '';
    const hit = [];
    if (dest >= 0 && dest <= 50) {
      const abs = (START[p.ci] + dest) % 52;
      if (!SAFE.has(abs)) S.players.forEach(o => { if (o !== p) o.tk.forEach((r, j) => { if (r >= 0 && r <= 50 && (START[o.ci] + r) % 52 === abs) { o.tk[j] = -1; hit.push([o, j]); } }); });
    }
    if (S.solo && hit.length) { const vv = hit[0][0]; if (p.bot && vv.id === myId()) botSay(p, ['😎', '😂', '🤡', '🔥']); else if (!p.bot && vv.bot) botSay(vv, ['😭', '😡', '💀']); }
    if (hit.length) { SFX.cap(); S.msg = p.n + ' makan bidak ' + hit[0][0].n + '! 💥'; hit.forEach(h => { h[0].vis[h[1]] = -1; }); layout(); renderPanels(); renderFoot(); await sleep(650); if (S.tok !== tok) return; }
    if (dest === DONE) { SFX.home(); S.msg = p.n + ' memasukkan bidak ke finis! 🏁'; }
    renderPanels();
    if (p.tk.every(r => r === DONE)) { win(p); return; }
    if (v === 6 || hit.length || dest === DONE) { S.stage = 'roll'; S.idleAt = performance.now(); S.msg += ' · Lempar lagi!'; if (myTurn()) SFX.turn(); } else advance();
    render();
  }
  function win(p) { S.winner = p; S.phase = 'end'; S.msg = ''; S.q = []; S.stage = 'roll'; SFX.win(); render(); confetti(); }
  async function runQ() {
    if (S.busy) return; S.busy = true; const tok = S.tok;
    try {
      while (S.q.length && S.tok === tok && S.phase === 'play') {
        const a = S.q.shift(), p = cur();
        if (a.t === 'skip') { if (p && p.id === a.id) { S.msg = p.n + ' dilewati.'; advance(); render(); } }
        else if (a.t === 'roll') await doRoll(a, tok);
        else if (a.t === 'mv') { if (p && p.id === a.id && S.stage === 'pick' && S.legal.indexOf(a.i) >= 0) await doMove(p, a.i, S.v, tok); }
      }
    } catch (e) { console.warn('ludow', e); }
    finally { if (S.tok === tok) { S.busy = false; if (S.phase === 'play') { renderFoot(); markLegal(); fixTurn(); } } }
  }
  function enq(a) { if (a.rid) { if (S.done[a.rid]) return; S.done[a.rid] = 1; } S.q.push(a); runQ(); }
  function roll() {
    if (!myTurn() || S.stage !== 'roll' || S.busy || S.q.length) return;
    const v = 1 + rint(6), rid = uid(); send({ k: 'roll', gid: S.gid, v, rid }); enq({ t: 'roll', v, id: myId(), rid });
  }
  function pick(i) {
    if (!myTurn() || S.stage !== 'pick' || S.busy || S.legal.indexOf(i) < 0) return;
    const rid = uid(); send({ k: 'mv', gid: S.gid, i, rid }); enq({ t: 'mv', i, id: myId(), rid });
  }
  function fixTurn() {
    if (S.phase !== 'play' || S.busy || S.q.length || auth() !== myId()) return;
    const p = cur(); if (p && p.left) { const rid = uid(); send({ k: 'skip', gid: S.gid, id: p.id, rid }); enq({ t: 'skip', id: p.id, rid }); }
  }
  function checkAlive() {
    if (S.phase !== 'play') return; const a = alive();
    if (a.length < 2) { S.winner = a[0] || null; S.msg = a[0] ? 'Semua lawan keluar dari game.' : ''; S.phase = 'end'; S.q = []; render(); if (a[0] && a[0].id === myId()) SFX.win(); }
  }
  function confetti() {
    const cols = ['#ffd24d', '#ff4fa3', '#4cc9ff', '#22d36a', '#b99bff', '#fff'];
    for (let i = 0; i < 60; i++) { const d = document.createElement('i'); d.className = 'lw-cf'; d.style.left = rint(100) + '%'; d.style.background = cols[rint(6)]; d.style.setProperty('--dx', (rint(200) - 100) + 'px'); d.style.setProperty('--r', rint(900) + 'deg'); d.style.animationDelay = (Math.random() * .8) + 's'; document.body.appendChild(d); setTimeout(() => d.remove(), 3800); }
  }

  // ---------- bot ----------
  const threat = (p, abs) => S.players.some(o => o !== p && !o.left && o.tk.some(x => { if (x < 0 || x > 50) return false; const d = (abs - (START[o.ci] + x) + 52) % 52; return d >= 1 && d <= 6; }));
  function botPick(p) {
    const lg = S.legal; if (lg.length === 1 || S.diff === 'easy') return lg[rint(lg.length)];
    const v = S.v; let best = lg[0], bs = -1e9;
    lg.forEach(i => {
      const r = p.tk[i], d = r < 0 ? 0 : r + v; let sc = r < 0 ? 55 : d / 4;
      if (d === DONE) sc += 120; else if (d >= 51) sc += 35;
      if (d <= 50) {
        const abs = (START[p.ci] + d) % 52;
        if (SAFE.has(abs)) sc += 22;
        else { if (S.players.some(o => o !== p && !o.left && o.tk.some(x => x >= 0 && x <= 50 && (START[o.ci] + x) % 52 === abs))) sc += 90; if (threat(p, abs)) sc -= 45; }
      }
      if (r >= 0 && r <= 50) { const ca = (START[p.ci] + r) % 52; if (!SAFE.has(ca) && threat(p, ca)) sc += 30; }   // kabur dari ancaman
      sc += Math.random() * 3; if (sc > bs) { bs = sc; best = i; }
    });
    return best;
  }
  function botSay(b, list, to) { setTimeout(() => { if (inGame() && !b.left) showEmo(b.id, list[rint(list.length)], to || myId()); }, 350); }
  function botTick() {
    if (!S.solo || !inGame() || S.busy || S.q.length) return; const p = cur(); if (!p || !p.bot || p.left) return;
    const now = performance.now(); if (S.lastIdle !== S.idleAt) { S.lastIdle = S.idleAt; S.botDue = S.idleAt + 650 + rint(550); }
    if (now < S.botDue) return;
    if (S.stage === 'roll') enq({ t: 'roll', v: 1 + rint(6), id: p.id, rid: uid() });
    else if (S.stage === 'pick') enq({ t: 'mv', i: botPick(p), id: p.id, rid: uid() });
  }
  setInterval(botTick, 250);

  // ---------- lobi ----------
  function resetGame() { S.tok++; S.q = []; S.busy = false; S.done = {}; S.players = []; S.turn = 0; S.winner = null; S.msg = ''; S.gid = ''; S.host = ''; S.ov = null; S.solo = false; S.target = ''; S.stage = 'roll'; S.legal = []; clearTokens(); setFace(1); }
  function makeLobby() {
    resetGame(); S.phase = 'lobby'; S.gid = uid(); S.host = myId(); S.players = [{ id: myId(), n: myName(), ci: 0 }]; S.invite = null; S.lastLob = performance.now();
    sendLob(); render();
  }
  function sendLob() { send({ k: 'lob', gid: S.gid, n: myName(), pl: S.players.map(p => ({ id: p.id, n: p.n, ci: p.ci })) }); }
  const freeColor = () => [0, 2, 1, 3].find(c => !S.players.some(p => p.ci === c));
  const okCi = c => Number.isInteger(c) && c >= 0 && c < 4 ? c : null;
  const BOTN = ['Robi', 'Mira', 'Bima'];
  function syncBots() {
    const me = S.players.find(x => x.id === myId()), bots = S.players.filter(x => x.bot).slice(0, S.nb); S.players = [me].concat(bots);
    while (S.players.length - 1 < S.nb) { const k = S.players.length - 1; S.players.push({ id: 'bot:' + (k + 1), n: BOTN[k], ci: freeColor(), bot: true }); }
  }
  function makeSolo() {
    resetGame(); S.solo = true; S.phase = 'lobby'; S.gid = uid(); S.host = myId(); S.invite = null;
    S.players = [{ id: myId(), n: myName(), ci: S.myci }]; syncBots(); render();
  }
  function pickColor(c) {
    if (S.phase !== 'lobby') return; const me = S.players.find(x => x.id === myId()); if (!me || me.ci === c) return;
    if (S.solo) { const t = S.players.find(x => x.ci === c && x !== me); if (t) t.ci = me.ci; me.ci = c; S.myci = c; SFX.pop(); render(); return; }   // lawan bot: tukar warna
    if (S.players.some(x => x.ci === c && x !== me)) { toast('Warna itu sudah dipakai'); return; }
    me.ci = c; if (S.host === myId()) sendLob(); else send({ k: 'col', gid: S.gid, ci: c }); SFX.pop(); render();
  }
  function joinGame() {
    const iv = S.invite; if (!iv) return;
    resetGame(); S.phase = 'lobby'; S.gid = iv.gid; S.host = iv.host; S.players = iv.pl.map(p => ({ id: p.id, n: p.n, ci: p.ci })); S.lastLob = performance.now(); S.invite = null;
    send({ k: 'join', gid: S.gid, n: myName() }); S.open = true; ui.classList.add('on'); render(); musicSync();
  }
  function startGame() {
    if (S.phase !== 'lobby' || S.host !== myId() || S.players.length < 2) return;
    if (S.solo) { const pl = S.players.map(p => ({ id: p.id, n: p.n, ci: p.ci, bot: !!p.bot })), order = pl.map(p => p.id); for (let i = order.length - 1; i > 0; i--) { const j = rint(i + 1), t = order[i]; order[i] = order[j]; order[j] = t; } begin(pl, order); return; }
    const pl = S.players.map(p => ({ id: p.id, n: p.n, ci: p.ci })), order = pl.map(p => p.id);
    for (let i = order.length - 1; i > 0; i--) { const j = rint(i + 1), t = order[i]; order[i] = order[j]; order[j] = t; }   // kocok urutan giliran
    send({ k: 'start', gid: S.gid, order, pl }); begin(pl, order);
  }
  function begin(pl, first) {
    S.tok++; S.q = []; S.busy = false; S.done = {};
    const used = new Set(), arr = pl.map(p => { const c = okCi(p.ci); if (c != null && !used.has(c)) { used.add(c); return { id: p.id, n: p.n, ci: c, bot: !!p.bot }; } return { id: p.id, n: p.n, ci: null, bot: !!p.bot }; });
    const free = [0, 2, 1, 3].filter(c => !used.has(c)); arr.forEach(p => { if (p.ci == null) p.ci = free.shift(); });
    const ord = Array.isArray(first) ? first.map(String) : [], oi = id => { const i = ord.indexOf(id); return i < 0 ? 99 : i; };
    arr.sort((a, b) => oi(a.id) - oi(b.id) || a.ci - b.ci);   // urutan giliran = hasil kocokan host
    S.players = arr.map(p => ({ id: p.id, n: String(p.n).slice(0, 14), ci: p.ci, bot: !!p.bot, tk: [-1, -1, -1, -1], vis: [-1, -1, -1, -1], six: 0, left: false }));
    S.turn = 0; S.phase = 'play'; S.winner = null; S.msg = 'Urutan main acak: ' + S.players.map(p => p.n).join(' → '); S.stage = 'roll'; S.legal = []; S.startAt = performance.now(); S.idleAt = S.startAt; S.seen = {};
    setFace(1); document.querySelectorAll('#lwl .lw-md').forEach(m => { m.innerHTML = faceHTML(1); }); buildTokens(); render(); if (myTurn()) SFX.turn(); else SFX.pop();
  }

  // ---------- buka / tutup ----------
  function openGame() { S.open = true; ui.classList.add('on'); if (S.phase === 'end' && !S.winner) S.phase = 'idle'; render(); musicSync(); }
  function closeGame(force) {
    if (!S.open) return;
    if (!force && inGame() && S.ov !== 'confirm') { S.ov = 'confirm'; render(); return; }
    if (inGame()) send({ k: 'bye', gid: S.gid });
    else if (S.phase === 'lobby') send({ k: S.host === myId() ? 'cx' : 'lv', gid: S.gid });
    S.tok++; S.open = false; S.phase = 'idle'; S.ov = null; resetGame(); ui.classList.remove('on'); refreshCard(); musicSync();
  }
  window.lnLudowBack = () => {
    if (!S.open) return false;
    if (S.ov === 'confirm') { S.ov = null; render(); } else closeGame(false);
    return true;
  };
  window.addEventListener('keydown', e => {
    if (!S.open) return;
    if (e.key === 'Escape') { e.preventDefault(); window.lnLudowBack(); }
    else if ((e.key === ' ' || e.key === 'Enter') && myTurn() && S.stage === 'roll') { e.preventDefault(); roll(); }
  }, true);

  // ---------- interaksi ----------
  ov.addEventListener('click', e => {
    const nbb = e.target.closest('[data-nb]'); if (nbb) { S.nb = +nbb.dataset.nb; syncBots(); SFX.pop(); render(); return; }
    const dfb = e.target.closest('[data-df]'); if (dfb) { S.diff = dfb.dataset.df; SFX.pop(); render(); return; }
    const cb = e.target.closest('[data-c]'); if (cb) { if (!cb.disabled) pickColor(+cb.dataset.c); return; }
    const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; const a = b.dataset.a;
    if (a === 'solo' || a === 'rs') makeSolo(); else if (a === 'mk') makeLobby(); else if (a === 'go') startGame(); else if (a === 'join') joinGame();
    else if (a === 'cancel' || a === 'quit') { if (inGame()) closeGame(true); else { send({ k: S.host === myId() ? 'cx' : 'lv', gid: S.gid }); S.phase = 'idle'; resetGame(); render(); } }
    else if (a === 'stay') { S.ov = null; render(); }
    else if (a === 'close') { S.invite = null; closeGame(true); }
  });
  ui.querySelectorAll('.lw-dp').forEach(d => d.addEventListener('click', e => { e.stopPropagation(); const el = d.closest('.lw-pc'), p = S.players.find(x => x.ci === +el.dataset.ci); if (p && p.id === myId()) roll(); }));
  tk.addEventListener('click', e => { const t = e.target.closest('.lw-t'); if (t && +t.dataset.p === S.turn) pick(+t.dataset.i); });
  $('lw-x').addEventListener('click', () => closeGame(false));
  $('lw-mus').addEventListener('click', () => { S.mus = !S.mus; try { localStorage.setItem('ln_lw_mus', S.mus ? '1' : '0'); } catch (e) {} renderFoot(); musicSync(); });
  $('lw-snd').addEventListener('click', () => { S.snd = !S.snd; try { localStorage.setItem('ln_lw_snd', S.snd ? '1' : '0'); } catch (e) {} renderFoot(); if (S.snd) SFX.pop(); });
  let lastEmo = 0;
  $('lw-rx').addEventListener('click', e => {
    const b = e.target.closest('[data-e]'); if (!b || !inGame()) return;
    const now = performance.now(); if (now - lastEmo < 900) return; lastEmo = now;
    const to = S.target || ''; send({ k: 'emo', gid: S.gid, e: b.dataset.e, to }); showEmo(myId(), b.dataset.e, to);
    if (S.solo && Math.random() < .5) { const bs = S.players.filter(x => x.bot && !x.left); if (bs.length) botSay(to && bs.find(x => x.id === to) || bs[rint(bs.length)], ['😂', '😎', '🙏', '👏', '🔥']); }
  });
  // ketuk kartu lawan = pilih target emote (ketuk lagi / tombol target = kirim ke semua)
  ui.querySelectorAll('.lw-pc .lw-nm').forEach(nm => nm.addEventListener('click', () => {
    const el = nm.closest('.lw-pc'); if (!inGame()) return; const p = S.players.find(x => x.ci === +el.dataset.ci); if (!p || p.id === myId() || p.left) return;
    S.target = S.target === p.id ? '' : p.id; renderPanels(); SFX.pop();
  }));
  $('lw-tg').addEventListener('click', () => { S.target = ''; renderPanels(); });
  // emote muncul tepat di atas dadu pengirim (dadu kita sendiri atau dadu lawan)
  function showEmo(id, emo, to) {
    const p = S.players.find(x => x.id === id); if (!p) return;
    const host = document.querySelector('#lw-p' + p.ci + ' .lw-dp'); if (!host) return;
    const tp = to && S.players.find(x => x.id === to), forMe = to === myId(), s = document.createElement('div');
    s.className = 'lw-em' + (id === myId() ? ' me' : '') + (forMe ? ' to' : '');
    s.innerHTML = '<span>' + emo + '</span>' + (tp ? '<small>→ ' + (forMe ? 'kamu' : esc(tp.n)) + '</small>' : '');
    host.querySelectorAll('.lw-em').forEach(x => x.remove()); host.appendChild(s); setTimeout(() => s.remove(), 2350);
    forMe ? SFX.turn() : SFX.pop();
  }

  // ---------- jaringan ----------
  window.lnLudowRecv = function (d) {
    if (!d || d.from === myId() || S.solo) return; const now = performance.now();
    if (d.k === 'lob') {
      if (S.phase === 'lobby' && d.gid === S.gid) { S.lastLob = now; if (Array.isArray(d.pl) && S.host !== myId()) { S.players = d.pl.map(p => ({ id: String(p.id), n: String(p.n || '').slice(0, 14), ci: okCi(p.ci) })); if (S.open) render(); } }
      else if (S.phase === 'idle' || S.phase === 'end') {
        const pl = (d.pl || []).slice(0, MAXP).map(p => ({ id: String(p.id), n: String(p.n || 'Teman').slice(0, 14), ci: okCi(p.ci) }));
        const first = !S.invite || S.invite.gid !== d.gid;
        S.invite = { gid: d.gid, host: d.from, name: String(d.n || 'Teman').slice(0, 14), pl, at: now };
        if (first) toast('🎲 ' + S.invite.name + ' mengajak main LUDOW. Buka card di room'); if (S.open) render(); refreshCard();
      }
      return;
    }
    if (d.k === 'cx') { if (S.invite && S.invite.gid === d.gid) { S.invite = null; if (S.open) render(); refreshCard(); } if (S.phase === 'lobby' && S.gid === d.gid && S.host === d.from) { S.phase = 'idle'; resetGame(); toast('Host membatalkan permainan'); render(); } return; }
    if (d.k === 'hb') { if (S.phase === 'play' && d.gid === S.gid) S.seen[d.from] = now; else if (d.gid !== S.gid) S.other = now; return; }
    if (d.gid !== S.gid) return;
    if (d.k === 'join') { if (S.phase === 'lobby' && S.host === myId() && S.players.length < MAXP && !S.players.some(p => p.id === d.from)) { S.players.push({ id: d.from, n: String(d.n || 'Teman').slice(0, 14), ci: freeColor() }); sendLob(); SFX.pop(); render(); } return; }
    if (d.k === 'col') { if (S.phase === 'lobby' && S.host === myId()) { const q = S.players.find(x => x.id === d.from), c = okCi(d.ci | 0); if (q && c != null && !S.players.some(x => x.ci === c && x !== q)) q.ci = c; sendLob(); render(); } return; }
    if (d.k === 'lv') { if (S.phase === 'lobby' && S.host === myId()) { S.players = S.players.filter(p => p.id !== d.from); sendLob(); render(); } return; }
    if (d.k === 'start') { if (S.phase === 'lobby' && d.from === S.host && Array.isArray(d.pl) && d.pl.some(p => p.id === myId())) begin(d.pl.slice(0, MAXP).map(p => ({ id: String(p.id), n: p.n, ci: p.ci })), d.order); return; }
    if (!inGame()) return;
    S.seen[d.from] = now;
    if (d.k === 'roll') { const v = d.v | 0; if (v >= 1 && v <= 6 && d.rid) enq({ t: 'roll', v, id: d.from, rid: String(d.rid) }); }
    else if (d.k === 'mv') { const i = d.i | 0; if (i >= 0 && i < 4 && d.rid) enq({ t: 'mv', i, id: d.from, rid: String(d.rid) }); }
    else if (d.k === 'skip') { if (d.rid && d.from === auth()) enq({ t: 'skip', id: String(d.id), rid: String(d.rid) }); }
    else if (d.k === 'emo') { if (EMOS.indexOf(d.e) >= 0) showEmo(d.from, d.e, typeof d.to === 'string' ? d.to : ''); }
    else if (d.k === 'bye' || d.k === 'drop') { const id = d.k === 'bye' ? d.from : String(d.id), p = S.players.find(x => x.id === id); if (p && !p.left) { p.left = true; toast(p.n + ' keluar dari game'); checkAlive(); render(); fixTurn(); } }
  };
  window.addEventListener('pagehide', () => { if (inGame()) send({ k: 'bye', gid: S.gid }); });

  setInterval(() => {
    const now = performance.now(); musicSync();
    if (S.phase === 'lobby') {
      if (S.host === myId()) { if (now - S.lastLob > 2500) { S.lastLob = now; sendLob(); } }
      else if (now - S.lastLob > 9000) { S.phase = 'idle'; resetGame(); toast('Host tidak merespons'); if (S.open) render(); }
    }
    if (inGame()) {
      send({ k: 'hb', gid: S.gid });
      if (auth() === myId()) S.players.forEach(p => { if (!p.left && !p.bot && p.id !== myId() && now - (S.seen[p.id] || S.startAt) > 16000) { send({ k: 'drop', gid: S.gid, id: p.id }); p.left = true; toast(p.n + ' terputus'); checkAlive(); render(); } });
      fixTurn();
      // pemain diam > 20 dtk: layar miliknya jalan otomatis supaya game tidak macet
      if (myTurn() && !S.busy && !S.q.length && now - S.idleAt > 20000) {
        if (S.stage === 'roll') roll();
        else if (S.stage === 'pick') { const p = cur(); pick(S.legal.slice().sort((a, b) => p.tk[b] - p.tk[a])[0]); }
      }
    }
    if (S.invite && now - S.invite.at > 8000 && S.phase !== 'lobby') { S.invite = null; if (S.open) render(); }
    refreshCard();
  }, 1000);

  // ---------- kartu masuk di dalam room ----------
  const busyOther = () => performance.now() - S.other < 5000;
  function refreshCard() {
    const c = $('lw-card'); if (!c) return;
    const tx = c.querySelector('small'), bt = c.querySelector('button'), on = inGame() || S.phase === 'lobby';
    let a, b;
    if (on) { a = 'Game sedang berjalan.'; b = 'Lanjut'; }
    else if (S.invite) { a = S.invite.name + ' mengajak main LUDOW'; b = 'Gabung'; }
    else if (busyOther()) { a = 'Temanmu lagi main. Tunggu selesai ya.'; b = 'Ajak'; }
    else { a = 'Ludo klasik 2–4 pemain. Main online bareng teman atau lawan bot.'; b = 'Main'; }
    if (tx.textContent !== a) tx.textContent = a; if (bt.textContent !== b) bt.textContent = b;
    c.classList.toggle('pulse', !on && !!S.invite);
  }
  function ensureCard() {
    if ($('lw-card')) { refreshCard(); return; }
    const ra = $('room-active-area'); if (!ra || !ra.firstElementChild) return;
    const c = document.createElement('div'); c.id = 'lw-card';
    c.innerHTML = '<span class="ic">🎲</span><span class="tx"><b>LUDOW</b><small></small></span><button type="button">Main</button>';
    const ref = $('jy-card') || $('pw-card') || $('bb-card') || $('hk-card') || $('pb-card') || $('ut-card') || $('td-card') || $('pn-card') || $('fl-card') || $('ld-card') || ra.firstElementChild; ref.insertAdjacentElement('afterend', c);
    c.querySelector('button').addEventListener('click', () => { openGame(); if (S.invite && S.phase === 'idle') joinGame(); });
    refreshCard();
  }
  lnPoll(ensureCard, 1500); ensureCard();
  setFace(1);
})();
