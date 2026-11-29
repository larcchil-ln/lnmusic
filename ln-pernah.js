/* LNMusic — Pernah atau Tidak Pernah (match pertanyaan) di dalam room Bareng.
   Dua orang menjawab pertanyaan romantis & lucu yang sama (Pernah / Tidak Pernah). Jawaban SAMA = dapat poin bareng.
   100+ pertanyaan (lucu, bikin mikir, emosional), tiap game diambil 10 secara acak (urutan sama di kedua sisi lewat seed).
   Memakai koneksi room (PeerJS) yang sudah ada: pesan type "PERNAH" otomatis diteruskan host ke semua peserta. */
(function () {
  'use strict';
  if (window.__lnPernah) return; window.__lnPernah = 1;

  const $ = id => document.getElementById(id);
  const peerOpen = () => { try { return connections.filter(c => c.open); } catch (e) { return []; } };
  const myId = () => { try { return peer.id || ''; } catch (e) { return ''; } };
  const myName = () => { try { return String(myDisplayName || 'Pemain').slice(0, 14); } catch (e) { return 'Pemain'; } };
  const toast = t => { try { showToast(t); } catch (e) {} };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const send = m => { m.type = 'PERNAH'; m.from = myId(); peerOpen().forEach(c => { try { c.send(m); } catch (e) {} }); };
  function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  // ---------- 50 pertanyaan ----------
  const Q = [
    "Pernah salah panggil nama orang tepat di depan orangnya, lalu pura-pura itu nama panggilan sayang?",
    "Pernah bilang \"kamu juga\" ke orang yang bilang \"selamat makan\"?",
    "Pernah ketawa di momen paling nggak pas (rapat, ibadah, pemakaman) dan nggak bisa berhenti?",
    "Pernah nyapa orang yang ternyata bukan orang yang kamu kira, lalu pura-pura nelepon?",
    "Pernah dorong pintu yang tulisannya \"tarik\" dengan penuh percaya diri, di depan banyak orang?",
    "Pernah jatuh di tempat umum lalu pura-pura lagi senam?",
    "Pernah ngomong sendirian keras-keras terus sadar ada orang di belakang?",
    "Pernah lupa kamu lagi mute di voice call lalu ngomong panjang lebar 5 menit?",
    "Pernah ngetik \"aku sayang kamu\" tapi terkirim ke grup keluarga atau grup kantor?",
    "Pernah salah kirim chat curhat ke orang yang sedang kamu curhatin?",
    "Pernah ngaku udah di jalan padahal baru bangun tidur?",
    "Pernah bilang \"5 menit lagi nyampe\" padahal belum mandi?",
    "Pernah makan makanan orang lain di kulkas lalu pura-pura nggak tahu siapa pelakunya?",
    "Pernah bohong sakit biar nggak masuk, lalu kepergok lagi ketawa-ketawa di medsos?",
    "Pernah kentut di tempat sepi, lalu menyalahkan orang yang kebetulan ada di dekatmu?",
    "Pernah nyanyi sekeras-kerasnya pakai earphone, lalu sadar ternyata suaramu kedengaran semua?",
    "Pernah ngaku hafal lagu padahal cuma hafal reff-nya, lalu ngarang liriknya?",
    "Pernah ngebales chat dengan \"wkwk\" padahal mukamu datar banget?",
    "Pernah ngetawain sesuatu bareng teman padahal sebenarnya nggak ngerti lucunya di mana?",
    "Pernah pura-pura sinyal jelek biar nggak jawab telepon?",
    "Pernah tidur di tempat paling nggak lazim (di bus, di lantai, di kursi bioskop)?",
    "Pernah ngomong \"nanti aku kabarin\" yang artinya sebenarnya \"nggak\"?",
    "Pernah nge-like foto lama seseorang di medsos karena kepencet, lalu panik setengah mati?",
    "Pernah nyoba potong rambut sendiri dan hasilnya jadi bahan tertawaan?",
    "Pernah pesan makanan dengan rasa percaya diri tinggi, lalu ternyata rasanya aneh banget tapi tetap dihabiskan?",
    "Pernah ngomong \"iya iya\" padahal sama sekali nggak dengerin lawan bicara?",
    "Pernah lupa naruh HP padahal lagi dipegang atau nyari HP pakai HP sendiri?",
    "Pernah bangga banget sama masakan sendiri, lalu pas dicoba rasanya ajaib?",
    "Pernah ketemu mantan dan mendadak pura-pura sibuk liatin barang di toko?",
    "Pernah dandan rapi banget terus ternyata acaranya dibatalkan, jadi cuma foto-foto sendiri?",
    "Pernah nangis nonton iklan atau video hewan padahal nggak ada hubungannya sama hidupmu?",
    "Pernah nangis di kamar mandi biar nggak ada yang tahu?",
    "Pernah bilang \"aku baik-baik aja\" padahal rasanya mau runtuh?",
    "Pernah ngerasa kesepian justru waktu lagi di tengah keramaian?",
    "Pernah kangen banget sama masa kecil sampai dada terasa sesak?",
    "Pernah menyesal nggak sempat bilang sayang ke seseorang sebelum dia pergi?",
    "Pernah nyimpen pesan suara atau chat dari orang yang sudah nggak ada, dan sesekali membukanya lagi?",
    "Pernah memaafkan seseorang yang bahkan nggak pernah minta maaf?",
    "Pernah diam-diam mendoakan mantan supaya hidupnya bahagia?",
    "Pernah ngerasa nggak cukup baik buat orang yang kamu sayang?",
    "Pernah ngerasa harus jadi kuat terus sampai lupa kalau kamu juga boleh capek?",
    "Pernah pura-pura nggak peduli padahal sebenarnya hancur banget?",
    "Pernah bangga sama diri sendiri tapi nggak ada satu orang pun yang tahu?",
    "Pernah ngerasa orang tuamu sudah banyak berkorban dan kamu belum sempat berterima kasih dengan layak?",
    "Pernah nahan tangis di depan orang tua supaya mereka nggak khawatir?",
    "Pernah pengen ngulang satu hari dalam hidupmu karena hari itu terlalu indah?",
    "Pernah ngerasa ada satu keputusan di masa lalu yang kalau diulang kamu bakal pilih jalan lain?",
    "Pernah bangun tengah malam lalu mikirin arti hidup, masa depan, dan semua pilihanmu?",
    "Pernah takut kehilangan seseorang sampai nggak berani bilang betapa pentingnya dia?",
    "Pernah diam-diam baca ulang chat lama kalian di hari-hari kamu lagi sedih?",
    "Pernah menangis karena sebuah lagu yang nggak sengaja terputar di toko atau di jalan?",
    "Pernah ngerasa dirimu yang sekarang nggak seperti harapan dirimu waktu kecil?",
    "Pernah merasa iri sama kebahagiaan orang lain lalu langsung merasa bersalah?",
    "Pernah diam-diam berharap ada yang nanya \"kamu kenapa?\" tapi nggak ada yang nanya?",
    "Pernah ditinggal orang yang kamu pikir bakal ada selamanya?",
    "Pernah bertahan dalam sesuatu terlalu lama cuma karena nggak tega melepaskan?",
    "Pernah ngerasa lebih tenang ngobrol sama orang asing daripada sama orang terdekat?",
    "Pernah terharu sampai merinding karena kebaikan kecil dari orang yang nggak kamu kenal?",
    "Pernah ngerasa pasanganmu mengenal sisi terburukmu tapi tetap memilih tinggal?",
    "Pernah berpikir, \"kalau dia nggak ada, aku bakal gimana ya?\"",
    "Pernah ngerasa takut bahagia karena takut kebahagiaan itu cuma sementara?",
    "Pernah jatuh cinta sama kebiasaan kecilnya, bukan cuma sama orangnya?",
    "Pernah diam-diam bersyukur dia hadir di hidupmu pas kamu lagi di titik paling bawah?",
    "Pernah nangis bahagia karena sesuatu yang dia lakukan?",
    "Pernah tengkar kecil gara-gara hal receh seperti siapa yang harus matiin lampu atau tutup telepon duluan?",
    "Pernah menyesal setelah ngomong kasar waktu emosi dan baru minta maaf berjam-jam kemudian?",
    "Pernah ngerasa kalian cuma butuh dipeluk tapi malah saling diam karena gengsi?",
    "Pernah ngerasa kamu lebih sayang dia daripada dia sayang kamu, lalu buru-buru menepis pikiran itu?",
    "Pernah menghapus draf chat panjang yang isinya jujur banget karena takut dia kepikiran?",
    "Pernah nyimpen hadiah kecil darinya yang sebenarnya sudah rusak tapi nggak tega dibuang?",
    "Pernah mikir, \"kenapa dia bisa tahu persis apa yang kupikirin tanpa aku bilang?\"",
    "Pernah ngerasa dia satu-satunya orang yang bikin kamu bisa jadi diri sendiri sepenuhnya?",
    "Pernah cemburu sama sahabat atau teman dekatnya, lalu pura-pura biasa saja?",
    "Pernah ngatur ulang hari-harimu cuma supaya bisa ada waktu buat dia?",
    "Pernah mendadak sadar kalau kamu sudah jauh lebih bahagia sejak ada dia?",
    "Pernah pura-pura tidur supaya bisa denger dia ngomong sesuatu yang manis?",
    "Pernah janji dalam hati akan berubah jadi orang yang lebih baik demi dia?",
    "Pernah bilang \"nggak usah dibeliin\" padahal dalam hati sangat berharap dibeliin?",
    "Pernah ngomong \"aku nggak cemburu kok\" dengan wajah yang jelas-jelas cemburu?",
    "Pernah dengerin curhat dia sambil sebenarnya mikirin hal lain, lalu merasa bersalah?",
    "Pernah mikir panjang soal gimana kalian bakal tua bareng?",
    "Pernah nyoba bikin kejutan buat dia dan hasilnya malah gagal total dan ketahuan?",
    "Pernah nge-chat \"udah makan?\" padahal sebenarnya cuma pengen denger kabar dia?",
    "Pernah ngetes dia dengan sengaja diam, cuma buat tahu dia bakal nyariin atau nggak?",
    "Pernah bilang \"tutup duluan aja\" padahal berharap dia bilang \"kamu aja\"?",
    "Pernah nulis dan menyimpan doa untuk hubungan kalian di tempat yang nggak dia tahu?",
    "Pernah berjuang keras buat nggak nangis di depan layar waktu video call berakhir?",
    "Pernah pengen peluk dia banget di tengah hari biasa dan rasanya nyesek karena nggak bisa?",
    "Pernah belajar sesuatu yang dulu kamu benci cuma karena dia menyukainya?",
    "Pernah ngerasa canggung lalu ngelucu dengan cara paling aneh demi nyairin suasana?",
    "Pernah ngelakuin hal bodoh dan memalukan demi bikin dia ketawa, dan itu berhasil?",
    "Pernah ngeluh capek berat lalu sadar dia sama capeknya tapi tetap nemenin kamu?",
    "Pernah ngerasa kalau bukan dia, mungkin kamu nggak akan sekuat sekarang?",
    "Pernah memendam rahasia yang kalau diceritakan mungkin mengubah cara dia melihatmu?",
    "Pernah pengen kembali ke hari pertama kalian bertemu hanya untuk ngerasain deg-degan itu lagi?",
    "Pernah ngerasa lebih nyaman diam bersama dia daripada rame-rame sama orang lain?",
    "Pernah bilang \"aku nggak butuh siapa-siapa\" padahal sebenarnya kamu butuh banget?",
    "Pernah ngerasa waktu terlalu cepat berlalu setiap kali lagi bareng dia?",
    "Pernah mikir kalian ketemu di waktu yang salah, lalu kemudian merasa kebetulan itu tepat?",
    "Pernah berharap bisa menghentikan waktu pas lagi ngobrol sama dia sampai larut malam?",
    "Pernah ngerasa bahagia banget dan tiba-tiba takut kehilangan semuanya?"
  ];
  const ROUNDS = 10, TLIM = 20000, REVEAL = 4500;
  const OKS = ['Kompak banget! 😍', 'Satu frekuensi! 💞', 'Cocok parah! 🥰', 'Pikirannya sama, nih! ✨', 'Jodoh kali ya 😳', 'Sehati! 💘', 'Kalian ini kembar beda ibu 😂', 'Telepati level dewa 🔮', 'Aduh, sama-sama gila ya 🤣', 'Sama-sama ngaku, mantap! 🤝'];
  const NOS = ['Beda dunia, tapi lucu 😆', 'Ketahuan nih bedanya 😏', 'Ada yang bohong? 👀', 'Wah, rahasia terbongkar! 🙈', 'Nggak apa-apa, saling melengkapi 😌', 'Satu jujur, satu... diplomatis 😂', 'Waduh, perlu sidang nih ⚖️', 'Ini bahan ngobrol sampai subuh 🌙', 'Plot twist! 😱'];
  const pick = a => a[Math.floor(Math.random() * a.length)];

  // ---------- state ----------
  const S = {
    open: false, phase: 'idle',                  // idle | wait | joining | ask | reveal | end
    ov: null, invite: null, opp: null, role: 0, names: ['', ''], order: [], r: 0, score: 0, hist: [],
    mine: null, oppAns: {}, tEnd: 0, nextAt: 0, lastMsg: 0, waitT: 0, joinT: 0, note: '', seen: {}, verdict: '', _n: -1
  };
  const inGame = () => S.phase === 'ask' || S.phase === 'reveal';

  // ---------- UI ----------
  const css = document.createElement('style');
  css.textContent = `
  #pn{position:fixed;inset:0;z-index:2147482000;display:none;align-items:center;justify-content:center;padding:max(12px,env(safe-area-inset-top)) 12px max(12px,env(safe-area-inset-bottom));background:radial-gradient(120% 90% at 50% 0%,#3a1233 0%,#1a0a1d 50%,#0b0510 100%);color:#fff;font-family:inherit;-webkit-user-select:none;user-select:none;overflow:auto}
  #pn.on{display:flex}
  .pn-box{width:min(100%,520px);max-height:100%;display:flex;flex-direction:column;gap:12px;margin:auto}
  .pn-top{display:flex;align-items:center;gap:10px}
  .pn-top .t{flex:1;font-size:1.05rem;font-weight:800;letter-spacing:.01em}
  .pn-top .r{font-size:.78rem;font-weight:700;color:#f5b5d6;padding:5px 11px;border-radius:999px;background:rgba(255,120,190,.14);border:1px solid rgba(255,150,205,.3)}
  .pn-x{width:36px;height:36px;border-radius:12px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.07);color:#fff;font-size:15px;cursor:pointer;padding:0}
  .pn-sc{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 14px;border-radius:16px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1)}
  .pn-sc .hs{display:flex;gap:3px;font-size:15px;flex-wrap:wrap}.pn-sc .hs i{font-style:normal;filter:grayscale(1) opacity(.35);transition:.3s}.pn-sc .hs i.on{filter:none;transform:scale(1.15)}
  .pn-sc b{font-size:.95rem;color:#ffc2dd;white-space:nowrap}
  .pn-bar{height:6px;border-radius:99px;background:rgba(255,255,255,.1);overflow:hidden;visibility:hidden}.pn-bar.on{visibility:visible}
  .pn-bar i{display:block;height:100%;width:100%;border-radius:99px;background:linear-gradient(90deg,#ff7ec0,#ffb3d6)}
  .pn-card{position:relative;padding:22px 18px;border-radius:24px;background:linear-gradient(160deg,rgba(255,120,190,.16),rgba(150,100,255,.1));border:1px solid rgba(255,150,205,.28);box-shadow:0 18px 50px -20px rgba(255,100,180,.5);text-align:center;display:flex;flex-direction:column;gap:14px;align-items:center;justify-content:center;min-height:300px;overflow:hidden}
  .pn-card h3{font-size:1.2rem;font-weight:800;line-height:1.4;color:#ffe0f0}
  .pn-card p{font-size:.88rem;line-height:1.55;color:#d6c3d0;max-width:36ch}
  .pn-q{font-size:1.28rem;font-weight:800;line-height:1.45;color:#fff;max-width:30ch}
  .pn-tag{font-size:.7rem;font-weight:800;letter-spacing:.14em;color:#ff9fcc}
  .pn-ans{display:grid;grid-template-columns:1fr 1fr;gap:10px;width:100%}
  .pn-b{min-height:74px;border-radius:20px;border:2px solid;font-size:.98rem;font-weight:800;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;color:#fff;padding:8px}
  .pn-b span{font-size:1.5rem}
  .pn-b.y{border-color:#ff8fc4;background:linear-gradient(160deg,rgba(255,110,180,.35),rgba(255,110,180,.12))}
  .pn-b.n{border-color:#9db4ff;background:linear-gradient(160deg,rgba(120,150,255,.3),rgba(120,150,255,.1))}
  .pn-b:active{transform:scale(.96)}.pn-b.sel{box-shadow:0 0 0 3px rgba(255,255,255,.55)}.pn-b:disabled{opacity:.55}.pn-b:disabled.sel{opacity:1}
  .pn-btn{height:46px;padding:0 24px;border-radius:999px;border:0;font-weight:800;font-size:.9rem;color:#2a0f24;background:linear-gradient(100deg,#ff9ad5,#ffc2e0);cursor:pointer}
  .pn-btn.alt{background:rgba(255,255,255,.1);color:#fff;border:1px solid rgba(255,255,255,.2)}
  .pn-row{display:flex;gap:10px;flex-wrap:wrap;justify-content:center}
  .pn-ppl{display:flex;gap:10px}
  .pn-pp{flex:1;min-width:0;padding:10px 12px;border-radius:16px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1);font-size:.82rem;font-weight:700;display:flex;align-items:center;justify-content:space-between;gap:8px}
  .pn-pp b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pn-pp small{font-size:.72rem;color:#a89aa4;white-space:nowrap}.pn-pp small.ok{color:#7ef0c0}
  .pn-rv{display:grid;grid-template-columns:1fr 1fr;gap:10px;width:100%}
  .pn-rv div{padding:12px 8px;border-radius:18px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.14);display:flex;flex-direction:column;gap:5px;min-width:0}
  .pn-rv small{font-size:.74rem;color:#c9b6c3;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pn-rv b{font-size:1rem}
  .pn-rv .y b{color:#ff9fcc}.pn-rv .n b{color:#a9bcff}
  .pn-vd{font-size:1.15rem;font-weight:800;color:#ffe0f0}.pn-vd.ok{color:#ffd1e6;text-shadow:0 0 16px rgba(255,120,190,.8)}
  .pn-pct{font-size:3rem;font-weight:900;line-height:1;background:linear-gradient(100deg,#ff7ec0,#ffd0e6);-webkit-background-clip:text;background-clip:text;color:transparent}
  .pn-rc{width:100%;max-height:170px;overflow-y:auto;text-align:left;display:flex;flex-direction:column;gap:6px}
  .pn-rc div{display:flex;gap:8px;font-size:.78rem;line-height:1.35;color:#e5d6df;padding:7px 10px;border-radius:12px;background:rgba(255,255,255,.06)}
  .pn-fl{position:absolute;bottom:-30px;font-size:22px;pointer-events:none;animation:pnUp 2.2s ease-out forwards}
  @keyframes pnUp{0%{transform:translateY(0) scale(.6);opacity:0}15%{opacity:1}100%{transform:translateY(-330px) scale(1.2);opacity:0}}
  @media (max-height:640px){.pn-card{min-height:240px;padding:16px 14px}.pn-q{font-size:1.1rem}.pn-b{min-height:62px}}
  #pn-card{display:flex;align-items:center;gap:14px;padding:14px 16px;border-radius:20px;background:linear-gradient(110deg,rgba(255,110,170,.2),rgba(170,120,255,.1));border:1px solid rgba(255,140,200,.35)}
  #pn-card.pulse{animation:pnp 1.1s ease-in-out infinite}@keyframes pnp{50%{box-shadow:0 0 0 6px rgba(255,140,200,.2)}}
  #pn-card .ic{flex:none;width:46px;height:46px;border-radius:14px;display:grid;place-items:center;font-size:24px;background:linear-gradient(120deg,#ff6fae,#c58bff)}
  #pn-card .tx{flex:1;min-width:0}#pn-card .tx b{display:block;font-size:.95rem;color:#fff}#pn-card .tx small{display:block;margin-top:2px;font-size:.74rem;color:#a1a1ab;line-height:1.4}
  #pn-card button{flex:none;height:38px;padding:0 18px;border-radius:999px;border:0;font-weight:800;font-size:.8rem;color:#2a0f24;background:linear-gradient(100deg,#ff9ad5,#d9bcff);cursor:pointer}`;
  document.head.appendChild(css);

  const ui = document.createElement('div');
  ui.id = 'pn';
  ui.innerHTML =
    '<div class="pn-box"><div class="pn-top"><div class="t">💞 Pernah Nggak?</div><div class="r" id="pn-r">0/' + ROUNDS + '</div><button class="pn-x" id="pn-x" type="button" aria-label="Tutup">✕</button></div>' +
    '<div class="pn-sc"><div class="hs" id="pn-hs"></div><b id="pn-sv">Match 0</b></div>' +
    '<div class="pn-bar" id="pn-bar"><i></i></div>' +
    '<div class="pn-card" id="pn-cd"></div>' +
    '<div class="pn-ppl" id="pn-pp"></div></div>';
  document.body.appendChild(ui);
  const cd = $('pn-cd');
  $('pn-hs').innerHTML = Array.from({ length: ROUNDS }, () => '<i>❤️</i>').join('');

  const btn = (a, label, alt) => '<button type="button" class="pn-btn ' + (alt ? 'alt' : '') + '" data-a="' + a + '">' + label + '</button>';
  function chips() {
    if (!S.opp || !inGame()) { $('pn-pp').innerHTML = ''; return; }
    const meA = S.mine !== null, opA = S.oppAns[S.r] !== undefined, ask = S.phase === 'ask';
    $('pn-pp').innerHTML =
      '<div class="pn-pp"><b>' + esc(myName()) + ' (kamu)</b><small class="' + (meA ? 'ok' : '') + '">' + (ask ? (meA ? '✓ sudah' : 'mikir…') : 'selesai') + '</small></div>' +
      '<div class="pn-pp"><b>' + esc(S.opp.name) + '</b><small class="' + (opA ? 'ok' : '') + '">' + (ask ? (opA ? '✓ sudah' : 'mikir…') : 'selesai') + '</small></div>';
  }
  function head() {
    const n = S.hist.length;
    $('pn-r').textContent = (S.phase === 'end' ? ROUNDS : Math.min(ROUNDS, S.r + 1)) + '/' + ROUNDS;
    $('pn-sv').textContent = 'Match ' + S.score;
    const hs = $('pn-hs').children; for (let i = 0; i < hs.length; i++) hs[i].className = i < n && S.hist[i].match ? 'on' : '';
    $('pn-bar').classList.toggle('on', S.phase === 'ask');
  }
  const ansLabel = v => v === 1 ? 'PERNAH' : v === 0 ? 'TIDAK PERNAH' : 'TIDAK JAWAB';
  function render() {
    let h = '';
    const n = peerOpen().length;
    if (S.ov === 'confirm') h = '<h3>Keluar dari game?</h3><p>Permainan berhenti untuk kalian berdua.</p><div class="pn-row">' + btn('stay', 'Lanjut main') + btn('quit', 'Keluar', 1) + '</div>';
    else if (S.phase === 'ask') {
      const m = S.mine;
      h = '<div class="pn-tag">PERTANYAAN ' + (S.r + 1) + '</div><div class="pn-q">' + esc(Q[S.order[S.r]]) + '</div>' +
        '<div class="pn-ans"><button type="button" class="pn-b y' + (m === 1 ? ' sel' : '') + '" data-a="y"' + (m !== null ? ' disabled' : '') + '><span>🙋</span>PERNAH</button>' +
        '<button type="button" class="pn-b n' + (m === 0 ? ' sel' : '') + '" data-a="n"' + (m !== null ? ' disabled' : '') + '><span>🙅</span>TIDAK PERNAH</button></div>' +
        '<p id="pn-wt" style="min-height:1.4em">' + (m !== null ? 'Menunggu ' + esc(S.opp.name) + '…' : 'Jawab jujur ya, jawabannya baru kelihatan setelah dua-duanya memilih') + '</p>';
    } else if (S.phase === 'reveal') {
      const hh = S.hist[S.hist.length - 1];
      h = '<div class="pn-tag">JAWABAN KALIAN</div><div class="pn-q" style="font-size:1rem">' + esc(hh.q) + '</div>' +
        '<div class="pn-rv"><div class="' + (hh.mine === 1 ? 'y' : 'n') + '"><small>' + esc(myName()) + '</small><b>' + ansLabel(hh.mine) + '</b></div>' +
        '<div class="' + (hh.theirs === 1 ? 'y' : 'n') + '"><small>' + esc(S.opp.name) + '</small><b>' + ansLabel(hh.theirs) + '</b></div></div>' +
        '<div class="pn-vd ' + (hh.match ? 'ok' : '') + '">' + (hh.match ? 'COCOK! +1 ❤️' : 'Beda jawaban') + '</div><p>' + esc(S.verdict) + '</p>';
    } else if (S.phase === 'end') {
      if (S.invite) h = '<h3>Main lagi?</h3><p>' + esc(S.invite.name) + ' mengajak main Pernah Nggak? lagi.</p><div class="pn-row">' + btn('acc', 'Terima') + btn('close', 'Tutup', 1) + '</div>';
      else {
        const pct = Math.round(S.score / ROUNDS * 100);
        const lbl = pct >= 80 ? 'Soulmate banget! 💞' : pct >= 60 ? 'Cocok banget, nih! 🥰' : pct >= 40 ? 'Lumayan! Masih banyak yang bisa dikulik 😉' : 'Beda banget, tapi justru seru 😂';
        h = '<div class="pn-tag">HASIL KECOCOKAN</div><div class="pn-pct">' + pct + '%</div><h3>' + lbl + '</h3>' + (S.note ? '<p>' + esc(S.note) + '</p>' : '') +
          '<div class="pn-rc">' + S.hist.map(x => '<div><span>' + (x.match ? '❤️' : '💔') + '</span><span>' + esc(x.q) + '</span></div>').join('') + '</div>' +
          '<div class="pn-row">' + btn('inv', 'Main lagi') + btn('close', 'Tutup', 1) + '</div>';
      }
    } else if (S.phase === 'wait') h = '<h3>Menunggu…</h3><p>Ajakan terkirim. Menunggu pasanganmu menerima.</p><div class="pn-row">' + btn('cancel', 'Batal', 1) + '</div>';
    else if (S.phase === 'joining') h = '<h3>Menyambung…</h3><p>Bersiap masuk ke permainan.</p>';
    else if (S.invite) h = '<h3>Ajakan main!</h3><p>' + esc(S.invite.name) + ' mengajak main Pernah Nggak? Jawab sama, dapat poin bareng.</p><div class="pn-row">' + btn('acc', 'Terima') + btn('close', 'Nanti', 1) + '</div>';
    else if (!n) h = '<h3>Belum ada pasangan main</h3><p>Masuk room bareng dulu, lalu ajak temanmu atau pasanganmu.</p><div class="pn-row">' + btn('close', 'Tutup', 1) + '</div>';
    else h = '<div style="font-size:42px">💞</div><h3>Pernah Nggak?</h3><p>Jawab ' + ROUNDS + ' pertanyaan romantis dan lucu: Pernah atau Tidak Pernah. Jawaban yang sama = dapat poin bareng. Seberapa cocok kalian?</p><div class="pn-row">' + btn('inv', 'Ajak main') + btn('close', 'Tutup', 1) + '</div>';
    cd.innerHTML = h; head(); chips();
    if (S.phase === 'ask') {
      const bar = $('pn-bar').firstChild, left = Math.max(0, S.tEnd - performance.now());
      bar.style.transition = 'none'; bar.style.width = (left / TLIM * 100) + '%';
      if (S.mine === null) requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.transition = 'width ' + left + 'ms linear'; bar.style.width = '0%'; }));
    }
    if (S.phase === 'reveal' && S.hist[S.hist.length - 1].match) hearts();
  }
  function hearts() {
    for (let i = 0; i < 12; i++) {
      const s = document.createElement('span'); s.className = 'pn-fl'; s.textContent = pick(['❤️', '💖', '💗', '💘', '✨']);
      s.style.left = (6 + Math.random() * 86) + '%'; s.style.animationDelay = (Math.random() * 0.6) + 's'; cd.appendChild(s); setTimeout(() => s.remove(), 3200);
    }
  }
  cd.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a;
    if (a === 'y') answer(1); else if (a === 'n') answer(0);
    else if (a === 'inv') invite(); else if (a === 'acc') accept();
    else if (a === 'cancel') { send({ k: 'cx' }); S.phase = 'idle'; render(); }
    else if (a === 'close') { if (S.invite && S.phase === 'end') S.invite = null; closeGame(true); }
    else if (a === 'stay') { S.ov = null; render(); } else if (a === 'quit') closeGame(true);
  });

  // ---------- jalannya game ----------
  function invite() { send({ k: 'inv', n: myName() }); S.phase = 'wait'; S.waitT = performance.now() + 25000; S.invite = null; render(); }
  function accept() { const iv = S.invite; if (!iv) return; send({ k: 'acc', to: iv.id, n: myName() }); S.phase = 'joining'; S.joinT = performance.now() + 5000; render(); }
  function begin(oppId, oppName, role, seed) {
    S.opp = { id: oppId, name: String(oppName || 'Pasangan').slice(0, 14) }; S.role = role; S.names[role] = myName(); S.names[1 - role] = S.opp.name;
    const rnd = mulberry(seed >>> 0), idx = Q.map((_, i) => i);
    for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = idx[i]; idx[i] = idx[j]; idx[j] = t; }
    S.order = idx.slice(0, ROUNDS); S.r = 0; S.score = 0; S.hist = []; S.oppAns = {}; S.invite = null; S.note = ''; S.ov = null; S.lastMsg = performance.now();
    S.open = true; ui.classList.add('on'); ask();
  }
  function ask() { S.mine = null; S.phase = 'ask'; S.tEnd = performance.now() + TLIM; S.ov = null; render(); check(); }
  function answer(v) {
    if (S.phase !== 'ask' || S.mine !== null) return;
    S.mine = v; send({ k: 'ans', to: S.opp.id, r: S.r, a: v }); render(); check();
  }
  function check() {
    if (S.phase !== 'ask' || S.mine === null || S.oppAns[S.r] === undefined) return;
    const th = S.oppAns[S.r], m = S.mine, match = m >= 0 && th >= 0 && m === th;
    if (match) S.score++;
    S.hist.push({ q: Q[S.order[S.r]], mine: m, theirs: th, match });
    S.verdict = match ? pick(OKS) : pick(NOS); S.phase = 'reveal'; S.nextAt = performance.now() + REVEAL; render();
  }
  function finishGame(note) { S.phase = 'end'; S.note = note || ''; S.ov = null; render(); }
  setInterval(() => {
    if (!S.open) return; const now = performance.now();
    if (S.phase === 'ask') {
      if (S.mine === null && now >= S.tEnd) answer(-1);
      const w = $('pn-wt'); if (w && S.mine === null) w.textContent = 'Sisa ' + Math.max(0, Math.ceil((S.tEnd - now) / 1000)) + ' detik';
    } else if (S.phase === 'reveal' && now >= S.nextAt) { if (S.r + 1 >= ROUNDS) finishGame(); else { S.r++; ask(); } }
    if (inGame()) {
      send({ k: 'hb', to: S.opp.id });
      if (now - S.lastMsg > 12000) { finishGame('Koneksi pasanganmu terputus.'); toast('Koneksi pasangan terputus'); }
    }
    if (S.phase === 'wait' && now > S.waitT) { S.phase = 'idle'; render(); }
    if (S.phase === 'joining' && now > S.joinT) { S.phase = 'idle'; toast('Ajakan sudah kedaluwarsa'); render(); }
    const pn = peerOpen().length; if (pn !== S._n) { S._n = pn; if (S.phase === 'idle') render(); }
  }, 1000);

  // ---------- buka / tutup ----------
  function openGame(auto) {
    S.open = true; ui.classList.add('on');
    if (S.phase !== 'idle' && S.phase !== 'end' && S.phase !== 'wait' && S.phase !== 'joining' && !inGame()) S.phase = 'idle';
    render(); if (auto && S.invite && (S.phase === 'idle' || S.phase === 'end')) accept();
  }
  function closeGame(force) {
    if (!S.open) return;
    if (!force && (inGame() || S.ov === 'confirm')) { S.ov = 'confirm'; render(); return; }
    if (inGame() && S.opp) send({ k: 'bye', to: S.opp.id });
    if (S.phase === 'wait') send({ k: 'cx' });
    S.open = false; S.phase = 'idle'; S.ov = null; S.opp = null; S.note = ''; S.hist = []; S.score = 0; S.oppAns = {};
    ui.classList.remove('on'); refreshCard();
  }
  window.lnPernahBack = () => { if (!S.open) return false; if (S.ov === 'confirm') { S.ov = null; render(); } else closeGame(false); return true; };
  $('pn-x').addEventListener('click', () => closeGame(false));
  window.addEventListener('keydown', e => {
    if (!S.open) return;
    if (e.key === 'Escape') { e.preventDefault(); window.lnPernahBack(); }
    else if (S.phase === 'ask' && (e.key === 'y' || e.key === 'Y')) answer(1);
    else if (S.phase === 'ask' && (e.key === 'n' || e.key === 'N')) answer(0);
  }, true);

  // ---------- jaringan ----------
  window.lnPernahRecv = function (d) {
    if (!d || d.from === myId()) return;
    const now = performance.now(), mine = !d.to || d.to === myId();
    if (d.k === 'inv') {
      if (S.phase === 'idle' || S.phase === 'end') {
        S.invite = { id: d.from, name: String(d.n || 'Teman').slice(0, 14), at: now };
        toast('💞 ' + S.invite.name + ' mengajak main Pernah Nggak? Buka card di room'); if (S.open) render(); refreshCard();
      }
      return;
    }
    if (d.k === 'cx') { if (S.invite && S.invite.id === d.from) { S.invite = null; if (S.open) render(); refreshCard(); } return; }
    if (d.k === 'acc') { if (mine && S.phase === 'wait') { const seed = (Math.random() * 4294967295) >>> 0; send({ k: 'beg', to: d.from, seed, n: myName() }); begin(d.from, d.n, 0, seed); } return; }
    if (d.k === 'beg') { if (mine && S.phase === 'joining') begin(d.from, d.n, 1, d.seed); return; }
    if (d.k === 'hb' && !mine) { S.seen[d.from] = now; return; }
    if (!mine || !S.opp || d.from !== S.opp.id) return;
    S.lastMsg = now;
    if (d.k === 'ans') { const r = d.r | 0, a = d.a === 1 ? 1 : d.a === 0 ? 0 : -1; if (r >= S.r && r < ROUNDS && S.oppAns[r] === undefined) { S.oppAns[r] = a; if (S.phase === 'ask' && r === S.r) { chips(); check(); } } }
    else if (d.k === 'bye') { if (inGame()) { finishGame('Pasanganmu keluar dari game.'); toast('Pasangan keluar dari game'); } }
  };
  window.addEventListener('pagehide', () => { if (inGame() && S.opp) send({ k: 'bye', to: S.opp.id }); });

  // ---------- kartu masuk di dalam room ----------
  const busy = () => { const t = performance.now(); return Object.keys(S.seen).some(id => t - S.seen[id] < 4000); };
  function refreshCard() {
    const c = $('pn-card'); if (!c) return;
    if (S.invite && performance.now() - S.invite.at > 30000 && S.phase === 'idle') S.invite = null;
    const tx = c.querySelector('small'), bt = c.querySelector('button'), on = inGame() || S.phase === 'wait' || S.phase === 'joining';
    if (on) { tx.textContent = 'Game sedang berjalan.'; bt.textContent = 'Lanjut'; }
    else if (S.invite) { tx.textContent = S.invite.name + ' mengajak main Pernah Nggak?'; bt.textContent = 'Gabung'; }
    else if (busy()) { tx.textContent = 'Temanmu lagi main. Tunggu selesai ya.'; bt.textContent = 'Ajak'; }
    else { tx.textContent = 'Pernah atau tidak pernah? Jawaban sama dapat poin, lihat seberapa cocok.'; bt.textContent = 'Main'; }
    c.classList.toggle('pulse', !on && !!S.invite);
  }
  function ensureCard() {
    if ($('pn-card')) { refreshCard(); return; }
    const ra = $('room-active-area'); if (!ra || !ra.firstElementChild) return;
    const c = document.createElement('div'); c.id = 'pn-card';
    c.innerHTML = '<span class="ic">💞</span><span class="tx"><b>Pernah Nggak?</b><small></small></span><button type="button">Main</button>';
    const ref = $('fl-card') || $('ld-card') || ra.firstElementChild; ref.insertAdjacentElement('afterend', c);
    c.querySelector('button').addEventListener('click', () => openGame(!!S.invite));
    refreshCard();
  }
  setInterval(ensureCard, 1500); ensureCard();
})();
