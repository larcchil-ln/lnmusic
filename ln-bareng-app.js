/* LNMusic — tab Bareng gaya aplikasi chat/kencan (HANYA APK).
   Tidak mengubah logika: memakai ulang #lr-name, #lr-create, #lr-code, #lr-go, #lr-err, #lr-last, #lr-kita-card
   dari ln-redesign.js. Hanya memindahkan / membungkus elemen dan menambah header, story, hero, dan bottom sheet. */
(function () {
  var root = document.documentElement;
  if (!root.classList.contains('ln-android')) return;
  var $ = function (id) { return document.getElementById(id); };
  var ic = function (p) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + p + '</svg>'; };
  var I = {
    plus: ic('<path d="M12 5v14M5 12h14"/>'),
    key: ic('<circle cx="8" cy="15" r="3.6"/><path d="M10.6 12.4 19 4m-3 3 2.5 2.5M13.5 9.5 16 12"/>'),
    heart: ic('<path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z"/>'),
    help: ic('<circle cx="12" cy="12" r="9"/><path d="M9.6 9.5a2.5 2.5 0 1 1 3.5 2.3c-.8.4-1.1.9-1.1 1.7M12 17h.01"/>'),
    user: ic('<circle cx="12" cy="8.5" r="3.6"/><path d="M5 20c.7-3.7 3.4-5.6 7-5.6s6.3 1.9 7 5.6"/>'),
    chev: ic('<path d="M9 6l6 6-6 6"/>'),
    note: '<svg viewBox="0 0 24 24" aria-hidden="true" style="width:13px;height:13px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round"><path d="M9 18V6l11-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/></svg>',
    face: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="4"/><path d="M4.5 21c.8-4.4 3.9-6.6 7.5-6.6s6.7 2.2 7.5 6.6z"/></svg>'
  };

  var mode = 'create', box, sheet, hi, name, code;

  function setMode(m, focus) {
    mode = m;
    box.classList.toggle('lb-m-create', m === 'create');
    box.classList.toggle('lb-m-join', m === 'join');
    if (m === 'create' && code && code.value) { code.value = ''; code.dispatchEvent(new Event('input', { bubbles: true })); }
    if (focus) setTimeout(function () {
      try { (m === 'join' && name.value.trim().length >= 2 ? code : name).focus(); } catch (e) {}
    }, 120);
  }

  function greet() {
    if (!hi) return;
    var v = name && name.value.trim();
    hi.textContent = v && v.length >= 2 ? 'Hai, ' + v + '! Siapa yang diajak hari ini?' : 'Putar musik & film bareng, real-time';
  }

  function openSheet() { sheet.classList.add('lb-open'); root.classList.add('lb-sheet-open'); }
  function closeSheet() { sheet.classList.remove('lb-open'); root.classList.remove('lb-sheet-open'); try { document.activeElement.blur(); } catch (e) {} }

  function story(cls, icon, label, act) {
    return '<button type="button" class="lb-st ' + cls + '" data-lb="' + act + '"><span class="lb-ring"><span class="lb-av">' + icon + '</span></span><b>' + label + '</b></button>';
  }

  function build() {
    box = $('lr-start');
    if (!box || box.dataset.lb) return !!(box && box.dataset.lb);
    name = $('lr-name'); code = $('lr-code');
    var create = $('lr-create'), join = box.querySelector('.lr-join'), err = $('lr-err');
    if (!name || !code || !create || !join || !err) return false;
    box.dataset.lb = '1';
    box.classList.add('lb', 'lb-m-create');

    // 1) Header + story + hero
    var top = document.createElement('header');
    top.className = 'lb-top';
    top.innerHTML = '<div><h1>Bareng</h1><p id="lb-hi"></p></div><span class="lb-live"><i></i>Realtime</span>';
    var stories = document.createElement('nav');
    stories.className = 'lb-stories no-scrollbar';
    stories.setAttribute('aria-label', 'Pintasan');
    stories.innerHTML = story('is-add', I.plus, 'Buat room', 'create') + story('', I.key, 'Gabung kode', 'join') +
      story('', I.heart, 'Room Kita', 'kita') + story('is-ghost', I.help, 'Bantuan', 'help');
    var hero = document.createElement('section');
    hero.className = 'lb-hero';
    hero.innerHTML = '<span class="lb-pill">' + I.note + 'Sinkron real-time</span>' +
      '<h2>Nada kalian, satu ruangan.</h2><p>Lagu, film, chat, dan video call, barengan.</p>' +
      '<div class="lb-art" aria-hidden="true"><div class="lb-bub a">Putar lagu tadi dong 🎶</div><div class="lb-bub b">Siap! Udah masuk antrean ✅</div>' +
      '<div class="lb-eq"><i></i><i></i><i></i><i></i><i></i></div>' +
      '<div class="lb-faces"><span>' + I.face + '</span><span>' + I.face + '</span><span>+</span></div></div>';
    box.insertBefore(hero, box.firstChild);
    box.insertBefore(stories, box.firstChild);
    box.insertBefore(top, box.firstChild);
    hi = $('lb-hi');

    // 2) Kartu aksi: pindahkan elemen lama (listener ikut karena elemennya sama)
    var card = document.createElement('div');
    card.className = 'lb-card';
    var seg = document.createElement('div');
    seg.className = 'lb-seg'; seg.setAttribute('role', 'tablist');
    seg.innerHTML = '<span class="lb-thumb"></span><button type="button" role="tab" data-m="create">Buat Room</button><button type="button" role="tab" data-m="join">Gabung Kode</button>';
    var field = document.createElement('div');
    field.className = 'lb-field';
    field.innerHTML = I.user;
    field.appendChild(name);
    [seg, field, create, join, err].forEach(function (el) { card.appendChild(el); });
    box.insertBefore(card, $('lr-last') ? $('lr-last').nextSibling : box.firstChild);
    seg.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-m]'); if (b) setMode(b.dataset.m, true);
    });

    // 3) Tile Room Kita + bottom sheet
    var tile = document.createElement('button');
    tile.type = 'button'; tile.className = 'lb-tile'; tile.dataset.lb = 'kita';
    tile.innerHTML = '<span class="lb-tav">' + I.heart + '</span><span><b>Room Kita</b><small>Masuk dengan akun pribadi atau jadi tamu</small></span><span class="lb-chev">' + I.chev + '</span>';
    box.insertBefore(tile, box.querySelector('.lr-foot'));

    sheet = document.createElement('div');
    sheet.className = 'lb-sheet';
    sheet.innerHTML = '<div class="lb-scrim"></div><div class="lb-panel"><div class="lb-sh-head"><span class="lb-grab"></span><h3>Room Kita</h3><p>Masuk dengan akunmu atau gabung sebagai tamu</p></div></div>';
    var kita = $('lr-kita-card');
    if (kita) sheet.querySelector('.lb-panel').appendChild(kita);
    document.body.appendChild(sheet);
    sheet.querySelector('.lb-scrim').addEventListener('click', closeSheet);

    // geser ke bawah untuk menutup
    var panel = sheet.querySelector('.lb-panel'), head = sheet.querySelector('.lb-sh-head'), y0 = null, dy = 0;
    head.addEventListener('touchstart', function (e) { y0 = e.touches[0].clientY; dy = 0; panel.style.transition = 'none'; }, { passive: true });
    head.addEventListener('touchmove', function (e) { if (y0 == null) return; dy = Math.max(0, e.touches[0].clientY - y0); panel.style.transform = 'translateY(' + dy + 'px)'; }, { passive: true });
    head.addEventListener('touchend', function () {
      if (y0 == null) return; y0 = null; panel.style.transition = ''; panel.style.transform = '';
      if (dy > 90) closeSheet();
    });

    // Tombol Back Android: tutup bottom sheet dulu sebelum aturan bawaan (ln-nav.js)
    var prevBack = window.lnBackPress;
    window.lnBackPress = function () {
      if (sheet && sheet.classList.contains('lb-open')) { closeSheet(); return 'ok'; }
      var vw = $('vw-sheet'); if (vw && vw.classList.contains('on') && window.closeWaitMenu) { window.closeWaitMenu(); return 'ok'; }
      return prevBack ? prevBack.apply(this, arguments) : 'x';
    };

    // 4) Aksi story + tile
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-lb]'); if (!b) return;
      var a = b.dataset.lb;
      if (a === 'create') { setMode('create', true); card.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
      else if (a === 'join') { setMode('join', true); card.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
      else if (a === 'kita') openSheet();
      else if (a === 'help') { var inf = $('lr-info'); if (inf) inf.click(); var n = $('lr-note'); if (n && !n.hidden) n.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    });

    // 5) Sinkron: sapaan, link undangan mengisi kode, tutup sheet saat layar awal hilang
    name.addEventListener('input', greet);
    greet();
    setInterval(function () { if (code.value && mode === 'create') setMode('join'); }, 800);
    var area = $('room-setup-area');
    if (area) new MutationObserver(function () { if (area.classList.contains('hidden')) closeSheet(); }).observe(area, { attributes: true, attributeFilter: ['class'] });
    var tab = $('tab-together');
    if (tab) new MutationObserver(function () { if (tab.classList.contains('hidden')) closeSheet(); }).observe(tab, { attributes: true, attributeFilter: ['class'] });
    return true;
  }

  // ln-redesign.js membuat #lr-start; coba beberapa kali sampai siap
  var tries = 0;
  (function wait() {
    if (build() || ++tries > 40) return;
    setTimeout(wait, 150);
  })();
})();
