/* LNMusic — Ular Tangga realtime (2–4 pemain) di dalam voice room Bareng.
   Papan 3D miring, dadu bergulir, pion melompat per kotak, ular & tangga digambar vektor, chat mini + reaksi.
   Sinkron lewat koneksi room (PeerJS): pesan type "ULAR" otomatis diteruskan host ke semua peserta.
   Giliran: yang melempar dadu mengirim angkanya, semua layar menjalankan aturan yang sama (deterministik).
   Suara voice room tetap menyala selama game terbuka. */
(function () {
  'use strict';
  if (window.__lnUlar) return; window.__lnUlar = 1;

  const $ = id => document.getElementById(id);
  const peerOpen = () => { try { return connections.filter(c => c.open); } catch (e) { return []; } };
  const myId = () => { try { return peer.id || ''; } catch (e) { return ''; } };
  const myName = () => { try { return String(myDisplayName || 'Pemain').slice(0, 14); } catch (e) { return 'Pemain'; } };
  const toast = t => { try { showToast(t); } catch (e) {} };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const send = m => { m.type = 'ULAR'; m.from = myId(); peerOpen().forEach(c => { try { c.send(m); } catch (e) {} }); };
  const rint = n => Math.floor(Math.random() * n);
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  // ---------- aturan papan ----------
  const LAD = { 4: 25, 9: 31, 20: 38, 28: 76, 40: 59, 51: 67, 63: 81, 71: 91 };   // bawah -> atas
  const SNK = { 17: 7, 54: 34, 62: 43, 64: 60, 87: 57, 93: 73, 95: 75, 99: 78 };   // kepala -> ekor
  const COLS = ['#22d36a', '#ff4fa3', '#4cc9ff', '#ffb020'];
  const MAXP = 4;
  const xy = n => { const i = Math.max(1, n) - 1, r = (i / 10) | 0, k = i % 10, c = r % 2 ? 9 - k : k; return { x: 20 + c * 96 + 48, y: 20 + (9 - r) * 96 + 48 }; };

  const S = {
    open: false, phase: 'idle', gid: '', host: '', players: [], turn: 0, q: [], busy: false, done: {},
    invite: null, seen: {}, other: 0, dice: 1, winner: null, note: '', msg: '', snd: true, info: [],
    lastLob: 0, tok: 0, ov: null, chatOpen: false, startAt: 0, unread: 0, chatSig: '', pending: 0
  };
  try { S.snd = localStorage.getItem('ln_ut_snd') !== '0'; } catch (e) {}
  const inGame = () => S.phase === 'play';
  const me = () => S.players.find(p => p.id === myId());
  const cur = () => S.players[S.turn];
  const myTurn = () => inGame() && cur() && cur().id === myId();
  const alive = () => S.players.filter(p => !p.left);
  const auth = () => { const a = alive()[0]; return a ? a.id : ''; };
  const say = t => { S.info.push({ t, ts: Date.now() }); if (S.info.length > 30) S.info.shift(); };

  // ---------- suara ----------
  let AC = null;
  function ac() { if (!S.snd) return null; try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); return AC; } catch (e) { return null; } }
  function tone(f, d, type, v, to, at) {
    const a = ac(); if (!a) return; const t = a.currentTime + (at || 0), o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v || .12, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + d);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + d + .03);
  }
  const SFX = {
    roll() { for (let i = 0; i < 8; i++) tone(180 + Math.random() * 300, .05, 'square', .04, null, i * .09); },
    hop() { tone(520, .09, 'triangle', .1, 800); },
    ladder() { [523, 659, 784, 1047].forEach((f, i) => tone(f, .16, 'triangle', .12, null, i * .09)); },
    snake() { tone(620, .8, 'sawtooth', .07, 90); tone(300, .8, 'sine', .08, 70); },
    win() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, .24, 'triangle', .14, null, i * .12)); },
    turn() { tone(880, .12, 'sine', .08); tone(1175, .14, 'sine', .07, null, .1); },
    pop() { tone(700, .08, 'sine', .08, 1000); }
  };

  // ---------- papan (SVG, dibuat sekali) ----------
  function snakeSVG(h, t, pal) {
    const A = xy(h), B = xy(t), dx = B.x - A.x, dy = B.y - A.y, len = Math.hypot(dx, dy), nx = -dy / len, ny = dx / len;
    const N = Math.max(20, Math.round(len / 8)), amp = Math.min(24, len * .1), waves = Math.max(1.5, len / 190), P = [];
    for (let i = 0; i <= N; i++) { const u = i / N, w = Math.sin(u * Math.PI * 2 * waves) * amp * Math.sin(u * Math.PI); P.push({ x: A.x + dx * u + nx * w, y: A.y + dy * u + ny * w, r: Math.max(4.5, 13 - 8.5 * u) }); }
    let sh = '', ol = '', bd = '';
    for (let i = N; i >= 0; i--) { const p = P[i]; sh += '<circle cx="' + (p.x + 4) + '" cy="' + (p.y + 8) + '" r="' + p.r + '"/>'; ol += '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="' + (p.r + 2.6).toFixed(1) + '"/>'; bd += '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="' + p.r.toFixed(1) + '" fill="' + pal[((i / 2) | 0) % 2] + '"/>'; }
    const hd = P[0], nk = P[2], ang = Math.atan2(hd.y - nk.y, hd.x - nk.x) * 180 / Math.PI;
    const head = '<g transform="translate(' + hd.x.toFixed(1) + ' ' + hd.y.toFixed(1) + ') rotate(' + ang.toFixed(1) + ')"><path d="M14 0 L34 -5 M14 0 L34 5" stroke="#ff3b5c" stroke-width="3.4" stroke-linecap="round" fill="none"/>' +
      '<ellipse rx="21" ry="16.5" fill="' + pal[1] + '" stroke="#0b3d12" stroke-opacity=".55" stroke-width="2.4"/><ellipse cx="-2" cy="-5" rx="11" ry="5" fill="#fff" opacity=".22"/>' +
      '<circle cx="5" cy="-8.5" r="5.4" fill="#fff"/><circle cx="5" cy="8.5" r="5.4" fill="#fff"/><circle cx="6.6" cy="-8.5" r="2.7" fill="#111"/><circle cx="6.6" cy="8.5" r="2.7" fill="#111"/></g>';
    return '<g class="sn"><g fill="rgba(0,0,0,.26)">' + sh + '</g><g fill="rgba(10,30,20,.55)">' + ol + '</g>' + bd + head + '</g>';
  }
  function ladderSVG(b, t) {
    const A = xy(b), B = xy(t), dx = B.x - A.x, dy = B.y - A.y, len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len, nx = -uy * 15, ny = ux * 15;
    const L = (o, w, c, ex) => '<line x1="' + (A.x + nx * o + (ex || 0) * ux).toFixed(1) + '" y1="' + (A.y + ny * o + (ex || 0) * uy).toFixed(1) + '" x2="' + (B.x + nx * o).toFixed(1) + '" y2="' + (B.y + ny * o).toFixed(1) + '" stroke="' + c + '" stroke-width="' + w + '" stroke-linecap="round"/>';
    let r = '', rs = ''; const n = Math.max(3, Math.floor(len / 30));
    for (let i = 1; i < n; i++) { const u = i / n, x = A.x + dx * u, y = A.y + dy * u; r += '<line x1="' + (x - nx).toFixed(1) + '" y1="' + (y - ny).toFixed(1) + '" x2="' + (x + nx).toFixed(1) + '" y2="' + (y + ny).toFixed(1) + '" stroke="#b9772f" stroke-width="6" stroke-linecap="round"/>'; rs += '<line x1="' + (x - nx).toFixed(1) + '" y1="' + (y - ny - 1.6).toFixed(1) + '" x2="' + (x + nx).toFixed(1) + '" y2="' + (y + ny - 1.6).toFixed(1) + '" stroke="#f6cd86" stroke-width="2" stroke-linecap="round"/>'; }
    return '<g class="ld"><g transform="translate(5 9)" opacity=".3" stroke="#000">' + '<line x1="' + (A.x + nx) + '" y1="' + (A.y + ny) + '" x2="' + (B.x + nx) + '" y2="' + (B.y + ny) + '" stroke-width="8" stroke-linecap="round"/><line x1="' + (A.x - nx) + '" y1="' + (A.y - ny) + '" x2="' + (B.x - nx) + '" y2="' + (B.y - ny) + '" stroke-width="8" stroke-linecap="round"/></g>' +
      L(1, 9, '#a8651f') + L(-1, 9, '#a8651f') + L(1, 3, '#f2bd72', 0) + L(-1, 3, '#f2bd72', 0) + r + rs + '</g>';
  }
  function boardSVG() {
    let t = '', num = '';
    for (let n = 1; n <= 100; n++) {
      const p = xy(n), x = p.x - 48, y = p.y - 48, i = n - 1, r = (i / 10) | 0, k = i % 10, c = r % 2 ? 9 - k : k, dark = (r + c) % 2;
      t += '<rect x="' + (x + 1.5) + '" y="' + (y + 1.5) + '" width="93" height="93" rx="9" fill="' + (n === 100 ? 'url(#utGold)' : n === 1 ? 'url(#utStart)' : dark ? '#a99df4' : '#dedaff') + '"/>';
      num += '<text x="' + (x + 11) + '" y="' + (y + 31) + '" fill="' + (dark ? '#2a2272' : '#3a2f94') + '">' + n + '</text>';
    }
    let g = ''; Object.keys(LAD).forEach(b => { g += ladderSVG(+b, LAD[b]); });
    let s = ''; const pals = [['#8ee85a', '#2f9f2f'], ['#ffb45e', '#e24a1e'], ['#b78cff', '#6a2fd6'], ['#5fd8ff', '#1f7fd6']]; let pi = 0;
    Object.keys(SNK).forEach(h => { s += snakeSVG(+h, SNK[h], pals[pi++ % 4]); });
    return '<svg viewBox="0 0 1000 1000" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet"><defs>' +
      '<linearGradient id="utGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe58a"/><stop offset="1" stop-color="#ffb52e"/></linearGradient>' +
      '<linearGradient id="utStart" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b8f5cb"/><stop offset="1" stop-color="#6fe39a"/></linearGradient></defs>' +
      '<rect width="1000" height="1000" rx="44" fill="#6f62d8"/>' + t + '<g font-family="system-ui,sans-serif" font-weight="800" font-size="30" opacity=".92">' + num + '</g>' +
      '<text x="' + (xy(100).x + 2) + '" y="' + (xy(100).y + 36) + '" font-size="46" text-anchor="middle">🏆</text><text x="' + (xy(1).x + 2) + '" y="' + (xy(1).y + 34) + '" font-size="20" font-weight="800" text-anchor="middle" fill="#14663a" font-family="system-ui,sans-serif">START</text>' +
      g + s + '</svg>';
  }
  const TREE = '<svg viewBox="0 0 80 90"><ellipse cx="40" cy="82" rx="30" ry="7" fill="rgba(0,0,0,.35)"/><rect x="36" y="56" width="8" height="26" rx="3" fill="#6b4423"/><circle cx="40" cy="34" r="26" fill="#2f9a43"/><circle cx="26" cy="46" r="18" fill="#3dbb54"/><circle cx="55" cy="44" r="19" fill="#36ae4c"/><circle cx="34" cy="24" r="9" fill="#6fe083" opacity=".55"/></svg>';
  const PAWN = '<svg viewBox="0 0 40 64"><ellipse cx="20" cy="58" rx="15" ry="5" fill="rgba(0,0,0,.35)"/><path d="M8 56 Q8 46 15 38 L14 30 H26 L25 38 Q32 46 32 56 Z" fill="var(--c)"/><path d="M8 56 Q8 46 15 38 L17 38 Q12 46 14 56Z" fill="#fff" opacity=".25"/><ellipse cx="20" cy="30" rx="9" ry="3.4" fill="var(--c)" stroke="rgba(0,0,0,.25)"/><circle cx="20" cy="17" r="12.5" fill="var(--c)"/><circle cx="15.5" cy="12.5" r="4.4" fill="#fff" opacity=".55"/><path d="M7.5 17 A12.5 12.5 0 0 0 32.5 17" fill="rgba(0,0,0,.18)"/></svg>';
  const DOTS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  const faceHTML = v => { let h = ''; for (let i = 0; i < 9; i++) h += '<i' + (DOTS[v].indexOf(i) >= 0 ? ' class="on"' : '') + '></i>'; return h; };

  // ---------- gaya ----------
  const css = document.createElement('style');
  css.textContent = `
  #ut{--tilt:27deg;position:fixed;inset:0;z-index:2147482000;display:none;flex-direction:column;color:#fff;font-family:inherit;overflow:hidden;-webkit-user-select:none;user-select:none;background:radial-gradient(1100px 700px at 50% 38%,#2c2670 0,#16133f 55%,#0b0a24 100%)}
  #ut.on{display:flex}
  #ut button{font-family:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
  .ut-bgtree{position:absolute;width:clamp(60px,9vw,130px);opacity:.9;pointer-events:none;filter:saturate(.9)}
  .ut-top{position:relative;z-index:5;display:flex;align-items:center;gap:10px;padding:max(10px,env(safe-area-inset-top)) 18px 8px;min-height:62px}
  .ut-logo{display:flex;align-items:center;gap:8px;font-weight:800;font-size:1.15rem;letter-spacing:-.01em;flex:none}.ut-logo img{height:34px;width:34px;border-radius:9px}
  .ut-sep{width:1px;height:30px;background:rgba(255,255,255,.14);flex:none}
  .ut-chip{display:flex;align-items:center;gap:7px;height:42px;padding:0 16px;border-radius:999px;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.13);font-size:.86rem;font-weight:600;white-space:nowrap;min-width:0;backdrop-filter:blur(10px)}
  .ut-chip span{overflow:hidden;text-overflow:ellipsis;max-width:34vw}.ut-chip b{font-weight:700}
  .ut-sp{flex:1}
  .ut-ib{flex:none;height:42px;min-width:42px;padding:0 12px;border-radius:999px;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.13);color:#fff;display:flex;align-items:center;justify-content:center;gap:8px;font-size:.86rem;font-weight:600;position:relative}
  .ut-ib:active{transform:scale(.94)}.ut-ib svg{width:19px;height:19px}
  .ut-ib .dot{position:absolute;top:6px;right:6px;width:10px;height:10px;border-radius:50%;background:#ff4fa3;box-shadow:0 0 0 2px #1a1648;display:none}.ut-ib.un .dot{display:block}
  .ut-body{position:relative;z-index:2;flex:1;min-height:0;display:grid;grid-template-columns:clamp(210px,19vw,270px) minmax(0,1fr) clamp(260px,22vw,330px);gap:16px;padding:6px 20px 0}
  .ut-pl{display:flex;flex-direction:column;gap:12px;padding-top:6px;min-height:0;overflow:auto}
  .ut-pc{display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:20px;background:rgba(40,34,104,.55);border:1.5px solid rgba(255,255,255,.12);backdrop-filter:blur(10px);transition:border-color .25s,box-shadow .25s,background .25s;position:relative}
  .ut-pc.cur{border-color:var(--c);box-shadow:0 0 0 1px var(--c),0 0 28px -4px var(--c);background:rgba(var(--rgb),.14)}
  .ut-pc.off{opacity:.45}
  .ut-av{position:relative;flex:none;width:56px;height:56px;border-radius:50%;background:var(--c);display:grid;place-items:center;font-weight:800;font-size:1.3rem;color:#102;border:2.5px solid rgba(255,255,255,.85)}
  .ut-av img{width:100%;height:100%;border-radius:50%;object-fit:cover;display:block}
  .ut-av i{position:absolute;right:-1px;bottom:-1px;width:15px;height:15px;border-radius:50%;background:var(--c);border:2.5px solid #1b1750}
  .ut-pc b{display:block;font-size:1.02rem;font-weight:800;line-height:1.2;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .ut-pc small{display:block;margin-top:3px;font-size:.92rem;color:#d4d0ff;font-weight:600}.ut-pc small em{font-style:normal;font-size:1.5rem;font-weight:800;color:#fff;margin-left:4px;vertical-align:-2px}
  .ut-pc .mini{margin-left:auto;flex:none;width:30px;height:30px;opacity:.85}
  .ut-pc .emo{position:absolute;right:12px;top:-14px;font-size:2rem;animation:utEmo 1.8s ease-out forwards;pointer-events:none}
  @keyframes utEmo{0%{transform:translateY(10px) scale(.4);opacity:0}15%{transform:translateY(-4px) scale(1.25);opacity:1}100%{transform:translateY(-34px) scale(1);opacity:0}}
  .ut-rx{display:flex;gap:6px;margin-top:4px}.ut-rx button{flex:1;height:38px;border-radius:14px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.06);font-size:1.15rem}.ut-rx button:active{transform:scale(.9)}
  .ut-stage{position:relative;min-width:0;min-height:0;container-type:size;display:flex;align-items:center;justify-content:center;perspective:1500px;perspective-origin:50% 30%}
  .ut-bw{position:relative;width:min(100cqw,96cqh);aspect-ratio:1;transform-style:preserve-3d;transform:rotateX(var(--tilt));margin-top:-3%}
  .ut-bw::before,.ut-bw::after{content:"";position:absolute;inset:0;border-radius:6%;background:#2e2790;transform:translateZ(-16px)}
  .ut-bw::after{background:#1c1760;transform:translateZ(-34px);box-shadow:0 40px 80px -10px rgba(0,0,0,.7),0 0 90px rgba(120,96,255,.35)}
  .ut-plane{position:absolute;inset:0;border-radius:6%;overflow:hidden;box-shadow:0 0 0 5px #4c41c4,0 0 0 7px rgba(255,255,255,.12);transform-style:flat}
  .ut-plane svg{display:block;width:100%;height:100%}
  .ut-pawns{position:absolute;inset:0;transform-style:preserve-3d;pointer-events:none}
  .pw{position:absolute;width:0;height:0;transform-style:preserve-3d;transition:left .17s ease-out,top .17s ease-out}
  .pw.slide{transition:left .85s cubic-bezier(.5,0,.3,1),top .85s cubic-bezier(.5,0,.3,1)}
  .pw .rg{position:absolute;left:0;top:0;width:7.4cqw;max-width:62px;aspect-ratio:1;border-radius:50%;transform:translate(-50%,-50%);border:3px solid var(--c);box-shadow:0 0 18px var(--c),inset 0 0 14px var(--c);opacity:0;transition:opacity .25s}
  .pw.cur .rg{opacity:.9;animation:utRing 1.4s ease-in-out infinite}
  @keyframes utRing{50%{transform:translate(-50%,-50%) scale(1.22);opacity:.45}}
  .pw .pb{position:absolute;left:0;bottom:0;width:0;height:0;transform-origin:50% 100%;transform:rotateX(calc(var(--tilt) * -1))}
  .pw .pj{position:absolute;left:0;bottom:0;transform:translateX(-50%);width:clamp(22px,4.6cqw,40px);transform-origin:50% 100%}
  .pw .pj svg{display:block;width:100%}
  .pw.hop .pj{animation:utHop .19s ease-out}
  @keyframes utHop{50%{transform:translateX(-50%) translateY(-55%) scale(1.08,.94)}}
  .pw.big .pj{animation:utBig .9s ease-in-out}
  @keyframes utBig{20%{transform:translateX(-50%) translateY(-90%) scale(1.25)}80%{transform:translateX(-50%) translateY(-40%) scale(1.1)}}
  .ut-ov{position:absolute;inset:0;z-index:20;display:none;align-items:center;justify-content:center;padding:16px;background:rgba(10,8,38,.55);backdrop-filter:blur(6px)}
  .ut-ov.on{display:flex}
  .ut-box{width:min(100%,430px);padding:26px 22px 22px;border-radius:28px;background:linear-gradient(160deg,rgba(60,52,150,.95),rgba(30,25,90,.96));border:1px solid rgba(255,255,255,.16);text-align:center;display:flex;flex-direction:column;gap:14px;align-items:center;box-shadow:0 30px 80px -20px #000}
  .ut-box h3{font-size:1.35rem;font-weight:800}.ut-box p{font-size:.92rem;line-height:1.55;color:#cfcbff}.ut-big{font-size:3rem;line-height:1}
  .ut-row{display:flex;gap:10px;flex-wrap:wrap;justify-content:center;width:100%}
  .ut-btn{flex:1 1 auto;height:50px;padding:0 24px;border-radius:999px;border:0;font-weight:800;font-size:1rem;color:#1a0f40;background:linear-gradient(100deg,#fff,#d9d4ff)}
  .ut-btn.alt{background:rgba(255,255,255,.09);color:#fff;border:1px solid rgba(255,255,255,.16)}.ut-btn:disabled{opacity:.4}.ut-btn:active{transform:scale(.97)}
  .ut-slots{display:grid;grid-template-columns:1fr 1fr;gap:8px;width:100%}
  .ut-slot{display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:16px;background:rgba(255,255,255,.07);border:1px dashed rgba(255,255,255,.2);font-size:.84rem;font-weight:700;min-height:50px;text-align:left}
  .ut-slot.f{border-style:solid;border-color:var(--c)}.ut-slot .ut-av{width:32px;height:32px;font-size:.9rem;border-width:2px}.ut-slot span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .ut-ch{display:flex;flex-direction:column;min-height:0;border-radius:24px;background:rgba(40,34,104,.55);border:1px solid rgba(255,255,255,.12);backdrop-filter:blur(10px);overflow:hidden}
  .ut-chh{display:flex;align-items:center;gap:10px;padding:14px 16px;font-weight:800;font-size:1.05rem;border-bottom:1px solid rgba(255,255,255,.1)}.ut-chh svg{width:22px;height:22px}
  .ut-chl{flex:1;min-height:0;overflow-y:auto;padding:12px 14px;display:flex;flex-direction:column;gap:12px;-webkit-user-select:text;user-select:text}
  .ut-m{display:flex;gap:10px;align-items:flex-start}.ut-m .ut-av{width:38px;height:38px;font-size:.95rem;border-width:2px}
  .ut-m div{min-width:0;flex:1}.ut-m b{font-size:.88rem;font-weight:800}.ut-m time{float:right;font-size:.72rem;color:#9f9bd8;margin-top:2px}
  .ut-m p{font-size:.95rem;line-height:1.4;word-break:break-word;margin-top:1px}
  .ut-sy{padding:10px 12px;border-radius:14px;background:rgba(255,255,255,.07);font-size:.84rem;color:#ffb3dc;font-weight:700;line-height:1.4}
  .ut-cf{display:flex;gap:8px;padding:10px 12px;border-top:1px solid rgba(255,255,255,.1)}
  .ut-cf input{flex:1;min-width:0;height:44px;border-radius:14px;border:1px solid rgba(255,255,255,.13);background:rgba(0,0,0,.25);color:#fff;padding:0 14px;font-size:.95rem;outline:none;font-family:inherit;-webkit-user-select:text;user-select:text}
  .ut-cf button{flex:none;width:48px;height:44px;border-radius:14px;border:0;background:linear-gradient(135deg,#8f7cff,#6b5af0);color:#fff;display:grid;place-items:center}.ut-cf svg{width:21px;height:21px}
  .ut-foot{position:relative;z-index:6;display:grid;grid-template-columns:1fr auto 1fr;align-items:end;gap:16px;padding:0 20px max(16px,env(safe-area-inset-bottom));margin-top:-26px}
  .ut-tc,.ut-tg{min-width:0;display:flex;align-items:center;gap:14px;padding:14px 18px;border-radius:24px;background:rgba(40,34,104,.7);border:1px solid rgba(255,255,255,.14);backdrop-filter:blur(12px);min-width:0}
  .ut-tc{justify-self:start;max-width:440px;width:100%}.ut-tg{justify-self:end;max-width:420px;font-size:.9rem;font-weight:700;color:#e9e6ff}
  .ut-tc .dc{flex:none;width:52px;height:52px}.ut-tc b{display:block;font-size:1.12rem;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ut-tc small{display:block;margin-top:2px;font-size:.88rem;color:#cfcbff;line-height:1.35}
  .ut-tg span{font-size:2rem;flex:none}
  .ut-dw{position:relative;display:flex;flex-direction:column;align-items:center;gap:6px}
  .ut-dice{width:96px;height:96px;border-radius:24px;border:0;padding:12px;display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:repeat(3,1fr);place-items:center;background:linear-gradient(145deg,#fff,#d8d5f0 70%,#bdb8e6);box-shadow:0 8px 0 #9d96d6,0 18px 30px rgba(0,0,0,.5),0 0 0 1px rgba(255,255,255,.6) inset;transition:transform .15s,box-shadow .2s;color:#2a2272}
  .ut-dice i{width:17px;height:17px;border-radius:50%;opacity:0;background:radial-gradient(circle at 35% 30%,#4b4398,#1d1760)}.ut-dice i.on{opacity:1}
  .ut-dice.can{animation:utCan 1.3s ease-in-out infinite;box-shadow:0 8px 0 #9d96d6,0 18px 30px rgba(0,0,0,.5),0 0 34px 6px rgba(143,124,255,.75)}
  @keyframes utCan{50%{transform:translateY(-6px) scale(1.04)}}
  .ut-dice.roll{animation:utRoll .85s cubic-bezier(.3,.6,.4,1)}
  @keyframes utRoll{0%{transform:translateY(0) rotate(0)}20%{transform:translateY(-46px) rotate(160deg) scale(1.15)}45%{transform:translateY(0) rotate(300deg)}62%{transform:translateY(-22px) rotate(420deg)}80%{transform:translateY(0) rotate(520deg)}100%{transform:translateY(0) rotate(720deg)}}
  .ut-dice:disabled{cursor:default}
  .ut-cap{font-size:.74rem;font-weight:800;color:#cfcbff;height:16px;letter-spacing:.02em}
  .ut-cfx{position:absolute;top:-20px;width:11px;height:16px;border-radius:3px;z-index:60;pointer-events:none;animation:utCf 3.2s ease-in forwards}
  @keyframes utCf{to{transform:translate(var(--dx),105vh) rotate(var(--r));opacity:.9}}
  .ut-cw{display:none}
  @media (max-width:980px){
    #ut{--tilt:18deg}
    .ut-top{padding:max(8px,env(safe-area-inset-top)) 12px 6px;gap:8px;min-height:54px}.ut-logo span,.ut-sep{display:none}.ut-chip{height:38px;padding:0 12px;font-size:.8rem}.ut-ib{height:38px;min-width:38px;padding:0 10px}.ut-ib em{display:none}
    .ut-body{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr);gap:8px;padding:2px 10px 0}
    .ut-pl{flex-direction:row;overflow-x:auto;gap:8px;padding:2px 0;scrollbar-width:none}.ut-pl::-webkit-scrollbar{display:none}.ut-rx{display:none}
    .ut-pc{flex:1 0 auto;min-width:132px;padding:8px 10px;gap:8px;border-radius:16px}.ut-av{width:40px;height:40px;font-size:1rem}.ut-pc b{font-size:.86rem;max-width:92px}.ut-pc small{font-size:.76rem;margin-top:1px}.ut-pc small em{font-size:1.1rem}.ut-pc .mini{display:none}
    .ut-ch{position:fixed;left:0;right:0;bottom:0;z-index:40;height:62vh;border-radius:26px 26px 0 0;transform:translateY(105%);transition:transform .3s cubic-bezier(.22,1,.36,1);background:rgba(24,20,76,.98)}.ut-ch.on{transform:none}
    .ut-cw{display:grid}
    .ut-foot{grid-template-columns:1fr auto 1fr;padding:0 12px max(12px,env(safe-area-inset-bottom));gap:10px;margin-top:-18px}
    .ut-tg{display:none}.ut-tc{grid-column:1;min-width:0;padding:9px 12px;gap:8px;border-radius:18px}.ut-tc .dc{display:none}.ut-tc b{font-size:.92rem}.ut-tc small{font-size:.74rem;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}.ut-chip .ol{display:none}
    .ut-dice{width:84px;height:84px;padding:10px;border-radius:21px}.ut-dice i{width:14px;height:14px}
    .ut-fr{justify-self:end;display:flex;gap:8px;grid-column:3}
  }
  @media (min-width:981px){.ut-fr{display:none}}
  @media (max-height:520px) and (orientation:landscape){
    #ut{--tilt:14deg}.ut-top{min-height:44px;padding-top:max(4px,env(safe-area-inset-top));padding-bottom:2px}.ut-chip,.ut-ib{height:34px}
    .ut-body{grid-template-columns:150px minmax(0,1fr);grid-template-rows:minmax(0,1fr);gap:8px}.ut-pl{flex-direction:column;overflow-y:auto}.ut-pc{min-width:0;flex:none}.ut-pc b{max-width:70px}
    .ut-foot{position:absolute;left:0;right:0;bottom:0;margin:0;padding:0 10px max(6px,env(safe-area-inset-bottom));pointer-events:none}.ut-foot>*{pointer-events:auto}.ut-tc{max-width:210px}.ut-tc small{display:none}.ut-dice{width:64px;height:64px;padding:8px;border-radius:16px}.ut-dice i{width:11px;height:11px}.ut-cap{display:none}
    .ut-ch{height:86vh}
  }
  @media (prefers-reduced-motion:reduce){.pw,.pw.slide{transition-duration:.01s}.ut-dice.can{animation:none}}
  #ut-card{display:flex;align-items:center;gap:14px;padding:14px 16px;border-radius:20px;background:linear-gradient(110deg,rgba(255,255,255,.1),rgba(130,100,255,.16));border:1px solid rgba(160,140,255,.4)}
  #ut-card.pulse{animation:utp 1.1s ease-in-out infinite}@keyframes utp{50%{box-shadow:0 0 0 6px rgba(150,120,255,.25)}}
  #ut-card .ic{flex:none;width:46px;height:46px;border-radius:14px;display:grid;place-items:center;font-size:24px;background:linear-gradient(120deg,#7c5cff,#c25cff)}
  #ut-card .tx{flex:1;min-width:0}#ut-card .tx b{display:block;font-size:.95rem;color:#fff}#ut-card .tx small{display:block;margin-top:2px;font-size:.74rem;color:#a9a6c8;line-height:1.4}
  #ut-card button{flex:none;height:38px;padding:0 18px;border-radius:999px;border:0;font-weight:800;font-size:.8rem;color:#1a0f40;background:linear-gradient(100deg,#d9d4ff,#b9a8ff);cursor:pointer}`;
  document.head.appendChild(css);

  // ---------- kerangka UI ----------
  const IC = {
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4H5a1 1 0 00-1 1v14a1 1 0 001 1h4M16 8l4 4-4 4M20 12H9"/></svg>',
    snd: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16 8.5a5 5 0 010 7M18.5 6a8.5 8.5 0 010 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    mute: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M17 9l5 6M22 9l-5 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    fs: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
    chat: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 4h16a2 2 0 012 2v10a2 2 0 01-2 2H9l-5 4v-4a2 2 0 01-2-2V6a2 2 0 012-2z"/></svg>',
    send: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M2.5 11.2L21 3.2c.9-.4 1.8.5 1.4 1.4l-8 18.5c-.4.9-1.7.9-2 0l-2.2-6.4-6.4-2.2c-1-.3-1-1.6-.3-1.9z"/></svg>',
    users: '<svg viewBox="0 0 24 24" fill="currentColor" width="18" height="18"><circle cx="9" cy="8" r="4"/><path d="M1.5 20c0-4 3.4-6.5 7.5-6.5s7.5 2.5 7.5 6.5z"/><path d="M16 4.3a4 4 0 010 7.4M18 14c3 .6 4.5 2.6 4.5 6" fill="none" stroke="currentColor" stroke-width="2"/></svg>'
  };
  const ui = document.createElement('div');
  ui.id = 'ut';
  ui.innerHTML =
    '<div class="ut-bgtree" style="left:1%;bottom:14%">' + TREE + '</div><div class="ut-bgtree" style="right:2%;top:24%">' + TREE + '</div><div class="ut-bgtree" style="right:9%;bottom:12%;width:clamp(50px,7vw,100px)">' + TREE + '</div>' +
    '<div class="ut-top"><div class="ut-logo"><img src="./icons/icon-192.png" alt=""><span>LNMusic</span></div><div class="ut-sep"></div>' +
    '<div class="ut-chip"><span id="ut-room">Room</span></div><div class="ut-chip" id="ut-cnt">' + IC.users + '<span><b>1</b><em class="ol"> online</em></span></div><div class="ut-sp"></div>' +
    '<button class="ut-ib" id="ut-snd" type="button" aria-label="Suara">' + IC.snd + '</button><button class="ut-ib" id="ut-fs" type="button" aria-label="Layar penuh">' + IC.fs + '</button>' +
    '<button class="ut-ib" id="ut-x" type="button">' + IC.x + '<em>Keluar</em></button></div>' +
    '<div class="ut-body"><div class="ut-pl" id="ut-pl"></div>' +
    '<div class="ut-stage"><div class="ut-bw"><div class="ut-plane">' + boardSVG() + '</div><div class="ut-pawns" id="ut-pawns"></div></div><div class="ut-ov" id="ut-ov"></div></div>' +
    '<div class="ut-ch" id="ut-ch"><div class="ut-chh">' + IC.chat + 'Chat Room</div><div class="ut-chl" id="ut-chl"></div><div class="ut-cf"><input id="ut-ci" maxlength="200" placeholder="Ketik pesan..." autocomplete="off"><button id="ut-cs" type="button" aria-label="Kirim">' + IC.send + '</button></div></div></div>' +
    '<div class="ut-foot"><div class="ut-tc" id="ut-tc"></div><div class="ut-dw"><button class="ut-dice" id="ut-dice" type="button" aria-label="Lempar dadu">' + faceHTML(1) + '</button><div class="ut-cap" id="ut-cap"></div></div>' +
    '<div class="ut-tg"><span>🏆</span><div>Target: Finish duluan untuk menang! 👑</div></div><div class="ut-fr"><button class="ut-ib ut-cw" id="ut-cb" type="button" aria-label="Chat">' + IC.chat + '<i class="dot"></i></button></div></div>';
  document.body.appendChild(ui);
  const dice = $('ut-dice'), pawns = $('ut-pawns'), ov = $('ut-ov');

  // ---------- avatar ----------
  function avOf(id, name, col) {
    let src = '';
    try { src = id === myId() ? (myProfile && myProfile.avatar) : (profiles[id] && profiles[id].avatar); } catch (e) {}
    return '<span class="ut-av" style="--c:' + col + '">' + (src ? '<img src="' + src + '" alt="">' : esc((name || '?').charAt(0).toUpperCase())) + '</span>';
  }
  const rgbOf = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16)).join(',');
  const roomName = () => { try { return (session === 'custom' && customRoom && customRoom.title) || 'Room'; } catch (e) { return 'Room'; } };

  // ---------- render ----------
  const btn = (a, label, alt, dis) => '<button type="button" class="ut-btn' + (alt ? ' alt' : '') + '" data-a="' + a + '"' + (dis ? ' disabled' : '') + '>' + label + '</button>';
  function slotsHTML() {
    let h = '<div class="ut-slots">';
    for (let i = 0; i < MAXP; i++) { const p = S.players[i]; h += p ? '<div class="ut-slot f" style="--c:' + COLS[i] + '">' + avOf(p.id, p.n, COLS[i]) + '<span>' + esc(p.n) + (p.id === S.host ? ' 👑' : '') + '</span></div>' : '<div class="ut-slot"><span style="opacity:.55">Menunggu…</span></div>'; }
    return h + '</div>';
  }
  function renderOv() {
    let h = '';
    const n = peerOpen().length;
    if (S.ov === 'confirm') h = '<div class="ut-box"><h3>Keluar dari game?</h3><p>Kamu akan dianggap menyerah dan permainan lanjut tanpamu.</p><div class="ut-row">' + btn('stay', 'Lanjut main') + btn('quit', 'Keluar', 1) + '</div></div>';
    else if (S.phase === 'lobby') {
      const isH = S.host === myId();
      h = '<div class="ut-box"><div class="ut-big">🐍🪜</div><h3>Ruang tunggu</h3>' + slotsHTML() +
        (isH ? '<p>' + (S.players.length < 2 ? 'Teman di room akan dapat ajakan. Minimal 2 pemain.' : 'Siap? Tekan mulai kapan saja.') + '</p><div class="ut-row">' + btn('go', 'Mulai main', 0, S.players.length < 2) + btn('cancel', 'Batal', 1) + '</div>'
          : '<p>Menunggu host memulai permainan…</p><div class="ut-row">' + btn('quit', 'Keluar', 1) + '</div>') + '</div>';
    } else if (S.phase === 'end') {
      const w = S.winner;
      h = '<div class="ut-box"><div class="ut-big">' + (w ? '🏆' : '🏁') + '</div><h3>' + (w ? (w.id === myId() ? 'Kamu menang! 🎉' : esc(w.n) + ' menang!') : 'Game selesai') + '</h3><p>' + (S.note ? esc(S.note) : (w ? 'Sampai di kotak 100 duluan. Seru banget!' : '')) + '</p>' +
        (S.invite ? '<p style="color:#ffb3dc;font-weight:700">' + esc(S.invite.name) + ' mengajak main lagi</p><div class="ut-row">' + btn('join', 'Gabung') + btn('close', 'Tutup', 1) + '</div>'
          : '<div class="ut-row">' + btn('mk', 'Main lagi') + btn('close', 'Tutup', 1) + '</div>') + '</div>';
    } else if (S.phase === 'idle') {
      if (S.invite) h = '<div class="ut-box"><div class="ut-big">🐍🪜</div><h3>Ajakan main!</h3><p>' + esc(S.invite.name) + ' mengajak main Ular Tangga. Siapa duluan sampai kotak 100?</p><div class="ut-row">' + btn('join', 'Gabung') + btn('close', 'Nanti', 1) + '</div></div>';
      else if (!n) h = '<div class="ut-box"><h3>Belum ada teman main</h3><p>Masuk room Bareng dulu, lalu ajak temanmu main Ular Tangga.</p><div class="ut-row">' + btn('close', 'Tutup', 1) + '</div></div>';
      else h = '<div class="ut-box"><div class="ut-big">🐍🪜</div><h3>Ular Tangga</h3><p>2 sampai 4 pemain, bergantian melempar dadu. Naik tangga, hindari ular. Dapat angka 6 boleh lempar lagi. Harus pas di kotak 100 untuk menang.</p><div class="ut-row">' + btn('mk', 'Buat permainan') + btn('close', 'Tutup', 1) + '</div></div>';
    }
    const html = h; if (ov._h !== html) { ov._h = html; ov.innerHTML = html; }
    ov.classList.toggle('on', !!h);
  }
  function renderPlayers() {
    let h = '';
    const list = S.players.length ? S.players : (me() ? [] : []);
    list.forEach((p, i) => {
      const c = COLS[p.col], on = inGame() && S.turn === i && !p.left;
      h += '<div class="ut-pc' + (on ? ' cur' : '') + (p.left ? ' off' : '') + '" id="ut-p' + i + '" style="--c:' + c + ';--rgb:' + rgbOf(c) + '">' + avOf(p.id, p.n, c).replace('</span>', '<i></i></span>') +
        '<div style="min-width:0"><b>' + esc(p.n) + (on ? ' 👑' : '') + (p.id === myId() ? ' (kamu)' : '') + '</b><small>' + (p.left ? 'Keluar' : 'Posisi:<em data-pos="' + i + '">' + (p.vis || 0) + '</em>') + '</small></div>' +
        '<svg class="mini" viewBox="0 0 40 64" style="--c:' + c + '">' + PAWN.slice(PAWN.indexOf('>') + 1, -6) + '</svg></div>';
    });
    if (inGame()) h += '<div class="ut-rx">' + ['😂', '😭', '🔥', '❤️'].map(e => '<button type="button" data-e="' + e + '">' + e + '</button>').join('') + '</div>';
    const pl = $('ut-pl'); if (pl._h !== h) { pl._h = h; pl.innerHTML = h; }
  }
  function renderFoot() {
    const p = cur(), can = myTurn() && !S.busy && !S.q.length;
    let t = '', s = '', col = '#fff';
    if (inGame() && p) {
      col = COLS[p.col]; t = 'Giliran: <span style="color:' + col + '">' + esc(p.id === myId() ? 'Kamu' : p.n) + '</span>';
      s = S.msg || (p.id === myId() ? 'Lempar dadu untuk melangkah!' : 'Menunggu ' + esc(p.n) + ' melempar dadu…');
    } else if (S.phase === 'end') { t = 'Game selesai'; s = S.winner ? esc(S.winner.n) + ' sampai di kotak 100 🏆' : ''; }
    else { t = 'Ular Tangga'; s = S.phase === 'lobby' ? 'Menunggu pemain bergabung…' : 'Belum mulai'; }
    const html = '<svg class="dc" viewBox="0 0 48 48"><rect x="4" y="4" width="40" height="40" rx="11" fill="#fff"/><g fill="#2a2272"><circle cx="15" cy="15" r="3.4"/><circle cx="33" cy="15" r="3.4"/><circle cx="24" cy="24" r="3.4"/><circle cx="15" cy="33" r="3.4"/><circle cx="33" cy="33" r="3.4"/></g></svg><div style="min-width:0"><b>' + t + '</b><small>' + s + '</small></div>';
    const tc = $('ut-tc'); if (tc._h !== html) { tc._h = html; tc.innerHTML = html; }
    dice.disabled = !can; dice.classList.toggle('can', can);
    $('ut-cap').textContent = can ? 'TAP UNTUK LEMPAR' : '';
  }
  function renderTop() {
    $('ut-room').textContent = 'Room: ' + roomName() + ' ♡';
    $('ut-cnt').querySelector('b').textContent = peerOpen().length + 1;
    $('ut-snd').innerHTML = S.snd ? IC.snd : IC.mute;
  }
  function render() { renderTop(); renderPlayers(); renderFoot(); renderOv(); placePawns(); }

  // ---------- pion ----------
  function placePawns(slide) {
    const live = {};
    const grp = {}; S.players.forEach((p, i) => { if (p.left) return; const c = Math.max(1, p.vis || 0); (grp[c] = grp[c] || []).push(i); });
    S.players.forEach((p, i) => {
      let el = $('ut-pw' + i);
      if (p.left) { if (el) el.remove(); return; }
      if (!el) {
        el = document.createElement('div'); el.id = 'ut-pw' + i; el.className = 'pw'; el.style.setProperty('--c', COLS[p.col]);
        el.innerHTML = '<i class="rg"></i><div class="pb"><div class="pj">' + PAWN + '</div></div>'; pawns.appendChild(el);
      }
      live[i] = 1;
      const c = Math.max(1, p.vis || 0), g = grp[c], k = g.indexOf(i), n = g.length, q = xy(c);
      const OFF = [[[0, 0]], [[-2.1, 0], [2.1, 0]], [[-2.4, 0], [2.4, 0], [0, 2.6]], [[-2.4, -.4], [2.4, -.4], [-2.4, 2.8], [2.4, 2.8]]][n - 1][k];
      const top = q.y / 10 + 1.9 + OFF[1];
      el.style.left = (q.x / 10 + OFF[0]) + '%'; el.style.top = top + '%'; el.style.zIndex = Math.round(top * 10);
      el.classList.toggle('cur', inGame() && S.turn === i);
      el.classList.toggle('slide', !!slide);
    });
    Array.prototype.slice.call(pawns.children).forEach(el => { const i = +el.id.slice(5); if (!live[i]) el.remove(); });
  }
  function clearPawns() { pawns.innerHTML = ''; }
  function updPos() { S.players.forEach((p, i) => { const e = ui.querySelector('[data-pos="' + i + '"]'); if (e && e.textContent !== String(p.vis || 0)) e.textContent = p.vis || 0; }); }

  // ---------- jalannya giliran ----------
  function setFace(v) { dice.innerHTML = faceHTML(v); S.dice = v; }
  async function rollDice(v, tok) {
    SFX.roll(); dice.classList.remove('can'); dice.classList.remove('roll'); void dice.offsetWidth; dice.classList.add('roll');
    const t0 = performance.now(); while (performance.now() - t0 < 820) { setFace(1 + rint(6)); await sleep(80); if (S.tok !== tok) return; }
    setFace(v); await sleep(120); dice.classList.remove('roll');
  }
  function advance() { const n = S.players.length; for (let i = 0; i < n; i++) { S.turn = (S.turn + 1) % n; if (!S.players[S.turn].left) break; } }
  function checkAlive() {
    if (S.phase !== 'play') return;
    const a = alive(); if (a.length < 2) { S.winner = a[0] || null; S.note = a[0] ? 'Semua lawan keluar dari game.' : ''; S.phase = 'end'; S.q = []; render(); if (a[0] && a[0].id === myId()) { SFX.win(); } }
  }
  async function doAction(a, tok) {
    const p = cur(); if (!p || p.id !== a.id) return;
    if (a.t === 'skip') { say(p.n + ' dilewati (tidak merespons)'); S.msg = p.n + ' dilewati.'; advance(); render(); return; }
    const v = a.v; S.msg = ''; renderFoot();
    await rollDice(v, tok); if (S.tok !== tok) return;
    let to = p.pos + v, path = [], jump = 0, kind = '';
    if (to > 100) { to = p.pos; S.msg = p.n + ' dapat ' + v + '. Harus pas di 100, tetap di kotak ' + p.pos + '.'; }
    else for (let i = p.pos + 1; i <= to; i++) path.push(i);
    if (LAD[to]) { jump = LAD[to]; kind = 'l'; } else if (SNK[to]) { jump = SNK[to]; kind = 's'; }
    const dest = jump || to; p.pos = dest;
    if (path.length) S.msg = p.n + ' dapat ' + v + (jump ? (kind === 'l' ? ' → naik tangga ke ' + jump + ' 🪜' : ' → digigit ular, turun ke ' + jump + ' 🐍') : ' → kotak ' + to);
    renderFoot();
    for (const c of path) { p.vis = c; placePawns(); updPos(); const el = $('ut-pw' + S.turn); if (el) { el.classList.remove('hop'); void el.offsetWidth; el.classList.add('hop'); } SFX.hop(); await sleep(190); if (S.tok !== tok) return; }
    if (jump) {
      await sleep(260); if (S.tok !== tok) return;
      p.vis = jump; placePawns(true); updPos(); const el = $('ut-pw' + S.turn); if (el) el.classList.add('big');
      kind === 'l' ? SFX.ladder() : SFX.snake(); say(p.n + (kind === 'l' ? ' naik tangga 🪜 ' : ' digigit ular 🐍 ') + to + ' → ' + jump);
      await sleep(900); if (S.tok !== tok) return; if (el) el.classList.remove('big'); placePawns(false);
    }
    if (dest === 100) { win(p); return; }
    if (v === 6 && path.length) { S.msg += ' · Angka 6! Lempar lagi'; say(p.n + ' dapat 6, lempar lagi'); } else { advance(); }
    if (myTurn()) SFX.turn();
    render();
  }
  function win(p) {
    S.winner = p; S.phase = 'end'; S.note = ''; say(p.n + ' menang! 🏆'); S.q = []; SFX.win(); render(); confetti();
  }
  async function runQ() {
    if (S.busy) return; S.busy = true; const tok = S.tok;
    try { while (S.q.length && S.tok === tok && S.phase === 'play') { const a = S.q.shift(); await doAction(a, tok); } }
    catch (e) { console.warn('ular', e); }
    finally { if (S.tok === tok) { S.busy = false; if (S.phase === 'play') { renderFoot(); fixTurn(); } } }
  }
  function enq(a) { if (a.rid) { if (S.done[a.rid]) return; S.done[a.rid] = 1; } S.q.push(a); runQ(); }
  function roll() {
    if (!myTurn() || S.busy || S.q.length) return;
    const v = 1 + rint(6), rid = uid(); send({ k: 'roll', gid: S.gid, v, rid }); enq({ t: 'roll', v, id: myId(), rid });
  }
  function fixTurn() {
    if (S.phase !== 'play' || S.busy || S.q.length || auth() !== myId()) return;
    const p = cur(); if (p && p.left) { const rid = uid(); send({ k: 'skip', gid: S.gid, id: p.id, rid }); enq({ t: 'skip', id: p.id, rid }); }
  }
  function confetti() {
    const cols = ['#ffd24d', '#ff4fa3', '#4cc9ff', '#22d36a', '#b99bff', '#fff'];
    for (let i = 0; i < 70; i++) { const d = document.createElement('i'); d.className = 'ut-cfx'; d.style.left = rint(100) + '%'; d.style.background = cols[rint(6)]; d.style.setProperty('--dx', (rint(200) - 100) + 'px'); d.style.setProperty('--r', rint(900) + 'deg'); d.style.animationDelay = (Math.random() * .9) + 's'; d.style.animationDuration = (2.4 + Math.random() * 1.8) + 's'; ui.appendChild(d); setTimeout(() => d.remove(), 5200); }
  }

  // ---------- lobi ----------
  function resetGame() { S.tok++; S.q = []; S.busy = false; S.done = {}; S.players = []; S.turn = 0; S.winner = null; S.note = ''; S.msg = ''; S.gid = ''; S.host = ''; S.ov = null; clearPawns(); setFace(1); }
  function makeLobby() {
    resetGame(); S.phase = 'lobby'; S.gid = uid(); S.host = myId(); S.players = [{ id: myId(), n: myName(), col: 0 }]; S.invite = null; S.lastLob = performance.now(); S.info = [];
    sendLob(); render();
  }
  function sendLob() { send({ k: 'lob', gid: S.gid, n: myName(), pl: S.players.map(p => ({ id: p.id, n: p.n })) }); }
  function joinGame() {
    const iv = S.invite; if (!iv) return;
    resetGame(); S.phase = 'lobby'; S.gid = iv.gid; S.host = iv.host; S.players = iv.pl.map((p, i) => ({ id: p.id, n: p.n, col: i })); S.lastLob = performance.now(); S.invite = null;
    send({ k: 'join', gid: S.gid, n: myName() }); S.open = true; ui.classList.add('on'); render();
  }
  function startGame() {
    if (S.phase !== 'lobby' || S.host !== myId() || S.players.length < 2) return;
    const first = rint(S.players.length);
    send({ k: 'start', gid: S.gid, first, pl: S.players.map(p => ({ id: p.id, n: p.n })) }); begin(S.players, first);
  }
  function begin(pl, first) {
    S.tok++; S.q = []; S.busy = false; S.done = {};
    S.players = pl.map((p, i) => ({ id: p.id, n: String(p.n).slice(0, 14), col: i, pos: 0, vis: 0, left: false }));
    S.turn = first | 0; S.phase = 'play'; S.winner = null; S.note = ''; S.msg = ''; S.startAt = performance.now(); S.seen = {}; S.info = [];
    say('Game dimulai! Selamat bermain~ 🎉'); setFace(1); clearPawns(); render();
    if (myTurn()) SFX.turn(); else SFX.pop();
  }

  // ---------- buka / tutup ----------
  function openGame() {
    S.open = true; ui.classList.add('on'); if (S.phase === 'end' && !S.winner && !S.note) S.phase = 'idle';
    try { const t = (document.getElementById('ln-mnav') || {}).style; } catch (e) {}
    render(); renderChat(true);
  }
  function closeGame(force) {
    if (!S.open) return;
    if (!force && inGame() && S.ov !== 'confirm') { S.ov = 'confirm'; render(); return; }
    if (inGame()) send({ k: 'bye', gid: S.gid });
    else if (S.phase === 'lobby') send({ k: S.host === myId() ? 'cx' : 'lv', gid: S.gid });
    S.tok++; S.open = false; S.phase = 'idle'; S.ov = null; S.chatOpen = false; $('ut-ch').classList.remove('on'); resetGame(); ui.classList.remove('on'); refreshCard();
    try { if (document.fullscreenElement) document.exitFullscreen(); } catch (e) {}
  }
  window.lnUlarBack = () => {
    if (!S.open) return false;
    if (S.chatOpen) { S.chatOpen = false; $('ut-ch').classList.remove('on'); return true; }
    if (S.ov === 'confirm') { S.ov = null; render(); } else closeGame(false);
    return true;
  };
  window.addEventListener('keydown', e => { if (!S.open) return; if (e.key === 'Escape') { e.preventDefault(); window.lnUlarBack(); } else if ((e.key === ' ' || e.key === 'Enter') && document.activeElement && document.activeElement.id !== 'ut-ci' && myTurn()) { e.preventDefault(); roll(); } }, true);

  // ---------- interaksi ----------
  const onClick = e => {
    const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; const a = b.dataset.a;
    if (a === 'mk') makeLobby(); else if (a === 'go') startGame();
    else if (a === 'join') joinGame();
    else if (a === 'cancel' || a === 'quit') { if (inGame()) closeGame(true); else { send({ k: S.host === myId() ? 'cx' : 'lv', gid: S.gid }); S.phase = 'idle'; resetGame(); render(); } }
    else if (a === 'stay') { S.ov = null; render(); }
    else if (a === 'close') { S.invite = null; closeGame(true); }
  };
  ov.addEventListener('click', onClick);
  dice.addEventListener('click', roll);
  $('ut-x').addEventListener('click', () => closeGame(false));
  $('ut-snd').addEventListener('click', () => { S.snd = !S.snd; try { localStorage.setItem('ln_ut_snd', S.snd ? '1' : '0'); } catch (e) {} renderTop(); if (S.snd) SFX.pop(); });
  $('ut-fs').addEventListener('click', () => { try { if (document.fullscreenElement) document.exitFullscreen(); else (ui.requestFullscreen || ui.webkitRequestFullscreen).call(ui); } catch (e) {} });
  $('ut-pl').addEventListener('click', e => { const b = e.target.closest('[data-e]'); if (!b || !inGame()) return; const emo = b.dataset.e; send({ k: 'emo', gid: S.gid, e: emo }); showEmo(myId(), emo); });
  function showEmo(id, emo) { const i = S.players.findIndex(p => p.id === id); const el = $('ut-p' + i); if (!el) return; const s = document.createElement('span'); s.className = 'emo'; s.textContent = emo; el.appendChild(s); setTimeout(() => s.remove(), 1900); SFX.pop(); }

  // ---------- chat mini (memakai chat room yang sudah ada) ----------
  function avByName(n) { try { const e = Object.entries(members).find(([id, m]) => m && m.name === n); if (e) return e[0]; } catch (e) {} return ''; }
  const fmtT = ts => { try { return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } };
  function chatItems() {
    const arr = [];
    try { chatLog.slice(-40).forEach(m => { if (m.sys) arr.push({ sys: 1, t: m.text, ts: m.ts }); else if (!m.kind || m.kind === 'text') arr.push({ n: m.sender, t: m.text, ts: m.ts, me: m.isMe }); }); } catch (e) {}
    S.info.forEach(i => arr.push({ sys: 1, g: 1, t: i.t, ts: i.ts }));
    arr.sort((a, b) => a.ts - b.ts); return arr.slice(-40);
  }
  function renderChat(force) {
    const items = chatItems(), sig = items.length + '|' + (items.length ? items[items.length - 1].ts + items[items.length - 1].t : '');
    if (!force && sig === S.chatSig) return; const grew = S.chatSig !== '' && sig !== S.chatSig; S.chatSig = sig;
    const l = $('ut-chl'), atEnd = l.scrollHeight - l.scrollTop - l.clientHeight < 60;
    l.innerHTML = items.map(m => {
      if (m.sys) return '<div class="ut-sy">' + (m.g ? '' : 'ℹ️ ') + esc(m.t) + '</div>';
      const id = m.me ? myId() : avByName(m.n), idx = S.players.findIndex(p => p.id === id), col = idx >= 0 ? COLS[S.players[idx].col] : '#8f7cff';
      return '<div class="ut-m">' + avOf(id, m.n, col) + '<div><time>' + fmtT(m.ts) + '</time><b style="color:' + col + '">' + esc(m.n) + '</b><p>' + esc(m.t) + '</p></div></div>';
    }).join('');
    if (atEnd || force) l.scrollTop = l.scrollHeight;
    if (grew && !S.chatOpen && window.innerWidth <= 980) { S.unread++; $('ut-cb').classList.add('un'); }
  }
  function sendChat() {
    const i = $('ut-ci'), text = i.value.trim(); if (!text) return;
    try {
      if (!isRoomConnected) return toast('Masuk room dulu untuk ngobrol');
      const id = uid(), ts = Date.now(); appendUserChat(myDisplayName, text, true, { id, ts, kind: 'text' });
      connections.forEach(c => { if (c.open) c.send({ type: 'CHAT', name: myDisplayName, text, id, ts, kind: 'text' }); });
    } catch (e) {}
    i.value = ''; renderChat(true);
  }
  $('ut-cs').addEventListener('click', sendChat);
  $('ut-ci').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); sendChat(); } e.stopPropagation(); });
  $('ut-ci').addEventListener('keyup', e => e.stopPropagation());
  $('ut-cb').addEventListener('click', () => { S.chatOpen = !S.chatOpen; $('ut-ch').classList.toggle('on', S.chatOpen); if (S.chatOpen) { S.unread = 0; $('ut-cb').classList.remove('un'); renderChat(true); } });
  $('ut-chl').addEventListener('click', () => { });
  ui.addEventListener('click', e => { if (S.chatOpen && window.innerWidth <= 980 && !e.target.closest('#ut-ch') && !e.target.closest('#ut-cb')) { S.chatOpen = false; $('ut-ch').classList.remove('on'); } });

  // ---------- jaringan ----------
  window.lnUlarRecv = function (d) {
    if (!d || d.from === myId()) return; const now = performance.now();
    if (d.k === 'lob') {
      if (S.phase === 'lobby' && d.gid === S.gid) { S.lastLob = now; if (Array.isArray(d.pl) && S.host !== myId()) { S.players = d.pl.map((p, i) => ({ id: String(p.id), n: String(p.n || '').slice(0, 14), col: i })); if (S.open) render(); } }
      else if (S.phase === 'idle' || S.phase === 'end') {
        const pl = (d.pl || []).slice(0, MAXP).map(p => ({ id: String(p.id), n: String(p.n || 'Teman').slice(0, 14) }));
        const first = !S.invite || S.invite.gid !== d.gid;
        S.invite = { gid: d.gid, host: d.from, name: String(d.n || 'Teman').slice(0, 14), pl, at: now };
        if (first) toast('🐍 ' + S.invite.name + ' mengajak main Ular Tangga. Buka card di room'); if (S.open) render(); refreshCard();
      }
      return;
    }
    if (d.k === 'cx') { if (S.invite && S.invite.gid === d.gid) { S.invite = null; if (S.open) render(); refreshCard(); } if (S.phase === 'lobby' && S.gid === d.gid && S.host === d.from) { S.phase = 'idle'; resetGame(); toast('Host membatalkan permainan'); render(); } return; }
    if (d.k === 'hb') { if (S.phase === 'play' && d.gid === S.gid) S.seen[d.from] = now; else if (d.gid !== S.gid) S.other = now; return; }
    if (d.gid !== S.gid) return;
    if (d.k === 'join') { if (S.phase === 'lobby' && S.host === myId() && S.players.length < MAXP && !S.players.some(p => p.id === d.from)) { S.players.push({ id: d.from, n: String(d.n || 'Teman').slice(0, 14), col: S.players.length }); say((d.n || 'Teman') + ' bergabung'); sendLob(); SFX.pop(); render(); } return; }
    if (d.k === 'lv') { if (S.phase === 'lobby' && S.host === myId()) { S.players = S.players.filter(p => p.id !== d.from).map((p, i) => (p.col = i, p)); sendLob(); render(); } return; }
    if (d.k === 'start') { if (S.phase === 'lobby' && d.from === S.host && Array.isArray(d.pl) && d.pl.some(p => p.id === myId())) begin(d.pl.slice(0, MAXP), d.first); return; }
    if (!inGame()) return;
    S.seen[d.from] = now;
    if (d.k === 'roll') { const v = d.v | 0; if (v >= 1 && v <= 6 && d.rid) enq({ t: 'roll', v, id: d.from, rid: String(d.rid) }); }
    else if (d.k === 'skip') { if (d.rid && d.from === auth()) enq({ t: 'skip', id: String(d.id), rid: String(d.rid) }); }
    else if (d.k === 'emo') { if (['😂', '😭', '🔥', '❤️'].indexOf(d.e) >= 0) showEmo(d.from, d.e); }
    else if (d.k === 'bye' || d.k === 'drop') { const id = d.k === 'bye' ? d.from : String(d.id), p = S.players.find(x => x.id === id); if (p && !p.left) { p.left = true; say(p.n + ' keluar dari game'); toast(p.n + ' keluar dari game'); checkAlive(); render(); fixTurn(); } }
  };
  window.addEventListener('pagehide', () => { if (inGame()) send({ k: 'bye', gid: S.gid }); });

  setInterval(() => {
    const now = performance.now();
    if (S.phase === 'lobby') {
      if (S.host === myId()) { if (now - S.lastLob > 2500) { S.lastLob = now; sendLob(); } }
      else if (now - S.lastLob > 9000) { S.phase = 'idle'; resetGame(); toast('Host tidak merespons'); if (S.open) render(); }
    }
    if (inGame()) {
      send({ k: 'hb', gid: S.gid });
      if (auth() === myId()) S.players.forEach(p => { if (!p.left && p.id !== myId() && now - (S.seen[p.id] || S.startAt) > 16000) { send({ k: 'drop', gid: S.gid, id: p.id }); p.left = true; say(p.n + ' terputus'); toast(p.n + ' terputus'); checkAlive(); render(); } });
      fixTurn();
    }
    if (S.invite && now - S.invite.at > 8000 && S.phase !== 'lobby') { S.invite = null; if (S.open) render(); }
    if (S.open) { renderTop(); renderChat(); }
    refreshCard();
  }, 1000);

  // ---------- kartu masuk di dalam room ----------
  const busyOther = () => performance.now() - S.other < 5000;
  function refreshCard() {
    const c = $('ut-card'); if (!c) return;
    const tx = c.querySelector('small'), bt = c.querySelector('button'), on = inGame() || S.phase === 'lobby';
    let a, b;
    if (on) { a = 'Game sedang berjalan.'; b = 'Lanjut'; }
    else if (S.invite) { a = S.invite.name + ' mengajak main Ular Tangga'; b = 'Gabung'; }
    else if (busyOther()) { a = 'Temanmu lagi main. Tunggu selesai ya.'; b = 'Ajak'; }
    else { a = 'Ular tangga realtime 2–4 pemain. Lempar dadu, naik tangga, hindari ular!'; b = 'Main'; }
    if (tx.textContent !== a) tx.textContent = a; if (bt.textContent !== b) bt.textContent = b;
    c.classList.toggle('pulse', !on && !!S.invite);
  }
  function ensureCard() {
    if ($('ut-card')) { refreshCard(); return; }
    const ra = $('room-active-area'); if (!ra || !ra.firstElementChild) return;
    const c = document.createElement('div'); c.id = 'ut-card';
    c.innerHTML = '<span class="ic">🐍</span><span class="tx"><b>Ular Tangga</b><small></small></span><button type="button">Main</button>';
    const ref = $('td-card') || $('pn-card') || $('fl-card') || $('ld-card') || ra.firstElementChild; ref.insertAdjacentElement('afterend', c);
    c.querySelector('button').addEventListener('click', () => { openGame(); if (S.invite && S.phase === 'idle') joinGame(); });
    refreshCard();
  }
  setInterval(ensureCard, 1500); ensureCard();
  setFace(1);
})();
