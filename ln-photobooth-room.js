/* LNMusic — Photobooth mode "Satu ruangan".
   Latar tiap orang dihapus (MediaPipe Selfie Segmenter, jalan di HP sendiri), lalu keduanya ditempel
   ke satu ruangan yang digambar di canvas: ukuran disamakan, diberi bayangan, warna disesuaikan, ada meja di depan. */
(function () {
  'use strict';
  if (window.LNPBRoom) return;
  const V = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
  const M = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';
  const ROOMS = {
    bilik: { n: 'Bilik Photobox', e: '🎪', light: 'rgba(255,240,230,.18)' },
    sofa:  { n: 'Ruang Tamu', e: '🛋️', light: 'rgba(255,185,110,.28)' },
    kamar: { n: 'Kamar Malam', e: '🌙', light: 'rgba(110,120,255,.30)' },
    kafe:  { n: 'Kafe', e: '☕', light: 'rgba(255,170,90,.30)' }
  };

  let seg = null, loading = null;
  function load() {
    if (seg) return Promise.resolve(seg);
    if (loading) return loading;
    loading = (async () => {
      const imp = new Function('u', 'return import(u)');
      const mod = await imp(V + '/+esm'), fs = await mod.FilesetResolver.forVisionTasks(V + '/wasm');
      const mk = d => mod.ImageSegmenter.createFromOptions(fs, { baseOptions: { modelAssetPath: M, delegate: d }, runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false });
      try { seg = await mk('GPU'); } catch (e) { seg = await mk('CPU'); }
      return seg;
    })();
    loading.catch(() => { loading = null; });   // boleh dicoba lagi nanti
    return loading;
  }

  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

  // foto -> potongan orang (latar transparan) + kotak batas badannya
  async function cut(img) {
    const s = await load();
    const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    const src = canvas(w, h), sg = src.getContext('2d'); sg.drawImage(img, 0, 0, w, h);
    const res = s.segment(src), masks = res.confidenceMasks;
    const m = masks[0], mw = m.width, mh = m.height, a = m.getAsFloat32Array();
    const flip = masks.length > 1;   // model multi-kelas: mask 0 = latar
    const mc = canvas(mw, mh), mg = mc.getContext('2d'), id = mg.createImageData(mw, mh);
    let x0 = mw, y0 = mh, x1 = -1, y1 = -1;
    for (let i = 0; i < a.length; i++) {
      const p = flip ? 1 - a[i] : a[i];
      let t = Math.min(1, Math.max(0, (p - .3) / .45)); t = t * t * (3 - 2 * t);   // tepi lembut
      id.data[i * 4 + 3] = t * 255;
      if (p > .6) { const x = i % mw, y = (i / mw) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    try { res.close(); } catch (e) {}
    if (x1 < 0 || (x1 - x0) * (y1 - y0) < mw * mh * .04) throw new Error('orang tidak terdeteksi');
    mg.putImageData(id, 0, 0);
    sg.globalCompositeOperation = 'destination-in'; sg.drawImage(mc, 0, 0, w, h);
    const kx = w / mw, ky = h / mh;
    return { cv: src, x: x0 * kx, y: y0 * ky, w: (x1 - x0 + 1) * kx, h: (y1 - y0 + 1) * ky };
  }

  function box(g, x, y, w, h, r, fill) {
    g.fillStyle = fill; g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); g.fill();
  }
  const grad = (g, y0, y1, a, b) => { const q = g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, a); q.addColorStop(1, b); return q; };
  const dot = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill(); };
  function glow(g, x, y, r, c) { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, c); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }

  // bagian belakang (dinding, perabot) dan depan (meja) dari tiap ruangan
  const BACK = {
    bilik(g, W, H) {
      g.fillStyle = '#7d1226'; g.fillRect(0, 0, W, H);
      const n = 14, fw = W / n;
      for (let i = 0; i < n; i++) {
        const q = g.createLinearGradient(i * fw, 0, (i + 1) * fw, 0);
        q.addColorStop(0, 'rgba(0,0,0,.45)'); q.addColorStop(.5, 'rgba(255,120,130,.22)'); q.addColorStop(1, 'rgba(0,0,0,.45)');
        g.fillStyle = q; g.fillRect(i * fw, 0, fw + 1, H);
      }
      glow(g, W / 2, H * .34, W * .55, 'rgba(255,235,220,.35)');
    },
    sofa(g, W, H) {
      g.fillStyle = grad(g, 0, H, '#f1d9bd', '#d9b48e'); g.fillRect(0, 0, W, H);
      [[.3, .1], [.55, .07]].forEach(p => { box(g, W * p[0], H * p[1], W * .16, H * .22, 4, '#7a5236'); box(g, W * p[0] + W * .012, H * p[1] + W * .012, W * .136, H * .22 - W * .024, 2, '#fbeedc'); dot(g, W * (p[0] + .08), H * (p[1] + .11), W * .025, '#e58f7b'); });
      glow(g, W * .92, H * .24, W * .3, 'rgba(255,214,140,.85)');
      g.fillStyle = '#5d4030'; g.fillRect(W * .915, H * .27, W * .012, H * .5);
      g.fillStyle = '#ffe2a8'; g.beginPath(); g.moveTo(W * .875, H * .18); g.lineTo(W * .965, H * .18); g.lineTo(W * .99, H * .3); g.lineTo(W * .85, H * .3); g.fill();
      box(g, W * .04, H * .48, W * .92, H * .5, W * .06, '#8c4f4a');
      box(g, W * .08, H * .52, W * .41, H * .42, W * .04, '#a9635b'); box(g, W * .51, H * .52, W * .41, H * .42, W * .04, '#a9635b');
      box(g, -W * .03, H * .66, W * .13, H * .4, W * .05, '#74403d'); box(g, W * .9, H * .66, W * .13, H * .4, W * .05, '#74403d');
    },
    kamar(g, W, H) {
      g.fillStyle = grad(g, 0, H, '#232052', '#3d2f66'); g.fillRect(0, 0, W, H);
      const x = W * .33, y = H * .08, w = W * .34, h = H * .46;
      box(g, x - 8, y - 8, w + 16, h + 16, 8, '#d9cfee'); box(g, x, y, w, h, 3, grad(g, y, y + h, '#0b1030', '#2b3a78'));
      for (let i = 0; i < 40; i++) dot(g, x + ((i * 73) % 101) / 101 * w, y + ((i * 37) % 89) / 89 * h * .8, 1 + (i % 3) * .6, 'rgba(255,255,255,.85)');
      glow(g, x + w * .74, y + h * .22, w * .22, 'rgba(255,245,200,.6)'); dot(g, x + w * .74, y + h * .22, w * .07, '#fff6c9');
      g.fillStyle = '#d9cfee'; g.fillRect(x + w / 2 - 3, y, 6, h); g.fillRect(x, y + h / 2 - 3, w, 6);
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, H * .03); for (let i = 0; i < 4; i++) g.quadraticCurveTo(W * (i + .5) / 4, H * .13, W * (i + 1) / 4, H * .03); g.stroke();
      for (let i = 1; i < 24; i++) { const t = i / 24, u = (t * 4) % 1, yy = H * .03 + 2 * u * (1 - u) * H * .1 + 5; glow(g, W * t, yy, W * .03, 'rgba(255,205,120,.75)'); dot(g, W * t, yy, W * .006, '#fff1c4'); }
      box(g, W * .03, H * .6, W * .94, H * .5, W * .08, '#6b4f8f');
    },
    kafe(g, W, H) {
      g.fillStyle = '#8a4b32'; g.fillRect(0, 0, W, H);
      const bh = H * .075, bw = W * .12;
      for (let r = 0; r * bh < H; r++) for (let c = -1; c * bw < W; c++) box(g, c * bw + (r % 2) * bw / 2 + 2, r * bh + 2, bw - 4, bh - 4, 2, (r + c) % 3 ? '#9c573a' : '#a96245');
      g.fillStyle = '#4a2c1c'; g.fillRect(0, H * .24, W * .3, H * .022); g.fillRect(W * .7, H * .18, W * .3, H * .022);
      [[.04, .24], [.12, .24], [.2, .24], [.76, .18], [.85, .18]].forEach((p, i) => box(g, W * p[0], H * p[1] - H * .08, W * .048, H * .08, 6, ['#f3e2c7', '#7fa68a', '#e7b05c'][i % 3]));
      [.3, .7].forEach(px => { g.fillStyle = '#222'; g.fillRect(W * px - 1.5, 0, 3, H * .09); glow(g, W * px, H * .15, W * .2, 'rgba(255,205,120,.6)'); box(g, W * px - W * .045, H * .08, W * .09, H * .06, W * .03, '#2b2b2b'); });
    }
  };
  function table(g, W, H, top, body) {
    g.save(); g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = H * .03; g.shadowOffsetY = -H * .006;
    g.fillStyle = grad(g, H * .87, H, top, body); g.fillRect(0, H * .875, W, H * .125); g.restore();
    g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(0, H * .875, W, H * .008);
  }
  const cup = (g, x, y, s, c) => { box(g, x - s / 2, y - s, s, s, s * .18, c); g.strokeStyle = c; g.lineWidth = s * .13; g.beginPath(); g.arc(x + s / 2, y - s * .55, s * .24, -1.5, 1.5); g.stroke(); dot(g, x, y - s * .55, s * .1, '#ff6f91'); };
  const FRONT = {
    bilik(g, W, H) { table(g, W, H, '#4a2a22', '#22110d'); },
    sofa(g, W, H) { table(g, W, H, '#b98457', '#6f4a2e'); cup(g, W * .44, H * .93, W * .055, '#fff4e6'); cup(g, W * .56, H * .93, W * .055, '#ffd6de'); },
    kamar(g, W, H) { g.save(); g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = H * .03; for (let i = 0; i < 7; i++) dot(g, W * i / 6, H * 1.02, W * .12, i % 2 ? '#c9a7e8' : '#b592da'); g.restore(); },
    kafe(g, W, H) { table(g, W, H, '#7b4c2d', '#3f2415'); cup(g, W * .42, H * .935, W * .065, '#fff'); cup(g, W * .58, H * .935, W * .065, '#fff'); }
  };

  function person(g, p, cx, W, H, light) {
    // samakan tinggi badan; bagian bawah selalu menempel ke dasar supaya tepi potongan tertutup meja
    const k = Math.min(H * .8 / p.h, W * .62 / p.w);
    const dw = p.w * k, dh = p.h * k, x = cx - dw / 2, y = H - dh;
    const c = canvas(Math.ceil(dw), Math.ceil(dh)), q = c.getContext('2d');
    q.drawImage(p.cv, p.x, p.y, p.w, p.h, 0, 0, c.width, c.height);
    q.globalCompositeOperation = 'source-atop'; q.fillStyle = light; q.fillRect(0, 0, c.width, c.height);   // cahaya ruangan
    g.save(); g.shadowColor = 'rgba(0,0,0,.42)'; g.shadowBlur = W * .035; g.shadowOffsetX = W * .014; g.shadowOffsetY = W * .008;
    g.drawImage(c, x, y); g.restore();
  }

  // a & b = hasil cut(); menghasilkan satu foto ruangan
  function scene(W, H, key, a, b) {
    const R = ROOMS[key] ? key : 'bilik', cv = canvas(W, H), g = cv.getContext('2d');
    BACK[R](g, W, H);
    if (a) person(g, a, W * .32, W, H, ROOMS[R].light);
    if (b) person(g, b, W * .68, W, H, ROOMS[R].light);
    FRONT[R](g, W, H);
    return cv;
  }

  window.LNPBRoom = { ROOMS, load, cut, scene };
})();
