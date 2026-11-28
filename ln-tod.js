/* LNMusic — Jujur atau Tantang (Truth or Dare) khusus pasangan LDR di dalam room Bareng.
   Giliran bergantian: pemain yang gilirannya memutar roda -> dapat JUJUR (pertanyaan) atau TANTANGAN.
   50 pertanyaan Jujur + 30 Tantangan seputar LDR. Hasil putaran disinkronkan ke kedua sisi.
   Memakai koneksi room (PeerJS) yang sudah ada: pesan type "TOD" otomatis diteruskan host ke semua peserta. */
(function () {
  'use strict';
  if (window.__lnTod) return; window.__lnTod = 1;

  const $ = id => document.getElementById(id);
  const peerOpen = () => { try { return connections.filter(c => c.open); } catch (e) { return []; } };
  const myId = () => { try { return peer.id || ''; } catch (e) { return ''; } };
  const myName = () => { try { return String(myDisplayName || 'Pemain').slice(0, 14); } catch (e) { return 'Pemain'; } };
  const toast = t => { try { showToast(t); } catch (e) {} };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const send = m => { m.type = 'TOD'; m.from = myId(); peerOpen().forEach(c => { try { c.send(m); } catch (e) {} }); };
  const rint = n => Math.floor(Math.random() * n);

  // ---------- 50 pertanyaan JUJUR (seputar LDR) ----------
  const TRUTH = [
    'Apa momen paling kamu kangenin dari dia sejak LDR?',
    'Kapan terakhir kali kamu nangis karena kangen dia?',
    'Hal kecil apa dari dia yang bikin kamu senyum-senyum sendiri?',
    'Apa hal tersulit dari menjalani LDR menurut kamu?',
    'Pernah nggak kamu ngerasa mau nyerah sama LDR ini? Kapan?',
    'Apa sih dari hidup kita yang nggak akan kamu ganti sama apa pun juga?',
    'Hal pertama apa yang bakal kamu lakuin begitu ketemu dia langsung?',
    'Apa yang paling kamu rindukan: suaranya, tawanya, atau pelukannya?',
    'Pernah cemburu waktu dia cerita soal teman lawan jenisnya? Ceritain!',
    'Apa kebiasaan dia yang diam-diam kamu kangenin?',
    'Gimana perasaan kamu waktu pertama kali tahu kita bakal LDR?',
    'Apa yang bikin kamu tetap yakin sama hubungan ini?',
    'Pernah nggak kamu pura-pura baik-baik aja padahal lagi kangen berat?',
    'Apa mimpi kamu tentang hari pertama kita nggak LDR lagi?',
    'Lagu apa yang selalu bikin kamu inget dia?',
    'Apa yang paling bikin kamu insecure di hubungan jarak jauh ini?',
    'Kalau bisa teleportasi sekarang juga, kamu mau ngajak dia ke mana?',
    'Pernah nggak kamu ngecek jam di kota dia berkali-kali dalam sehari?',
    'Apa momen paling lucu yang pernah terjadi waktu kita video call?',
    'Apa hal yang pengen kamu bilang ke dia tapi belum berani?',
    'Hal apa dari dia yang paling bikin kamu bangga?',
    'Kapan kamu sadar kalau kamu benar-benar sayang dia?',
    'Pernah nggak kamu ngambek karena dia telat balas chat? Jujur!',
    'Apa yang kamu lakuin biar rasa kangen sedikit berkurang?',
    'Kalau kita ketemu besok, kamu bakal pakai baju apa dan kenapa?',
    'Apa ketakutan terbesar kamu soal LDR ini?',
    'Hal paling romantis apa yang pernah dia lakuin walau dari jauh?',
    'Pernah nggak kamu mimpiin dia lalu paginya kangen banget?',
    'Apa yang bikin kamu paling semangat tiap kali nunggu jadwal telepon?',
    'Menurut kamu, apa kelebihan LDR dibanding pacaran biasa?',
    'Apa yang pertama kali bikin kamu jatuh hati sama dia?',
    'Kalau dia ada di sampingmu sekarang, apa yang pengen kamu bilang?',
    'Pernah nggak kamu diam-diam nyimpen screenshot chat atau foto dia? Alasannya?',
    'Apa yang paling kamu syukuri dari hubungan kita?',
    'Kebiasaan jelek apa dari kamu yang pengen kamu perbaiki demi dia?',
    'Gimana bayangan kamu tentang kencan pertama kita nanti?',
    'Pernah nggak kamu bete karena beda zona waktu? Cerita dong!',
    'Apa hal paling nekat yang pernah kamu pikirin demi ketemu dia?',
    'Apa momen yang paling bikin kamu baper selama kita LDR?',
    'Kalau kita punya satu hari penuh bareng, kamu mau ngapain aja?',
    'Apa hal yang bikin kamu merasa dekat sama dia padahal jauh?',
    'Pernah nggak kamu ngerasa kesepian walau lagi ramai? Kapan?',
    'Apa yang kamu pelajari tentang diri sendiri selama menjalani LDR?',
    'Makanan apa yang pengen banget kamu makan bareng dia nanti?',
    'Apa nama panggilan dari dia yang paling kamu suka, dan kenapa?',
    'Apa janji yang pengen kamu buat ke dia hari ini?',
    'Pernah nggak kamu pura-pura tegar waktu dia harus tutup telepon duluan?',
    'Apa hal paling manis yang pernah dia bilang ke kamu?',
    'Kalau kamu bisa ngasih dia satu hadiah sekarang, apa itu?',
    'Berapa kali sehari kira-kira kamu mikirin dia? Jujur!',
    'Apa rencana kamu buat bikin hubungan ini makin kuat?',
    'Apa pesan buat dia yang pengen kamu bilang sekarang juga?'
  ];

  // ---------- 30 TANTANGAN (aman, lucu & romantis) ----------
  const DARE = [
    'Kirim voice note 10 detik bilang "aku kangen kamu" dengan gaya paling lebay!',
    'Nyanyiin satu bait lagu cinta favoritmu buat dia sekarang juga!',
    'Tunjukin isi kamar atau meja kerjamu lewat kamera selama 10 detik.',
    'Bikin gombalan paling receh yang kamu bisa, dia boleh kasih nilai 1-10!',
    'Kasih tiga alasan kenapa kamu bangga punya dia, tanpa mikir lama!',
    'Tirukan suara atau gaya bicara dia sebaik mungkin!',
    'Kirim foto selfie dengan ekspresi paling lucu kamu sekarang.',
    'Bilang "aku sayang kamu" dalam tiga bahasa berbeda!',
    'Ceritain kenangan pertama kalian ketemu dalam waktu 30 detik.',
    'Buat puisi singkat 4 baris tentang dia, spontan!',
    'Peragakan gaya "kiss bye" ke kamera paling dramatis.',
    'Sebutin 5 hal yang kamu suka dari dia dalam 15 detik!',
    'Tunjukin foto terlucu atau tergemas dia yang kamu simpan di galeri.',
    'Joget 15 detik di depan kamera, dia yang tentuin lagunya!',
    'Tulis nama panggilan baru buat dia dan jelaskan alasannya.',
    'Janji satu hal manis yang bakal kamu lakuin pas kalian ketemu nanti.',
    'Pura-pura jadi pembawa acara dan perkenalkan dia sebagai pasangan terbaik sedunia!',
    'Kirim emoji yang menggambarkan perasaanmu hari ini, lalu jelaskan.',
    'Ceritain hal memalukan yang pernah kamu lakuin di depan dia.',
    'Bikin slogan iklan buat hubungan LDR kalian!',
    'Tatap kamera selama 10 detik tanpa ketawa sambil bilang kamu sayang dia.',
    'Gambar wajah dia di kertas dalam 30 detik, lalu tunjukin ke kamera!',
    'Rekam salam selamat pagi paling manis untuk dia besok pagi.',
    'Bikin rencana kencan impian kalian dalam 1 menit, harus kompak!',
    'Bacakan chat paling manis darinya yang masih kamu ingat.',
    'Peluk bantal atau boneka, anggap itu dia, lalu bilang sesuatu yang manis!',
    'Sebutin 3 hal yang pengen kalian lakuin bareng setelah LDR berakhir.',
    'Bikin permohonan maaf paling dramatis untuk kesalahan kecilmu ke dia.',
    'Ucapkan "aku bangga sama kamu" sambil sebutkan satu pencapaian dia.',
    'Bikin yel-yel atau jingle singkat untuk hubungan kalian!'
  ];

  const TAUNT = {
    j: ['Jawab jujur ya, ini bukan ujian! 💬', 'Hati-hati, jawabannya bikin baper 🥹', 'Pasangan lagi dengerin lho 👀', 'Jujur itu romantis 💗'],
    t: ['Gas, jangan malu-malu! 🔥', 'Pasangan siap nonton 🎬', 'Tantangan diterima? 😏', 'Yang penting seru! 🎉']
  };
  const pick = a => a[rint(a.length)];

  // ---------- state ----------
  const S = {
    open: false, phase: 'idle',                  // idle | wait | joining | wheel | spin | result | end
    ov: null, invite: null, opp: null, role: 0, turn: 0, rid: 0, cur: null, used: { j: [], t: [] },
    lastMsg: 0, waitT: 0, joinT: 0, rot: 0, seen: {}, _n: -1, rounds: 0, pickOpen: true, spinTO: 0
  };
  const inGame = () => S.phase === 'wheel' || S.phase === 'spin' || S.phase === 'result';
  const myTurn = () => S.turn === S.role;
  const turnName = () => myTurn() ? myName() : (S.opp ? S.opp.name : '');

  // ---------- UI ----------
  const css = document.createElement('style');
  css.textContent = `
  #td{position:fixed;inset:0;z-index:2147482000;display:none;flex-direction:column;padding:max(14px,env(safe-area-inset-top)) 16px max(18px,env(safe-area-inset-bottom));background:#0a0a0b;color:#fff;font-family:inherit;-webkit-user-select:none;user-select:none;overflow:auto}
  #td.on{display:flex}
  .td-top{display:flex;align-items:center;gap:10px;width:min(100%,720px);margin:0 auto;padding:6px 0}
  .td-x{display:flex;align-items:center;gap:8px;background:none;border:0;color:#b9b9c2;font-size:1rem;font-weight:600;cursor:pointer;padding:6px 4px;flex:none}
  .td-x:active{opacity:.6}
  .td-t{flex:1;text-align:center;font-size:1.02rem;font-weight:700}
  .td-ch{flex:none;display:flex;align-items:center;gap:8px;padding:8px 14px;border-radius:999px;background:#18181b;border:1px solid #2a2a30;font-size:.82rem;font-weight:700;color:#e6e6ec;max-width:42vw;overflow:hidden;white-space:nowrap}
  .td-ch i{width:8px;height:8px;border-radius:50%;background:#8a8a94;flex:none}.td-ch.me i{background:#22d36a;box-shadow:0 0 8px #22d36a}
  .td-ch span{overflow:hidden;text-overflow:ellipsis}
  .td-main{flex:1;width:min(100%,720px);margin:0 auto;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:28px;min-height:0}
  .td-wheelbox{position:relative;width:min(78vw,340px);aspect-ratio:1}
  .td-pin{position:absolute;left:50%;top:-14px;transform:translateX(-50%);z-index:3;width:34px;height:44px;filter:drop-shadow(0 4px 8px rgba(0,0,0,.6))}
  .td-ring{position:absolute;inset:0;border-radius:50%;padding:10px;background:#1f1f23;box-shadow:0 0 0 1px #2c2c33,0 30px 80px -30px rgba(255,255,255,.1)}
  .td-wheel{position:relative;width:100%;height:100%;border-radius:50%;overflow:hidden;background:linear-gradient(#f4f4f5 50%,#1c1c1f 50%);transition:transform 3.6s cubic-bezier(.12,.72,.1,1)}
  .td-half{position:absolute;left:0;right:0;height:50%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px}
  .td-half.u{top:0;color:#111}.td-half.d{bottom:0;color:#fff}
  .td-half b{font-size:clamp(1.1rem,5vw,1.5rem);font-weight:800}.td-half span{font-size:clamp(1.7rem,8vw,2.4rem);line-height:1}
  .td-half.u{padding-bottom:26px}.td-half.d{padding-top:26px}
  .td-hub{position:absolute;left:50%;top:50%;width:26%;aspect-ratio:1;transform:translate(-50%,-50%);border-radius:50%;background:#1a1a1d;display:grid;place-items:center;font-size:1.9rem;box-shadow:0 0 0 6px #1f1f23;z-index:2}
  .td-btn{height:58px;min-width:210px;padding:0 34px;border-radius:999px;border:0;font-size:1.15rem;font-weight:800;color:#0a0a0b;background:#fff;cursor:pointer;font-family:inherit}
  .td-btn:active{transform:scale(.97)}.td-btn:disabled{opacity:.45;cursor:default}
  .td-btn.alt{background:#141417;color:#fff;border:1px solid #2a2a30;min-width:0;padding:0 26px;font-size:1rem}
  .td-hint{font-size:.9rem;color:#9a9aa5;text-align:center;line-height:1.5;max-width:32ch}
  .td-card{width:min(100%,640px);padding:30px 20px 22px;border-radius:34px;background:linear-gradient(#2a2a2e,#222226);border:1px solid #2f2f35;display:flex;flex-direction:column;align-items:center;gap:20px;box-shadow:0 30px 70px -40px #000}
  .td-kind{display:flex;flex-direction:column;align-items:center;gap:10px}
  .td-kind span{font-size:3rem;line-height:1}.td-kind b{font-size:1.15rem;font-weight:900;letter-spacing:.38em;padding-left:.38em}
  .td-q{width:100%;padding:34px 18px 22px;border-radius:26px;background:#131316;border:1px solid #232328;text-align:center;display:flex;flex-direction:column;gap:22px;align-items:center}
  .td-q p{font-size:clamp(1.25rem,5.2vw,1.75rem);font-weight:700;line-height:1.5;color:#fff}
  .td-q small{font-size:.86rem;color:#8d8d98}
  .td-pk{display:flex;align-items:center;justify-content:center;gap:10px;flex-wrap:wrap;color:#8d8d98;font-size:.95rem;text-align:center}
  .td-pk button{background:none;border:0;border-bottom:1px solid #6d6d78;color:#e6e6ec;font-size:.98rem;font-weight:600;padding:2px 0;cursor:pointer;font-family:inherit}
  .td-pk .xx{border:0;color:#8d8d98;font-size:1.05rem}
  .td-row{display:flex;gap:12px;flex-wrap:wrap;justify-content:center;width:100%}
  .td-row .td-btn{flex:1 1 auto}
  .td-ans{width:min(100%,640px);display:flex;gap:12px;margin-top:auto}
  .td-ans .td-btn{height:62px;min-width:0}.td-ans .td-btn:first-child{flex:1.7}.td-ans .td-btn.alt{flex:1}
  .td-pick{display:flex;gap:10px;width:100%;justify-content:center}
  .td-pick .td-btn{height:46px;min-width:0;padding:0 20px;font-size:.92rem}
  .td-box{width:min(100%,460px);padding:28px 22px;border-radius:30px;background:#18181b;border:1px solid #2a2a30;text-align:center;display:flex;flex-direction:column;gap:14px;align-items:center}
  .td-box h3{font-size:1.3rem;font-weight:800}.td-box p{font-size:.92rem;line-height:1.55;color:#a9a9b4}
  .td-tally{display:flex;gap:10px;width:100%}.td-tally div{flex:1;padding:12px;border-radius:18px;background:#131316;border:1px solid #232328;display:flex;flex-direction:column;gap:4px}
  .td-tally small{font-size:.74rem;color:#9a9aa5;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.td-tally b{font-size:1.3rem}
  @media (max-height:700px){.td-main{gap:16px}.td-wheelbox{width:min(62vw,270px)}.td-btn{height:50px}.td-q{padding:20px 14px 14px}}
  #td-card{display:flex;align-items:center;gap:14px;padding:14px 16px;border-radius:20px;background:linear-gradient(110deg,rgba(255,255,255,.1),rgba(255,120,80,.12));border:1px solid rgba(255,170,120,.35)}
  #td-card.pulse{animation:tdp 1.1s ease-in-out infinite}@keyframes tdp{50%{box-shadow:0 0 0 6px rgba(255,170,120,.22)}}
  #td-card .ic{flex:none;width:46px;height:46px;border-radius:14px;display:grid;place-items:center;font-size:24px;background:linear-gradient(120deg,#ff8a5c,#ff5f9e)}
  #td-card .tx{flex:1;min-width:0}#td-card .tx b{display:block;font-size:.95rem;color:#fff}#td-card .tx small{display:block;margin-top:2px;font-size:.74rem;color:#a1a1ab;line-height:1.4}
  #td-card button{flex:none;height:38px;padding:0 18px;border-radius:999px;border:0;font-weight:800;font-size:.8rem;color:#2a1209;background:linear-gradient(100deg,#ffb48f,#ff9ec4);cursor:pointer}`;
  document.head.appendChild(css);

  const ui = document.createElement('div');
  ui.id = 'td';
  ui.innerHTML =
    '<div class="td-top"><button class="td-x" id="td-x" type="button"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M5 5l14 14M19 5L5 19"/></svg>Keluar</button>' +
    '<div class="td-t">Jujur atau Tantang</div><div class="td-ch" id="td-ch"><i></i><span id="td-chn">—</span></div></div>' +
    '<div class="td-main" id="td-main"></div><div class="td-ans" id="td-ans" style="display:none"></div>';
  document.body.appendChild(ui);
  const main = $('td-main'), ans = $('td-ans');

  const PIN = '<svg class="td-pin" viewBox="0 0 34 44"><path d="M17 43C17 43 2 26 2 16a15 15 0 0130 0c0 10-15 27-15 27z" fill="#fff" stroke="#111" stroke-width="2.5"/><circle cx="17" cy="16" r="5" fill="#111"/></svg>';
  const btn = (a, label, alt, dis) => '<button type="button" class="td-btn' + (alt ? ' alt' : '') + '" data-a="' + a + '"' + (dis ? ' disabled' : '') + '>' + label + '</button>';

  function chip() {
    const ch = $('td-ch'), on = inGame() && S.opp;
    ch.style.visibility = on ? 'visible' : 'hidden';
    if (!on) return;
    ch.classList.toggle('me', myTurn());
    $('td-chn').textContent = 'Giliran ' + (myTurn() ? 'kamu' : turnName());
  }
  function wheelHTML(rot, trans) {
    return '<div class="td-wheelbox">' + PIN + '<div class="td-ring"><div class="td-wheel" id="td-wh" style="transform:rotate(' + rot + 'deg);' + (trans ? '' : 'transition:none') + '">' +
      '<div class="td-half u"><span>💭</span><b>Jujur</b></div><div class="td-half d"><b>Tantangan</b><span>🔥</span></div></div><div class="td-hub">❤️</div></div></div>';
  }
  function render() {
    let h = '', a = '';
    const n = peerOpen().length;
    if (S.ov === 'confirm') h = '<div class="td-box"><h3>Keluar dari game?</h3><p>Permainan berhenti untuk kalian berdua.</p><div class="td-row">' + btn('stay', 'Lanjut main') + btn('quit', 'Keluar', 1) + '</div></div>';
    else if (S.phase === 'wheel' || S.phase === 'spin') {
      const can = myTurn() && S.phase === 'wheel';
      h = wheelHTML(S.rot, true) + (myTurn()
        ? btn('spin', S.phase === 'spin' ? 'Memutar…' : 'Putar rodanya', 0, !can)
        : '<p class="td-hint">' + esc(S.opp.name) + ' lagi memutar roda…<br>Siapkan dirimu 😏</p>');
    } else if (S.phase === 'result' && S.cur) {
      const j = S.cur.k === 'j', q = (j ? TRUTH : DARE)[S.cur.i] || '';
      h = '<div class="td-card"><div class="td-kind"><span>' + (j ? '💭' : '🔥') + '</span><b>' + (j ? 'JUJUR' : 'TANTANGAN') + '</b></div>' +
        '<div class="td-q"><p>' + esc(q) + '</p><small>' + (myTurn() ? pick(TAUNT[S.cur.k]) : esc(S.opp.name) + ' yang harus ' + (j ? 'menjawab' : 'menjalankan')) + '</small></div></div>' +
        (myTurn() && S.pickOpen ? '<div class="td-pk">Kurang suka yang ini? <button type="button" data-a="pk">Pilih yang kamu suka</button><button type="button" class="xx" data-a="pkx" aria-label="Tutup">✕</button></div>' : '') +
        (S.ov === 'pick' ? '<div class="td-pick">' + btn('pj', '💭 Jujur', 1) + btn('pt', '🔥 Tantangan', 1) + '</div>' : '');
      a = btn('next', 'Giliran berikutnya') + (myTurn() ? btn('again', 'Putar lagi', 1) : '');
    } else if (S.phase === 'end') {
      if (S.invite) h = '<div class="td-box"><h3>Main lagi?</h3><p>' + esc(S.invite.name) + ' mengajak main Jujur atau Tantang lagi.</p><div class="td-row">' + btn('acc', 'Terima') + btn('close', 'Tutup', 1) + '</div></div>';
      else h = '<div class="td-box"><div style="font-size:42px">🎉</div><h3>Game selesai</h3>' + (S.note ? '<p>' + esc(S.note) + '</p>' : '<p>Seru banget! Mau lanjut ronde baru?</p>') +
        (S.rounds ? '<p>Total ' + S.rounds + ' putaran 💞</p>' : '') + '<div class="td-row">' + btn('inv', 'Main lagi') + btn('close', 'Tutup', 1) + '</div></div>';
    } else if (S.phase === 'wait') h = '<div class="td-box"><h3>Menunggu…</h3><p>Ajakan terkirim. Menunggu pasanganmu menerima.</p><div class="td-row">' + btn('cancel', 'Batal', 1) + '</div></div>';
    else if (S.phase === 'joining') h = '<div class="td-box"><h3>Menyambung…</h3><p>Bersiap masuk ke permainan.</p></div>';
    else if (S.invite) h = '<div class="td-box"><h3>Ajakan main!</h3><p>' + esc(S.invite.name) + ' mengajak main Jujur atau Tantang. Giliran memutar roda, jawab jujur atau jalani tantangannya.</p><div class="td-row">' + btn('acc', 'Terima') + btn('close', 'Nanti', 1) + '</div></div>';
    else if (!n) h = '<div class="td-box"><h3>Belum ada pasangan main</h3><p>Masuk room bareng dulu, lalu ajak pasanganmu.</p><div class="td-row">' + btn('close', 'Tutup', 1) + '</div></div>';
    else h = '<div class="td-box"><div style="font-size:42px">💭🔥</div><h3>Jujur atau Tantang</h3><p>Putar roda bergantian. Dapat Jujur: jawab pertanyaan seputar LDR. Dapat Tantangan: jalani yang seru-seru. ' + TRUTH.length + ' pertanyaan &amp; ' + DARE.length + ' tantangan siap.</p><div class="td-row">' + btn('inv', 'Ajak main') + btn('close', 'Tutup', 1) + '</div></div>';
    main.innerHTML = h;
    ans.innerHTML = a; ans.style.display = a ? 'flex' : 'none';
    chip();
  }
  const onClick = e => {
    const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; const a = b.dataset.a;
    if (a === 'spin') spin(); else if (a === 'next') next(true); else if (a === 'again') again();
    else if (a === 'pk') { S.ov = 'pick'; render(); } else if (a === 'pkx') { S.pickOpen = false; S.ov = null; render(); }
    else if (a === 'pj') choose('j'); else if (a === 'pt') choose('t');
    else if (a === 'inv') invite(); else if (a === 'acc') accept();
    else if (a === 'cancel') { send({ k: 'cx' }); S.phase = 'idle'; render(); }
    else if (a === 'close') { if (S.invite && S.phase === 'end') S.invite = null; closeGame(true); }
    else if (a === 'stay') { S.ov = null; render(); } else if (a === 'quit') closeGame(true);
  };
  main.addEventListener('click', onClick); ans.addEventListener('click', onClick);

  // ---------- jalannya game ----------
  function invite() { send({ k: 'inv', n: myName() }); S.phase = 'wait'; S.waitT = performance.now() + 25000; S.invite = null; render(); }
  function accept() { const iv = S.invite; if (!iv) return; send({ k: 'acc', to: iv.id, n: myName() }); S.phase = 'joining'; S.joinT = performance.now() + 5000; render(); }
  function begin(oppId, oppName, role, first) {
    S.opp = { id: oppId, name: String(oppName || 'Pasangan').slice(0, 14) }; S.role = role; S.turn = first ? 1 : 0;
    S.rid = 0; S.cur = null; S.used = { j: [], t: [] }; S.rounds = 0; S.rot = 0; S.invite = null; S.note = ''; S.ov = null; S.lastMsg = performance.now();
    S.open = true; ui.classList.add('on'); S.phase = 'wheel'; render();
  }
  // ambil indeks acak yang belum terpakai (reset kalau habis)
  function draw(k) {
    const pool = k === 'j' ? TRUTH : DARE, u = S.used[k];
    if (u.length >= pool.length) u.length = 0;
    let i; do { i = rint(pool.length); } while (u.indexOf(i) >= 0);
    u.push(i); return i;
  }
  function spinTo(k, i, rid, mine) {
    S.rid = rid; S.phase = 'spin'; S.pickOpen = true; S.ov = null; render();
    // JUJUR di atas (0deg), TANTANGAN di bawah (180deg); putar beberapa kali lalu berhenti di sisi hasil
    const base = Math.ceil(S.rot / 360) * 360, off = k === 'j' ? 0 : 180, jitter = (Math.random() - .5) * 90;
    S.rot = base + 360 * 5 + off + jitter;
    const wh = $('td-wh'); if (wh) { void wh.offsetWidth; wh.style.transform = 'rotate(' + S.rot + 'deg)'; }
    clearTimeout(S.spinTO);
    S.spinTO = setTimeout(() => { if (S.phase !== 'spin') return; S.cur = { k, i }; S.phase = 'result'; S.rounds++; render(); }, 3700);
  }
  function spin() {
    if (S.phase !== 'wheel' || !myTurn()) return;
    const k = Math.random() < .5 ? 'j' : 't', i = draw(k), rid = S.rid + 1;
    send({ k: 'res', to: S.opp.id, kind: k, i, rid }); spinTo(k, i, rid, true);
  }
  function choose(k) {
    if (S.phase !== 'result' || !myTurn()) return;
    const i = draw(k), rid = S.rid + 1; S.rid = rid; S.cur = { k, i }; S.ov = null;
    send({ k: 'set', to: S.opp.id, kind: k, i, rid }); render();
  }
  function again() { if (S.phase !== 'result' || !myTurn()) return; S.phase = 'wheel'; S.ov = null; send({ k: 'agn', to: S.opp.id }); render(); }
  function next(local) {
    if (S.phase !== 'result') return;
    S.turn = 1 - S.turn; S.phase = 'wheel'; S.ov = null; S.cur = null;
    if (local) send({ k: 'nxt', to: S.opp.id }); render();
  }
  function finishGame(note) { clearTimeout(S.spinTO); S.phase = 'end'; S.note = note || ''; S.ov = null; render(); }
  setInterval(() => {
    if (!S.open) return; const now = performance.now();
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
    clearTimeout(S.spinTO);
    S.open = false; S.phase = 'idle'; S.ov = null; S.opp = null; S.note = ''; S.cur = null; S.rounds = 0;
    ui.classList.remove('on'); refreshCard();
  }
  window.lnTodBack = () => { if (!S.open) return false; if (S.ov === 'confirm') { S.ov = null; render(); } else if (S.ov === 'pick') { S.ov = null; render(); } else closeGame(false); return true; };
  $('td-x').addEventListener('click', () => closeGame(false));
  window.addEventListener('keydown', e => {
    if (!S.open) return;
    if (e.key === 'Escape') { e.preventDefault(); window.lnTodBack(); }
  }, true);

  // ---------- jaringan ----------
  window.lnTodRecv = function (d) {
    if (!d || d.from === myId()) return;
    const now = performance.now(), mine = !d.to || d.to === myId();
    if (d.k === 'inv') {
      if (S.phase === 'idle' || S.phase === 'end') {
        S.invite = { id: d.from, name: String(d.n || 'Teman').slice(0, 14), at: now };
        toast('🔥 ' + S.invite.name + ' mengajak main Jujur atau Tantang. Buka card di room'); if (S.open) render(); refreshCard();
      }
      return;
    }
    if (d.k === 'cx') { if (S.invite && S.invite.id === d.from) { S.invite = null; if (S.open) render(); refreshCard(); } return; }
    if (d.k === 'acc') { if (mine && S.phase === 'wait') { const first = Math.random() < .5 ? 1 : 0; send({ k: 'beg', to: d.from, first, n: myName() }); begin(d.from, d.n, 0, first); } return; }
    if (d.k === 'beg') { if (mine && S.phase === 'joining') begin(d.from, d.n, 1, d.first); return; }
    if (d.k === 'hb' && !mine) { S.seen[d.from] = now; return; }
    if (!mine || !S.opp || d.from !== S.opp.id) return;
    S.lastMsg = now;
    if (d.k === 'res') { if (S.phase === 'wheel' && !myTurn() && (d.kind === 'j' || d.kind === 't')) { const pool = d.kind === 'j' ? TRUTH : DARE; if ((d.i | 0) >= 0 && (d.i | 0) < pool.length) spinTo(d.kind, d.i | 0, d.rid | 0, false); } }
    else if (d.k === 'set') { if (S.phase === 'result' && !myTurn() && (d.kind === 'j' || d.kind === 't')) { const pool = d.kind === 'j' ? TRUTH : DARE; if ((d.i | 0) >= 0 && (d.i | 0) < pool.length) { S.cur = { k: d.kind, i: d.i | 0 }; S.rid = d.rid | 0; render(); } } }
    else if (d.k === 'agn') { if (S.phase === 'result') { S.phase = 'wheel'; S.ov = null; render(); } }
    else if (d.k === 'nxt') { if (S.phase === 'result') next(false); }
    else if (d.k === 'bye') { if (inGame()) { finishGame('Pasanganmu keluar dari game.'); toast('Pasangan keluar dari game'); } }
  };
  window.addEventListener('pagehide', () => { if (inGame() && S.opp) send({ k: 'bye', to: S.opp.id }); });

  // ---------- kartu masuk di dalam room ----------
  const busy = () => { const t = performance.now(); return Object.keys(S.seen).some(id => t - S.seen[id] < 4000); };
  function refreshCard() {
    const c = $('td-card'); if (!c) return;
    if (S.invite && performance.now() - S.invite.at > 30000 && S.phase === 'idle') S.invite = null;
    const tx = c.querySelector('small'), bt = c.querySelector('button'), on = inGame() || S.phase === 'wait' || S.phase === 'joining';
    if (on) { tx.textContent = 'Game sedang berjalan.'; bt.textContent = 'Lanjut'; }
    else if (S.invite) { tx.textContent = S.invite.name + ' mengajak main Jujur atau Tantang'; bt.textContent = 'Gabung'; }
    else if (busy()) { tx.textContent = 'Temanmu lagi main. Tunggu selesai ya.'; bt.textContent = 'Ajak'; }
    else { tx.textContent = 'Putar roda, jawab jujur atau jalani tantangan seputar LDR.'; bt.textContent = 'Main'; }
    c.classList.toggle('pulse', !on && !!S.invite);
  }
  function ensureCard() {
    if ($('td-card')) { refreshCard(); return; }
    const ra = $('room-active-area'); if (!ra || !ra.firstElementChild) return;
    const c = document.createElement('div'); c.id = 'td-card';
    c.innerHTML = '<span class="ic">🔥</span><span class="tx"><b>Jujur atau Tantang</b><small></small></span><button type="button">Main</button>';
    const ref = $('pn-card') || $('fl-card') || $('ld-card') || ra.firstElementChild; ref.insertAdjacentElement('afterend', c);
    c.querySelector('button').addEventListener('click', () => openGame(!!S.invite));
    refreshCard();
  }
  setInterval(ensureCard, 1500); ensureCard();
})();
