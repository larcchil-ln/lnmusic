/* LNMusic service worker
 * - Shell aplikasi (HTML, ln-*.js, manifest, ikon) di-cache supaya UI tetap terbuka saat sinyal jelek/offline.
 * - Halaman & kode sendiri: cache-dulu + perbarui di belakang (stale-while-revalidate): buka ke-2 dst langsung tampil dari cache,
 *   versi terbaru otomatis dipakai di pembukaan berikutnya (semua file diperbarui bersamaan, jadi html & js tetap sepasang).
 * - CDN (Tailwind, Lucide, PeerJS, font): stale-while-revalidate.
 * - TIDAK menyentuh: /api/*, YouTube, signaling PeerJS, LRCLIB, atau request non-GET.
 * Naikkan VERSION setiap kali daftar SHELL berubah.
 */
const VERSION = 'v115-ascii';
const SHELL_CACHE = 'lnmusic-shell-' + VERSION;
const CDN_CACHE = 'lnmusic-cdn-' + VERSION;
const SHELL = [
  '/',
  '/index.html',
  '/ln-orient.js',
  '/ln-core.js',
  '/ln-android.css',
  '/ln-redesign.css',
  '/ln-pages.css',
  '/ln-spotnav.css',
  '/ln-bareng-app.css',
  '/ln-float.css',
  '/ln-plusnav.css',
  '/ln-theme-light.css',
  '/ln-room-ui.css',
  '/ln-theme.js',
  '/ln-plusnav.js',
  '/ln-chatpush.js',
  '/ln-wp.js',
  '/ln-guard.js',
  '/ln-bday.js',
  '/ln-extras.js',
  '/ln-nav.js',
  '/ln-paste.js',
  '/ln-rooms.js',
  '/ln-bubble-close.js',
  '/ln-live.js',
  '/ln-apk.js',
  '/ln-playlist-io.js',
  '/ln-game.js',
  '/ln-draw.js',
  '/ln-flappy.js',
  '/ln-pernah.js',
  '/ln-tod.js',
  '/ln-ular.js',
  '/ln-hockey.js',
  '/ln-blockbuster.js',
  '/ln-zfruit.js',
  '/ln-pesawat.js',
  '/ln-tebakdaerah.js',
  '/ln-juleha.js',
  '/ln-ludow.js',
  '/ln-artist.js',
  '/ln-roomtop.js',
  '/ln-media.js',
  '/ln-photobooth-fx.js',
  '/ln-photobooth-room.js',
  '/ln-photobooth.js',
  '/ln-gamegrid.js',
  '/ln-desktop.js',
  '/ln-trending.js',
  '/ln-playlist-plus.js',
  '/ln-playlist-edit.js',
  '/ln-tracksheet.js',
  '/ln-queuedrag.js',
  '/ln-lasttrack.js',
  '/ln-native.js',
  '/ln-roomnotif.js',
  '/ln-android.js',
  '/ln-local.js',
  '/ln-offline-ui.js',
  '/ln-offline-v2.js',
  '/ln-minilyrics.js',
  '/ln-queueplus.js',
  '/ln-miniauto.js',
  '/ln-redesign.js',
  '/ln-bareng-app.js',
  '/ln-bareng-order.js',
  '/ln-room-ui.js',
  '/ln-mixes.js',
  '/ln-lyrics-id.js',
  '/ln-offline-video.js',
  '/ln-offline-stream.js',
  '/ln-sync-video.js',
  '/ln-watch-plus.js',
  '/ln-push.js',
  '/ln-welcome.js',
  '/ln-float.js',
  '/ln-auth.js',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
  '/icons/splash-logo.png'
];
const CDN_HOSTS = [
  'cdn.tailwindcss.com',
  'unpkg.com',
  'cdn.jsdelivr.net',
  'storage.googleapis.com',
  'fonts.googleapis.com',
  'fonts.gstatic.com'
];

// Safari menolak halaman yang dijawab service worker dengan respons ber-flag "redirected"
// ("Response served by service worker has redirections"). Vercel (cleanUrls) mengalihkan /index.html -> /,
// jadi respons yang disimpan/disajikan harus dibersihkan dari flag itu dengan membuat Response baru.
function clean(res) {
  if (!res || !res.redirected) return Promise.resolve(res);
  return res.clone().blob().then(body => new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers }));
}

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then(cache =>
      // Satu file gagal (mis. belum ada di server) tidak boleh menggagalkan seluruh install.
      Promise.all(SHELL.map(url => fetch(new Request(url, { cache: 'reload' })).then(clean).then(res => { if (res && res.ok) return cache.put(url, res); }).catch(() => {})))
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys
        .filter(k => k.startsWith('lnmusic-') && k !== SHELL_CACHE && k !== CDN_CACHE)
        .map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', event => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // File APK besar: langsung ke jaringan, jangan di-cache / jangan ikut logika navigasi
  if (/\.apk$/i.test(url.pathname)) return;
  // Audio (Range request / respons 206) jangan lewat cache SW, biar bisa diputar di semua browser
  if (/\.(mp3|m4a|ogg|wav|mp4)$/i.test(url.pathname)) return;

  // Navigasi (buka halaman): tampilkan index.html dari cache SEKETIKA, lalu perbarui cache di belakang layar.
  // Belum ada cache (buka pertama) -> jaringan; jaringan mati -> cache.
  if (req.mode === 'navigate') {
    const isLogin = /^\/login/.test(url.pathname);
    // Halaman lain (Chat di dalam iframe, admin) JANGAN dijawab dengan index.html: kalau dijawab index.html,
    // iframe chat berisi aplikasi lagi (menu bawah & mini player jadi dobel) dan cache index.html tertimpa halaman chat.
    if (/^\/(chat|admin|object)(\.html)?\/?$/.test(url.pathname)) {
      event.respondWith(fetch(req).then(clean).catch(() => caches.match(req).then(r => r || Response.error())));
      return;
    }
    const refresh = () => fetch(req).then(clean).then(res => {
      if (res && res.ok && !isLogin) { const copy = res.clone(); caches.open(SHELL_CACHE).then(c => c.put('/index.html', copy)); }
      return res;
    });
    if (isLogin) { event.respondWith(refresh().catch(() => caches.match('/index.html').then(clean))); return; }
    event.respondWith(
      caches.match('/index.html').then(cached => {
        const net = refresh();   // jaringan dulu, supaya layar kunci dari server langsung tampil
        if (!cached) return net.catch(() => caches.match('/').then(clean));
        event.waitUntil(net.catch(() => {}));
        const lambat = new Promise(ok => setTimeout(() => ok(clean(cached)), 3000));
        return Promise.race([net.catch(() => clean(cached)), lambat]);
      })
    );
    return;
  }

  // File milik sendiri (ln-*.js, css, ikon, manifest): cache-dulu + perbarui di belakang.
  if (url.origin === self.location.origin) {
    if (url.pathname.startsWith('/api/')) return;
    event.respondWith(staleWhileRevalidate(req, SHELL_CACHE, event));
    return;
  }

  // CDN yang dikenal: stale-while-revalidate.
  if (CDN_HOSTS.includes(url.hostname)) {
    event.respondWith(staleWhileRevalidate(req, CDN_CACHE, event));
  }
  // Selain itu (YouTube, PeerJS, LRCLIB, dll): biarkan langsung ke jaringan.
});

