/* LNMusic: terjemahan lirik otomatis ke Bahasa Indonesia (web + APK)
   - Muncul di dua tempat: lirik layar penuh (lagu YouTube) dan layar "Sedang diputar" tab Offline.
   - Terjemahan tampil di bawah tiap baris lirik, ikut menyala saat baris itu dinyanyikan.
   - Lagu yang sudah berbahasa Indonesia tidak diterjemahkan. Hanya lirik yang sedang dibuka yang diterjemahkan.
   - Hasil disimpan di perangkat (maks 60 lagu), jadi lagu yang sama berikutnya langsung muncul tanpa internet.
   - Tombol "Terjemah" mengaktifkan / mematikan (pilihan tersimpan). Server: POST /api/translate. */
(function () {
  var KEY_ON = 'lnmusic_lyr_tr', KEY_C = 'lnmusic_lyr_tr_c', CHUNK = 45, MAXLINES = 240;
  var enabled = true, status = '';
  try { enabled = localStorage.getItem(KEY_ON) !== '0'; } catch (e) {}
  var busy = {}, failedAt = {}, timers = {};

  function api(p) { try { return typeof lnApiUrl === 'function' ? lnApiUrl(p) : p; } catch (e) { return p; } }
  function norm(s) { return String(s == null ? '' : s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); }
  function hasLetter(s) { return /\p{L}/u.test(s); }
  function hash(s) { var h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36) + ':' + s.length; }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  // ---------- cache di perangkat ----------
  function cacheAll() { try { return JSON.parse(localStorage.getItem(KEY_C) || '{}') || {}; } catch (e) { return {}; } }
  function cacheGet(k) { var c = cacheAll(); return Object.prototype.hasOwnProperty.call(c, k) ? c[k] : undefined; }   // 0 = sudah B. Indonesia
  function cacheSet(k, v) {
    try {
      var c = cacheAll(); delete c[k]; c[k] = v;
      var ks = Object.keys(c); if (ks.length > 60) ks.slice(0, ks.length - 60).forEach(function (x) { delete c[x]; });
      localStorage.setItem(KEY_C, JSON.stringify(c));
    } catch (e) {}
  }

  // ---------- gaya ----------
  var css =
    '.lyr-tr{display:block;margin-top:.2em;font-size:.72em;font-weight:500;line-height:1.35;font-style:normal;color:rgba(134,239,172,.55)}' +
    '.lyr p.lyr-near .lyr-tr{color:rgba(134,239,172,.8)}.lyr p.lyr-on .lyr-tr{color:#bbf7d0}' +
    '.lyr pre div .lyr-tr{font-size:.88em;margin-top:.1em;color:rgba(134,239,172,.8)}.lyr pre div{margin-bottom:.35em}' +
    '.np-lyr p .lyr-tr{font-size:.66em;font-weight:600;margin-top:.25em;color:rgba(134,239,172,.55)}.np-lyr p.on .lyr-tr{color:#86efac}' +
    '.np-lyr p.pl .lyr-tr{font-size:.9em}' +
    '#lyr-tr-btn.on{background:rgba(34,211,106,.22);color:#86efac}' +
    '#np-tr.on{color:var(--acc,#4ade80)}';
  var st = document.createElement('style'); st.id = 'ln-lyrics-id-css'; st.textContent = css; document.head.appendChild(st);

  // ---------- baca lirik dari tampilan ----------
  function ptext(p) { var t = ''; for (var c = p.firstChild; c; c = c.nextSibling) if (c.nodeType === 3) t += c.nodeValue; return t.trim(); }
  function collect(el) {
    var ps = [].slice.call(el.querySelectorAll(':scope > p[data-i], :scope > p.pl'));
    if (ps.length) { var l1 = ps.map(ptext); return { kind: 'p', list: ps, lines: l1, key: hash(l1.join('\n')) }; }
    var pre = el.querySelector(':scope > pre');
    if (pre) { if (pre.dataset.o == null) pre.dataset.o = pre.textContent; var l2 = pre.dataset.o.split('\n').map(function (x) { return x.trim(); }); return { kind: 'pre', pre: pre, lines: l2, key: hash(l2.join('\n')) }; }
    return null;
  }

  // ---------- tampilkan / hapus terjemahan ----------
  function apply(info, tr, S) {
    var i, n = 0;
    if (info.kind === 'p') {
      for (i = 0; i < info.list.length; i++) {
        var node = info.list[i], t = tr[i];
        if (!t || norm(t) === norm(info.lines[i]) || node.querySelector(':scope > .lyr-tr')) continue;
        var sp = document.createElement('span'); sp.className = 'lyr-tr'; sp.textContent = t; node.appendChild(sp); n++;
      }
    } else {
      for (i = 0; i < tr.length; i++) if (tr[i]) n++;
      if (info.pre.dataset.trN !== String(n)) {
        var h = '';
        for (i = 0; i < info.lines.length; i++) {
          var ln = info.lines[i], t2 = tr[i];
          h += '<div>' + (ln ? esc(ln) : '&nbsp;') + (t2 && norm(t2) !== norm(ln) ? '<span class="lyr-tr">' + esc(t2) + '</span>' : '') + '</div>';
        }
        info.pre.innerHTML = h; info.pre.dataset.trN = String(n); n = 1;
      } else n = 0;
    }
    if (n) recenter(S);
  }
  function recenter(S) {
    try {
      if (S.main) { if (typeof lyricActive !== 'undefined') lyricActive = -2; return; }       // pemutar utama menengahkan ulang di putaran berikutnya
      var box = document.getElementById(S.id), on = box && box.querySelector('p.on');
      if (on) { var br = box.getBoundingClientRect(), er = on.getBoundingClientRect(); box.scrollTo({ top: Math.max(0, box.scrollTop + (er.top - br.top) - (box.clientHeight - er.height) / 2) }); }
    } catch (e) {}
  }
  function strip(S) {
    var el = document.getElementById(S.id); if (!el) return;
    [].forEach.call(el.querySelectorAll('.lyr-tr'), function (x) { if (x.parentNode && x.parentNode.tagName !== 'DIV') x.remove(); });
    var pre = el.querySelector(':scope > pre');
    if (pre && pre.dataset.o != null) { pre.textContent = pre.dataset.o; delete pre.dataset.trN; }
  }

  // ---------- minta terjemahan: lewat server dulu, kalau gagal langsung dari aplikasi ----------
  var serverBadAt = 0;
  function timed(url, opt, ms) {
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null, tm = ctrl ? setTimeout(function () { ctrl.abort(); }, ms) : 0;
    if (ctrl) opt.signal = ctrl.signal;
    return fetch(url, opt).then(function (r) { clearTimeout(tm); return r; }, function (e) { clearTimeout(tm); throw e; });
  }
  function postServer(lines, detect) {
    return timed(api('/api/translate'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lines: lines, detect: !!detect }) }, 15000)
      .then(function (r) { return r.ok ? r.json().catch(function () { return null; }) : null; })
      .then(function (j) { return j && Array.isArray(j.tr) ? j : null; }, function () { return null; });
  }
  // Cadangan: endpoint terjemahan publik Google dipanggil langsung (di APK lewat HTTP native, jadi tidak kena CORS).
  function gtDirect(text) {
    return timed('https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=id&dt=t&q=' + encodeURIComponent(text), { method: 'GET' }, 9000)
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { return j ? { text: (Array.isArray(j[0]) ? j[0] : []).map(function (x) { return (x && x[0]) || ''; }).join('').trim(), src: String(j[2] || '') } : null; }, function () { return null; });
  }
  async function postDirect(lines, detect) {
    var src = '', out = new Array(lines.length).fill('');
    if (detect) {
      var sample = lines.filter(hasLetter).slice(0, 8).join('. '), d = await gtDirect(sample);
      if (!d) return null;
      src = d.src; if (src === 'id') return { src: 'id', tr: [] };
    }
    var next = 0, ok = 0, fail = 0;
    async function worker() {
      while (next < lines.length) {
        var k = next++; if (!hasLetter(lines[k])) continue;
        var d2 = await gtDirect(lines[k]); if (d2) { out[k] = d2.text; ok++; if (!src) src = d2.src; } else fail++;
      }
    }
    await Promise.all([worker(), worker(), worker(), worker(), worker(), worker()]);
    return ok ? { src: src, tr: out, partial: fail > 0 } : null;
  }
  async function post(lines, detect) {
    if (Date.now() - serverBadAt > 5 * 60 * 1000) {
      var j = await postServer(lines, detect);
      if (j) return j;
      serverBadAt = Date.now();                    // server belum siap / error: 5 menit berikutnya langsung pakai jalur cadangan
    }
    return postDirect(lines, detect);
  }

  async function translate(info, S) {
    var key = info.key, lines = info.lines, idx = [], res = new Array(lines.length).fill(''), complete = true;
    for (var i = 0; i < lines.length && idx.length < MAXLINES; i++) if (hasLetter(lines[i])) idx.push(i);
    if (!idx.length) { busy[key] = 0; setStatus(''); return; }
    for (var c = 0; c < idx.length; c += CHUNK) {
      var part = idx.slice(c, c + CHUNK), j = await post(part.map(function (k) { return lines[k]; }), c === 0);
      if (!j) { complete = false; break; }
      if (c === 0 && j.src === 'id' && !j.tr.length) { cacheSet(key, 0); busy[key] = 0; setStatus('id'); return; }
      part.forEach(function (k, q) { res[k] = j.tr[q] || ''; });
      if (j.partial) complete = false;
      var el = document.getElementById(S.id), now = enabled && el && collect(el);
      if (now && now.key === key) apply(now, res, S);
    }
    busy[key] = 0;
    var any = res.some(Boolean);
    if (complete && any) { cacheSet(key, res); setStatus(''); }
    else { failedAt[key] = Date.now(); setStatus(any ? '' : 'err'); }
  }

  // ---------- tempat lirik ----------
  var SURFS = [
    { id: 'lyrics-body', main: true, visible: function () {
      var fs = document.getElementById('fullscreen-player'), c = document.getElementById('fs-lyrics-container');
      return !!fs && !fs.classList.contains('translate-y-full') && !!c && !c.classList.contains('hidden');
    } },
    { id: 'np-lyr', main: false, visible: function () {
      var n = document.getElementById('ln-v2-np');
      return !!n && n.classList.contains('on') && n.classList.contains('lyr');
    } }
  ];

  function run(S) {
    if (!enabled || document.hidden) return;
    var el = document.getElementById(S.id); if (!el || !S.visible()) return;
    var info = collect(el); if (!info || !info.lines.length) return;
    var cached = cacheGet(info.key);
    if (cached === 0) { setStatus('id'); return; }
    if (cached) { apply(info, cached, S); if (status === 'load' || status === 'err') setStatus(''); return; }
    if (busy[info.key]) return;
    if (failedAt[info.key] && Date.now() - failedAt[info.key] < 30000) return;
    busy[info.key] = 1; setStatus('load');
    translate(info, S).catch(function () { busy[info.key] = 0; failedAt[info.key] = Date.now(); setStatus('err'); });
  }
  function sched(S) { clearTimeout(timers[S.id]); timers[S.id] = setTimeout(function () { run(S); }, 200); }

  // ---------- tombol ----------
  var LANG_ICO = '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/></svg>';
  function label() {
    if (!enabled) return 'Terjemah: mati';
    if (status === 'load') return 'Menerjemahkan…';
    if (status === 'err') return 'Gagal, ketuk ulang';
    if (status === 'id') return 'Sudah B. Indonesia';
    return 'Terjemah: ID';
  }
  function short() { return !enabled ? 'Terjemah' : status === 'load' ? 'Memproses…' : status === 'err' ? 'Gagal' : 'Terjemah'; }
  function paintBtns() {
    var b = document.getElementById('lyr-tr-btn');
    if (b) { b.textContent = label(); b.classList.toggle('on', enabled); b.title = 'Terjemahkan lirik otomatis ke Bahasa Indonesia'; }
    var o = document.getElementById('np-tr');
    if (o) { var s = o.querySelector('span'); if (s) s.textContent = short(); o.classList.toggle('on', enabled); o.title = label(); }
  }
  function setStatus(s) { status = s; paintBtns(); }

  function toggle() {
    if (enabled && status === 'err') {            // gagal: ketuk lagi = coba ulang, bukan mematikan
      failedAt = {}; setStatus(''); SURFS.forEach(run); return;
    }
    enabled = !enabled;
    try { localStorage.setItem(KEY_ON, enabled ? '1' : '0'); } catch (e) {}
    status = '';
    if (enabled) { failedAt = {}; SURFS.forEach(run); } else SURFS.forEach(strip);
    paintBtns();
  }

  function mountBtns() {
    if (!document.getElementById('lyr-tr-btn')) {
      var a = document.getElementById('lyr-set-btn') || document.querySelector('#fs-lyrics-container [onclick="lyrSize(-1)"]');
      if (a && a.parentNode) {
        var b = document.createElement('button'); b.type = 'button'; b.id = 'lyr-tr-btn'; b.className = 'lyr-btn';
        b.addEventListener('click', toggle); a.parentNode.insertBefore(b, a);
        a.parentNode.style.flexWrap = 'wrap';
      }
    }
    if (!document.getElementById('np-tr')) {
      var bot = document.querySelector('#ln-v2-np .np-bot');
      if (bot) {
        var o = document.createElement('button'); o.type = 'button'; o.id = 'np-tr';
        o.innerHTML = LANG_ICO + '<span></span>'; o.addEventListener('click', toggle); bot.appendChild(o);
      }
    }
    paintBtns();
  }

  function ensure() {
    mountBtns();
    SURFS.forEach(function (S) {
      var el = document.getElementById(S.id);
      if (el && !el.__lntr) { el.__lntr = 1; try { new MutationObserver(function () { sched(S); }).observe(el, { childList: true }); } catch (e) {} }
      run(S);
    });
  }

  setInterval(ensure, 1200);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ensure); else ensure();

  window.lnLyricsID = { toggle: toggle, isOn: function () { return enabled; }, _test: { hash: hash, norm: norm } };
})();
