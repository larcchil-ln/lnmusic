/* LNMusic — gerbang akun (Masuk / Daftar) saat app pertama kali dibuka, setelah layar sambutan.
   - Memakai akun Supabase yang SAMA dengan LNChat (email, kata sandi, username, nama tampilan).
     Sesi disimpan di kunci localStorage yang sama (sb-<ref>-auth-token), jadi LNChat otomatis masuk.
   - Fitur Room (Room Kita / Room Publik / tamu) tidak disentuh sama sekali.
   - Tidak tampil kalau sudah ada sesi, atau saat app dibuka dari link undangan room (?room= / ?join=1).
   - Buka manual:  lnShowAuth()    Tutup:  lnHideAuth() */
(function () {
  'use strict';
  if (window.__lnAuth) return;
  window.__lnAuth = 1;

  var G = '34,211,106', BARS = 46;
  var LIBS = ['./vendor/supabase.js', 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js'];   // lokal (hasil build) dulu, CDN cadangan
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches;
  var root, cv, ctx, raf = 0, energy = 0, mode = 'in', busy = false, client = null, cfgP = null, libP = null, closeTimer = 0;
  var seq = { u: 0, n: 0 }, timers = {}, lastT = 0, grad = null, gradH = 0, typing = false;

  var sr = null;   // Shadow DOM: perubahan class di dalamnya tidak dipantau Tailwind (CDN) -> tidak memicu kompilasi ulang CSS tiap ketukan
  function $(id) { return (sr && sr.getElementById(id)) || document.getElementById(id); }
  function actEl() { return (sr || document).activeElement; }
  function ungate() { try { document.documentElement.classList.remove('ln-gate'); } catch (e) {} }

  var CSS = `
#ln-auth{position:fixed;inset:0;z-index:2147481900;display:flex;overflow-y:auto;overscroll-behavior:contain;color:#f4f4f6;
  padding:max(20px,env(safe-area-inset-top)) 20px max(20px,env(safe-area-inset-bottom));
  font-family:"Plus Jakarta Sans",system-ui,-apple-system,sans-serif;-webkit-tap-highlight-color:transparent;
  background:radial-gradient(120% 70% at 50% -10%,#0f4d2a 0%,#082016 42%,#050507 100%) #050507;
  opacity:0;visibility:hidden;transition:opacity .35s ease,visibility .35s}
#ln-auth.on{opacity:1;visibility:visible}
#ln-auth.inst,#ln-auth.inst .lna-card{transition:none!important}
#ln-auth *{box-sizing:border-box}
#ln-auth .lna-eq{position:fixed;left:0;right:0;bottom:0;width:100%;height:42%;pointer-events:none;opacity:.5;
  -webkit-mask-image:linear-gradient(to top,#000 20%,transparent);mask-image:linear-gradient(to top,#000 20%,transparent)}
#ln-auth .lna-card{position:relative;z-index:1;width:100%;max-width:400px;margin:auto;padding:28px 24px 22px;border-radius:28px;
  background:rgba(12,20,16,.92);border:1px solid rgba(255,255,255,.09);
  box-shadow:0 30px 80px -20px rgba(0,0,0,.7);
  transform:translateY(28px) scale(.97);opacity:0;transition:transform .6s cubic-bezier(.2,.9,.25,1) .08s,opacity .5s ease .08s}
#ln-auth.on .lna-card{transform:none;opacity:1}
#ln-auth .lna-card.shake{animation:lnaShake .45s}
@keyframes lnaShake{20%{transform:translateX(-9px)}40%{transform:translateX(8px)}60%{transform:translateX(-5px)}80%{transform:translateX(3px)}}
#ln-auth .lna-mark{width:60px;height:60px;border-radius:19px;display:flex;align-items:flex-end;justify-content:center;gap:5px;padding:15px 0;
  background:linear-gradient(145deg,#22d36a,#128a45);box-shadow:0 12px 36px rgba(${G},.38);margin-bottom:18px}
#ln-auth .lna-mark i{display:block;width:6px;height:100%;border-radius:3px;background:#04210f;transform-origin:bottom;animation:lnaBar 1.1s ease-in-out infinite}
#ln-auth .lna-mark i:nth-child(1){animation-delay:-.9s}#ln-auth .lna-mark i:nth-child(2){animation-delay:-.4s}
#ln-auth .lna-mark i:nth-child(3){animation-delay:-.7s}#ln-auth .lna-mark i:nth-child(4){animation-delay:-.1s}
@keyframes lnaBar{0%,100%{transform:scaleY(.3)}50%{transform:scaleY(1)}}
#ln-auth h2{margin:0 0 6px;font-size:26px;line-height:1.15;font-weight:800;letter-spacing:-.02em}
#ln-auth .lna-sub{margin:0 0 20px;font-size:14px;line-height:1.5;color:#a9bcb0}
#ln-auth .lna-tabs{position:relative;display:flex;padding:4px;margin-bottom:18px;border-radius:16px;background:rgba(0,0,0,.4);border:1px solid rgba(255,255,255,.08)}
#ln-auth .lna-ind{position:absolute;top:4px;bottom:4px;left:4px;width:calc(50% - 4px);border-radius:12px;background:rgba(${G},.18);border:1px solid rgba(${G},.45);transition:transform .35s cubic-bezier(.3,.9,.3,1)}
#ln-auth .lna-tabs.up .lna-ind{transform:translateX(100%)}
#ln-auth .lna-tabs button{position:relative;z-index:1;flex:1;height:40px;border:0;background:none;color:#8da196;font-weight:700;font-size:14px;font-family:inherit;cursor:pointer;transition:color .25s}
#ln-auth .lna-tabs button[aria-selected=true]{color:#fff}
#ln-auth .lna-up{display:grid;grid-template-rows:0fr;transition:grid-template-rows .26s cubic-bezier(.3,.9,.3,1)}
#ln-auth .lna-up.on{grid-template-rows:1fr}
#ln-auth .lna-up>div{min-height:0;overflow:hidden}
#ln-auth .lna-up .lna-f:first-child{margin-top:0}
#ln-auth .lna-f{position:relative;margin-bottom:12px}
#ln-auth .lna-f input{width:100%;height:56px;padding:22px 16px 6px;border-radius:16px;border:1px solid rgba(255,255,255,.12);
  background:rgba(0,0,0,.35);color:#fff;font-weight:500;font-size:16px;font-family:inherit;outline:0;transition:border-color .15s,box-shadow .15s}
#ln-auth .lna-f input:focus{border-color:rgb(${G});box-shadow:0 0 0 4px rgba(${G},.16)}
#ln-auth .lna-f label{position:absolute;left:16px;top:18px;font-size:16px;max-width:calc(100% - 60px);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#7f9187;pointer-events:none;transform-origin:left;transition:transform .2s,color .2s}
#ln-auth .lna-f input:focus+label,#ln-auth .lna-f input:not(:placeholder-shown)+label{transform:translateY(-11px) scale(.76)}
#ln-auth .lna-f input:focus+label{color:rgb(${G})}
#ln-auth .lna-f.lna-pw input{padding-right:52px}
#ln-auth .lna-eye{position:absolute;right:6px;top:6px;width:44px;height:44px;border:0;border-radius:12px;background:none;color:#7f9187;cursor:pointer;display:grid;place-items:center}
#ln-auth .lna-eye:hover{color:#fff}
#ln-auth .lna-h{margin:-6px 4px 12px;font-size:12px;line-height:1.4;color:#7f9187}
#ln-auth .lna-h:empty{display:none}
#ln-auth .lna-h.bad{color:#fb7185}#ln-auth .lna-h.ok{color:rgb(${G})}
#ln-auth .lna-msg{margin:2px 2px 12px;font-size:13px;line-height:1.45;color:#fb7185}
#ln-auth .lna-msg:empty{display:none}
#ln-auth .lna-msg.ok{color:rgb(${G})}
#ln-auth .lna-btn{position:relative;width:100%;height:54px;border:0;border-radius:16px;cursor:pointer;overflow:hidden;
  font-weight:800;font-size:16px;font-family:inherit;color:#04210f;background:linear-gradient(135deg,#2ee77a,#17a34a);
  box-shadow:0 10px 30px rgba(${G},.3);transition:transform .15s,filter .2s}
#ln-auth .lna-btn:hover{filter:brightness(1.06)}
#ln-auth .lna-btn:active{transform:scale(.98)}
#ln-auth .lna-btn[disabled]{cursor:default;filter:none}
#ln-auth .lna-btn span{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:10px;transition:transform .18s,opacity .18s}
#ln-auth .lna-btn .s,#ln-auth .lna-btn .ok{opacity:0;transform:translateY(14px)}
#ln-auth .lna-btn.busy .t{opacity:0;transform:translateY(-14px)}#ln-auth .lna-btn.busy .s{opacity:1;transform:none}
#ln-auth .lna-btn.done .t,#ln-auth .lna-btn.done .s{opacity:0}#ln-auth .lna-btn.done .ok{opacity:1;transform:none}
#ln-auth .lna-spin{width:18px;height:18px;border-radius:50%;border:3px solid rgba(4,33,15,.25);border-top-color:#04210f;animation:lnaSpin .7s linear infinite}
@keyframes lnaSpin{to{transform:rotate(360deg)}}
#ln-auth .lna-note{margin:16px 0 0;font-size:12px;line-height:1.5;color:#6f8177;text-align:center}
#ln-auth button:focus-visible{outline:3px solid rgba(${G},.6);outline-offset:2px}
#ln-auth.foc .lna-mark i{animation-play-state:paused}
#ln-auth .lna-eq{will-change:transform;transform:translateZ(0)}
#ln-auth input,#ln-auth button{touch-action:manipulation}
#ln-auth button{-webkit-appearance:none;appearance:none}#ln-auth input,#ln-auth button{margin:0}
@media (max-width:380px){#ln-auth .lna-card{padding:24px 18px 18px}#ln-auth h2{font-size:23px}}
@media (prefers-reduced-motion:reduce){#ln-auth,#ln-auth .lna-card{transition:opacity .2s}#ln-auth .lna-card{transform:none}
  #ln-auth .lna-mark i{animation:none;transform:scaleY(.7)}#ln-auth .lna-card.shake{animation:none}
  #ln-auth .lna-up,#ln-auth .lna-ind{transition:none}}`;

  var EYE = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  var EYE_OFF = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18M10.6 5.1A10.5 10.5 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.2M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a10 10 0 0 0 4.4-1M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
  var CHECK = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#04210f" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg>';

  function field(id, label, type, extra) {
    return '<div class="lna-f' + (type === 'password' ? ' lna-pw' : '') + '"><input id="' + id + '" type="' + type + '" placeholder=" " ' + (extra || '') + '><label for="' + id + '">' + label + '</label>' +
      (type === 'password' ? '<button type="button" class="lna-eye" aria-label="Tampilkan kata sandi">' + EYE + '</button>' : '') + '</div>';
  }

  function build() {
    if (root) return;
    var host = null;
    try { host = document.createElement('div'); host.id = 'ln-auth'; sr = host.attachShadow({ mode: 'open' }); } catch (e) { host = null; sr = null; }
    var st = document.createElement('style'); st.id = 'ln-auth-css'; st.textContent = CSS;
    if (!sr) { var gs = document.createElement('style'); document.head.appendChild(st); }
    else sr.appendChild(st);
    var gst = document.createElement('style'); gst.id = 'ln-auth-gate-css';
    gst.textContent = 'html.ln-authopen body>*:not(#ln-auth):not(#ln-launch):not(#ln-welcome):not(#ln-acc):not(#toast){visibility:hidden!important}';
    document.head.appendChild(gst);
    root = document.createElement('div');
    root.id = 'ln-auth';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'Masuk atau daftar akun LNMusic');
    root.setAttribute('aria-hidden', 'true');
    root.innerHTML =
      '<canvas class="lna-eq" aria-hidden="true"></canvas>' +
      '<div class="lna-card">' +
        '<div class="lna-mark" aria-hidden="true"><i></i><i></i><i></i><i></i></div>' +
        '<h2 id="lna-title">Masuk ke LNMusic</h2>' +
        '<p class="lna-sub" id="lna-sub">Satu akun untuk musik, chat, dan semua fitur di app.</p>' +
        '<div class="lna-tabs" id="lna-tabs" role="tablist">' +
          '<span class="lna-ind"></span>' +
          '<button type="button" id="lna-tin" role="tab" aria-selected="true">Masuk</button>' +
          '<button type="button" id="lna-tup" role="tab" aria-selected="false">Daftar</button>' +
        '</div>' +
        '<form id="lna-form" novalidate>' +
          '<div class="lna-up" id="lna-up"><div>' +
            field('lna-name', 'Nama tampilan', 'text', 'maxlength="40" autocomplete="name" enterkeyhint="next"') +
            '<p class="lna-h" id="lna-hn"></p>' +
            field('lna-user', 'Username', 'text', 'maxlength="20" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="next"') +
            '<p class="lna-h" id="lna-hu"></p>' +
          '</div></div>' +
          field('lna-mail', 'Email', 'email', 'autocomplete="email" inputmode="email" autocapitalize="none" spellcheck="false" enterkeyhint="next"') +
          field('lna-pass', 'Kata sandi (min. 6 karakter)', 'password', 'autocomplete="current-password" enterkeyhint="go"') +
          '<p class="lna-msg" id="lna-msg" role="alert"></p>' +
          '<button type="submit" class="lna-btn" id="lna-go"><span class="t" id="lna-t">Masuk</span><span class="s"><i class="lna-spin"></i><b id="lna-s" style="font-weight:800">Memeriksa akun</b></span><span class="ok">' + CHECK + '</span></button>' +
        '</form>' +
        '<p class="lna-note">Akun yang sama otomatis dipakai di LNChat.</p>' +
      '</div>';
    if (sr) { sr.appendChild(root); document.body.appendChild(host); } else document.body.appendChild(root);
    cv = root.querySelector('.lna-eq'); ctx = cv.getContext('2d');
    setMode('in', true);

    $('lna-tin').onclick = function () { setMode('in'); };
    $('lna-tup').onclick = function () { setMode('up'); };
    $('lna-form').addEventListener('submit', submit);
    var eye = root.querySelector('.lna-eye'), pw = $('lna-pass');
    eye.addEventListener('click', function () {
      var show = pw.type === 'password';
      pw.type = show ? 'text' : 'password';
      eye.innerHTML = show ? EYE_OFF : EYE;
      eye.setAttribute('aria-label', show ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi');
    });
    $('lna-user').addEventListener('input', function () {
      var v = this.value.toLowerCase().replace(/\s/g, ''); if (v !== this.value) this.value = v; live('u');
    });
    $('lna-name').addEventListener('input', function () { live('n'); });
    root.addEventListener('input', function () { energy = Math.min(1, energy + 0.35); kick(); });
    root.addEventListener('focusin', function (e) { if (e.target.tagName === 'INPUT') { typing = true; root.classList.add('foc'); } });
    root.addEventListener('focusout', function () { setTimeout(function () { if (!root.contains(actEl()) || actEl().tagName !== 'INPUT') { typing = false; root.classList.remove('foc'); kick(); } }, 60); });
    root.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return;
      var ids = (mode === 'up' ? ['lna-name', 'lna-user'] : []).concat(['lna-mail', 'lna-pass']), i = ids.indexOf(e.target.id);
      if (i > -1 && i < ids.length - 1) { e.preventDefault(); $(ids[i + 1]).focus(); }
    });
    root.addEventListener('focusin', function (e) {
      var t = e.target; if (t.tagName !== 'INPUT') return;
      setTimeout(function () {
        try {
          var vv = window.visualViewport, vh = vv ? vv.height : window.innerHeight, r = t.getBoundingClientRect();
          if (r.bottom > vh - 16 || r.top < 8) t.scrollIntoView({ block: 'center' });
        } catch (x) {}
      }, 380);
    });
  }

  // ---- tampilan ----
  function say(t, ok) { var m = $('lna-msg'); m.textContent = t || ''; m.className = 'lna-msg' + (ok ? ' ok' : ''); }
  function hint(k, t, cls) { var h = $(k === 'u' ? 'lna-hu' : 'lna-hn'); h.textContent = t || ''; h.className = 'lna-h' + (cls ? ' ' + cls : ''); }
  function buzz(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} }
  function shake() { buzz([18, 40, 18]); var c = root.querySelector('.lna-card'); c.classList.remove('shake'); void c.offsetWidth; c.classList.add('shake'); }
  function setBusy(on) { busy = on; var b = $('lna-go'); b.disabled = on; b.classList.toggle('busy', on); }

  function setMode(m, init) {
    var up = m === 'up';
    if (!init && m !== mode) { $('lna-pass').value = ''; }
    mode = m;
    $('lna-tabs').classList.toggle('up', up);
    $('lna-tin').setAttribute('aria-selected', up ? 'false' : 'true');
    $('lna-tup').setAttribute('aria-selected', up ? 'true' : 'false');
    $('lna-up').classList.toggle('on', up);
    ['lna-name', 'lna-user'].forEach(function (i) { $(i).disabled = !up; });
    $('lna-title').textContent = up ? 'Buat akun LNMusic' : 'Masuk ke LNMusic';
    $('lna-sub').textContent = up ? 'Daftar sekali, LNChat otomatis ikut masuk.' : 'Satu akun untuk musik, chat, dan semua fitur di app.';
    $('lna-t').textContent = up ? 'Buat akun' : 'Masuk';
    $('lna-s').textContent = up ? 'Membuat akun' : 'Memeriksa akun';
    $('lna-pass').autocomplete = up ? 'new-password' : 'current-password';
    hint('u', ''); hint('n', ''); if (!init) say('');
    if (up) { live('u'); live('n'); }
  }

  // ---- equalizer latar ----
  function draw(ts) {
    raf = 0;
    if (!cv || !root || !root.classList.contains('on')) return;
    var w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    var still = reduce || (typing && energy < 0.03);   // sedang mengetik: berhenti menggambar supaya keyboard & ketikan tetap licin
    if (!still) raf = requestAnimationFrame(draw);
    if (!still && ts - lastT < 32) return;             // ~30 fps cukup untuk latar
    lastT = ts;
    var dpr = 1;
    if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); grad = null; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (!grad || gradH !== h) {
      grad = ctx.createLinearGradient(0, h, 0, 0);
      grad.addColorStop(0, 'rgba(' + G + ',.95)'); grad.addColorStop(1, 'rgba(' + G + ',.08)'); gradH = h;
    }
    ctx.fillStyle = grad;
    var gap = Math.max(3, w / BARS * 0.28), bw = w / BARS - gap;
    energy *= 0.9;
    for (var i = 0; i < BARS; i++) {
      var v = reduce ? 0.32 : 0.26 + 0.17 * Math.sin(ts / 900 + i * 0.45) + 0.1 * Math.sin(ts / 430 + i * 0.9);
      v += energy * (0.45 + 0.5 * Math.sin(ts / 85 + i * 1.7));
      v = Math.max(0.06, Math.min(1, v));
      var bh = v * h * 0.92, x = i * (bw + gap) + gap / 2;
      ctx.fillRect(x, h - bh, bw, bh);
    }
  }
  function kick() { if (!raf && root && root.classList.contains('on')) raf = requestAnimationFrame(draw); }

  // ---- Supabase (akun yang sama dengan LNChat) ----
  function loadCfg() {
    if (cfgP) return cfgP;
    var c0 = null; try { c0 = JSON.parse(localStorage.getItem('ln_chat_cfg') || 'null'); } catch (e) {}
    var net = loadCfgNet();
    if (c0 && c0.url && c0.key) { net.catch(function () {}); cfgP = Promise.resolve({ url: String(c0.url).replace(/\/+$/, ''), key: c0.key }); return cfgP; }
    return net;
  }
  function loadCfgNet() {
    if (cfgP) return cfgP;
    var p = (async function () {
      var c = null, urls = [];
      try { if (typeof lnApiUrl === 'function') urls.push(lnApiUrl('/api/chat-config')); } catch (e) {}
      var native = !!(window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform());
      urls.push((native ? 'https://lnmusic.web.id' : '') + '/api/chat-config');
      for (var i = 0; i < urls.length && !c; i++) {
        try {
          var ac = new AbortController(), tm = setTimeout(function () { ac.abort(); }, 8000);
          var r = await fetch(urls[i], { cache: 'no-store', signal: ac.signal }); clearTimeout(tm);
          if (r.ok) { var j = await r.json(); if (j && j.url && j.key) c = j; }
        } catch (e) {}
      }
      if (c) { try { localStorage.setItem('ln_chat_cfg', JSON.stringify({ url: c.url, key: c.key })); } catch (e) {} }
      else { try { c = JSON.parse(localStorage.getItem('ln_chat_cfg') || 'null'); } catch (e) { c = null; } }
      if (!c || !c.url || !c.key) throw new Error('cfg');
      return { url: String(c.url).replace(/\/+$/, ''), key: c.key };
    })();
    cfgP = p; p.catch(function () { if (cfgP === p) cfgP = null; });
    return p;
  }
  function loadLib() {
    if (window.supabase && window.supabase.createClient) return Promise.resolve();
    if (libP) return libP;
    function one(src) {
      return new Promise(function (ok, no) {
        var s = document.createElement('script'), to = setTimeout(function () { s.remove(); no(new Error('lib')); }, 15000);
        s.src = src;
        s.onload = function () { clearTimeout(to); (window.supabase && window.supabase.createClient) ? ok() : no(new Error('lib')); };
        s.onerror = function () { clearTimeout(to); s.remove(); no(new Error('lib')); };
        document.head.appendChild(s);
      });
    }
    libP = LIBS.reduce(function (p, src) { return p.catch(function () { return one(src); }); }, Promise.reject(new Error('start')))
      .catch(function (e) { libP = null; throw e; });
    return libP;
  }
  async function getClient() {
    if (client) return client;
    var c = await loadCfg(); await loadLib();
    if (!window.supabase || !window.supabase.createClient) throw new Error('lib');
    // autoRefreshToken mati: pembaruan token diurus klien LNChat, supaya dua klien tidak berebut token.
    client = supabase.createClient(c.url, c.key, {
      auth: { autoRefreshToken: false, persistSession: true, detectSessionInUrl: false, lock: function (n, t, f) { return f(); } },
      global: { fetch: function (u, o) {
        var f = window.CapacitorWebFetch || window.fetch, ac = new AbortController(), tm = setTimeout(function () { ac.abort(); }, 20000);
        o = o || {}; o.signal = ac.signal;
        return f.call(window, u, o).finally(function () { clearTimeout(tm); });
      } }
    });
    return client;
  }
  async function avail(sb, kind, val) {
    try {
      var r = await sb.rpc('name_available', kind === 'u' ? { p_username: val, p_name: null } : { p_username: null, p_name: val });
      if (!r.error && r.data != null) return !(kind === 'u' ? r.data.username_taken : r.data.name_taken);
    } catch (e) {}
    return null;
  }
  function live(k) {
    clearTimeout(timers[k]);
    var el = $(k === 'u' ? 'lna-user' : 'lna-name'), v = el.value.trim(), id = ++seq[k];
    if (k === 'u') v = v.toLowerCase();
    if (!v || (k === 'n' && v.length < 2)) return hint(k, '');
    if (k === 'u' && !/^[a-z0-9_]{3,20}$/.test(v)) return hint(k, '3–20 karakter: huruf kecil, angka, atau _', 'bad');
    hint(k, 'Memeriksa…');
    timers[k] = setTimeout(async function () {
      try {
        var a = await avail(await getClient(), k, v);
        if (id !== seq[k]) return;
        if (a === false) hint(k, k === 'u' ? 'Username sudah dipakai' : 'Nama sudah dipakai, pilih nama lain', 'bad');
        else if (a === true) hint(k, k === 'u' ? 'Username tersedia' : 'Nama tersedia', 'ok');
        else hint(k, '');
      } catch (e) { if (id === seq[k]) hint(k, ''); }
    }, 450);
  }
  function mapErr(e) {
    var m = String((e && e.message) || 'Gagal').toLowerCase();
    if (m === 'cfg' || m === 'lib' || m.includes('abort') || m.includes('failed to fetch') || m.includes('load failed') || m.includes('network'))
      return 'Tidak bisa terhubung ke server. Periksa internet lalu coba lagi.';
    if (m.includes('invalid login')) return 'Email atau kata sandi salah.';
    if (m.includes('already registered') || m.includes('already been registered')) return 'Email ini sudah terdaftar. Silakan masuk.';
    if (m.includes('database error') || m.includes('duplicate') || m.includes('already')) return 'Nama atau username sudah dipakai. Coba yang lain.';
    if (m.includes('email not confirmed')) return 'Email belum dikonfirmasi. Cek kotak masukmu.';
    return e.message || 'Gagal. Coba lagi.';
  }
  function bad(k, t, focusId) { setBusy(false); hint(k, t, 'bad'); $(focusId).focus(); shake(); }

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    say('');
    var mail = $('lna-mail').value.trim(), pw = $('lna-pass').value;
    if (!mail || pw.length < 6) { say('Isi email dan kata sandi (min. 6 karakter).'); return shake(); }
    if (navigator.onLine === false) { say('Tidak ada internet. Sambungkan dulu untuk masuk atau mendaftar.'); return shake(); }
    setBusy(true);
    try {
      var sb = await getClient(), ses;
      if (mode === 'up') {
        var us = $('lna-user').value.trim().toLowerCase(), nm = $('lna-name').value.trim();
        if (nm.length < 2) return bad('n', 'Isi nama tampilan (min. 2 karakter)', 'lna-name');
        if (!/^[a-z0-9_]{3,20}$/.test(us)) return bad('u', '3–20 karakter: huruf kecil, angka, atau _', 'lna-user');
        var ch = await Promise.all([$('lna-hu').classList.contains('ok') ? true : avail(sb, 'u', us), $('lna-hn').classList.contains('ok') ? true : avail(sb, 'n', nm)]);
        if (ch[1] === false) return bad('n', 'Nama sudah dipakai, pilih nama lain', 'lna-name');
        if (ch[0] === false) return bad('u', 'Username sudah dipakai', 'lna-user');
        var r = await sb.auth.signUp({ email: mail, password: pw, options: { data: { username: us, display_name: nm } } });
        if (r.error) throw r.error;
        if (!r.data.session) { setBusy(false); setMode('in'); say('Akun dibuat. Cek email untuk konfirmasi, lalu masuk.', true); return; }
        ses = r.data.session;
      } else {
        var r2 = await sb.auth.signInWithPassword({ email: mail, password: pw });
        if (r2.error) throw r2.error;
        ses = r2.data.session;
      }
      success(ses);
    } catch (err) { setBusy(false); say(mapErr(err)); shake(); }
  }

  function success(ses) {
    var b = $('lna-go'); b.classList.remove('busy'); b.classList.add('done'); energy = 1; buzz(30);
    var md = (ses && ses.user && ses.user.user_metadata) || {}, name = md.display_name || md.username || '';
    closeTimer = setTimeout(function () {
      hide(); b.classList.remove('done'); b.disabled = false; busy = false;
      setTimeout(function () {
      // LNChat memuat ulang supaya langsung membaca sesi yang baru tersimpan
      try { var f = $('ln-chat-frame'); if (f && f.getAttribute('src')) f.contentWindow.location.reload(); } catch (e) {}
      }, 500);
      try { if (window.showToast) showToast(name ? 'Selamat datang, ' + name : 'Berhasil masuk'); } catch (e) {}
    }, 450);
  }

  // Web biasa: login ada di halaman sendiri (/login) supaya ringan. Overlay ini hanya dipakai di APK / lokal.
  function isNative() { try { return !!(window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform()) || location.hostname === 'localhost' || location.protocol === 'file:' || location.protocol === 'capacitor:'; } catch (e) { return false; } }
  function toLogin() {
    if (isNative() || guestInvite()) return false;
    try { var c = +sessionStorage.getItem('ln_lr') || 0; if (c >= 3) return false; } catch (e) {}
    (window.lnLockP || Promise.resolve(false)).then(function (k) {
      if (k) return;   // website terkunci: tetap di sini, ln-guard.js menampilkan video
      try { sessionStorage.setItem('ln_lr', String((+sessionStorage.getItem('ln_lr') || 0) + 1)); } catch (e) {}
      location.replace('/login?next=' + encodeURIComponent(location.pathname + location.search + location.hash));
    });
    return true;
  }
  function show(instant) {
    if (!isOpen() && toLogin()) return;
    build(); wrapBack(); clearTimeout(closeTimer);
    if (!isOpen()) { $('lna-pass').value = ''; say(''); }
    if (instant === true) { root.classList.add('inst'); void root.offsetWidth; setTimeout(function () { root.classList.remove('inst'); }, 800); }
    root.classList.add('on'); root.setAttribute('aria-hidden', 'false');
    try { document.documentElement.classList.add('ln-authopen'); } catch (e) {}
    setTimeout(function () {
      if (!root.classList.contains('on')) return;
      loadCfg().then(function (c) { try { var l = document.createElement('link'); l.rel = 'preconnect'; l.href = c.url; l.crossOrigin = ''; document.head.appendChild(l); } catch (e) {} }).catch(function () {});
      getClient().catch(function () {});
    }, 350);   // muat Supabase sebelum mulai mengetik, bukan saat mengetik / menekan tombol
    setTimeout(ungate, 60);
    cancelAnimationFrame(raf); raf = 0; kick();
    if (window.matchMedia && matchMedia('(pointer:coarse)').matches) return;   // HP: keyboard tidak langsung menutupi layar
    setTimeout(function () { var m = $('lna-mail'); if (m && root.classList.contains('on')) m.focus(); }, 500);
  }
  function hide() {
    if (!root) return;
    root.classList.remove('on'); root.setAttribute('aria-hidden', 'true');
    try { document.documentElement.classList.remove('ln-authopen'); } catch (e) {}
    setTimeout(function () { if (!root.classList.contains('on')) cancelAnimationFrame(raf); }, 400);
    if (actEl() && root.contains(actEl())) actEl().blur();
  }
  // ---- tombol Back Android: jangan sampai menggerakkan app di belakang gerbang ----
  var backAt = 0, wrapped = false;
  function isOpen() { return !!(root && root.classList.contains('on')); }
  function quit() {
    try { var P = window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.BackgroundPlay; if (P && P.exitApp) return P.exitApp(); } catch (e) {}
    try { if (navigator.app && navigator.app.exitApp) return navigator.app.exitApp(); } catch (e) {}
  }
  function onBack() {
    var now = Date.now();
    if (now - backAt < 2000) return quit();
    backAt = now;
    try { if (window.showToast) showToast('Tekan Back sekali lagi untuk keluar'); } catch (e) {}
  }
  function wrapBack() {
    if (wrapped || typeof window.lnBackPress !== 'function') return;
    var prev = window.lnBackPress;
    window.lnBackPress = function () { if (accOpen()) { closeAcc(); return 'ok'; } if (isOpen()) { onBack(); return 'ok'; } return prev.apply(this, arguments); };
    wrapped = true;
  }
  window.addEventListener('popstate', function (ev) {
    if (!isOpen() || (ev.state && ev.state.ln === 1)) return;
    ev.stopImmediatePropagation();
    try { history.pushState({ ln: 1 }, ''); } catch (e) {}
    onBack();
  }, true);
  // Keluar akun dari LNChat -> kembali ke gerbang ini
  window.addEventListener('storage', function (e) {
    if (e.key && /^sb-.+-auth-token$/.test(e.key) && !e.newValue) {
      setTimeout(function () { if (!authOff && !hasSession() && !isOpen()) show(); }, 700);
    }
  });

  // ---- panel akun: profil LNChat + keluar akun (dibuka dari avatar di header) ----
  var accEl = null, accCss = false, accSeq = 0, accAsk = false;
  var ACC_CSS = `
#ln-acc{position:fixed;inset:0;z-index:2147482300;display:flex;align-items:flex-end;justify-content:center;background:rgba(0,0,0,0);visibility:hidden;
  transition:background .3s ease,visibility .3s;font-family:"Plus Jakarta Sans",system-ui,-apple-system,sans-serif;color:#f4f4f6;-webkit-tap-highlight-color:transparent}
#ln-acc.on{background:rgba(0,0,0,.62);visibility:visible}
#ln-acc *{box-sizing:border-box}
#ln-acc .la-sheet{position:relative;width:100%;max-width:440px;max-height:92%;overflow-y:auto;padding:10px 20px calc(22px + env(safe-area-inset-bottom));
  border-radius:30px 30px 0 0;background:linear-gradient(180deg,rgba(20,34,27,.98),rgba(7,11,9,.99));border:1px solid rgba(255,255,255,.08);border-bottom:0;
  box-shadow:0 -24px 70px -20px rgba(34,211,106,.18);transform:translateY(105%);transition:transform .42s cubic-bezier(.2,.9,.25,1)}
#ln-acc.on .la-sheet{transform:none}
#ln-acc .la-grab{width:40px;height:4px;border-radius:4px;background:rgba(255,255,255,.18);margin:0 auto 20px}
#ln-acc .la-head{display:flex;align-items:center;gap:16px}
#ln-acc .la-av{position:relative;flex:none;width:72px;height:72px;border-radius:50%;display:grid;place-items:center;border:2px solid rgba(${G},.65);
  background:#10241a center/cover no-repeat;color:#b9f5d0;font-size:28px;font-weight:800;box-shadow:0 10px 30px rgba(${G},.22)}
#ln-acc .la-av::after{content:"";position:absolute;right:0;bottom:0;width:15px;height:15px;border-radius:50%;background:rgb(${G});border:3px solid #0a120d}
#ln-acc .la-who{min-width:0}
#ln-acc .la-nm{margin:0;font-size:21px;line-height:1.2;font-weight:800;letter-spacing:-.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#ln-acc .la-us{margin:3px 0 0;font-size:14px;color:#8da196;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#ln-acc .la-bio{margin:16px 0 0;font-size:14px;line-height:1.55;color:#b5c4bb;word-break:break-word}
#ln-acc .la-bio:empty{display:none}
#ln-acc .la-card{margin-top:16px;padding:12px 16px;border-radius:18px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.07)}
#ln-acc .la-card small{display:block;font-size:11.5px;color:#7f9187;margin-bottom:2px}
#ln-acc .la-card b{display:block;font-size:14.5px;font-weight:600;word-break:break-all}
#ln-acc .la-btns{margin-top:20px;display:grid;gap:10px}
#ln-acc .la-btn{display:flex;align-items:center;justify-content:center;gap:9px;width:100%;height:52px;border-radius:16px;border:1px solid transparent;cursor:pointer;
  font-family:inherit;font-size:15px;font-weight:700;transition:transform .15s,filter .2s,background .2s}
#ln-acc .la-btn:active{transform:scale(.98)}
#ln-acc .la-btn.chat{background:linear-gradient(135deg,#2ee77a,#17a34a);color:#04210f;box-shadow:0 10px 28px rgba(${G},.25)}
#ln-acc .la-btn.out{background:rgba(251,113,133,.1);border-color:rgba(251,113,133,.35);color:#fb7185}
#ln-acc .la-btn.out:hover{background:rgba(251,113,133,.16)}
#ln-acc .la-btn.no{background:rgba(255,255,255,.07);border-color:rgba(255,255,255,.1);color:#e5e7eb}
#ln-acc .la-btn.yes{background:linear-gradient(135deg,#fb7185,#e11d48);color:#fff;box-shadow:0 10px 28px rgba(244,63,94,.3)}
#ln-acc .la-btn[disabled]{opacity:.7;cursor:default}
#ln-acc .la-ask{display:none;margin-top:20px}
#ln-acc .la-ask h4{margin:0 0 4px;font-size:17px;font-weight:800}
#ln-acc .la-ask p{margin:0 0 14px;font-size:13.5px;line-height:1.5;color:#a9bcb0}
#ln-acc .la-ask .row{display:grid;grid-template-columns:1fr 1fr;gap:10px}
#ln-acc.ask .la-btns{display:none}
#ln-acc.ask .la-ask{display:block}
#ln-acc button:focus-visible{outline:3px solid rgba(${G},.6);outline-offset:2px}
@media (prefers-reduced-motion:reduce){#ln-acc,#ln-acc .la-sheet{transition:opacity .2s}#ln-acc .la-sheet{transform:none}}`;
  var I_CHAT = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>';
  var I_OUT = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/></svg>';

  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function localUser() {
    try {
      var c = JSON.parse(localStorage.getItem('ln_chat_cfg') || 'null'), ref = new URL(c.url).hostname.split('.')[0];
      var o = JSON.parse(localStorage.getItem('sb-' + ref + '-auth-token') || 'null');
      return (o && o.user) || null;
    } catch (e) { return null; }
  }
  function paintAcc(p) {
    if (!accEl) return;
    var nm = p.display_name || p.username || 'Pengguna', av = accEl.querySelector('.la-av');
    accEl.querySelector('.la-nm').textContent = nm;
    accEl.querySelector('.la-us').textContent = p.username ? '@' + p.username : '';
    accEl.querySelector('.la-bio').textContent = p.bio || '';
    accEl.querySelector('.la-card b').textContent = p.email || '-';
    if (p.avatar_url && /^(https?:|data:image|blob:)/.test(p.avatar_url)) { av.style.backgroundImage = 'url("' + String(p.avatar_url).replace(/"/g, '%22') + '")'; av.textContent = ''; }
    else { av.style.backgroundImage = ''; av.textContent = (String(nm).trim()[0] || '♪').toUpperCase(); }
  }
  function buildAcc() {
    if (accEl) return;
    if (!accCss) { var st = document.createElement('style'); st.id = 'ln-acc-css'; st.textContent = ACC_CSS; document.head.appendChild(st); accCss = true; }
    accEl = document.createElement('div');
    accEl.id = 'ln-acc'; accEl.setAttribute('role', 'dialog'); accEl.setAttribute('aria-modal', 'true'); accEl.setAttribute('aria-label', 'Akun saya'); accEl.setAttribute('aria-hidden', 'true');
    accEl.innerHTML =
      '<div class="la-sheet"><div class="la-grab"></div>' +
        '<div class="la-head"><div class="la-av" aria-hidden="true"></div><div class="la-who"><h3 class="la-nm"></h3><p class="la-us"></p></div></div>' +
        '<p class="la-bio"></p>' +
        '<div class="la-card"><small>Email</small><b></b></div>' +
        '<div class="la-btns">' +
          '<button type="button" class="la-btn chat" data-a="chat">' + I_CHAT + 'Buka LNChat</button>' +
          '<button type="button" class="la-btn out" data-a="ask">' + I_OUT + 'Keluar akun</button>' +
        '</div>' +
        '<div class="la-ask"><h4>Keluar dari akun ini?</h4><p>Kamu perlu masuk lagi untuk memakai LNChat dan fitur akun lainnya.</p>' +
          '<div class="row"><button type="button" class="la-btn no" data-a="no">Batal</button><button type="button" class="la-btn yes" data-a="yes">Ya, keluar</button></div></div>' +
      '</div>';
    document.body.appendChild(accEl);
    accEl.addEventListener('click', function (e) {
      if (e.target === accEl) return closeAcc();
      var b = e.target.closest && e.target.closest('[data-a]'); if (!b) return;
      var a = b.getAttribute('data-a');
      if (a === 'ask') { accEl.classList.add('ask'); }
      else if (a === 'no') { accEl.classList.remove('ask'); }
      else if (a === 'chat') { closeAcc(); try { switchTab('chat'); } catch (x) {} }
      else if (a === 'yes') doLogout(b);
    });
  }
  function accOpen() { return !!(accEl && accEl.classList.contains('on')); }
  function closeAcc() {
    if (!accEl) return;
    accEl.classList.remove('on', 'ask'); accEl.setAttribute('aria-hidden', 'true');
  }
  async function openAcc() {
    if (!hasSession()) { show(); return; }
    buildAcc(); wrapBack();
    var u = localUser() || {}, md = u.user_metadata || {}, id = ++accSeq;
    accEl.classList.remove('ask');
    paintAcc({ display_name: md.display_name, username: md.username, email: u.email, avatar_url: md.avatar_url, bio: '' });
    accEl.classList.add('on'); accEl.setAttribute('aria-hidden', 'false');
    // data terbaru dari tabel profil LNChat (nama, username, bio, foto)
    try {
      var sb = await getClient();
      var r = await sb.from('profiles').select('display_name,username,bio,avatar_url').eq('id', u.id).single();
      if (id === accSeq && r && r.data) paintAcc({ display_name: r.data.display_name || md.display_name, username: r.data.username || md.username, bio: r.data.bio, avatar_url: r.data.avatar_url, email: u.email });
    } catch (e) {}
  }
  async function doLogout(btn) {
    if (btn) { btn.disabled = true; btn.textContent = 'Keluar…'; }
    try { var sb = await Promise.race([getClient(), new Promise(function (_, no) { setTimeout(no, 4000); })]); await sb.auth.signOut({ scope: 'local' }); } catch (e) {}
    try {
      var c = JSON.parse(localStorage.getItem('ln_chat_cfg') || 'null');
      if (c && c.url) localStorage.removeItem('sb-' + new URL(c.url).hostname.split('.')[0] + '-auth-token');
    } catch (e) {}
    try { Object.keys(localStorage).forEach(function (k) { if (/^sb-.+-auth-token(-code-verifier)?$/.test(k)) localStorage.removeItem(k); }); } catch (e) {}
    try { var f = $('ln-chat-frame'); if (f && f.getAttribute('src')) f.contentWindow.location.reload(); } catch (e) {}
    closeAcc();
    if (btn) { btn.disabled = false; btn.textContent = 'Ya, keluar'; }
    build(); setMode('in'); $('lna-mail').value = ''; $('lna-pass').value = '';
    if (!authOff) show();
    try { if (window.showToast) showToast('Kamu sudah keluar'); } catch (e) {}
  }
  function logout() { openAcc().then(function () { if (accEl && accOpen()) accEl.classList.add('ask'); }); }
  // Profil akun LN (tabel profiles, sama dengan LNChat) → disimpan di cache supaya Beranda bisa menampilkan foto & nama akun
  window.lnFetchAccProfile = async function () {
    var u = localUser(); if (!u || !u.id) return null;
    var sb = await getClient();
    var r = await sb.from('profiles').select('display_name,username,avatar_url').eq('id', u.id).single();
    if (!r || !r.data) return null;
    var o = { id: u.id, display_name: r.data.display_name || '', username: r.data.username || '', avatar_url: r.data.avatar_url || '' };
    try { localStorage.setItem('ln_acc_prof', JSON.stringify(o)); } catch (e) {}
    return o;
  };
  window.lnAccount = openAcc;
  window.lnLogout = logout;
  window.lnShowAuth = show;
  window.lnHideAuth = hide;

  // ---- tampil otomatis saat belum ada sesi, setelah layar sambutan ditutup ----
  function hasSession() {
    try {
      var c = JSON.parse(localStorage.getItem('ln_chat_cfg') || 'null');
      if (!c || !c.url) return false;
      var ref = new URL(c.url).hostname.split('.')[0];
      var o = JSON.parse(localStorage.getItem('sb-' + ref + '-auth-token') || 'null');
      return !!(o && o.user && o.user.id);
    } catch (e) { return false; }
  }
  // Saklar dari dashboard admin (cfg.authOff lewat /api/config). Nilai terakhir disimpan supaya tidak ada kedipan di kunjungan berikutnya.
  var OFF_KEY = 'ln_auth_off', authOff = false;
  try { authOff = localStorage.getItem(OFF_KEY) === '1'; } catch (e) {}
  function loadSwitch() {
    var u = '/api/config';
    try { if (typeof lnApiUrl === 'function') u = lnApiUrl(u); } catch (e) {}
    var ac = window.AbortController ? new AbortController() : null, tm = setTimeout(function () { if (ac) ac.abort(); }, 6000);
    return (window.CapacitorWebFetch || window.fetch)(u, { cache: 'no-store', signal: ac ? ac.signal : undefined })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        clearTimeout(tm);
        if (!d || typeof d.authOff === 'undefined') return;          // server tidak menjawab: pakai nilai terakhir
        authOff = !!d.authOff;
        try { localStorage.setItem(OFF_KEY, authOff ? '1' : '0'); } catch (e) {}
        if (authOff) { if (isOpen() && !hasSession()) hide(); }       // admin mematikan login: tutup gerbang
        else if (!hasSession() && !isOpen() && !guestInvite()) { build(); show(); }   // admin menyalakan lagi
      })
      .catch(function () { clearTimeout(tm); });
  }
  function guestInvite() { var q = new URLSearchParams(location.search); return !!(q.get('room') || q.get('join') === '1'); }
  function arm() {
    if (guestInvite()) { ungate(); return; }          // tamu dari link undangan room tidak perlu akun
    if (hasSession()) { ungate(); try { sessionStorage.removeItem('ln_lr'); } catch (e) {} return; }
    if (authOff) { ungate(); loadSwitch(); return; }            // login sedang dimatikan admin; tetap cek kalau sudah dinyalakan lagi
    if (toLogin()) return;
    build();
    show(true);                                       // langsung menutup beranda, tanpa menunggu 'load'
    getClient().catch(function () {});                // siapkan lebih awal supaya tombol langsung responsif
    loadSwitch();
  }
  window.addEventListener('load', function () { wrapBack(); });
  if (document.body) arm(); else document.addEventListener('DOMContentLoaded', arm);
})();
