/* LNMusic ultah: overlay kejutan (tiup lilin -> 3 gembok teka-teki -> film kenangan -> surat + lagu).
   Dikontrol dari admin (cfg.bday), dikirim lewat /api/track -> ln-guard.js -> window.lnBday(). */
(function () {
  var cfg = null, open = false, KEY = 'ln_bday_done';
  var el = function (t, c, h) { var e = document.createElement(t); if (c) e.className = c; if (h) e.innerHTML = h; return e; };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  function sess() { try { return session; } catch (e) { return ''; } }
  function isAdmin() { try { return !!localStorage.getItem('ln_admin_tok'); } catch (e) { return false; } }
  /* Tampil lagi setiap Nana login / halaman di-refresh (di perangkat mana pun) selama mode ultah masih nyala di admin.
     Penanda hanya di memori: mencegah muncul berulang dalam satu kali buka halaman. */
  var shownId = '';
  function seen(id) { return shownId === String(id); }
  function mark(id) { shownId = String(id); }
  function check() {
    if (open || !cfg || !cfg.id || seen(cfg.id)) return;
    if (cfg.target !== 'all' && sess() !== 'nana') return;
    if (isAdmin() && sess() !== 'nana') return;   // perangkat admin tidak diganggu, kecuali sedang login sebagai Nana
    run(cfg, false);
  }
  window.lnBday = function (c) { cfg = c || null; check(); };
  setInterval(check, 2500);
  try {   // pratinjau dari panel admin: /?bdaytest=1
    if (/[?&]bdaytest=1/.test(location.search)) {
      var pv = JSON.parse(localStorage.getItem('ln_bday_preview') || 'null');
      if (pv) { var go = function () { run(pv, true); }; if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go(); }
    }
  } catch (e) {}

  var GR = "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='140' height='140'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix type='saturate' values='0'/></filter><rect width='100%25' height='100%25' filter='url(%23n)'/></svg>\")";
  var PH = [
    { s: '/bday/9ee16f1a.webp', m: 'c', t: 'Berawal dari Litmatch…' },
    { s: '/bday/8532d1a7.webp', m: 'v' },
    { s: '/bday/d28b6024.webp', m: 'v' },
    { s: '/bday/08a67325.webp', m: 'v' },
    { s: '/bday/5db8ce3b.webp', m: 'c' },
    { s: '/bday/38a7617c.webp', m: 'v' },
    { s: '/bday/ab31b888.webp', m: 'v' },
    { s: '/bday/444aad4b.webp', m: 'v' },
    { s: '/bday/4a109f00.webp', m: 'v' },
    { s: '/bday/097ee7da.webp', m: 'v' },
    { s: '/bday/d3fbe37a.webp', m: 'v' },
    { s: '/bday/a9afb4ff.webp', m: 'c', t: '…lalu jadi kita 💛' },
    { s: '/bday/3ffcc9d7.webp', m: 'c' },
    { s: '/bday/959459d4.webp', m: 'c' },
    { s: '/bday/993dbcbe.webp', m: 'c' }
  ];

  var FF = "'Plus Jakarta Sans',system-ui,-apple-system,'Segoe UI',sans-serif";
  var RM = false; try { RM = !!(window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches); } catch (e) {}
  var rnd = function (a, b) { return a + Math.random() * (b - a); };
  /* Di APK halaman jalan dari localhost (file bawaan APK), sedangkan /bday/* dan lagu ada di server web -> pakai alamat web (sama seperti lnApiUrl). */
  var U = function (p) { p = String(p || ''); if (/^(https?:|data:|blob:)/i.test(p)) return p; try { return typeof lnApiUrl === 'function' ? lnApiUrl(p) : p; } catch (e) { return p; } };

  var CSS = [
    '#ln-bday{position:fixed;inset:0;z-index:2147483000;overflow:auto;color:#ffeef3;font-family:' + FF + ';-webkit-font-smoothing:antialiased;' +
      'background:radial-gradient(120% 60% at 50% 105%,#5e1738 0%,rgba(94,23,56,0) 62%),radial-gradient(70% 40% at 85% -5%,#2b0c1e 0%,rgba(43,12,30,0) 70%),linear-gradient(180deg,#040104 0%,#0b0309 48%,#240a19 100%);animation:lnbin .8s ease both}',
    '#ln-bday:before{content:"";position:fixed;left:50%;top:46%;width:120vmin;height:120vmin;margin:-60vmin 0 0 -60vmin;border-radius:50%;background:radial-gradient(closest-side,rgba(255,110,160,.15),rgba(255,110,160,0));pointer-events:none;animation:lnbbr 6s ease-in-out infinite alternate}',
    '#ln-bday .lnb-w{position:relative;z-index:1;min-height:100%;max-width:420px;margin:0 auto;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:16px;padding:max(28px,env(safe-area-inset-top)) 24px max(28px,env(safe-area-inset-bottom));box-sizing:border-box}',
    '#ln-bday .lnb-t{margin:0;font-family:' + FF + ';font-weight:700;font-size:24px;line-height:1.3;letter-spacing:-.2px;color:#fff;text-wrap:balance}',
    '#ln-bday .lnb-k{display:inline-block;padding:6px 16px;border-radius:999px;border:1px solid rgba(255,159,192,.35);background:rgba(255,120,170,.08);color:#ff9fc0;font-weight:700;font-size:14px;letter-spacing:.4px}',
    '#ln-bday .lnb-s{font-size:14px;color:#e9c9d6;line-height:1.5;min-height:21px}',
    '#ln-bday .lnb-sc{width:min(360px,94vw);height:auto;overflow:visible;cursor:pointer;filter:drop-shadow(0 14px 30px rgba(255,90,150,.22));-webkit-tap-highlight-color:transparent}',
    '#ln-bday .lnb-f{transform-origin:50% 100%;transform-box:fill-box;animation:lnbflk .22s ease-in-out infinite alternate;transition:opacity .45s,transform .45s}',
    '#ln-bday .lnb-f.out{opacity:0;transform:scale(.1);animation:none}',
    '#ln-bday .lnb-gl{transition:opacity .5s}#ln-bday .lnb-gl.out{opacity:0}',
    '#ln-bday .lnb-sm{opacity:0;fill:none;stroke:#fff;stroke-opacity:.6;stroke-width:1.6;stroke-linecap:round}',
    '#ln-bday .lnb-sc.blown .lnb-sm{animation:lnbsm 2.4s ease-out forwards}',
    '#ln-bday .lnb-b{border:0;border-radius:999px;padding:13px 28px;font-family:' + FF + ';font-weight:700;font-size:15px;color:#fff;background:linear-gradient(135deg,#ff7aa8,#d6477f);box-shadow:0 10px 26px rgba(214,71,127,.35);cursor:pointer}',
    '#ln-bday .lnb-a{border:0;background:none;color:#f0b8cc;font-family:' + FF + ';font-size:13px;text-decoration:underline;cursor:pointer;padding:6px}',
    '#ln-bday .lnb-i{width:100%;box-sizing:border-box;border-radius:14px;border:1.5px solid rgba(255,159,192,.3);background:rgba(255,255,255,.06);color:#fff;font-family:' + FF + ';font-size:16px;padding:13px 15px;text-align:center;outline:0}',
    '#ln-bday .lnb-i:focus{border-color:#ff9fc0}#ln-bday .lnb-i.shake{animation:lnbsh .4s}',
    '#ln-bday .lnb-lk{font-size:22px;letter-spacing:6px}',
    '#ln-bday .lnb-l{width:100%;box-sizing:border-box;text-align:left;white-space:pre-wrap;font-family:' + FF + ';font-weight:500;font-size:15.5px;line-height:1.75;background:rgba(255,255,255,.05);border:1px solid rgba(255,159,192,.2);border-radius:18px;padding:20px 18px;min-height:120px}',
    '#ln-bday .lnb-m{position:fixed;top:max(14px,env(safe-area-inset-top));right:14px;z-index:6;border:0;border-radius:50%;width:38px;height:38px;background:rgba(255,255,255,.14);color:#fff;font-size:16px;display:none}',
    /* efek: confetti halus, kelopak, hati, percikan, teks ucapan */
    '.lnb-cf{position:fixed;top:-14px;z-index:2;pointer-events:none;opacity:.92;animation:lnbfall linear forwards}',
    '.lnb-pt{position:fixed;top:-30px;z-index:2;pointer-events:none;border-radius:150% 0 150% 0;background:linear-gradient(135deg,#ffc2d6,#e0457b);opacity:.92;animation:lnbfall linear forwards}',
    '.lnb-ht{position:fixed;bottom:-40px;z-index:1;pointer-events:none;color:#ff7aa8;opacity:.7;animation:lnbup linear forwards}',
    '.lnb-sp{position:fixed;z-index:3;width:var(--sz);height:var(--sz);margin:calc(var(--sz) / -2) 0 0 calc(var(--sz) / -2);pointer-events:none;background:var(--c);clip-path:polygon(50% 0,62% 38%,100% 50%,62% 62%,50% 100%,38% 62%,0 50%,38% 38%);animation:lnbsp 1.3s ease-out forwards}',
    '.lnb-bu{position:fixed;z-index:1;width:60px;height:60px;margin:-30px 0 0 -30px;border-radius:50%;pointer-events:none;background:radial-gradient(closest-side,rgba(255,170,205,.75),rgba(255,120,170,.25) 55%,rgba(255,120,170,0));animation:lnbbu 1.4s ease-out forwards}',
    '.lnb-wd{position:fixed;z-index:4;pointer-events:none;white-space:nowrap;font-family:' + FF + ';font-weight:800;font-size:var(--fs);letter-spacing:-.3px;color:var(--c);text-shadow:0 0 18px rgba(255,90,150,.7),0 2px 10px rgba(0,0,0,.5);opacity:0;animation:lnbwd 2.6s ease-out forwards}',
    /* film kenangan */
    '#ln-bday .lnb-vd{width:100%;border-radius:18px;overflow:hidden;border:1px solid rgba(255,159,192,.25);background:#000;box-shadow:0 12px 34px rgba(0,0,0,.5);animation:lnbin .8s ease both}#ln-bday .lnb-vd video{display:block;width:100%;max-height:72vh;background:#000}',
    '.lnb-vs{--d:min(80vw,340px);position:fixed;inset:0;z-index:1;overflow:hidden;background:radial-gradient(60% 45% at 50% 48%,rgba(120,25,70,.45),rgba(0,0,0,0) 70%),#000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:26px;animation:lnbin 1s ease both}',
    '.lnb-vw{position:relative;z-index:1;width:var(--d);height:var(--d)}',
    '.lnb-vw:before{content:"";position:absolute;inset:-5px;border-radius:50%;background:conic-gradient(#ff8fb1,#e8c4a0,#d6477f,#fff1f5,#ff8fb1);filter:drop-shadow(0 0 22px rgba(255,90,150,.6));animation:lnbrot 6s linear infinite}',
    '.lnb-vr{position:absolute;inset:0;border-radius:50%;overflow:hidden;background:#000;animation:lnbpul 2.4s ease-in-out infinite alternate}',
    '.lnb-vr video{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover;background:#000}',
    '.lnb-pl{position:absolute;left:50%;top:50%;width:68px;height:68px;margin:-34px 0 0 -34px;border-radius:50%;border:2px solid #fff;background:rgba(0,0,0,.55);color:#fff;font-size:24px;padding:0 0 0 4px}',
    '.lnb-vt{position:relative;z-index:1;font-family:' + FF + ';font-weight:700;font-size:18px;color:#ffeef3;text-shadow:0 0 18px rgba(255,90,150,.7)}',
    '.lnb-vs .lnb-b{position:relative;z-index:1}',
    '.lnb-bl{position:absolute;bottom:-130px;z-index:0;width:var(--w);height:calc(var(--w) * 1.22);border-radius:50% 50% 47% 47%;background:radial-gradient(circle at 32% 28%,rgba(255,255,255,.55),rgba(255,255,255,0) 38%),var(--c);box-shadow:inset -6px -8px 14px rgba(0,0,0,.18);pointer-events:none;animation:lnbbl linear forwards}',
    '.lnb-bl:after{content:"";position:absolute;left:50%;top:100%;width:1px;height:60px;background:rgba(255,255,255,.35)}',
    '@keyframes lnbrot{to{transform:rotate(360deg)}}@keyframes lnbpul{from{box-shadow:0 0 30px rgba(255,90,150,.3)}to{box-shadow:0 0 70px rgba(255,90,150,.6)}}@keyframes lnbbl{to{transform:translate(var(--sw),-125vh) rotate(8deg)}}',
    '.lnb-fm{position:fixed;inset:0;background:#000;z-index:2;overflow:hidden;transition:opacity .8s}',
    '.lnb-ly{position:absolute;inset:0;opacity:0;transition:opacity 1.3s ease;overflow:hidden}.lnb-ly.on{opacity:1}',
    '.lnb-ly img{position:absolute;inset:0;width:100%;height:100%;filter:saturate(1.1) contrast(1.06) sepia(.08);animation:lnbkb0 7s linear forwards}',
    '.lnb-ly img.cv{object-fit:cover;object-position:50% 30%}.lnb-ly img.ct{object-fit:contain;animation-name:lnbkbc}.lnb-ly img.kb1{animation-name:lnbkb1}.lnb-ly img.kb2{animation-name:lnbkb2}',
    '.lnb-bg{position:absolute;inset:-8%;background-size:cover;background-position:center;filter:blur(26px) brightness(.5)}',
    '.lnb-vg{position:absolute;inset:0;z-index:3;pointer-events:none;background:radial-gradient(ellipse at center,transparent 50%,#000b 100%)}',
    '.lnb-gr{position:absolute;inset:-50%;z-index:3;pointer-events:none;opacity:.1;background:' + GR + ';animation:lnbgr .5s steps(4) infinite}',
    '.lnb-bar{position:absolute;left:0;right:0;height:7vh;background:#000;z-index:4;animation:lnbbar 1.4s ease both}.lnb-bar.t{top:0}.lnb-bar.b{bottom:0}',
    '.lnb-cap{position:absolute;left:0;right:0;bottom:calc(7vh + 26px);z-index:4;text-align:center;padding:0 24px;font-family:' + FF + ';font-weight:600;font-size:18px;line-height:1.45;color:#ffeef3;text-shadow:0 2px 14px #000;opacity:0;transition:opacity .9s}',
    '.lnb-ti{position:absolute;inset:0;z-index:4;display:flex;align-items:center;justify-content:center;text-align:center;padding:0 34px;white-space:pre-line;font-family:' + FF + ';font-weight:700;font-size:25px;line-height:1.5;color:#ffeef3;opacity:0;transition:opacity 1s}',
    '.lnb-cap.on,.lnb-ti.on{opacity:1}.lnb-sk{position:absolute;right:12px;bottom:1.2vh;z-index:5;border:0;background:none;color:#fff9;font-family:' + FF + ';font-size:12px;padding:6px}',
    '@keyframes lnbkb0{from{transform:scale(1.02)}to{transform:scale(1.15) translate(-1.5%,-1%)}}@keyframes lnbkb1{from{transform:scale(1.15) translate(1.5%,1%)}to{transform:scale(1.02)}}@keyframes lnbkb2{from{transform:scale(1.04) translateX(2.5%)}to{transform:scale(1.13) translateX(-2.5%)}}@keyframes lnbkbc{from{transform:scale(1)}to{transform:scale(1.06)}}@keyframes lnbgr{to{transform:translate(-3%,2%)}}@keyframes lnbbar{from{height:0}}',
    '@keyframes lnbin{from{opacity:0}}@keyframes lnbflk{from{transform:scale(1,1) rotate(-2deg)}to{transform:scale(.92,1.08) rotate(2deg)}}@keyframes lnbbr{from{opacity:.6;transform:scale(.94)}to{opacity:1;transform:scale(1.04)}}',
    '@keyframes lnbsh{20%,60%{transform:translateX(-7px)}40%,80%{transform:translateX(7px)}}',
    '@keyframes lnbfall{to{transform:translate(var(--dx),112vh) rotate(var(--rt))}}@keyframes lnbup{to{transform:translateY(-115vh) rotate(20deg);opacity:0}}',
    '@keyframes lnbsm{0%{opacity:0;transform:translateY(0)}20%{opacity:.85}100%{opacity:0;transform:translateY(-24px)}}',
    '@keyframes lnbsp{0%{transform:translate(0,0) scale(.2) rotate(0);opacity:1}100%{transform:translate(var(--tx),var(--ty)) scale(1) rotate(90deg);opacity:0}}',
    '@keyframes lnbbu{to{transform:scale(14);opacity:0}}',
    '@keyframes lnbwd{0%{opacity:0;transform:translateY(24px) scale(.4) rotate(var(--r))}14%{opacity:1;transform:translateY(0) scale(1.12) rotate(var(--r))}26%{transform:translateY(0) scale(1) rotate(var(--r))}78%{opacity:1}100%{opacity:0;transform:translateY(-70px) scale(1) rotate(var(--r))}}',
    '@media (prefers-reduced-motion:reduce){#ln-bday:before,#ln-bday .lnb-f,.lnb-gr,.lnb-ly img,.lnb-vw:before,.lnb-vr{animation:none}}'
  ].join('');

  /* ---- adegan: kue + 5 lilin + buket mawar besar ---- */
  function roseDef(id, c1, c2, c3) {
    return '<g id="' + id + '"><circle r="18" fill="' + c2 + '"/><path d="M-16 -2Q-14 -17 0 -17Q15 -17 16 -2Q15 15 0 17Q-15 15 -16 -2Z" fill="' + c1 + '"/>' +
      '<path d="M-11 0Q-10 -11 0 -11Q10 -11 11 0Q10 11 0 12Q-10 11 -11 0Z" fill="' + c3 + '" opacity=".85"/><circle r="6.5" fill="' + c2 + '"/>' +
      '<path d="M0 0q4-1 4-4q0-5-6-5q-8 0-8 8" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="1.2"/>' +
      '<path d="M-13 -8Q-6 -16 4 -15" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="1.5" stroke-linecap="round"/></g>';
  }
  function scene() {
    var s = '<svg class="lnb-sc" viewBox="10 50 310 222" role="button" aria-label="Lilin ulang tahun"><defs>' +
      '<linearGradient id="lnbc1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f9b0cb"/><stop offset="1" stop-color="#df78a0"/></linearGradient>' +
      '<linearGradient id="lnbc2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffdbe8"/><stop offset="1" stop-color="#f4a6c0"/></linearGradient>' +
      '<radialGradient id="lnbfg"><stop offset="0" stop-color="#ffc878" stop-opacity=".55"/><stop offset="1" stop-color="#ffc878" stop-opacity="0"/></radialGradient>' +
      roseDef('lnbr1', '#ff8fb1', '#c23a6b', '#ffb3cb') + roseDef('lnbr2', '#e0457b', '#8f1d48', '#f2709f') + roseDef('lnbr3', '#ffd0df', '#e47ba2', '#fff0f5') + '</defs>';
    /* kue */
    s += '<ellipse cx="232" cy="252" rx="104" ry="10" fill="#000" opacity=".5"/><ellipse cx="232" cy="246" rx="98" ry="8" fill="#2a1020" stroke="#e8c4a0" stroke-opacity=".5"/>' +
      '<rect x="160" y="170" width="144" height="74" rx="10" fill="url(#lnbc1)"/>' +
      '<path d="M160 182q9 14 18 0q9 14 18 0q9 14 18 0q9 14 18 0q9 14 18 0q9 14 18 0q9 14 18 0q9 14 18 0V172H160z" fill="#fff0f4"/>';
    for (var p = 0; p < 9; p++) s += '<circle cx="' + (172 + p * 16) + '" cy="228" r="3" fill="#e8c4a0"/>';
    s += '<rect x="182" y="128" width="100" height="46" rx="8" fill="url(#lnbc2)"/>' +
      '<path d="M182 140q10 12 20 0q10 12 20 0q10 12 20 0q10 12 20 0q10 12 20 0V130H182z" fill="#fff0f4"/>';
    /* 5 lilin + api */
    var xs = [196, 214, 232, 250, 268], hs = [27, 33, 30, 35, 28], cd = '', fl = '', i;
    for (i = 0; i < 5; i++) {
      var x = xs[i], top = 130 - hs[i], fy = top - 12;
      cd += '<rect x="' + (x - 3.5) + '" y="' + top + '" width="7" height="' + hs[i] + '" rx="2" fill="#fff1f5"/>' +
        '<path d="M' + (x - 3.5) + ' ' + (top + 7) + 'l7 4M' + (x - 3.5) + ' ' + (top + 15) + 'l7 4M' + (x - 3.5) + ' ' + (top + 23) + 'l7 4" stroke="#ff9fc0" stroke-width="2"/>' +
        '<path d="M' + x + ' ' + top + 'v-4" stroke="#5a3a3a" stroke-width="1.2"/>';
      fl += '<circle class="lnb-gl" cx="' + x + '" cy="' + fy + '" r="16" fill="url(#lnbfg)"/>' +
        '<g class="lnb-f" style="animation-delay:-' + (i * .05).toFixed(2) + 's"><ellipse cx="' + x + '" cy="' + fy + '" rx="4.2" ry="8" fill="#ffd88a"/><ellipse cx="' + x + '" cy="' + (fy + 2.5) + '" rx="2" ry="4.5" fill="#fff8e0"/></g>' +
        '<path class="lnb-sm" d="M' + x + ' ' + (top - 6) + 'q-4 -7 0 -12q4 -5 0 -10"/>';
    }
    s += cd + fl;
    /* buket mawar (di depan kue, sisi kiri) */
    var lf = [[40, 112, -58], [146, 108, 58], [92, 70, 0], [60, 86, -28], [124, 86, 28], [28, 134, -80], [156, 134, 80]];
    for (i = 0; i < lf.length; i++) s += '<ellipse cx="' + lf[i][0] + '" cy="' + lf[i][1] + '" rx="8" ry="22" transform="rotate(' + lf[i][2] + ' ' + lf[i][0] + ' ' + lf[i][1] + ')" fill="' + (i % 2 ? '#3b7d64' : '#2f6b55') + '"/>';
    var bb = [[28, 100], [24, 128], [160, 104], [156, 132], [52, 78], [132, 80], [72, 68], [110, 66], [92, 60]];
    for (i = 0; i < bb.length; i++) s += '<circle cx="' + bb[i][0] + '" cy="' + bb[i][1] + '" r="2.3" fill="#fff" opacity=".85"/>';
    var rs = [['lnbr2', 92, 82, 1], ['lnbr3', 62, 96, 1.05], ['lnbr1', 122, 96, 1.05], ['lnbr3', 36, 122, .9], ['lnbr2', 148, 120, .9],
      ['lnbr1', 92, 112, 1.45], ['lnbr2', 56, 130, 1.25], ['lnbr3', 128, 132, 1.25], ['lnbr1', 92, 146, 1.1], ['lnbr2', 68, 150, .9], ['lnbr3', 116, 152, .9]];
    for (i = 0; i < rs.length; i++) s += '<use href="#' + rs[i][0] + '" transform="translate(' + rs[i][1] + ' ' + rs[i][2] + ') scale(' + rs[i][3] + ')"/>';
    s += '<path d="M92 262L28 146L98 170Z" fill="#8a2a55"/><path d="M92 262L158 146L88 172Z" fill="#66203f"/>' +
      '<path d="M28 146L98 170M158 146L88 172" stroke="#e8c4a0" stroke-opacity=".6" stroke-width=".9" fill="none"/>' +
      '<path d="M54 190Q92 204 130 190" stroke="#ffb3cb" stroke-width="6" fill="none" stroke-linecap="round"/>' +
      '<path d="M92 199C74 184 58 192 64 203C70 212 86 205 92 199Z" fill="#ffb3cb"/><path d="M92 199C110 184 126 192 120 203C114 212 98 205 92 199Z" fill="#ffb3cb"/>' +
      '<path d="M89 203L78 232L88 224L92 236Z" fill="#ff8fb1"/><path d="M95 203L106 232L96 224L92 236Z" fill="#ff8fb1"/><circle cx="92" cy="199" r="5" fill="#ff8fb1"/>';
    return s + '</svg>';
  }

  function run(c, test) {
    open = true;
    if (!document.getElementById('ln-bday-css')) { var st = el('style'); st.id = 'ln-bday-css'; st.textContent = CSS; document.head.appendChild(st); }
    var root = el('div'); root.id = 'ln-bday'; document.body.appendChild(root);
    var wrap = el('div', 'lnb-w'); root.appendChild(wrap);
    var nick = c.nick || 'Sayang', qs = (c.qs || []).slice(0, 3), audio = null, stopMic = null, hearts = null, wt = null, vt = [];
    function stopFx() { vt.forEach(clearInterval); vt = []; }
    var view = function (h) { wrap.innerHTML = h; root.scrollTop = 0; return wrap; };

    var mb = el('button', 'lnb-m', '🔊'); mb.setAttribute('aria-label', 'Suara');
    mb.onclick = function () { if (!audio) return; if (audio.paused) { audio.play(); mb.textContent = '🔊'; } else { audio.pause(); mb.textContent = '🔇'; } };
    root.appendChild(mb);

    function play() {
      try { try { ytPlayer.pauseVideo(); } catch (e) {} audio = new Audio(U(c.song || '/happy-birthday.mp3')); audio.loop = true; audio.volume = .85; audio.play().catch(function () {}); mb.style.display = 'block'; } catch (e) {}
    }
    var PINK = ['#ff8fb1', '#f4a6c0', '#ffd7e4', '#e8c4a0', '#fff1f5', '#d94f84'];
    function drop(n, make, ttl) {
      if (RM) return;
      for (var i = 0; i < n; i++) { var s = make(i); root.appendChild(s); setTimeout(function (x) { x.remove(); }, ttl, s); }
    }
    function confetti(n) {   // confetti tipis berwarna pink/champagne
      drop(n || 60, function (i) {
        var s = el('i', 'lnb-cf'), w = rnd(4, 7), rd = i % 3 === 0;
        s.style.cssText = 'left:' + rnd(0, 100) + '%;width:' + w + 'px;height:' + (rd ? w : w * 1.8) + 'px;border-radius:' + (rd ? '50%' : '1px') + ';background:' + PINK[i % 6] + ';animation-delay:' + rnd(0, .8) + 's;animation-duration:' + rnd(3, 5.2) + 's;--dx:' + rnd(-90, 90) + 'px;--rt:' + rnd(360, 900) + 'deg';
        return s;
      }, 6600);
    }
    function petals(n) {     // kelopak mawar jatuh pelan
      drop(n || 30, function () {
        var s = el('i', 'lnb-pt'), w = rnd(10, 18);
        s.style.cssText = 'left:' + rnd(0, 100) + '%;width:' + w + 'px;height:' + (w * 1.15) + 'px;animation-delay:' + rnd(0, 1.2) + 's;animation-duration:' + rnd(4.5, 7.5) + 's;--dx:' + rnd(-120, 120) + 'px;--rt:' + rnd(300, 1000) + 'deg';
        return s;
      }, 9600);
    }
    function heart() {
      if (RM) return;
      var h = el('span', 'lnb-ht', '\u2665');
      h.style.cssText = 'left:' + rnd(0, 92) + '%;font-size:' + rnd(12, 24) + 'px;color:' + ['#ff7aa8', '#ffb3cb', '#e8c4a0'][Math.random() * 3 | 0] + ';animation-duration:' + rnd(5, 9) + 's';
      root.appendChild(h); setTimeout(function () { h.remove(); }, 9500);
    }
    function sparks(x, y, n) {   // percikan bintang kecil dari lilin
      drop(n || 24, function (i) {
        var s = el('i', 'lnb-sp'), ag = rnd(0, 6.283), d = rnd(80, 230);
        s.style.cssText = 'left:' + x + 'px;top:' + y + 'px;--sz:' + rnd(6, 14) + 'px;--c:' + ['#fff1f5', '#ffd7e4', '#e8c4a0', '#ff8fb1'][i % 4] + ';--tx:' + (Math.cos(ag) * d) + 'px;--ty:' + (Math.sin(ag) * d) + 'px;animation-delay:' + rnd(0, .25) + 's';
        return s;
      }, 1800);
    }
    function glow(x, y) {
      if (RM) return;
      var g = el('i', 'lnb-bu'); g.style.cssText = 'left:' + x + 'px;top:' + y + 'px'; root.appendChild(g); setTimeout(function () { g.remove(); }, 1600);
    }
    var BAL = ['#ff7aa8', '#e0457b', '#ffb3cb', '#e8c4a0', '#d6477f'];
    function balloon(host) {
      if (RM || !host) return;
      var b = el('i', 'lnb-bl');
      b.style.cssText = 'left:' + rnd(2, 92) + '%;--c:' + BAL[Math.random() * BAL.length | 0] + ';--w:' + rnd(34, 56) + 'px;--sw:' + rnd(-40, 40) + 'px;animation-duration:' + rnd(7, 11) + 's';
      host.appendChild(b); setTimeout(function () { b.remove(); }, 11500);
    }
    var WISH = ['HBD', 'Cieee tua', 'HBD cantik'], lastW = -1;
    function wish(edge) {   // teks ucapan muncul acak (edge = hanya di atas/bawah layar)
      if (RM) return;
      var k; do { k = Math.random() * WISH.length | 0; } while (k === lastW); lastW = k;
      var fs = rnd(24, 40), vw = window.innerWidth, vh = window.innerHeight, t = el('span', 'lnb-wd', WISH[k]);
      t.style.cssText = 'left:' + rnd(12, Math.max(14, vw - fs * 6.2)) + 'px;top:' + (edge ? (Math.random() < .5 ? rnd(vh * .05, vh * .14) : rnd(vh * .82, vh * .9)) : rnd(vh * .12, vh * .78)) + 'px;--fs:' + fs + 'px;--r:' + rnd(-12, 12) + 'deg;--c:' + ['#ffffff', '#ffc2d6', '#ff8fb1', '#f6d9b8'][Math.random() * 4 | 0];
      root.appendChild(t); setTimeout(function () { t.remove(); }, 2900);
    }
    function mic(onBlow, onFail) {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return onFail();
      navigator.mediaDevices.getUserMedia({ audio: true }).then(function (st) {
        var AC = window.AudioContext || window.webkitAudioContext, ac = new AC(), an = ac.createAnalyser(), buf, n = 0, on = true;
        an.fftSize = 512; buf = new Uint8Array(an.fftSize); ac.createMediaStreamSource(st).connect(an);
        stopMic = function () { on = false; try { st.getTracks().forEach(function (t) { t.stop(); }); ac.close(); } catch (e) {} stopMic = null; };
        var h = document.getElementById('lnb-h'); if (h) h.textContent = 'Tiup pelan-pelan ke arah mic… 🌬️';
        (function loop() {
          if (!on) return; an.getByteTimeDomainData(buf);
          var m = 0; for (var i = 0; i < buf.length; i++) m = Math.max(m, Math.abs(buf[i] - 128));
          n = m > 50 ? n + 1 : Math.max(0, n - 1);
          if (n > 7) { onBlow(); return; }
          requestAnimationFrame(loop);
        })();
      }).catch(onFail);
    }

    function cake() {
      var w = view('<div class="lnb-k">Cieee tua</div><h1 class="lnb-t">Ada sesuatu yang nungguin kamu,<br>' + esc(nick) + '</h1>' + scene() +
        '<div class="lnb-s" id="lnb-h">Ketuk lilinnya buat meniup \u{1F56F}\uFE0F</div><button class="lnb-a" id="lnb-mic">\u{1F3A4} atau tiup beneran ke mic</button>');
      var fin = false;
      function blow() {
        if (fin) return; fin = true; if (stopMic) stopMic();
        var sc = w.querySelector('.lnb-sc'), bx = sc.getBoundingClientRect(), ox = bx.left + bx.width * .72, oy = bx.top + bx.height * .22, n = 0;
        sc.classList.add('blown');
        [].forEach.call(w.querySelectorAll('.lnb-f,.lnb-gl'), function (f) { f.classList.add('out'); });
        play(); glow(ox, oy); sparks(ox, oy, 28); confetti(60); petals(34);
        setTimeout(function () { sparks(ox, oy, 20); petals(24); confetti(30); }, 1600);
        wish(); wt = setInterval(function () { wish(); if (++n >= 15) { clearInterval(wt); wt = null; } }, 360);
        w.querySelector('#lnb-h').textContent = 'Yeay! Semoga semua doamu terkabul \u{1F496}';
        setTimeout(function () { quiz(0); }, 6000);
      }
      w.querySelector('.lnb-sc').onclick = blow;
      w.querySelector('#lnb-mic').onclick = function () {
        mic(blow, function () { w.querySelector('#lnb-h').textContent = 'Mic-nya nggak bisa dipakai, ketuk lilinnya aja ya \u{1F605}'; });
      };
    }

    var PHOTOS = (c.photos && c.photos.length ? c.photos : PH).map(function (p) { if (!p || !p.s) return p; var o = {}; for (var k in p) o[k] = p[k]; o.s = U(p.s); return o; });
    var wrong = ['Hmm… masa lupa sih? 🥺', 'Belum tepat, coba ingat-ingat lagi ya 💭', 'Ayo dong, kamu pasti tahu 😘', 'Dikit lagi! Jangan nyerah 💪'];
    var okm = ['Benar! Pinter banget, ' + nick + ' 🥰', 'Yup! Dari situlah cerita kita mulai ✨', 'Tepat! Lagu itu selalu bikin aku senyum 🎶'];
    var norm = function (s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, ''); };
    var locks = function (n) { return qs.map(function (_, i) { return i < n ? '🔓' : '🔒'; }).join(' '); };

    function quiz(i) {
      if (i >= qs.length) return (c.film === false || !PHOTOS.length) ? gift() : film();
      var q = qs[i], fails = 0, solved = false;
      var w = view('<div class="lnb-lk">' + locks(i) + '</div><div class="lnb-s">Gembok ' + (i + 1) + ' dari ' + qs.length + '</div><h2 class="lnb-t" style="font-size:21px">' + esc(q.q) + '</h2>' +
        '<input class="lnb-i" id="lnb-in" autocomplete="off" autocapitalize="off" placeholder="Jawabanmu…"><button class="lnb-b" id="lnb-go">Buka gembok 🔓</button><div class="lnb-s" id="lnb-m"></div><button class="lnb-a" id="lnb-hint" style="display:none">💡 minta petunjuk</button>');
      var inp = w.querySelector('#lnb-in'), msg = w.querySelector('#lnb-m'), hint = w.querySelector('#lnb-hint');
      function submit() {
        var v = norm(inp.value); if (solved || !v) return;
        var ok = (q.a || []).some(function (a) { a = norm(a); return a && v.indexOf(a) >= 0; });
        if (ok) {
          solved = true; msg.textContent = okm[i % okm.length]; w.querySelector('.lnb-lk').textContent = locks(i + 1); inp.disabled = true; confetti(18);
          setTimeout(function () { quiz(i + 1); }, 1800); return;
        }
        fails++; msg.textContent = wrong[(fails - 1) % wrong.length];
        inp.classList.remove('shake'); void inp.offsetWidth; inp.classList.add('shake'); if (fails >= 2) hint.style.display = '';
      }
      w.querySelector('#lnb-go').onclick = submit;
      inp.onkeydown = function (e) { if (e.key === 'Enter') submit(); };
      hint.onclick = function () { var a = String((q.a || [])[0] || ''); msg.textContent = 'Petunjuk: diawali huruf “' + a.charAt(0).toUpperCase() + '”, ada ' + a.replace(/\s/g, '').length + ' huruf 💡'; };
    }


    function film() {
      var list = [{ x: 'Sebuah cerita kecil,\nbuat ' + nick }].concat(PHOTOS, [{ x: 'Selamat ulang tahun,\n' + nick + ' 💛' }]);
      var fm = el('div', 'lnb-fm', '<div class="lnb-ly"></div><div class="lnb-ly"></div><div class="lnb-vg"></div><div class="lnb-gr"></div><div class="lnb-ti"></div><div class="lnb-cap"></div><i class="lnb-bar t"></i><i class="lnb-bar b"><button class="lnb-sk">Lewati ▸</button></i>');
      root.appendChild(fm); view('');
      var ly = fm.querySelectorAll('.lnb-ly'), ti = fm.querySelector('.lnb-ti'), cap = fm.querySelector('.lnb-cap'), cur = 0, i = -1, z = 1, tm, gone = false;
      function leave() { if (gone) return; gone = true; clearTimeout(tm); fm.style.opacity = 0; setTimeout(function () { fm.remove(); gift(); }, 800); }
      fm.querySelector('.lnb-sk').onclick = leave;
      function next() {
        if (gone) return; i++;
        if (i >= list.length) return leave();
        var p = list[i], started = false;
        for (var k = 1; k <= 2; k++) if (list[i + k] && list[i + k].s) new Image().src = list[i + k].s;
        if (p.x) {   // kartu teks
          ly[0].classList.remove('on'); ly[1].classList.remove('on'); cap.classList.remove('on');
          ti.textContent = p.x; ti.classList.add('on');
          tm = setTimeout(function () { ti.classList.remove('on'); tm = setTimeout(next, 1100); }, 3000); return;
        }
        function go() {
          if (started || gone) return; started = true;
          var L = ly[cur], O = ly[cur ^ 1]; cur ^= 1;
          L.innerHTML = (p.m === 'c' ? '<div class="lnb-bg" style="background-image:url(' + p.s + ')"></div>' : '') + '<img alt="" class="' + (p.m === 'c' ? 'ct' : 'cv kb' + (i % 3)) + '" src="' + p.s + '">';
          L.style.zIndex = ++z; L.classList.add('on'); ti.classList.remove('on');
          setTimeout(function () { O.classList.remove('on'); }, 1400);
          cap.classList.remove('on'); if (p.t) setTimeout(function () { cap.textContent = p.t; cap.classList.add('on'); }, 900);
          tm = setTimeout(next, p.m === 'c' ? 4300 : 3400);
        }
        var im = new Image(); im.onload = im.onerror = go; im.src = p.s; setTimeout(go, 3000);
      }
      next();
    }

    function gift() {
      var w = view('<div class="lnb-lk">' + locks(qs.length) + '</div><h1 class="lnb-t">Semua gembok terbuka! 💛</h1><div class="lnb-l" id="lnb-L"></div><button class="lnb-b" id="lnb-end" style="display:none">Masuk ke Room Kita 💛</button>');
      confetti(60); petals(30); hearts = setInterval(heart, 700);
      var box = w.querySelector('#lnb-L'), end = w.querySelector('#lnb-end'), txt = String(c.letter || ''), i = 0, tm;
      var done = false, resume = false;
      function vscene() {   // layar hitam: video membulat di tengah + efek ulang tahun
        if (c.video === false) { end.style.display = ''; return; }
        var sc = el('div', 'lnb-vs', '<div class="lnb-vw"><div class="lnb-vr"><video playsinline preload="auto"></video><button class="lnb-pl" style="display:none" aria-label="Putar">\u25B6</button></div></div>' +
          '<div class="lnb-vt">Selamat ulang tahun, ' + esc(nick) + ' \u2665</div><button class="lnb-b" style="display:none">Masuk ke Room Kita \u{1F49B}</button><button class="lnb-sk">Lewati \u25B8</button>');
        root.appendChild(sc);
        var v = sc.querySelector('video'), pl = sc.querySelector('.lnb-pl'), eb = sc.querySelector('.lnb-b'), started = false, gone = false;
        function showEnd() { eb.style.display = ''; }
        function fail() { if (gone) return; gone = true; stopFx(); sc.remove(); end.style.display = ''; }   // video gagal dimuat -> kembali ke surat + tombol masuk
        eb.onclick = sc.querySelector('.lnb-sk').onclick = function () { gone = true; stopFx(); v.pause(); close(); };
        v.onplaying = function () { started = true; pl.style.display = 'none'; };
        v.onplay = function () { if (audio && !audio.paused) { audio.pause(); resume = true; } };
        v.onended = function () { if (resume && audio) { resume = false; audio.play().catch(function () {}); } showEnd(); };
        v.onerror = fail;
        setTimeout(function () { if (!started && !gone && v.readyState < 2 && pl.style.display === 'none') fail(); }, 12000);
        setTimeout(showEnd, 45000);
        pl.onclick = function () { v.play().catch(function () {}); };
        v.src = U(c.video || '/bday/bday-video.mp4');
        var pr = v.play(); if (pr && pr.catch) pr.catch(function () { pl.style.display = ''; });
        var rg = sc.querySelector('.lnb-vw').getBoundingClientRect(), cx = rg.left + rg.width / 2, cy = rg.top + rg.height / 2, i;
        glow(cx, cy); sparks(cx, cy, 30); confetti(70); petals(36);
        for (i = 0; i < 7; i++) setTimeout(function () { balloon(sc); }, i * 260);
        vt.push(setInterval(function () { confetti(14); }, 2200), setInterval(function () { petals(8); }, 2600),
          setInterval(function () { wish(true); }, 1300), setInterval(function () { balloon(sc); }, 1100),
          setInterval(function () { var r = sc.querySelector('.lnb-vw').getBoundingClientRect(); sparks(r.left + rnd(0, r.width), r.top + rnd(0, r.height), 6); }, 1500));
      }
      function fin() { clearInterval(tm); box.textContent = txt; if (done) return; done = true; if (c.video === false) { end.style.display = ''; } else setTimeout(vscene, 1800); }
      box.onclick = fin;
      tm = setInterval(function () { i++; box.textContent = txt.slice(0, i); root.scrollTop = root.scrollHeight; if (i >= txt.length) fin(); }, 38);
      end.onclick = close;
    }

    function close() {
      if (!test) mark(c.id);
      try { if (typeof switchTab === 'function') switchTab('together'); } catch (e) {}   // setelah kejutan: buka tab Bareng di room
      clearInterval(hearts); clearInterval(wt); stopFx(); if (stopMic) stopMic();
      var a = audio; if (a) { var f = setInterval(function () { if (a.volume > .1) a.volume -= .08; else { clearInterval(f); a.pause(); } }, 120); }
      root.style.transition = 'opacity .7s'; root.style.opacity = 0;
      setTimeout(function () { root.remove(); open = false; if (test) { try { history.replaceState(null, '', location.pathname); } catch (e) {} } }, 750);
    }
    cake();
  }
})();
