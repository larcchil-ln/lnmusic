/* LNMusic ultah: overlay kejutan (tiup lilin -> 3 gembok teka-teki -> surat + lagu).
   Dikontrol dari admin (cfg.bday), dikirim lewat /api/track -> ln-guard.js -> window.lnBday(). */
(function () {
  var cfg = null, open = false, KEY = 'ln_bday_done';
  var el = function (t, c, h) { var e = document.createElement(t); if (c) e.className = c; if (h) e.innerHTML = h; return e; };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  function sess() { try { return session; } catch (e) { return ''; } }
  function isAdmin() { try { return !!localStorage.getItem('ln_admin_tok'); } catch (e) { return false; } }
  function seen(id) { try { return localStorage.getItem(KEY) === String(id); } catch (e) { return false; } }
  function mark(id) { try { localStorage.setItem(KEY, String(id)); } catch (e) {} }
  function check() {
    if (open || !cfg || !cfg.id || isAdmin() || seen(cfg.id)) return;
    if (cfg.target !== 'all' && sess() !== 'nana') return;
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

  var CSS = '#ln-bday{position:fixed;inset:0;z-index:2147483000;overflow:auto;color:#fff4e6;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;' +
    'background:radial-gradient(1.5px 1.5px at 12% 18%,#fff,transparent),radial-gradient(1px 1px at 78% 12%,#fff,transparent),radial-gradient(1.5px 1.5px at 44% 8%,#ffe9a8,transparent),radial-gradient(1px 1px at 90% 40%,#fff,transparent),radial-gradient(1px 1px at 6% 62%,#fff,transparent),radial-gradient(1.5px 1.5px at 62% 30%,#fff,transparent),radial-gradient(1px 1px at 30% 78%,#fff,transparent),linear-gradient(165deg,#160f33,#3b1d5e 58%,#8a2f66);animation:lnbin .6s ease both}' +
    '#ln-bday .lnb-w{min-height:100%;max-width:420px;margin:0 auto;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:16px;padding:max(28px,env(safe-area-inset-top)) 24px max(28px,env(safe-area-inset-bottom));box-sizing:border-box}' +
    '#ln-bday .lnb-t{margin:0;font:800 25px/1.25 Georgia,"Times New Roman",serif;letter-spacing:.2px}' +
    '#ln-bday .lnb-s{font-size:14px;color:#f0d9ff;line-height:1.5;min-height:21px}' +
    '#ln-bday svg{width:230px;max-width:70vw;height:auto;cursor:pointer;filter:drop-shadow(0 10px 28px #ff8fab44);-webkit-tap-highlight-color:transparent}' +
    '#ln-bday .lnb-f{transform-origin:50% 100%;transform-box:fill-box;animation:lnbflk .18s ease-in-out infinite alternate;transition:opacity .5s,transform .5s}' +
    '#ln-bday .lnb-f.out{opacity:0;transform:scale(.1);animation:none}' +
    '#ln-bday .lnb-b{border:0;border-radius:999px;padding:13px 26px;font:700 15px system-ui,sans-serif;color:#3b1d5e;background:linear-gradient(135deg,#ffd166,#ff8fab);box-shadow:0 8px 22px #ff8fab55;cursor:pointer}' +
    '#ln-bday .lnb-a{border:0;background:none;color:#f0d9ff;font-size:13px;text-decoration:underline;cursor:pointer;padding:6px}' +
    '#ln-bday .lnb-i{width:100%;box-sizing:border-box;border-radius:14px;border:1.5px solid #ffffff44;background:#ffffff14;color:#fff;font-size:16px;padding:13px 15px;text-align:center;outline:0}' +
    '#ln-bday .lnb-i:focus{border-color:#ffd166}#ln-bday .lnb-i.shake{animation:lnbsh .4s}' +
    '#ln-bday .lnb-lk{font-size:22px;letter-spacing:6px}' +
    '#ln-bday .lnb-l{width:100%;box-sizing:border-box;text-align:left;white-space:pre-wrap;font:16px/1.7 Georgia,"Times New Roman",serif;background:#ffffff14;border:1px solid #ffffff22;border-radius:18px;padding:20px 18px;min-height:120px}' +
    '#ln-bday .lnb-m{position:fixed;top:max(14px,env(safe-area-inset-top));right:14px;z-index:3;border:0;border-radius:50%;width:38px;height:38px;background:#ffffff22;color:#fff;font-size:16px;display:none}' +
    '.lnb-cf{position:fixed;top:-14px;width:8px;height:14px;border-radius:2px;z-index:2;pointer-events:none;animation:lnbfall linear forwards}' +
    '.lnb-ht{position:fixed;bottom:-40px;z-index:1;pointer-events:none;animation:lnbup linear forwards}' +
    '.lnb-fm{position:fixed;inset:0;background:#000;z-index:2;overflow:hidden;transition:opacity .8s}' +
    '.lnb-ly{position:absolute;inset:0;opacity:0;transition:opacity 1.3s ease;overflow:hidden}.lnb-ly.on{opacity:1}' +
    '.lnb-ly img{position:absolute;inset:0;width:100%;height:100%;filter:saturate(1.12) contrast(1.06) sepia(.1);animation:lnbkb0 7s linear forwards}' +
    '.lnb-ly img.cv{object-fit:cover;object-position:50% 30%}.lnb-ly img.ct{object-fit:contain;animation-name:lnbkbc}.lnb-ly img.kb1{animation-name:lnbkb1}.lnb-ly img.kb2{animation-name:lnbkb2}' +
    '.lnb-bg{position:absolute;inset:-8%;background-size:cover;background-position:center;filter:blur(26px) brightness(.5)}' +
    '.lnb-vg{position:absolute;inset:0;z-index:3;pointer-events:none;background:radial-gradient(ellipse at center,transparent 50%,#000b 100%)}' +
    '.lnb-gr{position:absolute;inset:-50%;z-index:3;pointer-events:none;opacity:.1;background:' + GR + ';animation:lnbgr .5s steps(4) infinite}' +
    '.lnb-bar{position:absolute;left:0;right:0;height:7vh;background:#000;z-index:4;animation:lnbbar 1.4s ease both}.lnb-bar.t{top:0}.lnb-bar.b{bottom:0}' +
    '.lnb-cap{position:absolute;left:0;right:0;bottom:calc(7vh + 26px);z-index:4;text-align:center;padding:0 24px;font:italic 600 19px/1.4 Georgia,serif;color:#fff4e6;text-shadow:0 2px 14px #000;opacity:0;transition:opacity .9s}' +
    '.lnb-ti{position:absolute;inset:0;z-index:4;display:flex;align-items:center;justify-content:center;text-align:center;padding:0 34px;white-space:pre-line;font:italic 700 26px/1.45 Georgia,serif;color:#fff4e6;opacity:0;transition:opacity 1s}' +
    '.lnb-cap.on,.lnb-ti.on{opacity:1}.lnb-sk{position:absolute;right:12px;bottom:1.2vh;z-index:5;border:0;background:none;color:#fff9;font-size:12px;padding:6px}' +
    '@keyframes lnbkb0{from{transform:scale(1.02)}to{transform:scale(1.15) translate(-1.5%,-1%)}}@keyframes lnbkb1{from{transform:scale(1.15) translate(1.5%,1%)}to{transform:scale(1.02)}}@keyframes lnbkb2{from{transform:scale(1.04) translateX(2.5%)}to{transform:scale(1.13) translateX(-2.5%)}}@keyframes lnbkbc{from{transform:scale(1)}to{transform:scale(1.06)}}@keyframes lnbgr{to{transform:translate(-3%,2%)}}@keyframes lnbbar{from{height:0}}' +
    '@keyframes lnbin{from{opacity:0}}@keyframes lnbflk{from{transform:scale(1,1) rotate(-2deg)}to{transform:scale(.92,1.08) rotate(2deg)}}' +
    '@keyframes lnbsh{20%,60%{transform:translateX(-7px)}40%,80%{transform:translateX(7px)}}' +
    '@keyframes lnbfall{to{transform:translate(var(--dx),112vh) rotate(720deg)}}@keyframes lnbup{to{transform:translateY(-115vh) rotate(20deg);opacity:.2}}' +
    '@media (prefers-reduced-motion:reduce){#ln-bday .lnb-f,.lnb-cf,.lnb-ht,.lnb-gr,.lnb-ly img{animation:none}}';

  var CAKE = '<svg viewBox="0 0 200 190" role="button" aria-label="Lilin ulang tahun"><ellipse cx="100" cy="177" rx="90" ry="9" fill="#0006"/>' +
    '<rect x="20" y="110" width="160" height="62" rx="11" fill="#f78fb3"/><path d="M20 122q10 14 20 0q10 14 20 0q10 14 20 0q10 14 20 0q10 14 20 0q10 14 20 0q10 14 20 0q10 14 20 0V112H20z" fill="#fff4e6"/>' +
    '<rect x="45" y="70" width="110" height="44" rx="9" fill="#ffc2d9"/><path d="M45 82q9 12 18 0q9 12 18 0q9 12 18 0q9 12 18 0q9 12 18 0q9 12 18 0V72H45z" fill="#fff4e6"/>' +
    '<circle cx="48" cy="146" r="5" fill="#ffd166"/><circle cx="100" cy="152" r="5" fill="#ffd166"/><circle cx="152" cy="146" r="5" fill="#ffd166"/>' +
    '<rect x="94" y="42" width="12" height="30" rx="3" fill="#8ecae6"/><path d="M94 52l12 5M94 61l12 5" stroke="#fff" stroke-width="2.5"/>' +
    '<g class="lnb-f"><ellipse cx="100" cy="29" rx="7.5" ry="13" fill="#ffd166"/><ellipse cx="100" cy="33" rx="3.6" ry="7.5" fill="#fff6c9"/></g></svg>';

  function run(c, test) {
    open = true;
    if (!document.getElementById('ln-bday-css')) { var st = el('style'); st.id = 'ln-bday-css'; st.textContent = CSS; document.head.appendChild(st); }
    var root = el('div'); root.id = 'ln-bday'; document.body.appendChild(root);
    var wrap = el('div', 'lnb-w'); root.appendChild(wrap);
    var nick = c.nick || 'Sayang', qs = (c.qs || []).slice(0, 3), audio = null, stopMic = null, hearts = null;
    var view = function (h) { wrap.innerHTML = h; root.scrollTop = 0; return wrap; };

    var mb = el('button', 'lnb-m', '🔊'); mb.setAttribute('aria-label', 'Suara');
    mb.onclick = function () { if (!audio) return; if (audio.paused) { audio.play(); mb.textContent = '🔊'; } else { audio.pause(); mb.textContent = '🔇'; } };
    root.appendChild(mb);

    function play() {
      try { try { ytPlayer.pauseVideo(); } catch (e) {} audio = new Audio(c.song || '/happy-birthday.mp3'); audio.loop = true; audio.volume = .85; audio.play().catch(function () {}); mb.style.display = 'block'; } catch (e) {}
    }
    function confetti(n) {
      var cols = ['#ff8fab', '#ffd166', '#8ecae6', '#b8f2e6', '#cdb4db', '#fff4e6'];
      for (var i = 0; i < (n || 70); i++) {
        var s = el('i', 'lnb-cf');
        s.style.cssText = 'left:' + (Math.random() * 100) + '%;background:' + cols[i % 6] + ';animation-delay:' + (Math.random() * .7) + 's;animation-duration:' + (2.4 + Math.random() * 2) + 's;--dx:' + (Math.random() * 160 - 80) + 'px';
        root.appendChild(s); setTimeout(function (x) { x.remove(); }, 5600, s);
      }
    }
    function heart() {
      var h = el('span', 'lnb-ht', ['💛', '💖', '🎂', '✨', '🎈'][Math.random() * 5 | 0]);
      h.style.cssText = 'left:' + (Math.random() * 92) + '%;font-size:' + (16 + Math.random() * 18) + 'px;animation-duration:' + (5 + Math.random() * 4) + 's';
      root.appendChild(h); setTimeout(function () { h.remove(); }, 9500);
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
      var w = view('<div class="lnb-s">Hari ini hari spesial ✨</div><h1 class="lnb-t">Ada sesuatu yang nungguin kamu,<br>' + esc(nick) + ' 🎂</h1>' + CAKE +
        '<div class="lnb-s" id="lnb-h">Ketuk lilinnya buat meniup 🕯️</div><button class="lnb-a" id="lnb-mic">🎤 atau tiup beneran ke mic</button>');
      var fin = false;
      function blow() {
        if (fin) return; fin = true; if (stopMic) stopMic();
        w.querySelector('.lnb-f').classList.add('out'); play(); confetti();
        w.querySelector('#lnb-h').textContent = 'Yeay! Semoga semua doamu terkabul 💖';
        setTimeout(function () { quiz(0); }, 2800);
      }
      w.querySelector('svg').onclick = blow;
      w.querySelector('#lnb-mic').onclick = function () {
        mic(blow, function () { w.querySelector('#lnb-h').textContent = 'Mic-nya nggak bisa dipakai, ketuk lilinnya aja ya 😅'; });
      };
    }

    var PHOTOS = c.photos && c.photos.length ? c.photos : PH;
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
      confetti(80); hearts = setInterval(heart, 700);
      var box = w.querySelector('#lnb-L'), end = w.querySelector('#lnb-end'), txt = String(c.letter || ''), i = 0, tm;
      function fin() { clearInterval(tm); box.textContent = txt; end.style.display = ''; }
      box.onclick = fin;
      tm = setInterval(function () { i++; box.textContent = txt.slice(0, i); root.scrollTop = root.scrollHeight; if (i >= txt.length) fin(); }, 38);
      end.onclick = close;
    }

    function close() {
      if (!test) mark(c.id);
      clearInterval(hearts); if (stopMic) stopMic();
      var a = audio; if (a) { var f = setInterval(function () { if (a.volume > .1) a.volume -= .08; else { clearInterval(f); a.pause(); } }, 120); }
      root.style.transition = 'opacity .7s'; root.style.opacity = 0;
      setTimeout(function () { root.remove(); open = false; if (test) { try { history.replaceState(null, '', location.pathname); } catch (e) {} } }, 750);
    }
    cake();
  }
})();
