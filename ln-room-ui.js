/* LNMusic — Room v3 (pasangan ln-room-ui.css).
   Hanya MEMINDAH / membungkus elemen yang sudah ada (id & handler tetap), lalu menambah: bar ringkas, tab Peserta,
   popup hasil pencarian (Enter) + popup Game (tanpa gulir), dan kartu Antrean.
   Tidak mengubah logika room / PeerJS / kursi. Semua pekerjaan berat dihindari: pembaruan dibatch lewat requestAnimationFrame. */
(function () {
  'use strict';
  if (window.__lnRoomUI) return; window.__lnRoomUI = 1;
  var $ = function (id) { return document.getElementById(id); };
  var LS = function (k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {} return null; };
  var area, tabs, seats, people, peopleDirty = true, raf = 0;


  var ARROW_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  var X_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  var ID_PREFIX = /^\s*(kode|id)(\s*room)?\s*[:\uFF1A]\s*/i;
  var SEARCH_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
  var SLIDERS_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg>';
  var modeBtn, modePop, mainInp, goBtn, sheetOpen = '', added = {}, bd, ssheet, gsheet, sInp;

  function safe(fn, d) { try { return fn(); } catch (e) { return d; } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  function build() {
    area = $('room-active-area'); tabs = $('lr-tabs');
    var voice = $('tg-voice'); seats = $('voice-seats-main');
    if (!area || !tabs || !voice || !seats || !$('lr-songs')) return false;
    if (area.classList.contains('rm2')) return true;

    // 1) Bar atas: ikon EQ + jumlah peserta ke dalam bar
    var bar = area.firstElementChild;
    if (bar) {
      bar.classList.add('rm-bar');
      var eq = document.createElement('span'); eq.className = 'rm-eq'; eq.setAttribute('aria-hidden', 'true'); eq.innerHTML = '<i></i><i></i><i></i>';
      bar.insertBefore(eq, bar.firstChild);
      var acts = bar.lastElementChild, cnt = $('voice-count');
      if (cnt && acts && acts !== bar.firstElementChild) bar.insertBefore(cnt, acts);   // di luar .lr-actions agar tombol Undang tetap :first-child
      var idb = $('active-room-id-badge');
      if (idb) idb.addEventListener('click', function () {
        var t = (idb.textContent || '').replace(ID_PREFIX, '').trim();
        try { navigator.clipboard.writeText(t); if (typeof showToast === 'function') showToast('ID room disalin'); } catch (e) {}
      });
      var inv = bar.querySelector('.lr-actions > button, button[onclick*="copyInviteLink"]');
      if (inv) inv.setAttribute('aria-label', 'Undang teman');
      // Tombol kembali (pojok kiri atas): minimize room -> kembali ke halaman Bareng, room tetap jalan di bubble
      var back = document.createElement('button');
      back.type = 'button'; back.className = 'rm-back'; back.id = 'rm-back';
      back.setAttribute('aria-label', 'Kembali ke halaman Bareng'); back.title = 'Kembali ke halaman Bareng (room tetap jalan)';
      back.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
      back.addEventListener('click', function () {
        var m = area.querySelector('[aria-label="Minimize room"]');
        if (m) m.click();
      });
      bar.insertBefore(back, bar.firstChild);
      // Tombol keluar: dipindah dari menu titik tiga ke barisan tombol (sebelah ikon mata), tampil sebagai ikon merah
      var lv = $('btn-leave-room'), lacts = bar.querySelector('.lr-actions'), lmore = bar.querySelector('.lr-more-wrap');
      if (lv && lacts && lmore && lv.parentNode !== lacts) {
        lv.classList.add('rm-leave');
        var lt = function () { var t = (lv.textContent || '').trim() || 'Keluar'; lv.title = t; lv.setAttribute('aria-label', t); };
        lt(); new MutationObserver(lt).observe(lv, { childList: true, characterData: true, subtree: true });
        lacts.insertBefore(lv, lmore);
      }
      tagActions(); fixId();
      if (idb) new MutationObserver(fixId).observe(idb, { childList: true, characterData: true, subtree: true });
      buildSearch(bar);
      var acts0 = bar.querySelector('.lr-actions');
      if (acts0) new MutationObserver(function () { schedule(); }).observe(acts0, { childList: true });
    }

    // 2) Chat keluar dari kartu voice supaya berada di bawah tab
    var chat = voice.querySelector('.tg-chat');
    if (chat) tabs.insertAdjacentElement('afterend', chat);

    // 3) Tab: Chat | Peserta | Game
    var cb = tabs.querySelector('button[data-p="chat"]'), gb = tabs.querySelector('button[data-p="game"]');
    if (gb && gb.firstChild && gb.firstChild.nodeType === 3) gb.firstChild.nodeValue = 'Game';
    var pb = document.createElement('button');
    pb.type = 'button'; pb.setAttribute('role', 'tab'); pb.dataset.p = 'people'; pb.setAttribute('aria-selected', 'false');
    pb.innerHTML = 'Peserta<em id="rm-pn" hidden></em>';
    tabs.insertBefore(pb, gb || null);
    people = document.createElement('div'); people.id = 'rm-people'; people.setAttribute('role', 'tabpanel');
    (chat || tabs).insertAdjacentElement('afterend', people);
    tabs.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('button[data-p]'); if (!b) return;
      var on = b.dataset.p === 'people';
      area.classList.toggle('rm-people', on);
      if (on) { area.classList.remove('lr-pane-chat', 'lr-pane-game'); renderPeople(true); }
    });
    // Tab "Game" tidak lagi pindah halaman: langsung muncul popup berisi semua game (tanpa gulir ke bawah)
    if (gb) { gb.setAttribute('aria-haspopup', 'dialog'); gb.setAttribute('aria-selected', 'false'); }
    tabs.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('button[data-p="game"]'); if (!b) return;
      e.stopPropagation(); e.preventDefault(); openSheet('game');
    }, true);
    people.addEventListener('click', function (e) {
      var up = e.target.closest && e.target.closest('[data-up]');
      if (up) { e.stopPropagation(); safe(function () { adminDo('seatup', up.getAttribute('data-up')); }); return; }
      var r = e.target.closest && e.target.closest('.rp'); if (!r) return;
      var id = r.dataset.id; if (id) safe(function () { openProfile(id); });
    });

    // 4) Kartu Antrean: hanya menampilkan antrean (hasil pencarian tampil di popup). Bisa dilipat.
    var songs = $('lr-songs'), sh = songs.querySelector('.lr-sh');
    if (sh) {
      var ic = sh.querySelector('.lr-sh-ic'); sh.innerHTML = '';
      if (ic) sh.appendChild(ic);
      sh.insertAdjacentHTML('beforeend', '<div><b>Antrean</b><small id="rm-qsub">Belum ada lagu</small></div><em id="rm-qn" hidden></em>');
      if (LS('lnmusic_rm_q') !== '0') songs.classList.add('rm-open');
      sh.setAttribute('role', 'button'); sh.tabIndex = 0;
      var tog = function () { var o = songs.classList.toggle('rm-open'); LS('lnmusic_rm_q', o ? '1' : '0'); };
      sh.addEventListener('click', tog);
      sh.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tog(); } });
    }
    buildSheets(); wrapRender();

    area.classList.add('rm2');
    new MutationObserver(function () { schedule(); }).observe(seats, { childList: true });
    schedule();
    return true;
  }

  // Hapus awalan "Kode:" dari badge ID supaya hanya tampil "ID: xxxx"
  function fixId() {
    var b = $('active-room-id-badge'); if (!b) return;
    var t = b.textContent || '', c = t.replace(ID_PREFIX, '').trim();
    if (c !== t) b.textContent = c;
  }

  // Beri tanda tiap tombol di bar: inv = undang, more = menu, x = tombol tambahan (pindah ke baris kedua, tidak menumpuk)
  function tagActions() {
    var bar = area && area.querySelector('.rm-bar'), acts = bar && bar.querySelector('.lr-actions'); if (!acts) return;
    var kids = acts.children, hasX = false;
    for (var i = 0; i < kids.length; i++) {
      var k = kids[i], kind = i === 0 ? 'inv' : ((k.id === 'lr-more' || k.querySelector('#lr-more')) ? 'more' : 'x');
      if (k.getAttribute('data-rm') !== kind) k.setAttribute('data-rm', kind);
      if (kind === 'x' && getComputedStyle(k).display !== 'none') hasX = true;
    }
    bar.classList.toggle('rm-hasx', hasX);
  }

  // Kolom cari lagu / video. Ketik lalu Enter (atau tombol panah): kolom dikosongkan, keyboard tertutup,
  // dan hasilnya langsung muncul di popup. Tombol filter di kanan memilih mode Musik / Video.
  function buildSearch(bar) {
    if ($('rm-search')) return;
    var box = document.createElement('form'); box.className = 'rm-search'; box.id = 'rm-search'; box.setAttribute('role', 'search'); box.action = 'javascript:void(0)';
    box.innerHTML = SEARCH_SVG + '<input type="text" class="rm-input" id="rm-search-input" placeholder="Cari lagu atau video…" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search" inputmode="search" aria-label="Cari lagu atau video" />' +
      '<button type="submit" class="rm-go" id="rm-go" aria-label="Cari" hidden>' + ARROW_SVG + '</button>' +
      '<button type="button" class="rm-mode" id="rm-mode" aria-haspopup="menu" aria-expanded="false">' + SLIDERS_SVG + '<i></i></button>' +
      '<div class="rm-pop" id="rm-pop" role="menu" hidden>' +
        '<button type="button" role="menuitemradio" data-m="music"><span class="rm-pi">🎵</span><span><b>Musik</b><small>Lagu &amp; audio</small></span><s></s></button>' +
        '<button type="button" role="menuitemradio" data-m="video"><span class="rm-pi">🎬</span><span><b>Video</b><small>Klip &amp; YouTube</small></span><s></s></button>' +
      '</div>';
    bar.insertAdjacentElement('afterend', box);
    mainInp = box.querySelector('input'); modeBtn = box.querySelector('.rm-mode'); goBtn = $('rm-go'); modePop = $('rm-pop');
    mainInp.addEventListener('input', function () { goBtn.hidden = !mainInp.value.trim(); });
    box.addEventListener('submit', function (e) {
      e.preventDefault();
      var q = mainInp.value.trim(); if (!q) return;
      mainInp.value = ''; goBtn.hidden = true; mainInp.blur();
      runSearch(q);
    });
    modeBtn.addEventListener('click', function (e) { e.stopPropagation(); popMode(modePop.hidden); });
    modePop.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('button[data-m]'); if (!b) return;
      setMode(b.dataset.m); popMode(false);
    });
    document.addEventListener('click', function (e) { if (!modePop.hidden && !box.contains(e.target)) popMode(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { if (!modePop.hidden) popMode(false); else if (sheetOpen) closeSheet(); } });
    syncMode();
  }

  function popMode(on) { if (!modePop) return; modePop.hidden = !on; modeBtn.setAttribute('aria-expanded', String(!!on)); }

  // Ganti mode tanpa memicu pencarian baru kalau popup hasil sedang tertutup
  function setMode(m) {
    if (sheetOpen === 'search' && safe(function () { return rsQuery; }, '')) safe(function () { setRsMode(m); });
    else safe(function () { rsMode = m; renderRoomSearch(); });
    syncMode();
  }

  function syncMode() {
    var m = safe(function () { return rsMode; }, 'music');
    if (modeBtn) {
      var i = modeBtn.querySelector('i');
      if (i) i.textContent = m === 'video' ? '🎬' : '🎵';
      var label = 'Filter pencarian — mode ' + (m === 'video' ? 'Video' : 'Musik');
      modeBtn.title = label; modeBtn.setAttribute('aria-label', label);
      modeBtn.classList.toggle('vid', m === 'video');
    }
    if (modePop) Array.prototype.forEach.call(modePop.querySelectorAll('button[data-m]'), function (b) { b.setAttribute('aria-checked', String(b.dataset.m === m)); });
    if (ssheet) Array.prototype.forEach.call(ssheet.querySelectorAll('.rm-seg button'), function (b) { b.setAttribute('aria-selected', String(b.dataset.m === m)); });
  }

  // ---------- Popup (bottom sheet): hasil pencarian & daftar game ----------
  function buildSheets() {
    if (bd) return;
    bd = document.createElement('div'); bd.className = 'rm-bd'; bd.hidden = true; bd.addEventListener('click', closeSheet);
    ssheet = document.createElement('section'); ssheet.id = 'rm-ssheet'; ssheet.className = 'rm-sheet'; ssheet.hidden = true;
    ssheet.setAttribute('role', 'dialog'); ssheet.setAttribute('aria-modal', 'true'); ssheet.setAttribute('aria-label', 'Hasil pencarian');
    ssheet.innerHTML = '<i class="rm-grab"></i>' +
      '<header class="rm-sh-h"><div><b>Hasil pencarian</b><small id="rm-s-sub"></small></div><button type="button" class="rm-x" aria-label="Tutup">' + X_SVG + '</button></header>' +
      '<form class="rm-sq">' + SEARCH_SVG + '<input type="text" id="rm-sq-in" placeholder="Cari lagu atau video lain…" autocomplete="off" spellcheck="false" enterkeyhint="search" aria-label="Cari lagi" /><button type="submit">Cari</button></form>' +
      '<div class="rm-seg" role="tablist"><button type="button" role="tab" data-m="music">🎵 Musik</button><button type="button" role="tab" data-m="video">🎬 Video</button></div>' +
      '<div class="rm-sh-b" id="rm-s-body"></div>';
    gsheet = document.createElement('section'); gsheet.id = 'rm-gsheet'; gsheet.className = 'rm-sheet rm-tall'; gsheet.hidden = true;
    gsheet.setAttribute('role', 'dialog'); gsheet.setAttribute('aria-modal', 'true'); gsheet.setAttribute('aria-label', 'Semua game');
    gsheet.innerHTML = '<i class="rm-grab"></i>' +
      '<header class="rm-sh-h"><div><b>Semua game</b><small id="rm-g-sub">Pilih game lalu ajak teman main bareng</small></div><button type="button" class="rm-x" aria-label="Tutup">' + X_SVG + '</button></header>' +
      '<div class="rm-sh-b" id="rm-gsheet-body"></div>';
    document.body.appendChild(bd); document.body.appendChild(ssheet); document.body.appendChild(gsheet);
    sInp = $('rm-sq-in');
    [ssheet, gsheet].forEach(function (sh) { sh.querySelector('.rm-x').addEventListener('click', closeSheet); });
    ssheet.querySelector('.rm-sq').addEventListener('submit', function (e) {
      e.preventDefault(); var q = sInp.value.trim(); if (!q) return; sInp.blur(); runSearch(q);
    });
    ssheet.querySelector('.rm-seg').addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('button[data-m]'); if (b) setMode(b.dataset.m);
    });
    $('rm-s-body').addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('button[data-a]'); if (!b) return;
      var it = b.closest('.rm-it'), i = it ? +it.dataset.i : -1; if (i < 0) return;
      if (b.dataset.a === 'play') { safe(function () { rsPlay(i); }); closeSheet(); }
      else if (b.dataset.a === 'add') { added[key(i)] = 1; safe(function () { rsAdd(i); }); b.classList.add('ok'); b.lastChild.nodeValue = ' Masuk'; b.disabled = true; }
      else if (b.dataset.a === 'more') {   // menu titik 3, isinya sama dengan hasil cari di Beranda
        var list = safe(function () { return rsResults; }, []), t = list[i]; if (!t || typeof window.lnTrackSheet !== 'function') return;
        window.lnTrackSheet(t, list, i, {
          play: function () { safe(function () { rsPlay(i); }); closeSheet(); },
          onAction: function (a) {
            if (a === 'next' || a === 'qadd') added[key(i)] = 1;
            if (a === 'pl' || a === 'queue' || a === 'artist') closeSheet();   // tutup popup room supaya layar tujuan terlihat
          }
        });
      }
      else if (b.dataset.a === 'retry') runSearch(safe(function () { return rsQuery; }, ''));
    });
    // memilih game -> popup menutup supaya game yang dibuka terlihat
    $('rm-gsheet-body').addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('button, .gg-cover')) setTimeout(closeSheet, 60);
    });
    // geser ke bawah pada pegangan untuk menutup
    [ssheet, gsheet].forEach(function (sh) {
      var y0 = null, dy = 0, g = sh.querySelector('.rm-grab'), h = sh.querySelector('.rm-sh-h');
      function down(e) { y0 = e.touches[0].clientY; dy = 0; sh.style.transition = 'none'; }
      function move(e) { if (y0 === null) return; dy = Math.max(0, e.touches[0].clientY - y0); sh.style.transform = 'translateY(' + dy + 'px)'; }
      function up() { if (y0 === null) return; y0 = null; sh.style.transition = ''; sh.style.transform = ''; if (dy > 90) closeSheet(); }
      [g, h].forEach(function (el) { el.addEventListener('touchstart', down, { passive: true }); el.addEventListener('touchmove', move, { passive: true }); el.addEventListener('touchend', up); el.addEventListener('touchcancel', up); });
    });
    // keluar room -> popup ikut tutup
    new MutationObserver(function () { if (area && area.classList.contains('hidden')) closeSheet(); }).observe(area, { attributes: true, attributeFilter: ['class'] });
  }

  function openSheet(which) {
    buildSheets();
    popMode(false);
    var sh = which === 'game' ? gsheet : ssheet, other = which === 'game' ? ssheet : gsheet;
    other.hidden = true; other.classList.remove('on');
    if (which === 'game') {
      var gg = $('lnGG'), host = $('rm-gsheet-body');
      if (gg && host && gg.parentNode !== host) host.appendChild(gg);
      var n = $('lr-gn'), sub = $('rm-g-sub');
      if (sub) sub.textContent = (n && n.textContent && !n.hidden ? n.textContent + ' game · ' : '') + 'Pilih game lalu ajak teman main bareng';
    }
    sheetOpen = which === 'game' ? 'game' : 'search';
    bd.hidden = false; sh.hidden = false;
    document.documentElement.classList.add('rm-lock');
    requestAnimationFrame(function () { requestAnimationFrame(function () { bd.classList.add('on'); sh.classList.add('on'); }); });
    syncMode();
  }

  function closeSheet() {
    if (!sheetOpen) return;
    var sh = sheetOpen === 'game' ? gsheet : ssheet; sheetOpen = '';
    bd.classList.remove('on'); sh.classList.remove('on');
    document.documentElement.classList.remove('rm-lock');
    setTimeout(function () { if (!sheetOpen) { bd.hidden = true; sh.hidden = true; } }, 260);
  }

  function runSearch(q) {
    added = {};
    sInp.value = q;
    openSheet('search');
    safe(function () { roomSearchInput(q); });
    renderSheet();
  }

  var key = function (i) { var t = safe(function () { return rsResults[i]; }, null) || {}; return String(t.id || t.title || i); };
  var PLAY_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.8v14.4a1 1 0 0 0 1.5.9l12-7.2a1 1 0 0 0 0-1.8l-12-7.2A1 1 0 0 0 7 4.8z"/></svg>';
  var PLUS_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';

  function renderSheet() {
    if (sheetOpen !== 'search') return;
    var body = $('rm-s-body'), sub = $('rm-s-sub'); if (!body) return;
    var res = safe(function () { return rsResults; }, []) || [], st = safe(function () { return rsStatus; }, ''), q = safe(function () { return rsQuery; }, '');
    var loading = st === 'Mencari...';
    if (sub) sub.innerHTML = q ? '“' + esc(q) + '”' + (!loading && res.length ? ' · ' + res.length + ' hasil' : '') : '';
    if (sInp && document.activeElement !== sInp && sInp.value !== q) sInp.value = q;
    if (loading && !res.length) {
      body.innerHTML = '<div class="rm-sk"></div><div class="rm-sk"></div><div class="rm-sk"></div><div class="rm-sk"></div><div class="rm-sk"></div>';
    } else if (!res.length) {
      body.innerHTML = '<div class="rm-empty"><i>🔍</i><b>' + (q ? 'Tidak ada hasil' : 'Mulai mencari') + '</b><p>' + esc(q ? (st || 'Coba kata kunci lain atau tempel link YouTube.') : 'Ketik judul lagu, nama artis, atau tempel link YouTube.') + '</p>' + (q ? '<button type="button" data-a="retry">Coba lagi</button>' : '') + '</div>';
    } else {
      body.innerHTML = res.map(function (t, i) {
        var vid = !!(t.isVideo || safe(function () { return rsMode; }, '') === 'video');
        var done = added[key(i)];
        var by = safe(function () { return lnArH(t); }, esc(t.artist || ''));
        return '<article class="rm-it" data-i="' + i + '"><div class="rm-th' + (vid ? ' v' : '') + '"><img src="' + esc(t.thumb || '') + '" alt="" loading="lazy" decoding="async" onerror="this.style.visibility=\'hidden\'">' + (vid ? '<span>VIDEO</span>' : '') + '</div>' +
          '<div class="rm-in"><b>' + esc(t.title) + '</b><small>' + by + '</small><div class="rm-ac"><button type="button" class="rm-play" data-a="play">' + PLAY_SVG + ' Putar</button>' +
          '</div></div><button type="button" class="rm-more" data-a="more" title="Opsi lainnya" aria-label="Opsi lainnya"><svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg></button></article>';
      }).join('');
    }
  }

  // Dipasang di atas renderRoomSearch() bawaan: setiap hasil/antrean berubah, popup & hitungan antrean ikut diperbarui
  function wrapRender() {
    var orig = window.renderRoomSearch;
    if (typeof orig !== 'function' || orig.__rm) return;
    var w = function () { var r = orig.apply(this, arguments); safe(function () { renderSheet(); updateQueue(); syncMode(); }); return r; };
    w.__rm = 1; window.renderRoomSearch = w;
    updateQueue();
  }

  function updateQueue() {
    var n = safe(function () { return roomQueue.length; }, 0), c = $('rm-qn'), sub = $('rm-qsub');
    if (c) { c.hidden = !n; c.textContent = n; }
    if (sub) sub.textContent = n ? (n === 1 ? '1 lagu menunggu giliran' : n + ' lagu menunggu giliran') : 'Belum ada lagu — cari lalu tekan Antre';
  }

  function schedule() { if (raf) return; raf = requestAnimationFrame(function () { raf = 0; refresh(); }); }

  function refresh() {
    peopleDirty = true;
    tagActions(); fixId(); syncMode(); relabelSeats();
    var list = membersList(), n = $('rm-pn');
    if (n) { n.hidden = !list.length; n.textContent = list.length; }
    if (area.classList.contains('rm-people')) renderPeople(true);
  }

  // Label peran di bawah nama kursi: "pemilik room" -> "Host", "admin" -> "Admin" (hanya teks, logika tidak disentuh)
  function relabelSeats() {
    if (!seats) return;
    var els = seats.querySelectorAll('.seat .seat-row > div');
    for (var i = 0; i < els.length; i++) {
      var el = els[i], t = el.textContent || '', n = t.replace(/^pemilik room/, 'Host').replace(/^admin/, 'Admin').replace(/^tamu( \u2022 )?/, '');
      if (n !== t) el.textContent = n;
      el.classList.toggle('rm-host', /^Host/.test(n));
      el.classList.toggle('rm-guest', !n);
    }
    // Lencana mic di cincin: hanya dipakai kursi orang lain yang ter-mute (kursi sendiri punya tombol mic di bawah)
    var rings = seats.querySelectorAll('.seat .ring');
    for (var k = 0; k < rings.length; k++) {
      var rg = rings[k], sp = rg.lastElementChild, own = !!rg.parentNode.querySelector('.seat-mic');
      rg.classList.toggle('rm-muted', !own && !!sp && /\uD83D\uDD07|\uD83D\uDD12/.test(sp.textContent || ''));
    }
  }

  // Daftar peserta diambil dari variabel `members` milik room (hanya dibaca)
  function membersList() {
    var m = safe(function () { return members; }, null) || {}, out = [];
    Object.keys(m).forEach(function (id) { out.push(Object.assign({ id: id }, m[id])); });
    out.sort(function (a, b) {
      var sa = a.seat >= 0 ? a.seat : 99, sb = b.seat >= 0 ? b.seat : 99; return sa - sb;
    });
    return out;
  }

  function canUp(id) { return safe(function () { return canActOn(id); }, false); }

  function renderPeople(force) {
    if (!people || (!force && !peopleDirty)) return;
    peopleDirty = false;
    var list = membersList(), me = safe(function () { return peer && peer.id; }, null);
    if (!list.length) { people.innerHTML = '<div class="rp-e">Belum ada peserta.</div>'; return; }
    people.innerHTML = list.map(function (m) {
      var seated = m.seat >= 0, host = m.owner || m.seat === 0;
      var av = safe(function () { return avatarInner(m.id, m.name); }, esc((m.name || '?').charAt(0).toUpperCase()));
      var role = host ? 'Host' : (m.role === 'admin' ? 'Admin' : '');
      var mic = !seated ? '' : (m.locked ? '🔒' : (m.mic === 'on' ? '🎙️' : '🔇'));
      return '<button type="button" class="rp" data-id="' + esc(m.id) + '"><span class="rp-a">' + av + '</span>' +
        '<span class="rp-n">' + esc(m.name || 'Tamu') + (m.id === me ? ' (kamu)' : '') + '<small>' + (seated ? 'Kursi ' + (m.seat + 1) : 'Belum di kursi') + '</small></span>' +
        (!seated && canUp(m.id) ? '<span class="rp-up" data-up="' + esc(m.id) + '" role="button" aria-label="Naikkan ke kursi" title="Naikkan ke kursi"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20V8M6.5 12.5 12 7l5.5 5.5"/><path d="M5 3h14"/></svg></span>' : '') +
        (role ? '<span class="rp-b ' + (role === 'Host' ? 'host' : 'adm') + '">' + role + '</span>' : '') + '<span class="rp-m">' + mic + '</span></button>';
    }).join('');
  }

  // roomView() di ln-redesign.js menyiapkan tab & kartu lagu; tunggu sampai siap
  var tries = 0;
  (function wait() { if (build() || ++tries > 80) return; setTimeout(wait, 150); })();
})();
