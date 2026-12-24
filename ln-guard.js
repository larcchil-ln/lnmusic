/* LNMusic guard: lapor kunjungan/room ke /api/track, terapkan kunci & blokir dari admin. */
(function () {
  var vid; try { vid = localStorage.getItem('ln_vid'); if (!vid) { vid = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('ln_vid', vid); } } catch (e) { vid = 'x' + Math.random().toString(36).slice(2); }
  var adm = function () { try { return localStorage.getItem('ln_admin_tok') || ''; } catch (e) { return ''; } };
  function info() { var n = navigator, c = n.connection || {}; return { ua: n.userAgent, pf: n.platform, lang: n.language, tz: (Intl.DateTimeFormat().resolvedOptions() || {}).timeZone, scr: screen.width + 'x' + screen.height + '@' + (devicePixelRatio || 1), cpu: n.hardwareConcurrency || 0, mem: n.deviceMemory || 0, net: c.effectiveType || '', touch: n.maxTouchPoints || 0, pwa: matchMedia('(display-mode: standalone)').matches }; }
  function state() {
    var s = {};
    try { var g = window.lnGeo; if (g && g.lat != null && Date.now() - g.t < 6 * 3600e3) s.geo = { lat: g.lat, lon: g.lon, acc: g.acc, t: g.t }; } catch (e) {}
    try {
      s.session = session || ''; s.name = myDisplayName || '';
      var n = connections.filter(function (c) { return c.open; }).length + 1;
      if (session === 'custom' && customRoom) s.room = { code: customRoom.code, title: customRoom.title, role: customRoom.role, n: n };
      else if (session === 'nuki' || session === 'nana' || session === 'guest') s.room = { code: 'PRIVAT', title: ROOM_LABEL, role: session, n: n };
    } catch (e) {}
    return s;
  }
  var lastB = '', box = null;
  function pas(p){p.style.fontSize='14px';var w=p.scrollWidth,c=p.clientWidth;if(w>c)p.style.fontSize=Math.max(4,14*(c-24)/(w-24))+'px'}
  function lock(msg) {
    if (!box) {   // dibuat sekali saja, supaya video tidak mengulang dari awal tiap cek server
      box = document.createElement('div'); box.id = 'ln-lock';
      box.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#050303;color:#fafafa;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:24px 0;gap:20px;font-family:system-ui,sans-serif';
      var v = document.createElement('video');
      v.src = '/lock.mp4'; v.muted = v.autoplay = v.loop = v.playsInline = true;
      v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
      v.disablePictureInPicture = true; v.setAttribute('controlslist', 'nodownload noremoteplayback');
      box.oncontextmenu = function (e) { e.preventDefault(); };
      box.style.userSelect = box.style.webkitUserSelect = box.style.webkitTouchCallout = 'none';
      var m = 'radial-gradient(closest-side,#000 70%,transparent 100%)';
      v.style.cssText = 'pointer-events:none;width:100%;max-width:900px;max-height:75%;aspect-ratio:57/34;object-fit:cover;-webkit-mask-image:' + m + ';mask-image:' + m;
      var t = document.createElement('pre'); t.style.cssText = 'margin:0;padding:0 12px;max-width:100%;max-height:40vh;overflow:auto;box-sizing:border-box;white-space:pre;text-align:left;font:14px/1.2 monospace;color:#d4d4d8';
      var h = document.createElement('div'); h.textContent = 'Ketuk layar untuk suara'; h.style.cssText = 'font-size:11px;color:#71717a';
      box.append(v, t, h);
      box.onclick = function () { v.muted = !v.muted; h.textContent = v.muted ? 'Ketuk layar untuk suara' : 'Ketuk lagi untuk senyap'; v.play().catch(function () {}); };
      document.body.appendChild(box);
      v.play().catch(function () {});
      try { teardownPeer(); } catch (e) {} try { ytPlayer.pauseVideo(); } catch (e) {}
    }
    box.children[1].textContent = msg; pas(box.children[1]);
  }
  function unlock() { if (box) { box.remove(); box = null; location.reload(); } }
  function apply(d) {
    if (d.locked || d.banned) lock(d.banned ? 'Akses perangkatmu diblokir oleh admin.' : (d.msg || 'Website sedang dalam perbaikan. Coba lagi nanti.')); else unlock();
    try { if (window.lnBday) window.lnBday(d.bday || null); } catch (e) {}
    if (d.closeRoom) { try { logout(); } catch (e) {} try { showToast('Room ditutup oleh admin'); } catch (e) {} }
    if (d.broadcast && d.bid !== lastB) { lastB = d.bid; try { showToast('📢 ' + d.broadcast); } catch (e) {} }
  }
  async function ping() {
    try {
      var r = await fetch((function (p) { try { return typeof lnApiUrl === 'function' ? lnApiUrl(p) : p; } catch (e) { return p; } })('/api/track'), { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json', 'x-admin-token': adm() }, body: JSON.stringify(Object.assign({ vid: vid, page: location.pathname }, info(), state())) });
      if (r.ok) apply(await r.json());
    } catch (e) {}
  }
  var t; function soon(ms) { clearTimeout(t); t = setTimeout(ping, ms); }
  if (typeof window.enterRoom === 'function') { var o = window.enterRoom; window.enterRoom = function () { var x = o.apply(this, arguments); soon(2000); return x; }; }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) ping(); });
  window.addEventListener('ln:geo', function () { soon(1500); });
  setInterval(ping, 15000);
  ping();
})();
