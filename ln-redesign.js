/* LNMusic redesign: ikon/sidebar hanya di web biasa; hero & layar Bareng + perbaikan input berlaku di web dan APK. */
(function () {
  var APK = document.documentElement.classList.contains('ln-android');
  var P = {
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h5v-6h4v6h5V9.5"/>',
    together: '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4.5" height="7" rx="2"/><rect x="16.5" y="14" width="4.5" height="7" rx="2"/>',
    chat: '<path d="M5.5 4.5h13a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H12l-4.5 3.5V16.5h-2a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2z"/>',
    video: '<rect x="3" y="6" width="12.5" height="12" rx="3"/><path d="m15.5 10.5 5.5-3v9l-5.5-3z"/>',
    list: '<path d="M3 6h11M3 11h11M3 16h6"/><circle cx="16.5" cy="17" r="2.5"/><path d="M19 17V8l3 1"/>',
    music: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c.8-4 4-6 8-6s7.2 2 8 6"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v2.8M12 18.7v2.8M2.5 12h2.8M18.7 12h2.8M5.3 5.3l2 2M16.7 16.7l2 2M5.3 18.7l2-2M16.7 7.3l2-2"/>',
    out: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    arrow: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><circle cx="17.5" cy="9" r="2.5"/><path d="M17.5 14.2c2.4.2 3.9 1.7 4.3 4.3"/>'
  };
  var TABS = [['online', 'Beranda', 'home'], ['chat', 'Chat', 'chat'], ['together', 'Bareng', 'together'], ['videocall', 'Call', 'video'], ['playlists', 'Playlist', 'list']];
  var svg = function (k) { return '<svg class="lr-ic" viewBox="0 0 24 24" aria-hidden="true">' + P[k] + '</svg>'; };
  var $ = function (id) { return document.getElementById(id); };
  var cur = function () { try { return curTab; } catch (e) { return 'online'; } };

  function topIcons() {
    TABS.forEach(function (t) {
      var b = $('nav-' + t[0]);
      if (!b || b.querySelector('.lr-ic')) return;
      b.insertAdjacentHTML('afterbegin', svg(t[2]));
      b.setAttribute('aria-label', t[1]);
    });
  }

  function sidebar() {
    if ($('lr-side')) return;
    var s = document.createElement('aside');
    s.id = 'lr-side';
    s.setAttribute('aria-label', 'Menu utama');
    s.innerHTML = '<div class="lr-brand"><span id="lr-logo"></span><span>LNMusic</span></div>' +
      '<button type="button" class="lr-sb" data-q="1">' + svg('search') + '<span>Cari</span></button>' + TABS.map(function (t) {
      return '<button type="button" class="lr-sb" data-t="' + t[0] + '">' + svg(t[2]) + '<span>' + t[1] + '</span></button>';
    }).join('') + '<div class="lr-sb-gap"></div><button type="button" class="lr-sb" data-pf="1">' + svg('user') + '<span>Profil Saya</span></button><button type="button" class="lr-sb" data-set="1">' + svg('gear') + '<span>Pengaturan</span></button><button type="button" class="lr-sb" data-out="1">' + svg('out') + '<span>Keluar akun</span></button>';
    // Sidebar ringkas (ikon saja): mouse -> buka saat kursor diarahkan; layar sentuh -> ketukan pertama membuka, ketukan berikutnya memilih
    var fine = window.matchMedia ? matchMedia('(hover: hover) and (pointer: fine)') : { matches: true };
    function sbOpen(v) { s.classList.toggle('open', !!v); }
    s.addEventListener('mouseenter', function () { if (fine.matches) sbOpen(1); });
    s.addEventListener('mouseleave', function () { if (fine.matches) sbOpen(0); });
    s.addEventListener('focusin', function () { if (fine.matches) sbOpen(1); });
    s.addEventListener('focusout', function (e) { if (fine.matches && !s.contains(e.relatedTarget) && !s.matches(':hover')) sbOpen(0); });
    document.addEventListener('pointerdown', function (e) { if (!s.contains(e.target)) sbOpen(0); });
    s.addEventListener('click', function (e) {
      var b = e.target.closest('.lr-sb');
      if (!b || !s.classList.contains('open')) { if (!fine.matches) { sbOpen(1); return; } if (!b) return; }
      if (b.dataset.q) { switchTab('online'); setTimeout(function () { var q = $('yt-search-input'); if (q) { q.scrollIntoView({ block: 'center' }); q.focus(); } }, 350); }
      else if (b.dataset.pf) { try { openMyProfile(); } catch (x) {} }
      else if (b.dataset.out) { try { lnLogout(); } catch (x) {} }
      else if (b.dataset.set) { try { openSettingsModal(); } catch (x) {} } else { switchTab(b.dataset.t); }
      if (!fine.matches) setTimeout(function () { sbOpen(0); }, 120);
    });
    document.body.appendChild(s);
    var lg = document.querySelector('#ln-top img[data-ln-logo]');
    if (lg) $('lr-logo').appendChild(lg.cloneNode(true));
  }

  function art() {
    return '<svg viewBox="0 0 320 300" fill="none"><defs><linearGradient id="lrg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4ade80"/><stop offset="1" stop-color="#16a34a"/></linearGradient>' +
      '<radialGradient id="lrr" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#22d36a" stop-opacity=".55"/><stop offset="1" stop-color="#22d36a" stop-opacity="0"/></radialGradient></defs>' +
      '<circle cx="160" cy="150" r="140" fill="url(#lrr)"/>' +
      '<ellipse cx="160" cy="170" rx="135" ry="46" stroke="#4ade80" stroke-opacity=".45" stroke-width="2" transform="rotate(-18 160 170)"/>' +
      '<ellipse cx="160" cy="170" rx="110" ry="32" stroke="#86efac" stroke-opacity=".35" stroke-width="1.5" transform="rotate(-18 160 170)"/>' +
      '<path d="M70 190v-28a90 90 0 0 1 180 0v28" stroke="url(#lrg)" stroke-width="16" stroke-linecap="round"/>' +
      '<rect x="52" y="178" width="44" height="78" rx="22" fill="#07140c" stroke="url(#lrg)" stroke-width="5"/>' +
      '<rect x="224" y="178" width="44" height="78" rx="22" fill="#07140c" stroke="url(#lrg)" stroke-width="5"/>' +
      '<rect x="62" y="194" width="24" height="46" rx="12" fill="#22d36a" fill-opacity=".55"/><rect x="234" y="194" width="24" height="46" rx="12" fill="#22d36a" fill-opacity=".55"/>' +
      '<path d="M270 70v44" stroke="#bbf7d0" stroke-width="5" stroke-linecap="round"/><circle cx="259" cy="116" r="11" fill="#bbf7d0"/>' +
      '<path d="M40 96v30" stroke="#4ade80" stroke-width="4" stroke-linecap="round"/><circle cx="32" cy="128" r="8" fill="#4ade80"/></svg>';
  }

  function hero() {
    var tab = $('tab-together'), glass = tab && tab.firstElementChild;
    if (!glass || $('lr-hero')) return;
    var h = document.createElement('div');
    h.id = 'lr-hero';
    h.innerHTML = '<div class="lr-h-t"><span class="lr-h-ic">' + svg('users') + '</span><h2>Bareng</h2></div>' +
      '<p>Buat room, ajak teman, dan nikmati musik bareng dalam satu ruang!</p>' +
      '<button type="button" class="lr-cta" id="lr-cta">' + svg('users') + 'Buat Room</button><div class="lr-art">' + art() + '</div>';
    glass.insertBefore(h, glass.firstChild);
    $('lr-cta').onclick = function () {
      var f = $('lr-name'), box = $('lr-start');
      if (box) box.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (f) setTimeout(function () { f.focus({ preventScroll: true }); }, 400);
    };
    watchSetup();
  }

  function watchSetup() {
    var h = $('lr-hero'), a = $('room-setup-area');
    if (!h || !a) return;
    var wasOff = a.classList.contains('hidden');
    var sync = function () {
      var off = a.classList.contains('hidden') || !!a.closest('.hidden');
      h.classList.toggle('lr-off', off);
      // Baru masuk room: naikkan tampilan ke awal tab Bareng supaya room terlihat penuh
      // (naik ke atas kini ditangani ln-roomtop.js, lebih andal)
      wasOff = off;
    };
    new MutationObserver(sync).observe(a, { attributes: true, attributeFilter: ['class'] });
    sync();
  }


  // ---------- Layar awal Bareng: satu keputusan, minim teks ----------
  function startBox() {
    var area = $('room-setup-area');
    if (!area || $('lr-start')) return;
    var box = document.createElement('div');
    box.id = 'lr-start';
    box.innerHTML =
      '<div id="lr-last"></div>' +
      '<input id="lr-name" type="text" maxlength="20" autocomplete="nickname" placeholder="Namamu" aria-label="Namamu">' +
      '<button type="button" id="lr-create" class="lr-big">' + svg('plus') + 'Buat Room</button>' +
      '<div class="lr-or"><i></i><span>atau gabung</span><i></i></div>' +
      '<div class="lr-join"><span class="lr-pre">LN-</span><input id="lr-code" type="text" maxlength="8" inputmode="text" autocapitalize="characters" autocomplete="off" placeholder="8492" aria-label="Kode room">' +
      '<button type="button" id="lr-go" disabled aria-label="Gabung">' + svg('arrow') + '</button></div>' +
      '<p id="lr-err" role="alert" hidden></p>' +
      '<div class="lr-foot"><button type="button" id="lr-info" aria-label="Info room" aria-expanded="false">i</button></div>' +
      '<p id="lr-note" hidden>Pembuat room jadi Host: bisa atur antrean, peserta, dan izin putar bareng.</p>';
    area.insertBefore(box, area.firstChild);
    var last = $('last-room-card');
    if (last) $('lr-last').appendChild(last);

    // Room Kita (Nuki, Nana, tamu): kartu asli dipindah ke bawah kolom kode, tanpa klik tambahan
    var kita = $('login-user') && $('login-user').closest('#room-setup-area > div');
    if (kita) {
      kita.id = 'lr-kita-card';
      var dv = document.createElement('div'); dv.className = 'lr-or'; dv.innerHTML = '<i></i><span>Masuk ke Room Kita</span><i></i>';
      var foot = box.querySelector('.lr-foot');
      box.insertBefore(dv, foot); box.insertBefore(kita, foot);
    }

    var name = $('lr-name'), code = $('lr-code'), go = $('lr-go'), err = $('lr-err');
    try {
      var c = JSON.parse(localStorage.getItem('lnmusic_custom_room') || 'null') || JSON.parse(localStorage.getItem('lnmusic_last_room') || 'null');
      if (c && c.name) name.value = c.name;
    } catch (e) {}

    function say(msg) { err.textContent = msg; err.hidden = !msg; }
    function nm() { var v = name.value.trim(); if (v.length < 2) { say('Isi namamu dulu, minimal 2 huruf'); name.focus(); return null; } say(''); return v; }
    function relay(id) { var e = $(id); if (e && !e.classList.contains('hidden') && e.textContent) say(e.textContent); }
    function create() {
      var v = nm(); if (!v) return;
      $('croom-host-name').value = v; if ($('croom-title')) $('croom-title').value = '';
      doCreateCustomRoom(); relay('croom-create-error');
    }
    function join() {
      var c = code.value;
      if (c.length < 4) { say('Kode room minimal 4 karakter'); code.focus(); return; }
      var v = nm(); if (!v) return;
      $('jroom-guest-name').value = v; $('jroom-code').value = 'LN-' + c;
      doJoinCustomRoom(); relay('croom-join-error');
    }
    function clean() { code.value = code.value.toUpperCase().replace(/^LN-?/, '').replace(/[^A-Z0-9]/g, ''); go.disabled = code.value.length < 4; say(''); }
    code.addEventListener('input', clean);
    code.addEventListener('paste', function () { setTimeout(clean, 0); });
    code.addEventListener('keydown', function (e) { if (e.key === 'Enter') join(); });
    name.addEventListener('keydown', function (e) { if (e.key === 'Enter') { if (code.value.length >= 4) join(); else create(); } });
    name.addEventListener('input', function () { say(''); });
    $('lr-create').onclick = create; go.onclick = join;
    $('lr-info').onclick = function () { var n = $('lr-note'); n.hidden = !n.hidden; this.setAttribute('aria-expanded', String(!n.hidden)); };

    // Link undangan (?room=...) mengisi kode otomatis
    function sync() {
      var jc = $('jroom-code');
      if (jc && jc.value && !code.value) { code.value = jc.value; clean(); if (!name.value) name.focus(); }
    }
    sync(); setTimeout(sync, 600);
  }


  // ---------- Tampilan dalam room ----------
  function roomView() {
    var area = $('room-active-area');
    if (!area || area.dataset.lr) return;
    area.dataset.lr = '1';
    area.classList.add('lr-room', 'lr-pane-chat');

    // Header: Undang tetap terlihat, aksi lain masuk menu "..."
    var head = area.firstElementChild, acts = head && head.lastElementChild;
    if (acts && acts.children.length > 1) {
      acts.classList.add('lr-actions');
      var wrap = document.createElement('div'); wrap.className = 'lr-more-wrap';
      var more = document.createElement('button'); more.type = 'button'; more.id = 'lr-more'; more.setAttribute('aria-label', 'Menu room'); more.setAttribute('aria-expanded', 'false');
      more.innerHTML = '<svg class="lr-ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>';
      var menu = document.createElement('div'); menu.className = 'lr-menu'; menu.hidden = true;
      Array.prototype.slice.call(acts.children, 1).forEach(function (b) { menu.appendChild(b); });
      wrap.appendChild(more); wrap.appendChild(menu); acts.appendChild(wrap);
      function placeMenu() {
        // Menu dibuka ke arah yang cukup ruang: tombol "..." bisa ada di kiri layar (baris kedua), jadi jangan selalu right:0
        menu.style.left = 'auto'; menu.style.right = '0';
        var vw = document.documentElement.clientWidth, w = menu.offsetWidth || 200, r = more.getBoundingClientRect();
        if (r.right - w < 8) { menu.style.right = 'auto'; menu.style.left = '0'; if (r.left + w > vw - 8) menu.style.left = Math.max(-(r.left - 8), vw - 8 - r.left - w) + 'px'; }
      }
      more.onclick = function (e) { e.stopPropagation(); menu.hidden = !menu.hidden; if (!menu.hidden) placeMenu(); more.setAttribute('aria-expanded', String(!menu.hidden)); };
      document.addEventListener('click', function (e) { if (!menu.hidden && !wrap.contains(e.target) || (e.target.closest && e.target.closest('.lr-menu button'))) { menu.hidden = true; more.setAttribute('aria-expanded', 'false'); } });
    }

    // Tab Chat / Semua game. "Lagu & Antrean" kini ada di bawah chat (satu halaman, tinggal gulir)
    var voice = $('tg-voice');
    if (voice) {
      var tabs = document.createElement('div'); tabs.id = 'lr-tabs'; tabs.setAttribute('role', 'tablist');
      tabs.innerHTML = '<button type="button" role="tab" data-p="chat" aria-selected="true">Chat</button>' +
        '<button type="button" role="tab" data-p="game" aria-selected="false">Semua game<em id="lr-gn" hidden></em><i class="lr-dot" hidden></i></button>';
      tabs.addEventListener('click', function (e) {
        var b = e.target.closest('button[data-p]'); if (!b) return;
        area.classList.toggle('lr-pane-chat', b.dataset.p === 'chat'); area.classList.toggle('lr-pane-game', b.dataset.p === 'game');
        tabs.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-selected', String(x === b)); });
      });
      voice.parentNode.insertBefore(tabs, voice);

      // Bagian Lagu & Antrean: cari lagu, antrean, putar lewat link (id elemen lama tetap sama)
      var oldT = area.querySelector('.tg-section-title'), srch = $('room-search-main'), lnk = area.querySelector('.tg-link');
      if (srch && lnk) {
        var sec = document.createElement('section'); sec.id = 'lr-songs';
        sec.innerHTML = '<div class="lr-sh"><span class="lr-sh-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V6l11-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/></svg></span>' +
          '<div><b>Lagu &amp; Antrean</b><small>Cari lagu, tambah ke antrean, atau putar lewat link</small></div></div>';
        voice.insertAdjacentElement('afterend', sec); sec.appendChild(srch); sec.appendChild(lnk);
        if (oldT) oldT.style.display = 'none';
      }
    }

    // Latar blur dari cover lagu + avatar berdenyut saat lagu diputar
    var th = $('player-thumb');
    function cover() {
      var s = th && th.getAttribute('src');
      if (s && !/^data:/.test(s)) area.style.setProperty('--lr-cover', 'url("' + s.replace(/"/g, '%22') + '")'); else area.style.removeProperty('--lr-cover');
      area.classList.toggle('lr-has-cover', !!(s && !/^data:/.test(s)));
    }
    if (th) { new MutationObserver(cover).observe(th, { attributes: true, attributeFilter: ['src'] }); cover(); }
    setInterval(function () { var p = false; try { p = !!isPlaying; } catch (e) {} area.classList.toggle('lr-playing', p); }, 500);
  }

  function mark() {
    var c = cur();
    document.querySelectorAll('.lr-sb[data-t],.lr-pill[data-t]').forEach(function (b) {
      var on = b.dataset.t === c;
      b.classList.toggle('on', on);
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
  }

  // Saat mengetik di tab Bareng: sembunyikan bar bawah (class lr-typing) & gulir kolom ke tengah layar
  function typingGuard() {
    if (window.__lrTyping) return; window.__lrTyping = true;
    var root = document.documentElement, t;
    var isText = function (el) {
      return !!(el && el.matches && el.matches('input:not([type=range]):not([type=checkbox]):not([type=radio]):not([type=file]):not([type=button]):not([type=submit]):not([type=hidden]),textarea') && el.closest('#tab-together'));
    };
    document.addEventListener('focusin', function (e) {
      var el = e.target; if (!isText(el)) return;
      clearTimeout(t); root.classList.add('lr-typing');
      setTimeout(function () { try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (x) {} }, 320);
    });
    document.addEventListener('focusout', function () {
      clearTimeout(t);
      t = setTimeout(function () { if (!isText(document.activeElement)) root.classList.remove('lr-typing'); }, 200);
    });
  }

  // Respons cepat: siapkan server TURN lebih awal (supaya masuk room tidak menunggu) + umpan balik saat tombol ditekan
  function snappy() {
    if (window.__lrSnappy) return; window.__lrSnappy = true;
    setTimeout(function () { try { if (typeof getIceServers === 'function') getIceServers(); } catch (e) {} }, 800);
    function busy(btn, txt) {
      if (!btn || btn.dataset.lrBusy) return;
      var old = btn.innerHTML; btn.dataset.lrBusy = '1'; btn.disabled = true; btn.textContent = txt;
      setTimeout(function () { btn.disabled = false; btn.innerHTML = old; delete btn.dataset.lrBusy; }, 3500);
    }
    document.addEventListener('submit', function (e) {
      var f = e.target; if (!f || !f.closest || !f.closest('#lr-kita-card')) return;
      busy(f.querySelector('button[type=submit]'), 'Memproses...');
    }, true);
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('#lr-create, #lr-go');
      if (!b || b.disabled) return;
      if (b.id === 'lr-create') { var n = $('lr-name'); if (!n || n.value.trim().length < 2) return; }
      b.classList.add('lr-press');
      setTimeout(function () { b.classList.remove('lr-press'); }, 600);
    }, true);
  }

  // ---------- Chat: LN Chat (chat.html) tampil di tab Chat; lencana belum dibaca + menu bawah disembunyikan saat percakapan terbuka ----------
  var chatUnread = 0, chatConv = false, baseTitle = null;
  function chatBadge() {
    if (baseTitle === null) baseTitle = document.title.replace(/^\(\d+\+?\) /, '');
    document.title = (chatUnread ? '(' + (chatUnread > 99 ? '99+' : chatUnread) + ') ' : '') + baseTitle;
    try { if (navigator.setAppBadge) { if (chatUnread) navigator.setAppBadge(chatUnread); else navigator.clearAppBadge(); } } catch (x) {}
    document.querySelectorAll('#mob-nav-chat, #nav-chat, .lr-sb[data-t="chat"]').forEach(function (b) {
      var i = b.querySelector('.ln-cb');
      if (!chatUnread) { if (i) i.remove(); return; }
      if (!i) { i = document.createElement('i'); i.className = 'ln-cb'; b.appendChild(i); }
      i.textContent = chatUnread > 99 ? '99+' : chatUnread;
    });
  }
  // Spanduk pesan masuk + notifikasi sistem
  var ctT = null;
  // Pesan ke iframe chat ditahan sampai iframe selesai dimuat (mis. app dibuka dari ketukan notifikasi saat tertutup)
  var chatQ = [], chatLoaded = false;
  function chatSend(o) {
    var fr = $('ln-chat-frame');
    if (chatLoaded && fr && fr.contentWindow) { try { fr.contentWindow.postMessage(o, location.origin); } catch (x) {} }
    else chatQ.push(o);
  }
  function chatOpenConv(cid) {
    try { switchTab('chat'); } catch (x) {}
    chatSend({ ln: 'chat-in', open: cid });
  }
  function chatOpenCall(c) {
    try { switchTab('chat'); } catch (x) {}
    chatSend({ ln: 'chat-in', call: c });
  }
  function chatToast(d) {
    var el = $('ln-ctoast');
    if (!el) {
      el = document.createElement('button'); el.type = 'button'; el.id = 'ln-ctoast';
      el.innerHTML = '<div class="a"></div><div class="t"><b></b><span></span></div>';
      el.addEventListener('click', function () { el.classList.remove('on'); chatOpenConv(el.dataset.cid); });
      document.body.appendChild(el);
    }
    el.dataset.cid = d.cid;
    var a = el.querySelector('.a'); a.textContent = '';
    if (d.av && /^https?:/i.test(d.av)) { var im = document.createElement('img'); im.alt = ''; im.src = d.av; im.onerror = function () { a.textContent = (d.name || '?').charAt(0).toUpperCase(); }; a.appendChild(im); }
    else a.textContent = (d.name || '?').charAt(0).toUpperCase();
    el.querySelector('b').textContent = d.name || 'Pesan baru';
    el.querySelector('span').textContent = d.text || '';
    requestAnimationFrame(function () { el.classList.add('on'); });
    clearTimeout(ctT); ctT = setTimeout(function () { el.classList.remove('on'); }, 5200);
  }
  function chatSys(d) {
    if (!window.Notification || Notification.permission !== 'granted') return;
    var opt = { body: d.text, tag: 'lnchat-' + d.cid, renotify: true, icon: '/icons/icon-192.png', badge: '/icons/favicon-48.png', data: { ln: 'chat', cid: d.cid } };
    var fallback = function () { try { var n = new Notification(d.name, opt); n.onclick = function () { window.focus(); chatOpenConv(d.cid); n.close(); }; } catch (x) {} };
    if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) {
      navigator.serviceWorker.getRegistration().then(function (r) { if (r && r.showNotification) r.showNotification(d.name, opt); else fallback(); }, fallback);
    } else fallback();
  }
  function chatAskPerm() {
    try { if (window.Notification && Notification.permission === 'default') Notification.requestPermission(); } catch (x) {}
  }
  // Bubble panggilan suara: mengambang di atas semua tab, bisa digeser, ketuk untuk kembali ke layar panggilan.
  // Tampil saat panggilan dikecilkan, atau saat tab Chat tidak sedang dibuka.
  var chatCall = null, cpTimer = null, cpPos = null;
  try { cpPos = JSON.parse(sessionStorage.getItem('ln-cp-pos') || 'null'); } catch (x) {}
  function cpClamp(el, x, y) {
    var m = 6, top = 8, w = el.offsetWidth || 190, h = el.offsetHeight || 40;
    return [Math.max(m, Math.min(innerWidth - w - m, x)), Math.max(top, Math.min(innerHeight - h - 8, y))];
  }
  function cpPlace(el, x, y, snap) {
    var c = cpClamp(el, x, y);
    if (snap) c[0] = (c[0] + el.offsetWidth / 2 < innerWidth / 2) ? 6 : Math.max(6, innerWidth - el.offsetWidth - 6);
    el.style.left = c[0] + 'px'; el.style.top = c[1] + 'px';
    cpPos = { x: c[0], y: c[1] };
    if (snap) { try { sessionStorage.setItem('ln-cp-pos', JSON.stringify(cpPos)); } catch (x) {} }
  }
  // Tarik pil ke bawah (HP) / ke tepi kanan (desktop) lalu lepas = akhiri panggilan & tutup pil
  var cpSuppress = false;
  function cpClose() {
    var c = chatCall; if (!c) return;
    if (c.st === 'end') { chatCall = null; callPill(); return; }
    cpSuppress = true;   // jangan munculkan lagi pil "Berakhir" setelah ditutup manual
    var fr = $('ln-chat-frame');
    try { if (fr && fr.contentWindow) fr.contentWindow.postMessage({ ln: 'chat-in', callEnd: 1 }, location.origin); } catch (x) {}
  }
  function cpDrag(el) {
    var st = null, moved = false, BC = function () { return window.lnBubbleClose; };
    function start(px, py) { var r = el.getBoundingClientRect(); st = { x: px, y: py, l: r.left, t: r.top }; moved = false; el.classList.remove('snap'); }
    function move(px, py) {
      if (!st) return false;
      var dx = px - st.x, dy = py - st.y;
      if (!moved && Math.hypot(dx, dy) < 8) return false;
      if (!moved && BC()) BC().start(el, cpClose);
      moved = true; el.classList.add('drag'); cpPlace(el, st.l + dx, st.t + dy, false);
      if (BC()) BC().move(px, py);
      return true;
    }
    function end(cancelled) {
      if (!st) return; st = null; el.classList.remove('drag');
      if (!moved) return;
      if (BC()) { if (cancelled) BC().cancel(); else if (BC().end()) return; }
      el.classList.add('snap'); cpPlace(el, cpPos ? cpPos.x : 0, cpPos ? cpPos.y : 0, true);
    }
    el.addEventListener('touchstart', function (e) { if (e.touches.length === 1) start(e.touches[0].clientX, e.touches[0].clientY); }, { passive: true });
    el.addEventListener('touchmove', function (e) { if (move(e.touches[0].clientX, e.touches[0].clientY)) e.preventDefault(); }, { passive: false });
    el.addEventListener('touchend', function () { end(false); }); el.addEventListener('touchcancel', function () { end(true); });
    el.addEventListener('mousedown', function (e) {
      if (e.button) return; start(e.clientX, e.clientY);
      var mv = function (ev) { move(ev.clientX, ev.clientY); };
      var up = function () { document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up); end(false); };
      document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up);
    });
    el.addEventListener('click', function (e) { if (moved) { moved = false; e.preventDefault(); e.stopPropagation(); return; } cpOpen(); }, true);
  }
  function cpOpen() {
    try { switchTab('chat'); } catch (x) {}
    var fr = $('ln-chat-frame'); if (fr && fr.contentWindow) fr.contentWindow.postMessage({ ln: 'chat-in', callOpen: 1 }, location.origin);
  }
  function callPill() {
    var tab = $('tab-chat'), el = $('ln-callpill'), c = chatCall;
    var pip = document.documentElement.classList.contains('ln-pip');
    var show = !!c && (c.min || c.st === 'end' || pip || !tab || tab.classList.contains('hidden'));
    document.documentElement.classList.toggle('ln-pipcall', pip && show);
    document.documentElement.classList.toggle('ln-chat-callfs', !!c && !c.min && c.st !== 'end' && !!tab && !tab.classList.contains('hidden'));
    clearInterval(cpTimer); cpTimer = null;
    if (!show) { if (el) el.hidden = true; return; }
    if (!el) {
      el = document.createElement('button'); el.type = 'button'; el.id = 'ln-callpill'; el.setAttribute('aria-label', 'Kembali ke panggilan');
      el.innerHTML = '<video class="cpv" muted autoplay playsinline></video><i></i><div class="cpa"></div><b></b><span></span>';
      document.body.appendChild(el); cpDrag(el);
      window.addEventListener('resize', function () { if (!el.hidden && cpPos) cpPlace(el, cpPos.x, cpPos.y, true); });
    }
    var paint = function () {
      var k = chatCall; if (!k) return;
      var t = k.t0 ? Math.max(0, Math.floor((Date.now() - k.t0) / 1000)) : -1;
      el.classList.toggle('end', k.st === 'end');
      // panggilan video: jendela floating menampilkan video lawan bicara (atau kamera sendiri bila lawan mematikan kamera)
      var cv = el.querySelector('.cpv'), vs = null;
      if (k.vid && k.st !== 'end') {
        try {
          var cw = $('ln-chat-frame').contentWindow, S = cw && cw.lnCallStreams && cw.lnCallStreams();
          if (S) vs = (S.r && !S.roff) ? S.r : ((S.l && !S.loff) ? S.l : null);
        } catch (x) {}
      }
      el.classList.toggle('vid', !!k.vid && k.st !== 'end');
      el.classList.toggle('novid', !vs);
      if (cv) {
        cv.muted = true; cv.style.transform = '';   // tidak mirror
        if (cv.srcObject !== vs) { cv.srcObject = vs; }
        if (vs && cv.paused) { var pl = cv.play(); if (pl && pl.catch) pl.catch(function () {}); }
      }
      el.querySelector('b').textContent = k.name || 'Panggilan';
      var pa = el.querySelector('.cpa'), key = (k.name || '') + '|' + (k.av || '');
      if (pa.dataset.k !== key) {
        pa.dataset.k = key; pa.textContent = '';
        var ini = function () { pa.textContent = ((k.name || '?').trim().charAt(0) || '?').toUpperCase(); };
        if (k.av) { var im = document.createElement('img'); im.alt = ''; im.draggable = false; im.onerror = ini; im.src = k.av; pa.appendChild(im); } else ini();
      }
      el.querySelector('span').textContent = k.st === 'end' ? (k.end || 'Berakhir') : t >= 0 ? (Math.floor(t / 60) < 10 ? '0' : '') + Math.floor(t / 60) + ':' + (t % 60 < 10 ? '0' : '') + (t % 60) : (k.st === 'ring' ? 'Memanggil…' : 'Menyambungkan…');
    };
    paint(); el.hidden = false;
    if (cpPos) cpPlace(el, cpPos.x, cpPos.y, false); else cpPlace(el, innerWidth - el.offsetWidth - 8, 120, false);
    cpTimer = setInterval(paint, 1000);
  }
  // APK: native memberi tahu saat Activity masuk/keluar Picture-in-Picture (class html.ln-pip)
  window.addEventListener('ln-pip', function () { try { callPill(); } catch (x) {} });
  function chatBridge() {
    if (window.__lrChat) return;
    var tab = $('tab-chat'), fr = $('ln-chat-frame'); if (!tab || !fr) return;
    window.__lrChat = true;
    var root = document.documentElement, timer = null;
    function load() { if (!fr.getAttribute('src')) fr.setAttribute('src', fr.dataset.src); }
    function place() {
      if (tab.classList.contains('hidden')) return;
      var min = innerHeight, top = 0;
      ['ln-mini', 'ln-mnav'].forEach(function (id) {
        var e = $(id); if (!e) return;
        var cs = getComputedStyle(e), r = e.getBoundingClientRect();
        if (cs.display !== 'none' && cs.visibility !== 'hidden' && r.height > 0 && r.top < min) min = r.top;
      });
      var t = $('ln-top');   // layar sedang: menu atas berupa bar lebar
      if (t) { var tr = t.getBoundingClientRect(); if (getComputedStyle(t).display !== 'none' && tr.width > innerWidth * .9 && tr.height < 200) top = Math.max(0, tr.bottom); }
      tab.style.bottom = Math.max(0, innerHeight - min) + 'px';
      tab.style.top = top + 'px';
    }
    function sync() {
      var on = !tab.classList.contains('hidden');
      root.classList.toggle('ln-chat-on', on);
      root.classList.toggle('ln-chat-conv', on && chatConv);
      clearInterval(timer);
      if (on) { load(); place(); timer = setInterval(place, 400); }
      post({ ln: 'chat-in', shown: on });
      callPill();
    }
    function post(o) { try { if (fr.contentWindow) fr.contentWindow.postMessage(o, location.origin); } catch (x) {} }
    fr.addEventListener('load', function () {
      chatLoaded = true;
      post({ ln: 'chat-in', shown: !tab.classList.contains('hidden') });
      var q = chatQ; chatQ = [];
      if (q.length) setTimeout(function () { q.forEach(function (o) { post(o); }); }, 2500);   // beri waktu chat masuk ke akunnya
    });
    new MutationObserver(sync).observe(tab, { attributes: true, attributeFilter: ['class'] });
    window.addEventListener('resize', place);
    window.addEventListener('message', function (e) {
      if (e.origin !== location.origin || e.source !== fr.contentWindow) return;
      var d = e.data || {}; if (d.ln !== 'chat') return;
      if ('open' in d) { chatConv = !!d.open; sync(); }
      if ('unread' in d) { chatUnread = d.unread | 0; chatBadge(); }
      if ('call' in d) {
        var nc = d.call || null;
        if (cpSuppress && nc && nc.st === 'end') nc = null;          // panggilan baru saja ditutup dari pil
        else if (!nc || nc.st !== 'end') cpSuppress = false;
        chatCall = nc; callPill();
      }
      if (d.msg) { if (document.hidden) chatSys(d.msg); else chatToast(d.msg); }
    });
    // Izin notifikasi diminta saat pertama kali menekan menu Chat (harus lewat ketukan pengguna)
    document.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('#mob-nav-chat, #nav-chat, .lr-sb[data-t="chat"]')) chatAskPerm();
    }, true);
    // Ketuk notifikasi sistem -> buka percakapan
    try { navigator.serviceWorker.addEventListener('message', function (e) { var d = e.data || {}; if (d.ln === 'chat-open') chatOpenConv(d.cid); else if (d.ln === 'chat-call' && d.call) chatOpenCall(d.call); }); } catch (x) {}
    // Dibuka dari ketukan notifikasi saat app tertutup: SW membuka /?lnc=<cid>[&lni=<id panggilan>&lnn=<nama>&lnt=<waktu>]
    try {
      var uq = new URL(location.href), qc = uq.searchParams.get('lnc');
      if (qc) {
        var qi = uq.searchParams.get('lni'), qn = uq.searchParams.get('lnn') || '', qt = +uq.searchParams.get('lnt') || Date.now();
        ['lnc', 'lni', 'lnn', 'lnt'].forEach(function (k) { uq.searchParams.delete(k); });
        history.replaceState(null, '', uq.pathname + uq.search + uq.hash);
        setTimeout(function () { if (qi) chatOpenCall({ id: qi, cid: qc, name: qn, ts: qt }); else chatOpenConv(qc); }, 800);
      }
    } catch (x) {}
    // Sudah pernah masuk? siapkan chat diam-diam supaya lencana & status online langsung aktif
    try {
      var signed = Object.keys(localStorage).some(function (k) { return /^sb-.*-auth-token$/.test(k); });
      if (signed) setTimeout(load, 3500);
    } catch (x) {}
    sync(); chatBadge();
  }

  function init() {
    chatBridge(); chatBadge();
    snappy(); typingGuard(); if (!APK) { topIcons(); sidebar(); } hero(); startBox(); roomView(); mark();
    if (!APK) window.lnWrapOnce('switchTab', 'redesign-mark', function (o) {
      return function () {
        var r = o.apply(this, arguments);
        mark(); chatBadge();
        // (posisi gulir desktop kini ditangani langsung oleh switchTab, sekali jalan, tanpa loncatan kedua)
        return r;
      };
    });
    // Tandai tab aktif di <html data-ln-tab> (dipakai CSS untuk menyembunyikan tombol tema & keluar di header pada tab tertentu)
    var tabMark = function () { try { document.documentElement.setAttribute('data-ln-tab', cur()); } catch (e) {} };
    tabMark();
    window.lnWrapOnce('switchTab', 'ln-tab-attr', function (o) {
      return function () { var r = o.apply(this, arguments); tabMark(); return r; };
    });
    try { if (window.lucide) lucide.createIcons(); } catch (e) {}
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.addEventListener('load', function () { setTimeout(init, 300); });
})();
