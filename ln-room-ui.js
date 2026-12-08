/* LNMusic — Room v3 (pasangan ln-room-ui.css).
   Hanya MEMINDAH / membungkus elemen yang sudah ada (id & handler tetap), lalu menambah: bar ringkas, tab Peserta, kartu Tips.
   Tidak mengubah logika room / PeerJS / kursi. Semua pekerjaan berat dihindari: pembaruan dibatch lewat requestAnimationFrame. */
(function () {
  'use strict';
  if (window.__lnRoomUI) return; window.__lnRoomUI = 1;
  var $ = function (id) { return document.getElementById(id); };
  var LS = function (k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {} return null; };
  var area, tabs, seats, people, tip, peopleDirty = true, raf = 0;

  var BULB = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/></svg>';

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
        var t = (idb.textContent || '').trim();
        try { navigator.clipboard.writeText(t); if (typeof showToast === 'function') showToast('ID room disalin'); } catch (e) {}
      });
      var inv = bar.querySelector('.lr-actions > button, button[onclick*="copyInviteLink"]');
      if (inv) inv.setAttribute('aria-label', 'Undang teman');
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
    people.addEventListener('click', function (e) {
      var r = e.target.closest && e.target.closest('.rp'); if (!r) return;
      var id = r.dataset.id; if (id) safe(function () { openProfile(id); });
    });

    // 4) Pencarian Musik: bar lipat (tutup di HP, buka di desktop)
    var songs = $('lr-songs'), sh = songs.querySelector('.lr-sh');
    if (sh) {
      var b = sh.querySelector('b'), s = sh.querySelector('small');
      if (b) b.textContent = 'Pencarian Musik'; if (s) s.textContent = 'Cari lagu favoritmu di sini…';
      var saved = LS('lnmusic_rm_songs');
      if (saved === '1' || (saved === null && window.innerWidth >= 1024)) songs.classList.add('rm-open');
      sh.setAttribute('role', 'button'); sh.tabIndex = 0;
      var tog = function () { var o = songs.classList.toggle('rm-open'); LS('lnmusic_rm_songs', o ? '1' : '0'); };
      sh.addEventListener('click', tog);
      sh.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tog(); } });
    }

    // 5) Kartu Tips Party (muncul selama masih ada kursi kosong, bisa ditutup)
    if (LS('lnmusic_rm_tip') !== '1') {
      tip = document.createElement('div'); tip.className = 'rm-tip'; tip.id = 'rm-tip'; tip.hidden = true;
      tip.innerHTML = BULB + '<div><b>Tips Party</b>Tekan tombol Join untuk bergabung ke dalam room. Nikmati musik bersama teman-teman! 🎧</div><button type="button" aria-label="Tutup tips">×</button>';
      tip.querySelector('button').onclick = function () { tip.remove(); tip = null; LS('lnmusic_rm_tip', '1'); };
      voice.insertAdjacentElement('afterend', tip);
    }

    area.classList.add('rm2');
    new MutationObserver(function () { schedule(); }).observe(seats, { childList: true });
    schedule();
    return true;
  }

  function schedule() { if (raf) return; raf = requestAnimationFrame(function () { raf = 0; refresh(); }); }

  function refresh() {
    if (tip) tip.hidden = !seats.querySelector(':scope > button') || area.classList.contains('lr-pane-game');
    peopleDirty = true;
    var list = membersList(), n = $('rm-pn');
    if (n) { n.hidden = !list.length; n.textContent = list.length; }
    if (area.classList.contains('rm-people')) renderPeople(true);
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
        '<span class="rp-n">' + esc(m.name || 'Tamu') + (m.id === me ? ' (kamu)' : '') + '<small>' + (seated ? 'Kursi ' + (m.seat + 1) : 'Daftar tunggu') + '</small></span>' +
        (role ? '<span class="rp-b">' + role + '</span>' : '') + '<span class="rp-m">' + mic + '</span></button>';
    }).join('');
  }

  // roomView() di ln-redesign.js menyiapkan tab & kartu lagu; tunggu sampai siap
  var tries = 0;
  (function wait() { if (build() || ++tries > 80) return; setTimeout(wait, 150); })();
})();
