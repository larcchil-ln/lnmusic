/* LNMusic — beranda ala "foto" untuk APK: header (logo, cari, avatar), hero Trending, Playlist for you, My Library.
   Memakai data yang sudah ada di index.html (topList / shelves / playlists / offlineTracks) — tidak ada data baru. */
(function () {
  'use strict';
  var H = document.documentElement;
  if (window.__lnFloat) return;
  // Aktif di APK, dan di web layar HP (< 768px, sama dengan breakpoint layout mobile web). Layar lebar tetap memakai beranda trending lama.
  var mq = window.matchMedia ? window.matchMedia('(max-width: 767.98px)') : null;
  var isApk = H.classList.contains('ln-android');
  function wanted() { return isApk || !!(mq && mq.matches); }
  if (!isApk && !mq) return;
  window.__lnFloat = 1;
  function applyOn() { H.classList.toggle('lf-on', wanted()); if (!wanted()) H.classList.remove('lf-search'); }
  applyOn();
  if (mq) { if (mq.addEventListener) mq.addEventListener('change', function () { applyOn(); render(true); }); else if (mq.addListener) mq.addListener(function () { applyOn(); render(true); }); }

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var g = function (fn, d) { try { var v = fn(); return v == null ? d : v; } catch (e) { return d; } };
  var logo = function () { return g(function () { return DEFAULT_LOGO; }, './icons/icon-192.png'); };
  var S = { lib: 'pl', hero: 0, touch: 0, sig: '' };
  var IC = {
    search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
    play: '<svg viewBox="0 0 24 24"><path d="M7 4.5v15l12.5-7.5z"/></svg>',
    arrow: '<svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    more: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="19" cy="12" r="1.9"/></svg>'
  };

  /* ===== Sapaan sesuai waktu (realtime) ===== */
  var GR = {
    pagi:  { t: 'Selamat pagi',  s: 'Semangat mulai harinya',  c: 'pagi',  i: '<svg viewBox="0 0 24 24"><path d="M3 18h18M6.5 18a5.5 5.5 0 0 1 11 0"/><path d="M12 5v3M4.9 9.9l1.8 1.8M19.1 9.9l-1.8 1.8M2 14h2M20 14h2"/></svg>' },
    siang: { t: 'Selamat siang', s: 'Waktunya musik penyemangat', c: 'siang', i: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6"/></svg>' },
    sore:  { t: 'Selamat sore',  s: 'Santai dulu dengan lagu',  c: 'sore',  i: '<svg viewBox="0 0 24 24"><path d="M3 19h18M7 19a5 5 0 0 1 10 0"/><path d="M12 9V6m0 0-2 2m2-2 2 2M5.2 12.2l1.6 1.4M18.8 12.2l-1.6 1.4"/></svg>' },
    malam: { t: 'Selamat malam', s: 'Temani malammu dengan lagu', c: 'malam', i: '<svg viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/><path d="M17 3v3M15.5 4.5h3"/></svg>' }
  };
  function greetKey() {
    var h = new Date().getHours();
    return h >= 4 && h < 11 ? 'pagi' : h >= 11 && h < 15 ? 'siang' : h >= 15 && h < 18 ? 'sore' : 'malam';
  }
  function accProf() {   // HANYA profil akun LN (sama dengan profil di Chat), bukan nama/foto room
    var out = { name: '', avatar: '' };
    try {
      var c = JSON.parse(localStorage.getItem('ln_chat_cfg') || 'null'), ref = new URL(c.url).hostname.split('.')[0];
      var u = (JSON.parse(localStorage.getItem('sb-' + ref + '-auth-token') || 'null') || {}).user;
      if (!u) return out;
      var md = u.user_metadata || {}, cp = {};
      try { cp = JSON.parse(localStorage.getItem('ln_acc_prof') || 'null') || {}; } catch (e) {}
      if (cp.id !== u.id) cp = {};
      out.name = String(cp.display_name || md.display_name || cp.username || md.username || '').trim();
      out.avatar = String(cp.avatar_url || md.avatar_url || '');
      if (!/^(https?:|data:image|blob:)/.test(out.avatar)) out.avatar = '';
    } catch (e) {}
    return out;
  }
  function accSig() { var p = accProf(); return p.name + '#' + p.avatar.length + p.avatar.slice(-24); }
  function greetName() { return accProf().name; }
  function refreshAcc() {
    try { if (window.lnFetchAccProfile) window.lnFetchAccProfile().then(function () { render(false); }).catch(function () {}); } catch (e) {}
  }
  function greetHtml() {
    var d = GR[greetKey()], n = greetName();
    return '<div class="lf-greet ' + d.c + '"><span class="lf-gt">' + d.t.toUpperCase() + (n ? ' <b>' + esc(n) + '</b>' : '') + '</span>' +
      '<span class="lf-gi">' + d.i + '</span></div>';
  }

  var th = function (u) { return u || logo(); };
  var ytc = function (u) { return /ytimg\.com\/vi\/[^/]+\/hqdefault/.test(u || '') ? ' class="yt"' : ''; };
  var img = function (u) { u = th(u); return '<img src="' + esc(u) + '"' + ytc(u) + ' loading="lazy" alt="" referrerpolicy="no-referrer">'; };

  function heroList() {
    var l = g(function () { return topList(); }, []);
    if (!l || !l.length) l = g(function () { return onlineTracks; }, []);
    return (l || []).slice(0, 4);
  }
  function pls() { return g(function () { return playlists; }, []) || []; }
  function offs() { return g(function () { return offlineTracks; }, []) || []; }

  function ensure() {
    var tab = $('tab-online'); if (!tab) return null;
    var home = $('lf-home');
    if (!home) {
      home = document.createElement('div'); home.id = 'lf-home';
      tab.insertBefore(home, tab.firstChild);
      var sb = tab.querySelector(':scope > .glass'); if (sb) sb.classList.add('lf-searchbox');
      home.addEventListener('click', onClick);
      var ot = $('online-section-title'); if (ot && ot.parentNode) ot.parentNode.classList.add('lf-oldhead');
      var hs = $('hits-shelves');
      if (hs && !$('lf-explore')) {
        var h = document.createElement('div'); h.id = 'lf-explore'; h.className = 'lf-h2'; h.textContent = 'Jelajahi';
        tab.insertBefore(h, hs);
      }
    }
    return home;
  }

  function avatarStyle() {
    var a = accProf().avatar;
    return a ? ' style="background-image:url(\'' + esc(a).replace(/'/g, '%27') + '\')"' : '';
  }
  function avatarText() {
    var p = accProf();
    if (p.avatar) return '';
    return esc((p.name[0] || '♪').toUpperCase());
  }

  function heroHtml(list) {
    if (!list.length) return '<div class="lf-skel"></div>';
    var cards = list.map(function (t, i) {
      var u = th(t.thumb);
      return '<div class="lf-card" data-i="' + i + '"><div class="lf-img"><img src="' + esc(u) + '"' + ytc(u) + ' alt="" referrerpolicy="no-referrer"></div>' +
        '<div class="lf-body"><span class="lf-tag"><i></i>Trending</span>' +
        '<h2 class="lf-title">' + esc(t.title) + '</h2><div class="lf-sub">' + esc(t.artist || '') + (t.views ? ' · ' + esc(t.views) : '') + '</div>' +
        '<div class="lf-btns"><button class="lf-pill main" data-a="hero-play" data-i="' + i + '">' + IC.play + 'Play Now</button>' +
        '<button class="lf-pill ghost" data-a="hero-pl">Playlist</button></div></div></div>';
    }).join('');
    return '<div class="lf-track" id="lf-track">' + cards + '</div><span class="lf-count" id="lf-count">' + (S.hero + 1) + ' / ' + list.length + '</span>';
  }

  function libRows() {
    var out = '';
    if (S.lib === 'pl') {
      var p = pls();
      if (!p.length) return '<div class="lf-empty">Belum ada playlist. Buat dari tab Playlist.</div>';
      p.forEach(function (pl, i) {
        var n = (pl.tracks || []).length, t = (pl.tracks || [])[0] || {};
        out += '<button class="lf-row" data-a="pl" data-i="' + i + '"><span class="th">' + img(t.thumb) + '</span><span class="tx"><b>' + esc(pl.name) + '</b><small>' + n + ' lagu</small></span><span class="mo" data-a="plopen" data-i="' + i + '">' + IC.more + '</span></button>';
      });
    } else {
      var list = S.lib === 'off' ? offs() : g(function () { return (pls()[0] || {}).tracks; }, []) || [];
      if (!list.length) return '<div class="lf-empty">' + (S.lib === 'off' ? 'Belum ada lagu offline. Upload dari tab Offline.' : 'Favorit masih kosong.') + '</div>';
      list.slice(0, 12).forEach(function (t, i) {
        out += '<button class="lf-row" data-a="' + S.lib + '" data-i="' + i + '"><span class="th">' + img(t.thumb) + '</span><span class="tx"><b>' + esc(t.title) + '</b><small>' + esc(t.artist || '') + '</small></span><span class="mo">' + IC.more + '</span></button>';
      });
    }
    return out;
  }
  function libCount() {
    return S.lib === 'pl' ? pls().length : S.lib === 'off' ? offs().length : g(function () { return (pls()[0] || {}).tracks.length; }, 0);
  }

  function render(force) {
    if (!wanted()) {
      var oh = $('lf-home');
      if (oh) {
        var mx0 = $('ln-mixes'), gr0 = $('online-tracks-grid');   // selamatkan rak Mix (jangan ikut terhapus)
        if (mx0 && gr0 && gr0.parentNode && oh.contains(mx0)) gr0.parentNode.insertBefore(mx0, gr0);
        oh.innerHTML = ''; S.sig = '';
      }
      return;
    }
    var home = ensure(); if (!home) return;
    var hl = heroList(), p = pls(), o = offs();
    var sig = [hl.map(function (t) { return t.id; }).join(','),
      p.map(function (x) { return x.id + ':' + (x.tracks || []).length; }).join(','), o.length, S.lib, accSig(), greetKey()].join('|');
    if (!force && sig === S.sig && $('lf-sections')) return;
    S.sig = sig;
    var chips = [['pl', 'Playlist'], ['off', 'Offline'], ['fav', 'Favorit']].map(function (c) { return '<button class="lf-chip' + (S.lib === c[0] ? ' on' : '') + '" data-a="lib" data-k="' + c[0] + '">' + c[1] + '</button>'; }).join('');
    var searching = H.classList.contains('lf-search');
    S.mx = $('ln-mixes') || S.mx;   // simpan rak Mix sebelum innerHTML menimpa slot
    home.innerHTML =
      '<div id="lf-head"><img class="lf-logo" src="./icons/icon-192.png" alt="LNMusic">' + greetHtml() +
      '<div class="lf-act"><button class="lf-ib" data-a="search" aria-label="Cari">' + (searching ? IC.close : IC.search) + '</button>' +
      '<button class="lf-ib" data-a="settings" aria-label="Pengaturan">' + IC.gear + '</button>' +
      '<button class="lf-av" data-a="profile" aria-label="Profil"' + avatarStyle() + '>' + avatarText() + '</button></div></div>' +
      '<div id="lf-sections"><div class="lf-hero">' + heroHtml(hl) + '</div>' +
      '<div class="lf-sh"><h3>Pilihan Lagu Hari Ini</h3><small class="lf-upd">Pop · Rock · Jazz · Metal</small></div><div id="lf-mixslot"></div>' +
      '<div class="lf-sh"><h3>My Library<small>(' + libCount() + ')</small></h3><button data-a="libmore">Lihat semua' + IC.arrow + '</button></div>' +
      '<div class="lf-chips">' + chips + '</div><div id="lf-rows">' + libRows() + '</div></div>';
    var mx = S.mx, slot = $('lf-mixslot');
    if (mx && slot) slot.appendChild(mx);
    var tr = $('lf-track');
    if (tr) {
      tr.scrollLeft = S.hero * tr.clientWidth;
      tr.addEventListener('scroll', function () {
        var i = Math.round(tr.scrollLeft / Math.max(1, tr.clientWidth)); S.hero = i;
        var c = $('lf-count'); if (c) c.textContent = (i + 1) + ' / ' + tr.children.length;
      }, { passive: true });
    }
  }

  function onClick(e) {
    var el = e.target.closest && e.target.closest('[data-a]'); if (!el) return;
    var a = el.dataset.a, i = +el.dataset.i;
    if (a === 'search') {
      var on = H.classList.toggle('lf-search');
      render(true);
      if (on) setTimeout(function () { var q = $('yt-search-input'); if (q) q.focus(); }, 80);
      return;
    }
    if (a === 'settings') return g(function () { openSettingsModal(); });
    if (a === 'profile') return g(function () { if (typeof lnAccount === 'function') lnAccount(); else openMyProfile(); });
    if (a === 'hero-play') { var l = heroList(); return g(function () { playTrackFromList(l, i, true); }); }
    if (a === 'hero-pl') return g(function () { switchTab('playlists'); });
    if (a === 'lib') { S.lib = el.dataset.k; return render(true); }
    if (a === 'libmore') return g(function () { switchTab(S.lib === 'off' ? 'offline' : 'playlists'); });
    if (a === 'plopen') { e.stopPropagation(); return g(function () { selectPlaylist(pls()[i].id); switchTab('playlists'); }); }
    if (a === 'pl') return g(function () { var pl = pls()[i]; if (pl && pl.tracks.length) playTrackFromList(pl.tracks, 0, true); else { selectPlaylist(pl.id); switchTab('playlists'); } });
    if (a === 'off') return g(function () { playTrackFromList(offs(), i, true); });
    if (a === 'fav') return g(function () { playTrackFromList(pls()[0].tracks, i, true); });
  }

  // tab aktif -> html[data-lf-tab] (header atas disembunyikan di beranda karena beranda punya header sendiri)
  H.setAttribute('data-lf-tab', 'online');
  function hookTab() {
    return window.lnWrapOnce && window.lnWrapOnce('switchTab', 'lf-tab', function (orig) {
      return function (tab) {
        H.setAttribute('data-lf-tab', tab);
        if (tab !== 'online') H.classList.remove('lf-search');
        var r = orig.apply(this, arguments);
        if (tab === 'online') setTimeout(function () { render(true); }, 30);
        return r;
      };
    });
  }
  // saat kolom cari dikosongkan & ditutup, kembali ke beranda
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && H.classList.contains('lf-search')) { H.classList.remove('lf-search'); render(true); } });

  // geser hero otomatis
  setInterval(function () {
    var t = $('lf-track'); if (!t || !wanted() || document.hidden || H.classList.contains('lf-search') || H.getAttribute('data-lf-tab') !== 'online') return;
    if (Date.now() - S.touch < 9000 || t.children.length < 2) return;
    var i = (Math.round(t.scrollLeft / Math.max(1, t.clientWidth)) + 1) % t.children.length;
    t.scrollTo({ left: i * t.clientWidth, behavior: 'smooth' });
  }, 5500);
  document.addEventListener('pointerdown', function (e) { if (e.target.closest && e.target.closest('#lf-track')) S.touch = Date.now(); }, { passive: true, capture: true });

  function start() {
    if (!hookTab()) { var n = 0, t = setInterval(function () { if (hookTab() || ++n > 40) clearInterval(t); }, 250); }
    render(true);
    refreshAcc(); setInterval(refreshAcc, 60000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) refreshAcc(); });
    if (window.lnPoll) window.lnPoll(function () { render(false); }, 1200); else setInterval(function () { render(false); }, 1500);
  }
  if (document.readyState === 'complete') setTimeout(start, 0); else window.addEventListener('load', function () { setTimeout(start, 0); });
})();
