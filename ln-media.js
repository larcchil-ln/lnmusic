/* LNMusic — Kirim foto & voice note di chat: cepat, andal, tidak hitam.
   Masalah lama:
   1) Foto dikirim sebagai SATU pesan JSON 150–350 KB, padahal koneksi room memakai serialization 'json' yang tidak
      memecah pesan. Batas data channel WebRTC ±64–256 KB, jadi pesan besar macet/terbuang -> lama atau tidak sampai.
   2) PNG/WebP transparan jadi HITAM saat dikonversi ke JPEG (latar transparan = hitam).
   3) Foto kamera sangat besar kadang gagal digambar di canvas HP, dan tidak ada cek hasil kosong.
   Perbaikan: media dipecah per ±12 KB (CHATP) lalu disusun ulang penerima; latar putih; cek foto kosong; ukuran
   dikecilkan adaptif; foto rusak diganti keterangan "Foto gagal dimuat" (bukan kotak hitam). */
(function () {
  'use strict';
  if (window.__lnMedia) return; window.__lnMedia = 1;
  var CH = 12000, SOLO = 40000, MAXB = 160000;
  var toast = function (t) { try { showToast(t); } catch (e) {} };
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var uid = function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); };

  // ---------- kirim (dipecah kalau besar) ----------
  async function sendTo(c, msg) {
    if (!c || !c.open) return;
    var m = msg.media || '';
    if (m.length <= SOLO) { try { c.send(msg); } catch (e) {} return; }
    var n = Math.ceil(m.length / CH), mid = msg.id;
    var head = { name: msg.name, text: msg.text, id: msg.id, ts: msg.ts, kind: msg.kind, viewOnce: !!msg.viewOnce, dur: msg.dur || 0 };
    for (var i = 0; i < n; i++) {
      if (!c.open) return;
      var p = { type: 'CHATP', mid: mid, i: i, n: n, part: m.slice(i * CH, (i + 1) * CH) };
      if (i === 0) p.head = head;
      try { c.send(p); } catch (e) { return; }
      // jaga antrean kirim: tunggu kalau buffer data channel terlalu penuh
      var guard = 0;
      while (guard++ < 200) {
        var dc = c.dataChannel || c._dc, buf = dc && typeof dc.bufferedAmount === 'number' ? dc.bufferedAmount : 0;
        if (buf < 180000) break;
        await sleep(25);
      }
      if (i % 6 === 5) await sleep(0);
    }
  }
  window.lnSendMedia = function (msg) {
    var list = []; try { list = connections.filter(function (c) { return c && c.open; }); } catch (e) {}
    var big = (msg.media || '').length > SOLO;
    if (big && list.length) toast('Mengirim…');
    return Promise.all(list.map(function (c) { return sendTo(c, msg); })).then(function () { if (big && list.length) toast('Terkirim ✓'); });
  };

  // ---------- terima (susun ulang) ----------
  var buf = {};
  setInterval(function () { var now = Date.now(); Object.keys(buf).forEach(function (k) { if (now - buf[k].t > 90000) delete buf[k]; }); }, 15000);
  window.lnMediaRecv = function (d) {
    if (!d || !d.mid || !(d.n > 0) || d.n > 400 || !(d.i >= 0 && d.i < d.n)) return;
    var b = buf[d.mid] || (buf[d.mid] = { n: d.n, parts: [], got: 0, t: Date.now(), head: null });
    if (typeof d.part !== 'string' || b.parts[d.i] != null) return;
    b.parts[d.i] = d.part; b.got++; b.t = Date.now(); if (d.head) b.head = d.head;
    if (b.got < b.n) return;
    delete buf[d.mid];
    var h = b.head; if (!h) return;
    var media = b.parts.join('');
    if (!/^data:(image|audio|video)\//.test(media)) return;
    try { appendUserChat(h.name, h.text, false, { id: h.id, ts: h.ts, kind: h.kind || 'photo', media: media, viewOnce: !!h.viewOnce, dur: h.dur || 0 }); } catch (e) {}
  };

  // ---------- olah foto ----------
  function isBlank(cv) {
    try {
      var s = document.createElement('canvas'); s.width = 24; s.height = 24;
      var g = s.getContext('2d'); g.drawImage(cv, 0, 0, 24, 24);
      var d = g.getImageData(0, 0, 24, 24).data, lit = 0;
      for (var i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 24) lit++;
      return lit < 6;
    } catch (e) { return false; }
  }
  function draw(src, sw, sh, w, h) {
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var g = c.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);           // latar putih: PNG/WebP transparan tidak jadi hitam
    // kecilkan bertahap kalau sumbernya raksasa (foto kamera 12 MP+)
    var cw = sw, ch = sh, cur = src;
    while (cw / 2 > w * 1.2) {
      var hw = Math.round(cw / 2), hh = Math.round(ch / 2), t = document.createElement('canvas'); t.width = hw; t.height = hh;
      var tg = t.getContext('2d'); tg.fillStyle = '#fff'; tg.fillRect(0, 0, hw, hh); tg.drawImage(cur, 0, 0, hw, hh);
      cur = t; cw = hw; ch = hh;
    }
    g.drawImage(cur, 0, 0, w, h);
    return c;
  }
  function load(file) {
    return new Promise(function (res, rej) {
      if (window.createImageBitmap) {
        createImageBitmap(file, { imageOrientation: 'from-image' }).then(function (bm) { res({ el: bm, w: bm.width, h: bm.height, done: function () { try { bm.close(); } catch (e) {} } }); }, function () { viaImg(); });
      } else viaImg();
      function viaImg() {
        var url = URL.createObjectURL(file), img = new Image();
        img.onload = function () { res({ el: img, w: img.naturalWidth || img.width, h: img.naturalHeight || img.height, done: function () { URL.revokeObjectURL(url); } }); };
        img.onerror = function () { URL.revokeObjectURL(url); rej(new Error('img')); };
        img.src = url;
      }
    });
  }
  async function encode(file) {
    var s = await load(file), best = '';
    try {
      var tries = [[900, .74], [800, .68], [680, .62], [560, .56]];
      for (var k = 0; k < tries.length; k++) {
        var M = tries[k][0], w = s.w, h = s.h;
        if (w > M || h > M) { if (w > h) { h = Math.round(h * M / w); w = M; } else { w = Math.round(w * M / h); h = M; } }
        var cv = draw(s.el, s.w, s.h, Math.max(1, w), Math.max(1, h));
        if (isBlank(cv)) { if (k === 0) continue; else break; }
        best = cv.toDataURL('image/jpeg', tries[k][1]);
        if (best.length <= MAXB) break;
      }
    } finally { s.done(); }
    return best;
  }

  window.handleChatPhotoPick = async function (ev) {
    var file = ev.target.files && ev.target.files[0];
    ev.target.value = '';
    if (!file) return;
    try {
      if (!isRoomConnected) return toast('Masuk room dulu untuk kirim foto');
      if (!/^image\//.test(file.type) && !/\.(heic|heif|jpe?g|png|webp|gif)$/i.test(file.name || '')) return toast('Pilih file foto/gambar');
      toast('Memproses foto…');
      var dataUrl = '';
      try { dataUrl = await encode(file); } catch (e) { dataUrl = ''; }
      if (!dataUrl || dataUrl.length < 500) return toast('Foto tidak bisa diproses. Coba foto lain atau format JPG/PNG.');
      var id = uid(), ts = Date.now(), vo = !!chatViewOnceMode;
      var text = vo ? '🔥 Foto sekali lihat' : '📷 Foto';
      appendUserChat(myDisplayName, text, true, { id: id, ts: ts, kind: 'photo', media: dataUrl, viewOnce: vo });
      window.lnSendMedia({ type: 'CHAT', name: myDisplayName, text: text, id: id, ts: ts, kind: 'photo', media: dataUrl, viewOnce: vo });
      if (vo) toggleChatViewOnce();
    } catch (e) { toast('Gagal mengirim foto'); }
  };

  // foto yang rusak/terpotong: tampilkan keterangan, bukan kotak hitam
  document.addEventListener('error', function (e) {
    var t = e.target;
    if (!t || t.tagName !== 'IMG' || t.alt !== 'Foto' || t.dataset.lnFail) return;
    t.dataset.lnFail = '1';
    var d = document.createElement('div');
    d.style.cssText = 'padding:14px 12px;font-size:11px;color:#a1a1aa;text-align:center;min-width:120px';
    d.textContent = '📷 Foto gagal dimuat';
    t.replaceWith(d);
  }, true);
})();
