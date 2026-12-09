/* LNMusic: panggilan & notifikasi chat Nuki <-> Nana lewat push (FCM).
   - Tombol "Panggil" muncul di room Nuki & Nana (web maupun APK). Menerima notif hanya di APK Android.
   - Di APK: daftarkan token FCM ke server setelah login, tampilkan layar panggilan masuk di dalam app. */
(function () {
  var NAMES = { nuki: 'Nuki', nana: 'Nana' }, PARTNER = { nuki: 'nana', nana: 'nuki' };

  function me() {
    try { if ((session === 'nuki' || session === 'nana') && DBX && DBX.tok) return session; } catch (e) {}
    return '';
  }
  function apiUrl(p) { try { return typeof lnApiUrl === 'function' ? lnApiUrl(p) : p; } catch (e) { return p; } }
  function toast(m) { try { if (typeof showToast === 'function') showToast(m); } catch (e) {} }
  function post(body) {
    return fetch(apiUrl('/api/push'), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.assign({ token: DBX.tok }, body))
    }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j.status = r.status; return j; }); });
  }
  window.lnPushApi = post;

  /* ===== Tombol "Panggil" ===== */
  var calling = false, callTimer = 0, btn = null;
  var ICON_CALL = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/></svg>';
  var ICON_END = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.7 13.3a16 16 0 0 0 3.6 2.6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2v3a2 2 0 0 1-2.2 2A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9"/><path d="M22 2 2 22"/></svg>';
  function label() {
    var u = me(); if (!btn || !u) return;
    btn.innerHTML = calling ? ICON_END : ICON_CALL;
    var nm = NAMES[PARTNER[u]];
    btn.setAttribute('aria-label', calling ? 'Batalkan panggilan' : 'Panggil ' + nm);
    btn.title = calling ? 'Batalkan panggilan' : 'Panggil ' + nm;
    btn.style.color = calling ? '#a1a1aa' : '#4ade80';
    btn.style.background = calling ? 'rgba(113,113,122,.25)' : 'rgba(34,211,106,.14)';
    btn.style.borderColor = calling ? 'rgba(161,161,170,.4)' : 'rgba(74,222,128,.45)';
  }
  function endCalling() { calling = false; clearTimeout(callTimer); label(); }
  function onCallClick() {
    var u = me(); if (!u) return;
    if (calling) {
      post({ action: 'cancel' }).catch(function () {});
      endCalling(); toast('Panggilan dibatalkan');
      return;
    }
    btn.disabled = true;
    post({ action: 'call' }).then(function (j) {
      btn.disabled = false;
      if (j.status === 501) return toast('Server push belum diatur (FIREBASE_SERVICE_ACCOUNT)');
      if (j.status === 429) return toast(j.error || 'Terlalu sering memanggil');
      if (!j.ok) return toast(j.error || 'Gagal memanggil');
      if (!j.devices) return toast(NAMES[PARTNER[u]] + ' belum mengaktifkan notifikasi di aplikasi Android-nya');
      if (!j.sent) return toast('Panggilan gagal terkirim, coba lagi');
      calling = true; label(); toast('Memanggil ' + NAMES[PARTNER[u]] + '…');
      callTimer = setTimeout(endCalling, 45000);
    }).catch(function () { btn.disabled = false; toast('Tidak bisa menghubungi server'); });
  }
  function place() {
    var u = me();
    if (!u) { if (btn && btn.isConnected) btn.remove(); btn = null; calling = false; return; }
    if (btn && btn.isConnected) { label(); return; }
    var ref = document.querySelector('#room-active-area button[onclick^="copyInviteLink"]');
    var host = ref && ref.parentNode;
    if (!host) host = document.querySelector('#room-active-area > div:first-child');   // cadangan kalau tata letak header berubah
    if (!host) return;
    btn = document.createElement('button');
    btn.type = 'button'; btn.id = 'ln-call-btn';
    btn.style.cssText = 'width:44px;height:44px;flex:none;padding:0;border-radius:50%;border:1px solid rgba(74,222,128,.45);display:inline-grid;place-items:center;cursor:pointer;';
    btn.onclick = onCallClick;
    if (ref) host.insertBefore(btn, ref.nextSibling); else host.appendChild(btn);   // tepat di sebelah "Undang Teman"
    label();
  }

  /* ===== Notifikasi chat: bungkus sendRoomChat ===== */
  function hookChat() {
    if (typeof window.sendRoomChat !== 'function' || window.sendRoomChat.__lnPush) return;
    var orig = window.sendRoomChat;
    var w = function (e, p) {
      var inp = document.getElementById((p || '') + 'room-chat-input');
      var txt = inp ? String(inp.value || '').trim() : '';
      var r = orig.apply(this, arguments);
      try { if (txt && inp && !inp.value && me()) post({ action: 'chat', text: txt }).catch(function () {}); } catch (x) {}
      return r;
    };
    w.__lnPush = true;
    window.sendRoomChat = w;
  }

  function init() {
    hookChat(); setTimeout(hookChat, 1500); setTimeout(hookChat, 4000);
    if (window.lnPoll) window.lnPoll(place, 2000); else setInterval(place, 2000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();

  /* ===== Khusus APK: daftar token + layar panggilan masuk ===== */
  function startNative() {
    var C = window.Capacitor;
    var native = !!(C && ((C.isNativePlatform && C.isNativePlatform()) || (C.getPlatform && C.getPlatform() !== 'web')));
    if (!native) return;
    var LP = null, BP = null;
    try { LP = (C.Plugins && C.Plugins.LnPush) || C.registerPlugin('LnPush'); } catch (e) {}
    try { BP = (C.Plugins && C.Plugins.BackgroundPlay) || C.registerPlugin('BackgroundPlay'); } catch (e) {}
    if (!LP) return;

    var registered = '', asked = false, busy = false;
    function register() {
      var u = me(); if (!u || busy) return;
      busy = true;
      var perm = (!asked && BP && BP.requestPerm) ? BP.requestPerm().catch(function () {}) : Promise.resolve();
      asked = true;
      perm.then(function () { return LP.getToken(); }).then(function (r) {
        if (!r || !r.token) return;
        var k = u + '|' + r.token;
        if (k === registered) return;
        return post({ action: 'register', fcm: r.token }).then(function (j) { if (j && j.ok) registered = k; });
      }).catch(function () {}).then(function () { busy = false; });
    }
    function askFullScreen() {
      try {
        if (localStorage.getItem('ln_fs_asked')) return;
        LP.fullScreenOk().then(function (r) {
          if (r && r.ok) return;
          localStorage.setItem('ln_fs_asked', '1');
          if (window.confirm('Agar panggilan muncul di layar kunci, aktifkan izin "Notifikasi layar penuh" untuk LNMusic. Buka pengaturannya sekarang?')) LP.fullScreenSettings().catch(function () {});
        }).catch(function () {});
      } catch (e) {}
    }
    try { LP.addListener('token', function () { registered = ''; register(); }); } catch (e) {}
    if (window.lnPoll) window.lnPoll(function () { register(); }, 15000); else setInterval(register, 15000);
    setTimeout(function () { if (me()) askFullScreen(); }, 8000);

    // Layar panggilan masuk di dalam app (nada dering tetap dari notifikasi sistem)
    var ui = null, uiTimer = 0;
    function hideUI() { clearTimeout(uiTimer); if (ui) { ui.remove(); ui = null; } }
    function showUI(name) {
      hideUI();
      ui = document.createElement('div'); ui.id = 'ln-call-ui';
      ui.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:linear-gradient(160deg,#0b1f14,#000);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;color:#fff;font-family:system-ui,sans-serif;text-align:center;padding:24px';
      var a = document.createElement('div'); a.style.cssText = 'width:96px;height:96px;border-radius:50%;background:#16a34a;display:flex;align-items:center;justify-content:center;font-size:44px;margin-bottom:8px';
      a.textContent = '📞';
      var t = document.createElement('div'); t.style.cssText = 'font-size:26px;font-weight:800'; t.textContent = name || 'Pasanganmu';
      var s = document.createElement('div'); s.style.cssText = 'font-size:14px;color:#a1a1aa;margin-bottom:36px'; s.textContent = 'Panggilan masuk di LNMusic';
      var row = document.createElement('div'); row.style.cssText = 'display:flex;gap:44px';
      function mk(bg, txt, cap) {
        var w = document.createElement('div'); w.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:8px;font-size:12px;color:#d4d4d8';
        var b = document.createElement('button'); b.type = 'button';
        b.style.cssText = 'width:72px;height:72px;border-radius:50%;border:0;color:#fff;font-size:30px;cursor:pointer;background:' + bg;
        b.textContent = txt; w.appendChild(b); w.appendChild(document.createTextNode(cap)); row.appendChild(w); return b;
      }
      mk('#dc2626', '✖', 'Tolak').onclick = function () { LP.stopRing().catch(function () {}); hideUI(); };
      mk('#16a34a', '✔', 'Jawab').onclick = function () { LP.stopRing().catch(function () {}); hideUI(); toast('Tersambung. Ayo ngobrol di room 💚'); };
      [a, t, s, row].forEach(function (x) { ui.appendChild(x); });
      document.body.appendChild(ui);
      uiTimer = setTimeout(hideUI, 45000);
    }
    try { LP.addListener('call', function (e) { showUI(e && e.name); }); } catch (e) {}
    try { LP.addListener('callEnded', hideUI); } catch (e) {}
    function pending() { LP.getPending().then(function (r) { if (r && r.active) showUI(r.name); }).catch(function () {}); }
    window.addEventListener('ln-fg', pending);
    setTimeout(pending, 1200);
  }
  var ready = window.__lnCapacitorBridgeReady;
  if (ready && typeof ready.then === 'function') ready.then(startNative).catch(function () {});
  else startNative();
})();
