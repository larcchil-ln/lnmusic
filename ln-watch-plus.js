/* LNMusic: TAMBAHAN NONTON BARENG (dipasang di atas ln-sync-video.js, tidak mengubah logika sinkronnya).
   - Emote: reaksi melayang yang sama dengan tab Bareng (sendReaction / rxPanel), terkirim ke semua orang di room.
   - Chat: panel obrolan room + komentar melayang saat kontrol disembunyikan.
   - Cerah & volume: tombol + geser vertikal di layar (kiri = cerah, kanan = volume).
   - Video call tidak tertutup: jendela kecil video call dinaikkan di atas pemutar, bisa digeser, diketuk untuk
     membesar/mengecil, plus tombol mic & sembunyikan. Emote, toast, dan layar penuh ikut tampil di atas video.
   Semua memakai fungsi global yang sudah ada (sendReaction, rxPanel, appendUserChat, chatLog, connections, vcMic, vcOn). */
(function () {
  'use strict';
  if (window.lnWatchPlus) return;
  var D = document;
  var $ = function (id) { return D.getElementById(id); };
  function g(fn, d) { try { var v = fn(); return v === undefined ? d : v; } catch (e) { return d; } }
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function toast(m) { try { showToast(m); } catch (e) {} }
  function setH(el, v) { if (el && el._h !== v) { el._h = v; el.innerHTML = v; } }
  function setT(el, v) { if (el && el.textContent !== v) el.textContent = v; }
  function store(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} return null; }

  var EMOTES = ['❤️', '😂', '🔥', '😭', '😮', '👏', '🥹', '💀', '🍿', '🤣'];
  var S = { v: 1, b: 1, m: false };                 // volume, kecerahan, bisu (disimpan di perangkat)
  (function () { var s = store('lnwp'); if (s) { S.v = clamp(+s.v >= 0 ? +s.v : 1, 0, 1); S.b = clamp(+s.b || 1, .3, 2); S.m = !!s.m; } })();
  var volOk = (function () { try { var t = D.createElement('video'); t.volume = .5; return t.volume === .5; } catch (e) { return false; } })();

  var root, ui = {}, wasOpen = false, lastV = null, pop = '', chatOpen = false, unread = 0, seen = {}, seeded = false, hudT = 0, lastGesture = 0, wakeLock = null;
  var pip = { drag: null, until: 0, fx: null, fy: null };

  var IC = {
    smile: '<circle cx="12" cy="12" r="9"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><path d="M9 9.5h.01M15 9.5h.01"/>',
    chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.4A8 8 0 1 1 21 12z"/>',
    vol: '<path d="M11 5L6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>',
    volx: '<path d="M11 5L6 9H3v6h3l5 4z"/><path d="M22 9l-6 6M16 9l6 6"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    micx: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M3 3l18 18"/>',
    cam: '<rect x="3" y="6" width="13" height="12" rx="2.5"/><path d="M16 10l5-3v10l-5-3z"/>',
    send: '<path d="M22 2L11 13M22 2l-7 20-4-9-9-4z"/>',
    x: '<path d="M18 6L6 18M6 6l12 12"/>',
    undo: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/>'
  };
  function ic(n) { return '<svg class="lwp-ic" viewBox="0 0 24 24" aria-hidden="true">' + IC[n] + '</svg>'; }

  var isOpen = function () { return !!(root && root.classList.contains('on')); };
  var curVid = function () { return root ? root.querySelector('video.lw-vid') : null; };
  var vcActive = function () { return !!g(function () { return vcOn; }, false); };
  var sv = function () { return window.lnSyncVideo || {}; };

  // ---------- CSS ----------
  function css() {
    var st = D.createElement('style');
    st.id = 'ln-watch-plus-style';
    st.textContent = [
      /* di atas pemutar: emote, panel emote, toast, jendela video call */
      'body.lwp-open #react-layer{z-index:10060!important}',
      'body.lwp-open #react-panel{z-index:10070!important}',
      'body.lwp-open #toast{z-index:10080!important;top:calc(env(safe-area-inset-top,0px) + 64px)}',
      'body.lwp-open #vc.mini{z-index:10050!important;width:112px!important;height:158px!important;touch-action:none;cursor:grab}',
      'body.lwp-open.lwp-big #vc.mini{width:184px!important;height:260px!important}',
      'body.lwp-open #vc.mini:not(.lwp-pos){top:calc(env(safe-area-inset-top,0px) + 66px)!important;right:12px!important;left:auto!important;bottom:auto!important}',
      'body.lwp-open #vc.mini.lwp-drag{transition:none!important;cursor:grabbing}',
      'body.lwp-open.lwp-pipoff #vc.mini{opacity:0!important;pointer-events:none!important}',
      '#lw .lw-stage{touch-action:none}',
      '#lw.lw-novid .lw-empty{padding-bottom:calc(env(safe-area-inset-bottom,0px) + 90px)}',
      '#lw .lw-bot{padding-bottom:4px;margin-top:auto}',
      /* bilah aksi */
      '#lw .lwp-bar{display:flex;align-items:center;gap:8px;overflow-x:auto;scrollbar-width:none;padding:6px calc(env(safe-area-inset-right,0px) + 16px) calc(env(safe-area-inset-bottom,0px) + 12px) calc(env(safe-area-inset-left,0px) + 16px);background:rgba(0,0,0,.85)}',
      '#lw .lwp-bar::-webkit-scrollbar{display:none}',
      '#lw .lwp-b{position:relative;flex:none;height:40px;min-width:40px;padding:0 12px;border-radius:999px;display:flex;align-items:center;justify-content:center;gap:6px;background:var(--gl);border:1px solid var(--bd);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);font-size:12px;font-weight:700;color:#e4e4e7;transition:transform .12s,background .15s}',
      '#lw .lwp-b:active{transform:scale(.92)}',
      '#lw .lwp-b.on{background:rgba(34,211,106,.2);border-color:rgba(34,211,106,.5);color:#86efac}',
      '#lw .lwp-b.off{color:#fca5a5;background:rgba(239,68,68,.14);border-color:rgba(239,68,68,.35)}',
      '#lw .lwp-sp{flex:1}',
      '#lw .lwp-ic{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none}',
      '#lw .lwp-badge{position:absolute;top:-5px;right:-3px;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:#f43f5e;color:#fff;font-size:10px;font-weight:800;display:none;place-items:center}',
      '#lw .lwp-badge.on{display:grid}',
      '@media (max-width:430px){#lw .lwp-b .t{display:none}#lw .lwp-b{padding:0 10px}}',
      /* popover (emote / volume / cerah) */
      '#lw .lwp-pop{position:absolute;left:0;right:0;margin:0 auto;width:min(400px,calc(100% - 24px));z-index:5;display:none;padding:12px;border-radius:20px;background:rgba(24,24,28,.94);border:1px solid var(--bd);-webkit-backdrop-filter:blur(22px);backdrop-filter:blur(22px);box-shadow:0 12px 40px rgba(0,0,0,.55);animation:lwpUp .18s ease-out}',
      '#lw .lwp-pop.on{display:block}@keyframes lwpUp{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}',
      '#lw .lwp-em{display:flex;flex-wrap:wrap;gap:6px;justify-content:center}',
      '#lw .lwp-em button{width:46px;height:46px;border-radius:14px;font-size:27px;line-height:1;background:rgba(255,255,255,.07);transition:transform .1s}',
      '#lw .lwp-em button:active{transform:scale(.82)}',
      '#lw .lwp-em .more{width:auto;padding:0 14px;font-size:12.5px;font-weight:800;color:#fca5a5;background:rgba(244,63,94,.14)}',
      '#lw .lwp-sl{display:flex;align-items:center;gap:12px}',
      '#lw .lwp-sl .lwp-ic{width:24px;height:24px}',
      '#lw .lwp-sl b{min-width:46px;text-align:right;font-size:13px;font-variant-numeric:tabular-nums}',
      '#lw .lwp-sl input[type=range]{flex:1;height:34px;margin:0;accent-color:#22d36a;background:transparent;touch-action:pan-x}',
      '#lw .lwp-sl .mini{width:36px;height:36px;border-radius:50%;display:grid;place-items:center;background:rgba(255,255,255,.1);flex:none}',
      '#lw .lwp-hint{margin:6px 2px 0;font-size:11px;color:#a1a1aa;line-height:1.45}',
      /* HUD geser */
      '#lw .lwp-hud{position:absolute;left:50%;top:22%;transform:translateX(-50%);z-index:4;display:none;align-items:center;gap:12px;padding:12px 18px;border-radius:999px;background:rgba(0,0,0,.62);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);pointer-events:none;font-size:14px;font-weight:800;font-variant-numeric:tabular-nums}',
      '#lw .lwp-hud.on{display:flex}',
      '#lw .lwp-hb{width:110px;height:5px;border-radius:5px;background:rgba(255,255,255,.25);overflow:hidden}#lw .lwp-hb i{display:block;height:100%;background:var(--a)}',
      /* komentar melayang */
      '#lw .lwp-feed{position:absolute;left:calc(env(safe-area-inset-left,0px) + 12px);bottom:calc(var(--lwp-bot,150px) + 8px);max-width:min(72%,340px);z-index:4;display:flex;flex-direction:column;gap:6px;pointer-events:none;transition:bottom .28s}',
      '#lw.lw-hide .lwp-feed{bottom:calc(env(safe-area-inset-bottom,0px) + 22px)}',
      '#lw .lwp-fb{align-self:flex-start;padding:7px 12px;border-radius:16px;font-size:13px;line-height:1.35;background:rgba(0,0,0,.6);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);color:#fff;animation:lwpFb .25s ease-out;transition:opacity .4s}',
      '#lw .lwp-fb b{color:#86efac;margin-right:4px}#lw .lwp-fb.out{opacity:0}',
      '@keyframes lwpFb{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}',
      /* panel chat */
      '#lw .lwp-cs{position:absolute;inset:0;z-index:8;background:rgba(0,0,0,.4);opacity:0;pointer-events:none;transition:opacity .25s}#lw .lwp-cs.on{opacity:1;pointer-events:auto}',
      '#lw .lwp-chat{position:absolute;left:0;right:0;bottom:var(--lwp-kb,0px);z-index:9;max-width:520px;margin:0 auto;height:min(62%,520px);display:flex;flex-direction:column;border-radius:24px 24px 0 0;background:rgba(22,22,26,.97);-webkit-backdrop-filter:blur(24px);backdrop-filter:blur(24px);border:1px solid var(--bd);border-bottom:0;transform:translateY(110%);transition:transform .3s cubic-bezier(.2,.8,.2,1);padding-bottom:env(safe-area-inset-bottom,0px);-webkit-user-select:text;user-select:text}',
      '#lw .lwp-chat.on{transform:none}',
      '#lw .lwp-ch{display:flex;align-items:center;gap:8px;padding:14px 14px 8px 18px}#lw .lwp-ch b{font-size:16px;flex:1}#lw .lwp-ch span{font-size:12px;color:var(--mu)}',
      '#lw .lwp-ch button{width:34px;height:34px;border-radius:50%;display:grid;place-items:center;background:rgba(255,255,255,.1)}',
      '#lw .lwp-cl{flex:1;overflow:auto;padding:4px 14px 8px;display:flex;flex-direction:column;gap:6px;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}',
      '#lw .lwp-m{max-width:82%;padding:8px 12px;border-radius:16px 16px 16px 5px;background:rgba(255,255,255,.09);font-size:14px;line-height:1.4;word-break:break-word;align-self:flex-start}',
      '#lw .lwp-m b{display:block;font-size:11.5px;color:#86efac;margin-bottom:1px}',
      '#lw .lwp-m.me{align-self:flex-end;border-radius:16px 16px 5px 16px;background:linear-gradient(135deg,#16a34a,#15803d)}#lw .lwp-m.me b{display:none}',
      '#lw .lwp-m.sys{align-self:center;max-width:94%;padding:3px 10px;border-radius:99px;background:none;font-size:11.5px;color:#a1a1aa;text-align:center}',
      '#lw .lwp-cf{display:flex;align-items:center;gap:8px;padding:8px 12px 10px}',
      '#lw .lwp-cf input{flex:1;min-width:0;height:44px;padding:0 16px;border-radius:22px;border:1px solid var(--bd);background:rgba(255,255,255,.08);color:#fff;font-size:16px;outline:0;-webkit-user-select:text;user-select:text}',
      '#lw .lwp-cf input::placeholder{color:#71717a}',
      '#lw .lwp-cf button{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;color:#04130a;background:linear-gradient(135deg,var(--a),var(--a2));flex:none}',
      '@media (orientation:landscape) and (max-height:520px){#lw .lwp-chat{left:auto;right:0;bottom:0;width:340px;max-width:46%;height:100%;border-radius:24px 0 0 24px;border-bottom:1px solid var(--bd);border-right:0;transform:translateX(110%)}#lw .lwp-chat.on{transform:none}#lw .lwp-bar{padding-bottom:calc(env(safe-area-inset-bottom,0px) + 6px)}#lw .lwp-pop{width:min(340px,calc(50% - 24px));margin:0 0 0 12px}}',
      '@media (prefers-reduced-motion:reduce){#lw .lwp-pop,#lw .lwp-fb,#lw .lwp-chat{animation:none!important;transition:none!important}}'
    ].join('');
    D.head.appendChild(st);
  }

  // ---------- build ----------
  function build() {
    if (ui.built) return true;
    var uiLayer = root.querySelector('.lw-ui'), stage = root.querySelector('.lw-stage');
    if (!uiLayer || !stage) return false;
    ui.built = true; ui.uiLayer = uiLayer; ui.stage = stage; ui.bot = root.querySelector('.lw-bot');
    css();

    var bar = ui.bar = D.createElement('div'); bar.className = 'lwp-bar';
    bar.innerHTML =
      '<button type="button" class="lwp-b" data-pa="emote" aria-label="Emote">' + ic('smile') + '<span class="t">Emote</span></button>' +
      '<button type="button" class="lwp-b" data-pa="chat" aria-label="Chat">' + ic('chat') + '<span class="t">Chat</span><i class="lwp-badge" data-p="badge"></i></button>' +
      '<button type="button" class="lwp-b" data-pa="vol" data-p="volB" aria-label="Volume"></button>' +
      '<button type="button" class="lwp-b" data-pa="bri" data-p="briB" aria-label="Kecerahan">' + ic('sun') + '</button>' +
      '<span class="lwp-sp"></span>' +
      '<button type="button" class="lwp-b" data-pa="mic" data-p="micB" aria-label="Mikrofon video call" style="display:none"></button>' +
      '<button type="button" class="lwp-b" data-pa="pip" data-p="pipB" aria-label="Tampilkan atau sembunyikan video call" style="display:none">' + ic('cam') + '</button>';
    uiLayer.appendChild(bar);

    var popEl = ui.pop = D.createElement('div'); popEl.className = 'lwp-pop'; uiLayer.appendChild(popEl);
    ui.hud = D.createElement('div'); ui.hud.className = 'lwp-hud'; root.appendChild(ui.hud);
    ui.feed = D.createElement('div'); ui.feed.className = 'lwp-feed'; root.appendChild(ui.feed);

    var cs = ui.cscrim = D.createElement('div'); cs.className = 'lwp-cs'; root.appendChild(cs);
    var ch = ui.chat = D.createElement('div'); ch.className = 'lwp-chat';
    ch.innerHTML =
      '<div class="lwp-ch"><b>Chat room</b><span data-p="cn"></span><button type="button" data-pa="cclose" aria-label="Tutup chat">' + ic('x') + '</button></div>' +
      '<div class="lwp-cl" data-p="clist"></div>' +
      '<div class="lwp-cf"><input data-p="cin" type="text" maxlength="500" placeholder="Ketik pesan..." autocomplete="off" enterkeyhint="send"><button type="button" data-pa="csend" aria-label="Kirim">' + ic('send') + '</button></div>';
    root.appendChild(ch);
    [bar, ch].forEach(function (c) { c.querySelectorAll('[data-p]').forEach(function (e) { ui[e.getAttribute('data-p')] = e; }); });

    // klik tombol
    function act(e) {
      var b = e.target.closest('[data-pa]'); if (!b) return;
      var a = b.getAttribute('data-pa'); keep();
      if (a === 'emote' || a === 'vol' || a === 'bri') togglePop(a);
      else if (a === 'chat') openChat(!chatOpen);
      else if (a === 'cclose') openChat(false);
      else if (a === 'csend') sendChat();
      else if (a === 'mic') { g(function () { vcMic(); }); paintBar(); }
      else if (a === 'pip') { D.body.classList.toggle('lwp-pipoff'); paintBar(); }
    }
    bar.addEventListener('click', act); ch.addEventListener('click', act);
    cs.addEventListener('click', function () { openChat(false); });
    ui.cin.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); sendChat(); } e.stopPropagation(); });
    popEl.addEventListener('click', function (e) {
      var b = e.target.closest('[data-e],[data-x]'); if (!b) return; keep();
      if (b.hasAttribute('data-e')) sendEmote(b.getAttribute('data-e'));
      else { var x = b.getAttribute('data-x'); if (x === 'more') { closePop(); g(function () { rxPanel(); }); } else if (x === 'mute') { S.m = !S.m; applyAll(); save(); paintPop(); } else if (x === 'reset') { S.b = 1; applyAll(); save(); paintPop(); } }
    });
    popEl.addEventListener('input', function (e) {
      var t = e.target; keep();
      if (t.getAttribute('data-r') === 'v') { setVol(+t.value / 100); } else if (t.getAttribute('data-r') === 'b') { setBri(+t.value / 100); }
    });

    // gesture geser: kiri = cerah, kanan = volume
    var gs = null;
    stage.addEventListener('pointerdown', function (e) {
      if (!curVid() || chatOpen || (e.pointerType === 'mouse' && e.button !== 0)) return;
      if (e.target.closest && e.target.closest('.lw-empty,.lw-tap')) return;
      var r = stage.getBoundingClientRect();
      gs = { id: e.pointerId, x: e.clientX, y: e.clientY, h: r.height || 1, side: (e.clientX - r.left) / (r.width || 1) < .5 ? 'b' : 'v', on: false, v0: S.v, b0: S.b };
    });
    stage.addEventListener('pointermove', function (e) {
      if (!gs || e.pointerId !== gs.id) return;
      var dy = gs.y - e.clientY, dx = e.clientX - gs.x;
      if (!gs.on) { if (Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx) * 1.5) { gs.on = true; try { stage.setPointerCapture(e.pointerId); } catch (x) {} } else return; }
      var f = dy / (gs.h * .7);
      if (gs.side === 'v') { if (!volOk) return hud('v', 'Volume diatur dengan tombol HP'); setVol(gs.v0 + f); hud('v'); }
      else { setBri(gs.b0 + f * 1.7); hud('b'); }
    });
    function endG() { if (gs && gs.on) lastGesture = Date.now(); gs = null; }
    stage.addEventListener('pointerup', endG); stage.addEventListener('pointercancel', endG);
    root.addEventListener('click', function (e) { if (Date.now() - lastGesture < 350 && stage.contains(e.target)) { e.stopPropagation(); e.preventDefault(); } }, true);   // hanya ketukan layar, bukan tombol

    // keyboard (desktop)
    D.addEventListener('keydown', function (e) {
      if (!isOpen() || !curVid()) return;
      var t = e.target; if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      if (e.key === 'ArrowUp') { setVol(S.v + .05); hud('v'); e.preventDefault(); }
      else if (e.key === 'ArrowDown') { setVol(S.v - .05); hud('v'); e.preventDefault(); }
      else if (e.key === 'm') { S.m = !S.m; applyAll(); save(); hud('v'); }
    });

    // jendela video call (PiP): geser + ketuk untuk membesar
    D.addEventListener('pointerdown', function (e) {
      if (!isOpen()) return;
      var v = e.target.closest && e.target.closest('#vc'); if (!v || !v.classList.contains('mini')) return;
      var r = v.getBoundingClientRect();
      pip.drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, l: r.left, t: r.top, on: false };
    }, true);
    D.addEventListener('pointermove', function (e) {
      var d = pip.drag; if (!d || e.pointerId !== d.id) return;
      var dx = e.clientX - d.sx, dy = e.clientY - d.sy, v = $('vc'); if (!v) return;
      if (!d.on) { if (Math.hypot(dx, dy) < 8) return; d.on = true; v.classList.add('lwp-drag'); try { v.setPointerCapture(e.pointerId); } catch (x) {} }
      placePip(d.l + dx, d.t + dy);
    }, true);
    function endPip() { var d = pip.drag; pip.drag = null; if (!d) return; var v = $('vc'); if (v) v.classList.remove('lwp-drag'); if (d.on) { pip.until = Date.now() + 350; store('lnwp_pip', { x: pip.fx, y: pip.fy }); } }
    D.addEventListener('pointerup', endPip, true); D.addEventListener('pointercancel', endPip, true);
    var vcEl = $('vc');
    if (vcEl) vcEl.addEventListener('click', function (e) {
      if (!isOpen()) return;                              // di luar mode nonton: perilaku lama (buka tab video call)
      e.stopImmediatePropagation(); e.preventDefault();
      if (Date.now() < pip.until) return;
      D.body.classList.toggle('lwp-big'); keep();
      setTimeout(function () { var v = $('vc'); if (v && v.classList.contains('lwp-pos')) placePip(v.getBoundingClientRect().left, v.getBoundingClientRect().top); }, 320);
    }, true);
    window.addEventListener('resize', function () { var v = $('vc'); if (isOpen() && v && v.classList.contains('lwp-pos') && pip.fx != null) placePip(pip.fx * innerWidth, pip.fy * innerHeight); });

    // keyboard layar: geser panel chat di atas keyboard
    if (window.visualViewport) {
      var kb = function () { var vv = window.visualViewport; root.style.setProperty('--lwp-kb', Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop)) + 'px'); };
      window.visualViewport.addEventListener('resize', kb); window.visualViewport.addEventListener('scroll', kb);
    }
    D.addEventListener('visibilitychange', function () { if (D.visibilityState === 'visible' && isOpen()) wake(); });
    return true;
  }

  // ---------- kontrol UI agar tidak hilang saat panel terbuka ----------
  function keep() { g(function () { sv().showUI && sv().showUI(); }); }
  function hold() { g(function () { sv().hold && sv().hold(!!(pop || chatOpen)); }); }

  // ---------- pengaturan ----------
  function save() { store('lnwp', { v: Math.round(S.v * 100) / 100, b: Math.round(S.b * 100) / 100, m: S.m }); }
  function applyAll() {
    var v = curVid(); if (!v) return;
    try { v.volume = S.v; v.muted = !!S.m; } catch (e) {}
    var f = S.b === 1 ? '' : 'brightness(' + S.b + ')'; if (v.style.filter !== f) v.style.filter = f;
  }
  function setVol(x) { S.v = Math.round(clamp(x, 0, 1) * 100) / 100; if (S.v > 0) S.m = false; applyAll(); save(); paintPop(); paintBar(); }
  function setBri(x) { S.b = Math.round(clamp(x, .3, 2) * 100) / 100; applyAll(); save(); paintPop(); }
  function hud(kind, msg) {
    var h = ui.hud; if (!h) return;
    var mute = S.m || S.v === 0, pct, fr;
    if (kind === 'v') { pct = (S.m ? 0 : Math.round(S.v * 100)) + '%'; fr = S.m ? 0 : S.v; } else { pct = Math.round(S.b * 100) + '%'; fr = (S.b - .3) / 1.7; }
    h.innerHTML = ic(kind === 'v' ? (mute ? 'volx' : 'vol') : 'sun') + (msg ? '<span>' + esc(msg) + '</span>' : '<div class="lwp-hb"><i style="width:' + Math.round(fr * 100) + '%"></i></div><b>' + pct + '</b>');
    h.classList.add('on'); clearTimeout(hudT); hudT = setTimeout(function () { h.classList.remove('on'); }, 900);
  }

  // ---------- popover ----------
  function togglePop(name) { pop = pop === name ? '' : name; if (pop && chatOpen) openChat(false); paintPop(); hold(); }
  function closePop() { pop = ''; paintPop(); hold(); }
  function paintPop() {
    if (!ui.pop) return;
    ui.pop.classList.toggle('on', !!pop);
    ['emote', 'vol', 'bri'].forEach(function (k) { var b = ui.bar.querySelector('[data-pa="' + k + '"]'); if (b) b.classList.toggle('on', pop === k); });
    if (!pop) return;
    ui.pop.style.bottom = ((ui.bot && ui.bot.offsetHeight || 0) + ui.bar.offsetHeight + 8) + 'px';
    if (pop === 'emote') {
      setH(ui.pop, '<div class="lwp-em">' + EMOTES.map(function (e) { return '<button type="button" data-e="' + e + '">' + e + '</button>'; }).join('') + '<button type="button" class="more" data-x="more">Lainnya</button></div>');
    } else if (pop === 'vol') {
      var m = S.m || S.v === 0;
      if (!ui.pop.querySelector('[data-r="v"]')) setH(ui.pop, '<div class="lwp-sl"><button type="button" class="mini" data-x="mute" aria-label="Bisukan"></button><input type="range" data-r="v" min="0" max="100" step="1" aria-label="Volume"><b></b></div>' + (volOk ? '' : '<p class="lwp-hint">Di perangkat ini volume diatur lewat tombol volume HP.</p>'));
      var sl = ui.pop.querySelector('[data-r="v"]'); sl.value = Math.round((S.m ? 0 : S.v) * 100); sl.disabled = !volOk;
      setH(ui.pop.querySelector('.mini'), ic(m ? 'volx' : 'vol')); setT(ui.pop.querySelector('b'), (S.m ? 0 : Math.round(S.v * 100)) + '%');
    } else if (pop === 'bri') {
      if (!ui.pop.querySelector('[data-r="b"]')) setH(ui.pop, '<div class="lwp-sl"><span class="lwp-ic-w">' + ic('sun') + '</span><input type="range" data-r="b" min="30" max="200" step="5" aria-label="Kecerahan video"><b></b><button type="button" class="mini" data-x="reset" aria-label="Reset">' + ic('undo') + '</button></div><p class="lwp-hint">Mengatur kecerahan gambar video. Tip: geser vertikal di sisi kiri layar.</p>');
      ui.pop.querySelector('[data-r="b"]').value = Math.round(S.b * 100); setT(ui.pop.querySelector('b'), Math.round(S.b * 100) + '%');
    }
  }
  function sendEmote(e) {
    if (typeof sendReaction !== 'function') return toast('Emote belum tersedia');
    g(function () { sendReaction(e, 'float'); });
  }

  // ---------- chat ----------
  function myName() { return String(g(function () { return myDisplayName; }, '') || 'Teman'); }
  function openChat(on) {
    chatOpen = !!on; if (chatOpen) { pop = ''; paintPop(); unread = 0; g(function () { chatUnread = 0; updateUnread(); }); }
    ui.chat.classList.toggle('on', chatOpen); ui.cscrim.classList.toggle('on', chatOpen);
    ui.bar.querySelector('[data-pa="chat"]').classList.toggle('on', chatOpen);
    if (chatOpen) { renderChat(true); keep(); setTimeout(function () { try { ui.cin.focus({ preventScroll: true }); } catch (e) {} }, 320); } else { try { ui.cin.blur(); } catch (e) {} }
    hold(); paintBar();
  }
  function sendChat() {
    var text = String(ui.cin.value || '').trim(); if (!text) return;
    if (!g(function () { return isRoomConnected; }, false)) return toast('Masuk room dulu untuk ngobrol');
    var id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7), ts = Date.now(), name = myName();
    try {
      appendUserChat(name, text, true, { id: id, ts: ts, kind: 'text' });
      connections.forEach(function (c) { if (c.open) c.send({ type: 'CHAT', name: name, text: text, id: id, ts: ts, kind: 'text' }); });
    } catch (e) { return toast('Pesan gagal dikirim'); }
    seen[id] = 1; ui.cin.value = ''; renderChat(true);
  }
  function renderChat(force) {
    if (!chatOpen && !force) return;
    var log = g(function () { return chatLog; }, []) || [], me = myName(), out = '';
    log.slice(-80).forEach(function (m) {
      if (!m) return;
      if (m.sys) { out += '<div class="lwp-m sys">' + esc(m.text) + '</div>'; return; }
      if (!m.text) return;
      var mine = m.isMe || m.sender === me;
      out += '<div class="lwp-m' + (mine ? ' me' : '') + '"><b>' + esc(m.sender) + '</b>' + esc(m.text) + '</div>';
    });
    var near = ui.clist.scrollHeight - ui.clist.scrollTop - ui.clist.clientHeight < 90;
    if (ui.clist._h !== out) { setH(ui.clist, out || '<div class="lwp-m sys">Belum ada pesan. Sapa temanmu!</div>'); if (near || force) ui.clist.scrollTop = ui.clist.scrollHeight; }
    var n = g(function () { return Object.keys(members).length; }, 0); setT(ui.cn, n ? n + ' di room' : '');
  }
  function bubble(name, text) {
    var b = D.createElement('div'); b.className = 'lwp-fb';
    b.innerHTML = '<b>' + esc(name) + '</b>' + esc(String(text).slice(0, 90));
    ui.feed.appendChild(b); while (ui.feed.children.length > 3) ui.feed.removeChild(ui.feed.firstChild);
    setTimeout(function () { b.classList.add('out'); setTimeout(function () { if (b.parentNode) b.parentNode.removeChild(b); }, 450); }, 6000);
  }
  function syncChat() {
    var log = g(function () { return chatLog; }, null); if (!log) return;
    var fresh = [], me = myName();
    for (var i = log.length - 1; i >= 0 && i >= log.length - 30; i--) {
      var m = log[i]; if (!m) continue;
      var k = m.id || ('s' + m.ts + ':' + i);
      if (seen[k]) break; seen[k] = 1; fresh.push(m);
    }
    if (!seeded) { seeded = true; return; }              // pesan lama sebelum layar dibuka tidak dianggap baru
    fresh.reverse().forEach(function (m) {
      if (m.sys || !m.text || m.isMe || m.sender === me) return;
      if (!chatOpen) { unread++; bubble(m.sender, m.text); }
    });
    if (chatOpen) renderChat(false);
  }

  // ---------- video call (jendela kecil) ----------
  function placePip(l, t) {
    var v = $('vc'); if (!v) return;
    var w = v.offsetWidth || 112, h = v.offsetHeight || 158;
    l = clamp(l, 4, Math.max(4, innerWidth - w - 4)); t = clamp(t, 4, Math.max(4, innerHeight - h - 4));
    v.classList.add('lwp-pos');
    v.style.setProperty('left', l + 'px', 'important'); v.style.setProperty('top', t + 'px', 'important');
    v.style.setProperty('right', 'auto', 'important'); v.style.setProperty('bottom', 'auto', 'important');
    pip.fx = l / innerWidth; pip.fy = t / innerHeight;
  }
  function resetPip() {
    var v = $('vc'); if (!v) return;
    v.classList.remove('lwp-pos', 'lwp-drag');
    ['left', 'top', 'right', 'bottom'].forEach(function (p) { v.style.removeProperty(p); });
  }

  // ---------- layar tetap menyala ----------
  function wake() { try { if (navigator.wakeLock && !wakeLock) { navigator.wakeLock.request('screen').then(function (w) { wakeLock = w; w.addEventListener('release', function () { wakeLock = null; }); }, function () {}); } } catch (e) {} }
  function unwake() { try { wakeLock && wakeLock.release(); } catch (e) {} wakeLock = null; }

  // ---------- status ----------
  function paintBar() {
    if (!ui.bar) return;
    var call = vcActive(), muted = !!g(function () { return voiceMuted; }, false);
    ui.micB.style.display = call ? '' : 'none'; ui.pipB.style.display = call ? '' : 'none';
    var mk = muted ? 'micx' : 'mic'; if (ui.micB._k !== mk) { ui.micB._k = mk; ui.micB.innerHTML = ic(mk); }
    ui.micB.classList.toggle('off', muted);
    ui.pipB.classList.toggle('on', call && !D.body.classList.contains('lwp-pipoff'));
    var vk = (S.m || S.v === 0) ? 'volx' : 'vol'; if (ui.volB._k !== vk) { ui.volB._k = vk; ui.volB.innerHTML = ic(vk); }
    ui.briB.classList.toggle('on', pop === 'bri' || S.b !== 1);
    ui.volB.classList.toggle('on', pop === 'vol');
    setT(ui.badge, unread > 9 ? '9+' : String(unread)); ui.badge.classList.toggle('on', unread > 0 && !chatOpen);
    var tot = (ui.bot && ui.bot.offsetHeight || 0) + ui.bar.offsetHeight;
    if (ui._tot !== tot) { ui._tot = tot; root.style.setProperty('--lwp-bot', tot + 'px'); }
  }

  function onOpen() {
    D.body.classList.add('lwp-open');
    var v = $('vc'); if (v && v.classList.contains('full')) g(function () { vcMin(); });   // video call layar penuh: kecilkan dulu
    var p = store('lnwp_pip'); if (p && p.x != null && vcActive()) placePip(p.x * innerWidth, p.y * innerHeight);
    seeded = false; seen = {}; unread = 0; syncChat(); wake(); applyAll(); paintBar();
  }
  function onClose() {
    D.body.classList.remove('lwp-open', 'lwp-big', 'lwp-pipoff');
    pop = ''; chatOpen = false; pip.placed = 0; resetPip(); unwake();
    if (ui.built) { paintPop(); ui.chat.classList.remove('on'); ui.cscrim.classList.remove('on'); ui.hud.classList.remove('on'); ui.feed.innerHTML = ''; }
    g(function () { sv().hold && sv().hold(false); });
    lastV = null;
  }

  function tick() {
    if (!root) return;
    var open = isOpen();
    if (open && !ui.built && !build()) return;
    if (open !== wasOpen) { wasOpen = open; open ? onOpen() : onClose(); }
    if (!open) return;
    var v = curVid(); if (v !== lastV) { lastV = v; applyAll(); }
    var vcn = $('vc');
    if (vcn && vcActive() && !vcn.classList.contains('lwp-pos') && !pip.placed) { pip.placed = 1; var p = store('lnwp_pip'); if (p && p.x != null) placePip(p.x * innerWidth, p.y * innerHeight); }
    if (!vcActive()) pip.placed = 0;
    syncChat(); paintBar(); if (pop) paintPop();
  }

  function boot() {
    root = $('lw'); if (!root) return false;
    try { new MutationObserver(tick).observe(root, { attributes: true, attributeFilter: ['class'] }); } catch (e) {}
    setInterval(tick, 500); tick();
    return true;
  }
  window.lnWatchPlus = { tick: tick };
  var tries = 0;
  (function wait() { if (boot()) return; if (++tries < 80) setTimeout(wait, 250); })();
})();