function staleWhileRevalidate(req, cacheName, event) {
  return caches.open(cacheName).then(cache =>
    cache.match(req).then(cached => {
      const network = fetch(req)
        .then(clean)
        .then(res => {
          // Simpan respons normal maupun opaque (script/font lintas origin).
          if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
          return res;
        })
        .catch(() => cached);
      if (cached && event && event.waitUntil) event.waitUntil(network.catch(() => {}));
      return cached || network;
    })
  );
}

function networkFirst(req, cacheName) {
  return fetch(req)
    .then(res => {
      if (res && res.ok) { const copy = res.clone(); caches.open(cacheName).then(c => c.put(req, copy)); }
      return res;
    })
    .catch(() => caches.match(req, { ignoreSearch: true }));
}


/* ===== Web Push (FCM): pesan & panggilan LNChat saat aplikasi tertutup (iPhone: harus dipasang ke Layar Utama) =====
 * Server (api/_chatpush.js) mengirim pesan data-only: { type: sbchat | sbcall | sbcancel, name, body, cid, id, ts }.
 * iOS mewajibkan SETIAP push berujung notifikasi kalau tidak ada jendela app yang terlihat, jadi sbcancel pun menampilkan "tak terjawab".
 */
const LN_ICON = '/icons/icon-192.png', LN_BADGE = '/icons/favicon-48.png';

self.addEventListener('push', event => {
  let j = {};
  try { j = event.data ? event.data.json() : {}; } catch (e) { j = {}; }
  const d = (j && (j.data || j.notification)) || j || {};
  const type = ['sbchat', 'sbcall', 'sbcancel'].includes(d.type) ? d.type : 'sbchat';
  const cid = String(d.cid || ''), name = String(d.name || 'LNChat'), body = String(d.body || '');
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const seen = wins.some(w => w.visibilityState === 'visible');   // app sedang dibuka: realtime di dalam app yang menangani
    if (type === 'sbcancel') {
      const old = await self.registration.getNotifications({ tag: 'lncall-' + cid });
      old.forEach(n => n.close());
      if (seen) return;
      return self.registration.showNotification(name, {
        body: 'Panggilan tak terjawab', tag: 'lnmiss-' + cid, icon: LN_ICON, badge: LN_BADGE,
        data: { type: 'sbcancel', cid }
      });
    }
    if (seen) return;
    if (type === 'sbcall') {
      return self.registration.showNotification(name, {
        body: '📞 Panggilan suara masuk · ketuk untuk menjawab', tag: 'lncall-' + cid, renotify: true,
        requireInteraction: true, vibrate: [400, 200, 400, 200, 400], icon: LN_ICON, badge: LN_BADGE,
        data: { type: 'sbcall', cid, id: String(d.id || ''), name, ts: String(d.ts || '') }
      });
    }
    return self.registration.showNotification(name, {
      body: body || 'Pesan baru', tag: 'lnchat-' + cid, renotify: true, icon: LN_ICON, badge: LN_BADGE,
      data: { type: 'sbchat', cid }
    });
  })());
});

self.addEventListener('notificationclick', event => {
  const n = event.notification, d = n.data || {};
  n.close();
  if (!d.type) return;   // notifikasi lain (bukan dari push chat): perilaku bawaan
  const isCall = d.type === 'sbcall' && d.id;
  const call = isCall ? { id: d.id, cid: d.cid, name: d.name, ts: +d.ts || Date.now() } : null;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      if ('focus' in w) {
        try { w.postMessage(call ? { ln: 'chat-call', call } : { ln: 'chat-open', cid: d.cid }); } catch (e) {}
        return w.focus();
      }
    }
    let u = '/?lnc=' + encodeURIComponent(d.cid || '');
    if (call) u += '&lni=' + encodeURIComponent(call.id) + '&lnn=' + encodeURIComponent(call.name || '') + '&lnt=' + encodeURIComponent(String(call.ts));
    return self.clients.openWindow(u);
  })());
});
