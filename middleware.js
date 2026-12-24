// Berjalan di server Vercel SEBELUM halaman dikirim: kalau website dikunci, langsung balas layar kunci.
export const config = { matcher: ['/', '/index', '/index.html', '/login', '/login.html', '/chat', '/chat.html', '/lock.mp4'] };

async function isAdmin(t) {
  const secret = process.env.ADMIN_SECRET, exp = String(t || '').split('.')[0];
  if (!secret || !(+exp > Date.now())) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(exp));
  return t === exp + '.' + Array.from(new Uint8Array(sig), b => b.toString(16).padStart(2, '0')).join('');
}

export default async function middleware(req) {
  try {
    const U = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
    const T = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
    const x = await fetch(U, { method: 'POST', headers: { Authorization: 'Bearer ' + T }, body: JSON.stringify(['GET', 'lncfg']), signal: AbortSignal.timeout(2500) });
    const cfg = JSON.parse((await x.json()).result || '{}');
    // Video hanya ada selama website terkunci, dan hanya untuk pemutar video (bukan dibuka/diunduh langsung).
    if (new URL(req.url).pathname === '/lock.mp4') {
      const dest = req.headers.get('sec-fetch-dest');
      if (!cfg.locked || (dest && dest !== 'video')) return new Response('Tidak ditemukan', { status: 404, headers: { 'cache-control': 'no-store' } });
      return;
    }
    if (!cfg.locked) return;
    const c = (req.headers.get('cookie') || '').match(/(?:^|;\s*)ln_adm=([^;]+)/);
    if (c && await isAdmin(c[1])) return;
    return new Response(page(cfg.msg || 'Website sedang dalam perbaikan. Coba lagi nanti.'), {
      status: 503, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-ln-lock': '1' }
    });
  } catch (e) { /* server data bermasalah: biarkan halaman terbuka */ }
}

const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const page = msg => `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>LNMusic</title>
<style>html,body{margin:0;height:100%;background:#050303;font-family:system-ui,sans-serif;text-align:center;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
body{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:20px}
video{width:100%;max-width:900px;max-height:75%;object-fit:cover;aspect-ratio:57/34;pointer-events:none;-webkit-mask-image:radial-gradient(closest-side,#000 70%,transparent);mask-image:radial-gradient(closest-side,#000 70%,transparent)}
pre{margin:0;padding:0 12px;max-width:100%;max-height:40vh;overflow:auto;box-sizing:border-box;white-space:pre;text-align:left;font:14px/1.2 monospace;color:#d4d4d8}small{color:#71717a;font-size:11px}</style></head><body>
<video src="/lock.mp4" autoplay muted loop playsinline preload="auto" disablepictureinpicture controlslist="nodownload noremoteplayback"></video>
<pre>${esc(msg)}</pre><small>Ketuk layar untuk suara</small>
<script>
var v=document.querySelector('video');v.muted=true;v.play().catch(function(){});
document.addEventListener('contextmenu',function(e){e.preventDefault()});
document.addEventListener('click',function(){v.muted=!v.muted;v.play().catch(function(){})});
var t='';try{t=localStorage.getItem('ln_admin_tok')||''}catch(e){}
function cek(){fetch('/api/config',{cache:'no-store',headers:{'x-admin-token':t}}).then(function(r){return r.json()}).then(function(j){
if(j.locked!==false)return;
if(t){if(sessionStorage.getItem('ln_try'))return;sessionStorage.setItem('ln_try','1');document.cookie='ln_adm='+t+';path=/;max-age=43200;secure;samesite=lax'}
location.reload()}).catch(function(){})}
function pas(p){p.style.fontSize='14px';var w=p.scrollWidth,c=p.clientWidth;if(w>c)p.style.fontSize=Math.max(4,14*(c-24)/(w-24))+'px'}
var p=document.querySelector('pre');pas(p);addEventListener('resize',function(){pas(p)});
cek();setInterval(cek,10000);
</script></body></html>`;
