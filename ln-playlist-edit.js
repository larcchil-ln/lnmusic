/* LNMusic: pengelolaan playlist (web + APK)
   1) Ubah nama playlist lewat dialog modern (ikon pensil di header playlist, atau ketuk judulnya).
   2) Urutkan lagu: tombol "Urutkan" menampilkan panah naik / turun di tiap lagu.
   3) Tambah ke antrean: tombol antrean di tiap lagu, dan "Antre semua" untuk satu playlist.
      Saat tersambung ke room, lagu YouTube masuk ke antrean bersama (sama seperti tombol "+ Antre" yang sudah ada). */
(function () {
  if (typeof window.renderPlaylists !== 'function') return;

  var sorting = false, lastPl = null, flashIdx = -1, rnId = null;
  var uq = (typeof WeakSet === 'function') ? new WeakSet() : { add: function () {}, has: function () { return false; } };   // lagu yang sengaja diantre pengguna

  function cur() { try { return playlists.filter(function (p) { return p.id === selectedPlaylistId; })[0] || null; } catch (e) { return null; } }
  function toast(m) { try { showToast(m); } catch (e) {} }
  function esc2(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'); }
  function short(s, n) { s = String(s || ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; }

  // ---------- ikon ----------
  function svg(inner, size) {
    size = size || 18;
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + '</svg>';
  }
  var I = {
    pencil: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    sort: '<path d="m21 16-4 4-4-4"/><path d="M17 20V4"/><path d="m3 8 4-4 4 4"/><path d="M7 4v16"/>',
    qadd: '<path d="M11 12H3"/><path d="M16 6H3"/><path d="M16 18H3"/><path d="M18 9v6"/><path d="M21 12h-6"/>',
    up: '<path d="m18 15-6-6-6 6"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    check: '<path d="M20 6 9 17l-5-5"/>'
  };

  // ---------- gaya ----------
  var css = [
    '.pl-sortbar,.pl-ib{box-sizing:border-box}',
    '.pl-sortbar{display:none;align-items:center;justify-content:space-between;gap:10px;margin:0 0 10px;padding:10px 12px 10px 14px;border-radius:16px;background:rgba(34,211,106,.1);border:1px solid rgba(34,211,106,.28);font-size:.8rem;font-weight:600;color:#bbf7d0}',
    '.pl-sortbar button{flex:none;height:32px;padding:0 14px;border:0;border-radius:999px;background:linear-gradient(100deg,#16a34a,#22d36a);color:#04210f;font-weight:800;font-size:.78rem;cursor:pointer}',
    '.pl-sorting .pl-sortbar{display:flex}',
    '.pl-sorting #pl-search-wrap{display:none!important}',
    '#pl-sort-btn.on{color:#04210f;background:linear-gradient(100deg,#16a34a,#22d36a);border-color:transparent}',
    '.pg-detail-t h4.pl-ttl{cursor:pointer}',
    '.pg-detail-t h4.pl-ttl:hover{text-decoration:underline;text-decoration-color:rgba(255,255,255,.3);text-underline-offset:4px}',
    '.pl-ib{flex:none;width:36px;height:36px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;border:1px solid transparent;background:transparent;color:#a1a1ab;cursor:pointer;transition:background .2s,color .2s,transform .15s}',
    '.pl-ib:hover{color:#fff;background:rgba(255,255,255,.1)}',
    '.pl-ib:active{transform:scale(.9)}',
    '.pl-ib.pl-q:hover,.pl-ib.pl-q.ok{color:#4ade80;background:rgba(34,211,106,.14)}',
    '.pl-ib.pl-mv{width:38px;height:38px;color:#d4d4e4;background:rgba(255,255,255,.07);border-color:rgba(255,255,255,.08)}',
    '.pl-ib.pl-mv:hover{color:#04210f;background:#22d36a}',
    '.pl-ib[disabled]{opacity:.28;pointer-events:none}',
    '.pl-mv-w{display:none;align-items:center;gap:6px}',
    '.pl-sorting .pl-mv-w{display:inline-flex}',
    '.pl-sorting .pg-track .pl-q,.pl-sorting .pg-track .pg-icon-btn{display:none}',
    '.pl-sorting .pg-track-m{cursor:default;pointer-events:none}',
    '@keyframes plFlash{0%{background:rgba(34,211,106,.32)}100%{background:transparent}}',
    '.pg-track.pl-flash{animation:plFlash 1s ease-out}',
    /* dialog ubah nama */
    '.pl-rn{position:fixed;inset:0;z-index:130;display:none;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.72);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}',
    '.pl-rn *{box-sizing:border-box}',
    '.pl-rn.open{display:flex;animation:plFade .18s ease-out}',
    '@keyframes plFade{from{opacity:0}to{opacity:1}}',
    '@keyframes plRise{from{opacity:0;transform:translateY(18px) scale(.97)}to{opacity:1;transform:none}}',
    '.pl-rn-card{width:min(420px,100%);padding:22px 20px 18px;border-radius:26px;background:rgba(18,18,22,.98);border:1px solid rgba(34,211,106,.22);box-shadow:0 30px 80px -20px rgba(0,0,0,.9);animation:plRise .26s cubic-bezier(.22,1,.36,1)}',
    '.pl-rn-ic{width:48px;height:48px;border-radius:16px;display:grid;place-items:center;color:#04210f;background:linear-gradient(100deg,#16a34a,#22d36a);box-shadow:0 14px 30px -14px rgba(34,211,106,.85)}',
    '.pl-rn-card h3{margin:14px 0 0;font-size:1.2rem;font-weight:800;letter-spacing:-.02em;color:#fff}',
    '.pl-rn-card p{margin:4px 0 0;font-size:.8rem;line-height:1.45;color:#a1a1ab}',
    '.pl-rn-f{position:relative;margin-top:16px}',
    '.pl-rn-f input{width:100%;height:50px;padding:0 56px 0 16px;border-radius:16px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1);color:#fff;font:inherit;font-size:16px;font-weight:600;outline:0;transition:border-color .2s,background .2s}',
    '.pl-rn-f input:focus{border-color:rgba(34,211,106,.65);background:rgba(255,255,255,.08)}',
    '.pl-rn-c{position:absolute;right:14px;top:50%;transform:translateY(-50%);font-size:.7rem;font-weight:700;color:#71717a;pointer-events:none}',
    '.pl-rn-a{display:flex;justify-content:flex-end;gap:8px;margin-top:18px}',
    '.pl-rn-a .pg-btn{height:44px;padding:0 20px}',
    '.pl-rn-a .pg-btn[disabled]{opacity:.4;pointer-events:none}',
    '@media (max-width:520px){.pl-rn{align-items:flex-end;padding:0}.pl-rn-card{width:100%;border-radius:26px 26px 0 0;padding-bottom:calc(18px + env(safe-area-inset-bottom,0px))}.pl-rn-a .pg-btn{flex:1}}',
    '@media (max-width:520px){.pg-detail .pg-detail-a{flex-wrap:wrap!important}.pg-detail .pg-detail-a .pg-btn{min-width:calc(50% - 4px)}}'
  ].join('\n');
  var st = document.createElement('style'); st.id = 'ln-playlist-edit-css'; st.textContent = css; document.head.appendChild(st);

  // ---------- ubah nama ----------
  var dlg = null, inp = null, ok = null, cn = null;
  function buildDialog() {
    if (dlg && dlg.isConnected) return;
    dlg = document.createElement('div'); dlg.className = 'pl-rn'; dlg.id = 'pl-rn'; dlg.setAttribute('aria-hidden', 'true');
    dlg.innerHTML =
      '<div class="pl-rn-card" role="dialog" aria-modal="true" aria-labelledby="pl-rn-t">' +
      '<div class="pl-rn-ic">' + svg(I.pencil, 22) + '</div>' +
      '<h3 id="pl-rn-t">Ubah nama playlist</h3>' +
      '<p>Nama baru langsung tampil di daftar playlist.</p>' +
      '<div class="pl-rn-f"><input id="pl-rn-in" type="text" maxlength="60" autocomplete="off" autocapitalize="sentences" spellcheck="false" enterkeyhint="done" aria-label="Nama playlist"><span class="pl-rn-c" id="pl-rn-c">0/60</span></div>' +
      '<div class="pl-rn-a"><button type="button" class="pg-btn pg-btn-ghost pg-btn-sm" data-x="1">Batal</button><button type="button" class="pg-btn pg-btn-primary pg-btn-sm" id="pl-rn-ok">Simpan</button></div>' +
      '</div>';
    document.body.appendChild(dlg);
    inp = dlg.querySelector('#pl-rn-in'); ok = dlg.querySelector('#pl-rn-ok'); cn = dlg.querySelector('#pl-rn-c');
    dlg.addEventListener('click', function (e) { if (e.target === dlg || (e.target.closest && e.target.closest('[data-x]'))) closeRename(); });
    inp.addEventListener('input', sync);
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); saveRename(); } });
    ok.addEventListener('click', saveRename);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && dlg.classList.contains('open')) closeRename(); });
  }
  function sync() {
    var v = inp.value.trim();
    cn.textContent = inp.value.length + '/60';
    ok.disabled = !v;
  }
  function openRename() {
    var pl = cur(); if (!pl) return;
    buildDialog(); rnId = pl.id;
    inp.value = pl.name || ''; sync();
    dlg.classList.add('open'); dlg.setAttribute('aria-hidden', 'false');
    setTimeout(function () { try { inp.focus(); inp.select(); } catch (e) {} }, 60);
  }
  function closeRename() {
    if (!dlg) return;
    dlg.classList.remove('open'); dlg.setAttribute('aria-hidden', 'true'); rnId = null;
    try { inp.blur(); } catch (e) {}
  }
  function saveRename() {
    var name = (inp.value || '').replace(/\s+/g, ' ').trim().slice(0, 60);
    if (!name) { inp.focus(); return; }
    var pl = playlists.filter(function (p) { return p.id === rnId; })[0];
    if (!pl) { closeRename(); return; }
    if (pl.name === name) { closeRename(); return; }
    pl.name = name;
    closeRename();
    savePlaylists();
    toast('Nama playlist diubah menjadi “' + short(name, 28) + '”');
  }

  // ---------- urutkan ----------
  function move(idx, dir) {
    var pl = cur(); if (!pl) return;
    var j = idx + dir;
    if (idx < 0 || idx >= pl.tracks.length || j < 0 || j >= pl.tracks.length) return;
    var t = pl.tracks[idx]; pl.tracks[idx] = pl.tracks[j]; pl.tracks[j] = t;
    flashIdx = j;
    savePlaylists();       // simpan + render ulang (after() menandai baris yang baru dipindah)
  }
  function setSorting(on) {
    var pl = cur();
    sorting = !!on && !!pl && pl.tracks.length > 1;
    if (sorting) { var s = document.getElementById('pl-search'); if (s && s.value) { s.value = ''; s.dispatchEvent(new Event('input')); } }
    paintMode();
  }
  function paintMode() {
    var box = document.getElementById('playlist-detail-box'); if (!box) return;
    box.classList.toggle('pl-sorting', sorting);
    var b = document.getElementById('pl-sort-btn'); if (b) { b.classList.toggle('on', sorting); b.setAttribute('aria-pressed', sorting ? 'true' : 'false'); }
  }

  // ---------- antrean ----------
  function upIndex() {
    if (!currentTrack) return -1;
    if (queue[currentIndex] && queue[currentIndex].id === currentTrack.id) return currentIndex;
    for (var i = 0; i < queue.length; i++) if (queue[i] && queue[i].id === currentTrack.id) return i;
    return -1;
  }
  function addToQueue(tracks) {
    var list = (tracks || []).filter(function (t) { return t && t.id; });
    if (!list.length) { toast('Tidak ada lagu untuk diantre'); return 0; }
    var inRoom = false; try { inRoom = !!isRoomConnected && typeof queueAdd === 'function'; } catch (e) {}
    var n = 0, local = [];

    list.forEach(function (t) {
      if (inRoom && t.type === 'youtube') { try { queueAdd(Object.assign({}, t)); n++; } catch (e) {} }
      else local.push(t);
    });

    if (local.length) {
      // belum ada yang diputar: lagu pertama langsung diputar, sisanya antre di belakangnya
      if (!currentTrack) {
        var first = local.shift();
        try { playTrackFromList([first], 0, false); n++; } catch (e) {}
      }
      var ci = upIndex(), added = 0;
      local.forEach(function (t) {
        if (currentTrack && t.id === currentTrack.id) return;                       // sedang diputar
        for (var k = queue.length - 1; k > ci; k--) if (queue[k] && queue[k].id === t.id) queue.splice(k, 1);   // pindah, bukan dobel
        var pos = ci + 1; while (pos < queue.length && uq.has(queue[pos])) pos++;
        var c = Object.assign({}, t); delete c.blob;
        uq.add(c); queue.splice(pos, 0, c); added++;
      });
      n += added;
      if (added) { try { lnQLabel = 'Antrean'; } catch (e) {} }
    }

    try { renderFullscreenQueue(); } catch (e) {}
    if (!n) { toast('Lagu itu sedang diputar'); return 0; }
    if (inRoom && list.some(function (t) { return t.type === 'youtube'; })) toast(n === 1 ? 'Masuk antrean room' : n + ' lagu masuk antrean');
    else toast(n === 1 ? 'Masuk antrean: ' + short(list[0].title, 26) : n + ' lagu masuk antrean');
    return n;
  }

  // Putar selanjutnya: taruh lagu tepat setelah lagu yang sedang diputar (di depan antrean lain)
  function playNextTrack(t) {
    if (!t || !t.id) return false;
    var inRoom = false; try { inRoom = !!isRoomConnected && typeof queueAdd === 'function'; } catch (e) {}
    if (inRoom && t.type === 'youtube') {
      var item = Object.assign({}, t, { by: (typeof myDisplayName !== 'undefined' ? myDisplayName : ''), qid: Date.now() + Math.random().toString(36).slice(2, 6) });
      var canSet = false; try { canSet = isHost || !partnerOnline(); } catch (e) {}
      if (canSet) { roomQueue.unshift(item); broadcastQueue(); }
      else queueAdd(Object.assign({}, t));
      toast('Diputar setelah lagu ini');
      return true;
    }
    if (!currentTrack) { try { playTrackFromList([t], 0, false); } catch (e) {} return true; }
    if (t.id === currentTrack.id) { toast('Lagu itu sedang diputar'); return false; }
    var ci = upIndex();
    for (var k = queue.length - 1; k > ci; k--) if (queue[k] && queue[k].id === t.id) queue.splice(k, 1);
    for (var j = 0; j <= ci && j < queue.length; j++) if (queue[j] && queue[j].id === t.id) { queue.splice(j, 1); ci--; break; }
    try { if (ci >= 0) currentIndex = ci; } catch (e) {}
    var c = Object.assign({}, t); delete c.blob;
    uq.add(c); queue.splice(ci + 1, 0, c);
    try { lnQLabel = 'Antrean'; } catch (e) {}
    try { renderFullscreenQueue(); } catch (e) {}
    try { var d = document.getElementById('ln-qd'); if (d && d.classList.contains('open')) lnRenderQD(); } catch (e) {}
    toast('Diputar setelah lagu ini: ' + short(t.title, 22));
    return true;
  }

  // ---------- pasang ke tampilan ----------
  function btn(cls, label, icon, fn, size) {
    var b = document.createElement('button'); b.type = 'button'; b.className = cls; b.title = label; b.setAttribute('aria-label', label);
    b.innerHTML = svg(icon, size || 18);
    b.addEventListener('click', function (e) { e.stopPropagation(); fn(b, e); });
    return b;
  }

  function decorateHeader() {
    var head = document.querySelector('#playlist-detail-box .pg-detail-h'), pl = cur();
    if (!head || !pl) return;
    var h4 = head.querySelector('h4');
    if (h4 && !h4.classList.contains('pl-ttl')) { h4.classList.add('pl-ttl'); h4.title = 'Ketuk untuk ubah nama'; h4.addEventListener('click', openRename); }
    var act = head.querySelector('.pg-detail-a'); if (!act) return;
    var del = act.querySelector('.pg-danger');
    if (!act.querySelector('#pl-rename-btn')) {
      var r = btn('pg-icon-btn', 'Ubah nama playlist', I.pencil, openRename); r.id = 'pl-rename-btn';
      act.insertBefore(r, del || null);
    }
    if (!act.querySelector('#pl-qall-btn')) {
      var q = btn('pg-icon-btn', 'Antre semua lagu', I.qadd, function () { var p = cur(); if (!p || !p.tracks.length) return toast('Playlist masih kosong'); addToQueue(p.tracks); });
      q.id = 'pl-qall-btn'; act.insertBefore(q, del || null);
    }
    if (!act.querySelector('#pl-sort-btn')) {
      var s = btn('pg-icon-btn', 'Urutkan lagu', I.sort, function () { setSorting(!sorting); }); s.id = 'pl-sort-btn';
      act.insertBefore(s, del || null);
    }
    var sb = document.getElementById('pl-sort-btn'); if (sb) sb.style.display = pl.tracks.length > 1 ? '' : 'none';
  }

  function decorateRows() {
    var box = document.getElementById('detail-playlist-tracks'), pl = cur(); if (!box || !pl) return;
    // batang "Atur urutan"
    if (!document.getElementById('pl-sortbar') && box.parentNode) {
      var bar = document.createElement('div'); bar.className = 'pl-sortbar'; bar.id = 'pl-sortbar';
      bar.innerHTML = '<span>Atur urutan: ketuk ▲ ▼ untuk memindahkan lagu</span>';
      var done = document.createElement('button'); done.type = 'button'; done.textContent = 'Selesai'; done.addEventListener('click', function () { setSorting(false); });
      bar.appendChild(done);
      box.parentNode.insertBefore(bar, box);
    }
    var rows = box.querySelectorAll('.pg-track'), last = rows.length - 1;
    Array.prototype.forEach.call(rows, function (row, i) {
      var t = pl.tracks[i]; if (!t) return;
      var x = row.querySelector('.pg-icon-btn');                 // tombol hapus bawaan
      if (!row.querySelector('.pl-q')) {
        var q = btn('pl-ib pl-q', 'Tambah ke antrean', I.qadd, function (b) {
          var p = cur(), tr = p && p.tracks[i];
          if (tr && addToQueue([tr])) { b.classList.add('ok'); b.innerHTML = svg(I.check, 18); setTimeout(function () { b.classList.remove('ok'); b.innerHTML = svg(I.qadd, 18); }, 1100); }
        });
        row.insertBefore(q, x || null);
      }
      if (!row.querySelector('.pl-mv-w')) {
        var w = document.createElement('span'); w.className = 'pl-mv-w';
        var u = btn('pl-ib pl-mv', 'Naikkan', I.up, function () { move(i, -1); }, 20);
        var d = btn('pl-ib pl-mv', 'Turunkan', I.down, function () { move(i, 1); }, 20);
        if (i === 0) u.disabled = true;
        if (i === last) d.disabled = true;
        w.appendChild(u); w.appendChild(d);
        row.insertBefore(w, x || null);
      }
    });
    if (flashIdx >= 0 && rows[flashIdx]) {
      var fr = rows[flashIdx]; flashIdx = -1;
      fr.classList.add('pl-flash');
      try { fr.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) {}
    }
  }

  function after() {
    var pl = cur();
    if (!pl || pl.id !== lastPl) { lastPl = pl ? pl.id : null; sorting = false; }
    if (!pl || pl.tracks.length < 2) sorting = false;
    decorateHeader();
    decorateRows();
    paintMode();
  }

  var orig = window.renderPlaylists;
  window.renderPlaylists = function () {
    var r = orig.apply(this, arguments);
    try { after(); } catch (e) {}
    return r;
  };
  function init() { try { after(); } catch (e) {} }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();

  window.lnPlaylistEdit = { rename: openRename, move: move, addToQueue: addToQueue, playNext: playNextTrack };
})();
