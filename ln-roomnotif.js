/* LNMusic — Notifikasi room yang TETAP ADA selama berada di room (khusus aplikasi Android).
   Sebelumnya notifikasi native hanya muncul saat musik diputar, jadi di room tanpa musik (chat / voice / menunggu)
   notifikasinya hilang. Sekarang ada layanan RoomService: hidup sejak masuk room sampai keluar room.
   Tombol "Keluar Room" di notifikasi memanggil logout() halaman. Di browser biasa file ini tidak melakukan apa-apa. */
(function () {
  function start() {
    var C = window.Capacitor;
    var native = !!(C && ((C.isNativePlatform && C.isNativePlatform()) || (C.getPlatform && C.getPlatform() !== 'web')));
    if (!native || window.__lnRoomNotif) return;
    window.__lnRoomNotif = 1;

    var BP = null;
    try { BP = (C.Plugins && C.Plugins.BackgroundPlay) || C.registerPlugin('BackgroundPlay'); } catch (e) {}
    if (!BP || !BP.roomStart) return;

    var svcOn = false, lastKey = '', denyUntil = 0, starting = false;

    function bg() { return window.__lnBg === true || document.hidden; }
    function inRoom() { try { return typeof session !== 'undefined' && !!session; } catch (e) { return false; } }
    function info() {
      var title = 'Room LNMusic', text = 'Kamu sedang berada di room';
      try { if (typeof currentRoomCode !== 'undefined' && currentRoomCode) title = 'Room: ' + currentRoomCode; } catch (e) {}
      var pill = document.getElementById('room-status-pill');
      var t = pill && (pill.textContent || '').replace(/\s+/g, ' ').trim();
      if (t) text = t;
      return { title: title, text: text };
    }
    function stopSvc() {
      if (!svcOn) return;
      svcOn = false; lastKey = '';
      try { BP.roomStop().catch(function () {}); } catch (e) {}
    }
    function tick() {
      try {
        if (!inRoom()) { stopSvc(); return; }
        var o = info(), key = o.title + '|' + o.text;
        if (!svcOn) {
          // layanan foreground hanya boleh DIMULAI saat app terlihat (aturan Android 12+)
          if (bg() || starting || Date.now() < denyUntil) return;
          starting = true;
          BP.roomStart(o).then(function () { svcOn = true; lastKey = key; starting = false; },
            function () { starting = false; denyUntil = Date.now() + 60000; });  // izin notifikasi ditolak: coba lagi 1 menit lagi
        } else if (key !== lastKey) {
          lastKey = key;
          BP.roomUpdate(o).catch(function () {});
        }
      } catch (e) {}
    }

    // Tombol "Keluar Room" di notifikasi
    try {
      if (BP.addListener) BP.addListener('room', function (ev) {
        if (!ev || ev.action !== 'leave') return;
        svcOn = false; lastKey = '';
        try { if (typeof logout === 'function' && inRoom()) logout(); } catch (e) {}
      });
    } catch (e) {}

    // Keluar room / keluar akun: notifikasi langsung dihapus, tanpa menunggu pemeriksa berkala
    function hookLogout() {
      if (typeof window.logout !== 'function' || window.logout.__lnRn) return;
      var orig = window.logout;
      var w = function () { var r = orig.apply(this, arguments); stopSvc(); return r; };
      w.__lnRn = true; window.logout = w;
    }
    hookLogout(); setTimeout(hookLogout, 1000); setTimeout(hookLogout, 3000);

    window.addEventListener('ln-fg', tick);
    setInterval(tick, 1500);
    tick();
  }
  var ready = window.__lnCapacitorBridgeReady;
  if (ready && typeof ready.then === 'function') ready.then(start).catch(function () {});
  else start();
})();
