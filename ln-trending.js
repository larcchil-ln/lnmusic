/* LNMusic trending: lagu dari tangga lagu Apple Music dicarikan versi YouTube-nya saat diputar (hemat kuota YouTube).
   v2: hasil pencarian DINILAI (judul + artis harus cocok; cover/remix/slowed/karaoke/live dsb dibuang),
   dan pemetaan yang diingat kedaluwarsa setelah 14 hari (dulu diingat selamanya, jadi salah cocok tidak pernah sembuh). */
(function () {
  if (typeof window.playTrack !== 'function') return;
  var KEY = 'ln_am_map2', TTL = 14 * 864e5;   // kunci baru: pemetaan lama yang salah ikut terbuang
  var cache = {};
  try { cache = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { cache = {}; }
  try { localStorage.removeItem('ln_am_map'); } catch (e) {}
  var pending = {};

  function save() {
    try {
      var now = Date.now();
      for (var k in cache) if (!cache[k] || now - cache[k].t > TTL) delete cache[k];
      localStorage.setItem(KEY, JSON.stringify(cache));
    } catch (e) {}
  }
  function toast(m) { try { showToast(m); } catch (e) {} }

  // Lagu tanpa cover (mis. dari impor CSV) memakai gambar video YouTube-nya begitu ID-nya ketemu, supaya mini player tidak kosong
  function ytThumb(t, th) {
    if (t.thumb || !t.id) return;
    t.thumb = /^https?:\/\//.test(th || '') ? th : (/^[\w-]{11}$/.test(t.id) ? 'https://i.ytimg.com/vi/' + t.id + '/hqdefault.jpg' : '');
  }

  // ---------- penilaian hasil pencarian ----------
  function norm(s) {
    s = String(s || '').toLowerCase();
    try { s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (e) {}
    return s.replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
  }
  function cleanTitle(s) {   // buang "(feat. ...)", "[...]", "- Single", "- Remastered"
    return norm(String(s || '').replace(/[\(\[][^\)\]]*[\)\]]/g, ' ').replace(/\s[-\u2013]\s(single|ep|remaster(ed)?.*|from .*)$/i, ' '));
  }
  // penanda versi bukan-asli; dihukum kecuali judul aslinya memang memuatnya
  var BAD = ['cover', 'remix', 'slowed', 'reverb', 'sped up', 'speed up', 'nightcore', 'karaoke', 'instrumental', '8d',
    'reaction', 'tutorial', 'mashup', 'medley', 'full album', 'compilation', 'playlist', 'jedag jedug', 'tiktok version',
    'live', 'concert', 'acoustic', 'piano version', 'tribute', 'parody', 'lesson', 'how to'];
  function hasWord(h, w) { return (' ' + h + ' ').indexOf(' ' + w + ' ') >= 0; }

  function score(c, t) {
    var title = norm(c.title), chan = norm(c.artist), want = cleanTitle(t.title), art = norm(t.artist);
    var a1 = norm(String(t.artist || '').split(/,|&| feat\.? | ft\.? | x | and /i)[0]);
    var s = 0;
    if (want && hasWord(title, want)) s += 3;
    else if (want && title.indexOf(want) >= 0) s += 2;
    if (a1 && (title.indexOf(a1) >= 0 || chan.indexOf(a1) >= 0)) s += 2;
    else if (art && chan.indexOf(art) >= 0) s += 2;
    if (/ topic$/.test(chan) || /vevo$/.test(chan)) s += 2;
    else if (chan.indexOf('official') >= 0 || title.indexOf('official') >= 0) s += 1;
    var wantAll = norm(t.title + ' ' + t.artist);
    for (var i = 0; i < BAD.length; i++) {
      if ((hasWord(title, BAD[i]) || hasWord(chan, BAD[i])) && !hasWord(wantAll, BAD[i])) s -= 6;
    }
    return s;
  }
  function best(list, t, min) {
    var top = null, ts = -99;
    (list || []).forEach(function (c) {
      if (!c || !c.id || !/^[\w-]{11}$/.test(c.id)) return;
      var s = score(c, t);
      if (s > ts) { ts = s; top = c; }
    });
    return top && ts >= min ? top : null;
  }
  window.__lnTrendScore = { score: score, best: best };   // dipakai untuk uji; tidak berpengaruh ke fitur lain

  // Cari video YouTube untuk lagu "lazy"; hasilnya diingat supaya tidak memakai kuota lagi
  function resolve(t) {
    if (!t || !t.lazy) return Promise.resolve(true);
    var key = t.appleId || t.id;
    var hit = cache[key];
    if (hit && hit.v && Date.now() - hit.t < TTL) { t.id = hit.v; t.lazy = false; ytThumb(t); return Promise.resolve(true); }
    if (pending[key]) return pending[key];
    pending[key] = (async function () {
      try {
        var q = (t.artist + ' ' + t.title).replace(/\s+/g, ' ').trim();
        var rs = await fetchSearchResults(q + ' official audio', 'music');
        var pick = best(rs, t, 5);                       // judul + artis cocok, tanpa penanda cover/remix
        if (!pick) {
          var rs2 = await fetchSearchResults(q, 'music');
          var all = (rs || []).concat(rs2 || []);
          pick = best(all, t, 5) || best(all, t, 3);     // terakhir: longgar, tapi tetap harus ada judul yang cocok
        }
        if (pick) { t.id = pick.id; t.lazy = false; cache[key] = { v: pick.id, t: Date.now() }; ytThumb(t, pick.thumb); save(); return true; }
      } catch (e) {}
      return false;
    })().then(function (ok) { delete pending[key]; return ok; });
    return pending[key];
  }

  var origPlay = window.playTrack;
  window.playTrack = function (track) {
    var args = arguments, self = this;
    if (!track || !track.lazy) return origPlay.apply(self, args);
    toast('Mencari "' + track.title + '"…');
    resolve(track).then(function (ok) {
      if (!ok) return toast('Lagu belum ketemu di YouTube, coba lagu lain');
      origPlay.apply(self, args);
      // siapkan lagu berikutnya di antrean agar perpindahan lagu tetap mulus
      try { var nx = queue[currentIndex + 1]; if (nx && nx.lazy) resolve(nx); } catch (e) {}
    });
  };
})();
