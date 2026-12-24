// Backend dashboard admin. Env: ADMIN_USER, ADMIN_PASS, ADMIN_SECRET (acak panjang).
const { r, rp, ip, sign, okAdmin, same, body } = require('./_r');
const J = x => { try { return JSON.parse(x); } catch (e) { return null; } };
const AUTOBAN_AFTER = 20; // percobaan login gagal dari 1 IP dalam 10 menit -> IP otomatis diblokir
module.exports = async (q, s) => {
  s.setHeader('Cache-Control', 'no-store');
  if (q.method !== 'POST') return s.status(405).end();
  const b = body(q), now = Date.now(), reqIp = ip(q);
  if (!process.env.ADMIN_PASS || !process.env.ADMIN_SECRET) return s.status(500).json({ error: 'ENV admin belum diisi' });
  if (b.action === 'login') {
    const k = 'lnadm:f:' + reqIp, n = await r('INCR', k); if (n === 1) await r('EXPIRE', k, 600);
    if (same(b.user || '', process.env.ADMIN_USER || 'admin') && same(b.pass || '', process.env.ADMIN_PASS)) { await r('DEL', k); return s.json({ token: sign(now + 12 * 3600e3) }); }
    await r('LPUSH', 'lnfail', JSON.stringify({ ip: reqIp, user: String(b.user || '').slice(0, 40), t: now }));
    await r('LTRIM', 'lnfail', 0, 199);
    if (n >= AUTOBAN_AFTER) {
      const cfg = J(await r('GET', 'lncfg')) || {}; cfg.banIps = cfg.banIps || [];
      if (!cfg.banIps.includes(reqIp)) { cfg.banIps.push(reqIp); await r('SET', 'lncfg', JSON.stringify(cfg)); }
      return s.status(429).json({ error: 'IP ini diblokir otomatis karena terlalu banyak percobaan gagal' });
    }
    if (n > 8) return s.status(429).json({ error: 'Terlalu banyak percobaan, tunggu 10 menit' });
    return s.status(401).json({ error: 'Username atau password salah' });
  }
  if (!okAdmin(b.token)) return s.status(401).json({ error: 'Sesi habis' });
  const cfg = J(await r('GET', 'lncfg')) || {};
  const save = () => r('SET', 'lncfg', JSON.stringify(cfg));
  const arr = k => (cfg[k] = cfg[k] || []);
  const add = (k, v) => { if (v && !arr(k).includes(v)) arr(k).push(v); };
  const del = (k, v) => { cfg[k] = arr(k).filter(x => x !== v); };
  switch (b.action) {
    case 'lock': cfg.locked = !!b.on; if (typeof b.msg === 'string') cfg.msg = b.msg.slice(0, 4000); await save(); break;
    case 'bday': {
      const o = cfg.bday || {}, d = b.data, t = (x, n) => String(x == null ? '' : x).slice(0, n);
      if (d && typeof d === 'object') {
        o.target = d.target === 'all' ? 'all' : 'nana';
        o.nick = t(d.nick, 40) || 'Sayang';
        o.qs = (Array.isArray(d.qs) ? d.qs : []).slice(0, 3).map(x => ({ q: t(x && x.q, 140), a: (Array.isArray(x && x.a) ? x.a : []).slice(0, 6).map(y => t(y, 60)).filter(Boolean) })).filter(x => x.q && x.a.length);
        o.letter = t(d.letter, 1500);
        o.film = d.film !== false;
        o.song = /^\/[\w\-.\/]+\.(mp3|m4a|ogg|wav)$/i.test(String(d.song || '')) ? d.song : '/happy-birthday.mp3';
      }
      if (typeof b.on === 'boolean') { o.on = b.on; if (b.on) o.id = String(now); }   // id baru tiap dinyalakan = tampil lagi
      cfg.bday = o; await save(); break;
    }
    case 'ban': add(b.kind === 'vid' ? 'banVids' : 'banIps', String(b.value || '').slice(0, 60)); await save(); break;
    case 'unban': del(b.kind === 'vid' ? 'banVids' : 'banIps', String(b.value || '')); await save(); break;
    case 'banBulk': (Array.isArray(b.values) ? b.values : []).slice(0, 200).forEach(v => add('banIps', String(v || '').slice(0, 60))); await save(); break;
    case 'closeRoom': add('closed', String(b.code || '').slice(0, 20)); await save(); break;
    case 'openRoom': del('closed', String(b.code || '')); await save(); break;
    case 'broadcast': cfg.bc = b.text ? { text: String(b.text).slice(0, 200), id: String(now) } : null; await save(); break;
    case 'setHome': cfg.homeCountry = String(b.value || '').trim().slice(0, 2).toUpperCase(); await save(); break;
    case 'toggleAuth': cfg.authOff = !!b.off; await save(); break;
    case 'toggleAnatomy': cfg.anatomyOff = !!b.off; await save(); break;
    case 'clearGeo': {
      const vid = String(b.vid || '').slice(0, 100);
      if (!vid || !/^[a-zA-Z0-9_-]+$/.test(vid)) return s.status(400).json({ error: 'ID perangkat tidak valid' });
      const key = 'lnv:' + vid, visitor = J(await r('GET', key));
      if (visitor && visitor.geo) { delete visitor.geo; await r('SET', key, JSON.stringify(visitor)); }
      break;
    }
    case 'clearAllGeo': {
      const allIds = await r('ZRANGE', 'lnseen', 0, -1) || [];
      for (let i = 0; i < allIds.length; i += 100) {
        const batch = allIds.slice(i, i + 100);
        const records = await r('MGET', ...batch.map(id => 'lnv:' + id));
        for (let j = 0; j < batch.length; j++) {
          const visitor = J(records && records[j]);
          if (visitor && visitor.geo) { delete visitor.geo; await r('SET', 'lnv:' + batch[j], JSON.stringify(visitor)); }
        }
      }
      break;
    }
    case 'clearLog': await r('DEL', 'lnlog'); break;
    case 'clearFails': await r('DEL', 'lnfail'); break;
  }
  const [act, recent, rooms, total, log, fails, failN] = await rp([
    ['ZRANGEBYSCORE', 'lnseen', now - 120000, '+inf'], ['ZREVRANGE', 'lnseen', 0, 59],
    ['ZRANGEBYSCORE', 'lnrooms', now - 120000, '+inf'], ['ZCARD', 'lnseen'], ['LRANGE', 'lnlog', 0, 79],
    ['LRANGE', 'lnfail', 0, 49], ['LLEN', 'lnfail']]);
  const ids = [...new Set([...(recent || []), ...(act || [])])];
  const vs = ids.length ? (await r('MGET', ...ids.map(i => 'lnv:' + i))).map(J).filter(Boolean) : [];
  const rs = (rooms || []).length ? (await r('MGET', ...rooms.map(c => 'lnroom:' + c))).map(J).filter(Boolean) : [];
  vs.forEach(v => { v.online = now - v.last < 120000; });
  vs.sort((x, y) => y.last - x.last);
  s.json({ now, cfg, online: (act || []).length, total, visitors: vs, rooms: rs, log: (log || []).map(J).filter(Boolean), fails: (fails || []).map(J).filter(Boolean), failTotal: failN || 0 });
};
