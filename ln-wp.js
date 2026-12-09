/* LNMusic — jembatan notifikasi web (iPhone/PWA) untuk tab Chat.
   Chat berjalan di dalam <iframe>. iOS/Safari sering menolak permintaan izin notifikasi & pendaftaran push
   dari dalam iframe, jadi izin + token FCM diambil di jendela UTAMA lewat helper ini; chat.html (iframe) hanya
   memanggil window.parent.lnWP lalu menyimpan token ke Supabase seperti biasa. */
(function () {
  if (window.lnWP) return;
  var lib = null;
  function script(u) {
    return new Promise(function (ok, no) {
      var s = document.createElement('script'); s.src = u; s.onload = function () { ok(); };
      s.onerror = function () { no(new Error('sdk')); }; document.head.appendChild(s);
    });
  }
  function load() {
    if (window.firebase && firebase.messaging) return Promise.resolve();
    if (lib) return lib;
    var B = 'https://www.gstatic.com/firebasejs/10.14.1/';
    lib = script(B + 'firebase-app-compat.js').then(function () { return script(B + 'firebase-messaging-compat.js'); })
      .catch(function (e) { lib = null; throw e; });
    return lib;
  }
  window.lnWP = {
    // Dipanggil langsung dari ketukan tombol (harus sinkron agar dianggap gestur pengguna)
    ask: function () {
      try {
        var p = Notification.requestPermission();
        return p && p.then ? p : Promise.resolve(Notification.permission);
      } catch (e) { return Promise.resolve(Notification.permission); }
    },
    perm: function () { try { return Notification.permission; } catch (e) { return 'denied'; } },
    token: function (cfg) {
      return load().then(function () {
        if (!firebase.apps.length) firebase.initializeApp(cfg.fb);
        return navigator.serviceWorker.ready;
      }).then(function (reg) {
        return firebase.messaging().getToken({ vapidKey: cfg.vapid, serviceWorkerRegistration: reg });
      });
    }
  };
})();
