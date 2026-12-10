/* LNMusic: zona "tutup" untuk bubble melayang (bubble room & pil panggilan).
   - HP (layar < 768px): tarik bubble ke BAWAH sampai lingkaran X -> lepas = tutup.
   - Desktop / tablet lebar: tarik bubble ke tepi KANAN layar -> lepas = tutup.
   Zona baru "aktif" setelah bubble ditarik menjauh dulu dari zona itu, jadi bubble yang memang
   diparkir di pinggir kanan / dekat bawah tidak tertutup tanpa sengaja hanya karena digeser sedikit.
   API: lnBubbleClose.start(el, onClose) -> .move(x, y) -> .end() (true bila dilepas di zona) / .cancel() */
(function () {
  'use strict';
  if (window.lnBubbleClose) return;
  var D = document, zone = null, st = null;

  var X_SVG = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  var CSS = [
    '#ln-bc{position:fixed;z-index:9999;pointer-events:none;opacity:0;visibility:hidden;transition:opacity .18s,visibility 0s .18s;font:700 12px system-ui,sans-serif;color:#fff}',
    '#ln-bc.on{opacity:1;visibility:visible;transition:opacity .18s}',
    '#ln-bc .c{position:absolute;width:62px;height:62px;border-radius:50%;display:grid;place-items:center;background:rgba(20,20,24,.82);border:1.5px solid rgba(255,255,255,.3);box-shadow:0 8px 24px rgba(0,0,0,.55);transition:transform .16s,background .16s,border-color .16s}',
    '#ln-bc.hit .c{background:#ef4444;border-color:#fecaca;transform:scale(1.18)}',
    '#ln-bc small{position:absolute;font-size:11px;font-weight:700;letter-spacing:.02em;opacity:.9;white-space:nowrap}',
    /* HP: pendar merah di dasar layar + lingkaran X di tengah bawah */
    '#ln-bc.m{left:0;right:0;bottom:0;height:170px;background:linear-gradient(0deg,rgba(239,68,68,.34),rgba(239,68,68,0))}',
    '#ln-bc.m.hit{background:linear-gradient(0deg,rgba(239,68,68,.55),rgba(239,68,68,0))}',
    '#ln-bc.m .c{left:50%;bottom:28px;margin-left:-31px}',
    '#ln-bc.m small{left:50%;bottom:8px;transform:translateX(-50%)}',
    /* desktop: pendar merah di tepi kanan + lingkaran X di tengah tinggi layar */
    '#ln-bc.d{top:0;bottom:0;right:0;width:130px;background:linear-gradient(270deg,rgba(239,68,68,.34),rgba(239,68,68,0))}',
    '#ln-bc.d.hit{background:linear-gradient(270deg,rgba(239,68,68,.55),rgba(239,68,68,0))}',
    '#ln-bc.d .c{right:22px;top:50%;margin-top:-31px}',
    '#ln-bc.d small{right:14px;top:calc(50% + 40px)}',
    '@media (prefers-reduced-motion:reduce){#ln-bc,#ln-bc .c{transition:none}}'
  ].join('\n');

  function build() {
    if (!D.getElementById('ln-bc-css')) {
      var s = D.createElement('style'); s.id = 'ln-bc-css'; s.textContent = CSS; D.head.appendChild(s);
    }
    if (zone && zone.parentNode) return zone;
    zone = D.createElement('div'); zone.id = 'ln-bc'; zone.setAttribute('aria-hidden', 'true');
    zone.innerHTML = '<div class="c">' + X_SVG + '</div><small>Lepas untuk menutup</small>';
    D.body.appendChild(zone);
    return zone;
  }

  function inZone(x, y) {
    if (st.mobile) { var dx = x - innerWidth / 2, dy = y - (innerHeight - 59); return Math.hypot(dx, dy) < 140; }
    return x > innerWidth - 90;
  }
  function farEnough(x, y) { return st.mobile ? y < innerHeight - 270 : x < innerWidth - 230; }

  function restore() {
    if (!st) return;
    var e = st.el;
    e.style.zIndex = st.z; e.style.transform = ''; e.style.transition = st.tr; e.style.opacity = st.op;
    st = null;
  }
  function hide() { if (zone) { zone.classList.remove('on'); zone.classList.remove('hit'); } }

  window.lnBubbleClose = {
    start: function (el, onClose) {
      if (st) restore();
      st = { el: el, cb: onClose, mobile: innerWidth < 768, armed: false, on: false, z: el.style.zIndex, tr: el.style.transition, op: el.style.opacity };
      el.style.zIndex = '10000';
      el.style.transition = 'transform .12s';
      var z = build(); z.className = st.mobile ? 'm' : 'd';
      void z.offsetWidth; z.classList.add('on');
    },
    move: function (x, y) {
      if (!st) return;
      if (!st.armed && farEnough(x, y)) st.armed = true;
      var on = st.armed && inZone(x, y);
      if (on === st.on) return;
      st.on = on;
      if (zone) zone.classList.toggle('hit', on);
      st.el.style.transform = on ? 'scale(.8)' : '';
      if (on) { try { navigator.vibrate && navigator.vibrate(12); } catch (e) {} }
    },
    end: function () {
      if (!st) return false;
      var hit = st.on, cb = st.cb, e = st.el;
      hide();
      if (!hit) { restore(); return false; }
      e.style.transition = 'transform .15s, opacity .15s';
      e.style.transform = 'scale(.2)'; e.style.opacity = '0';
      setTimeout(function () {
        try { cb && cb(); } catch (x) {}
        setTimeout(restore, 80);
      }, 150);
      return true;
    },
    cancel: function () { hide(); restore(); }
  };
})();
