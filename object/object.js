const $=id=>document.getElementById(id), c=$('c'), g=c.getContext('2d'), v=document.createElement('video');
v.muted=true; v.playsInline=true;
v.style.cssText='position:fixed;inset:0;width:100%;height:100%;object-fit:cover;transform:scaleX(-1);display:none';
document.body.insertBefore(v,c);
const CDN='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const BONES=[[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];
const HUE=['#c9a6ff','#ffe08a','#ff9ad5','#9ad8ff'];
let bus, eq, lm, strings=[], draft=null, pinched={}, last={}, audio, recorder;

const NOTES=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
NOTES.forEach((n,i)=>$('root').add(new Option(n,i)));
let sparks=[], log=[], lit=[], fps=0, then=0;
// Mode ringan: otomatis di HP RAM kecil, bisa diganti lewat tombol
let lite=(navigator.deviceMemory||8)<=4, raw=[], world=[], nextAt=0;
try{const s=localStorage.getItem('senarLite');if(s!==null)lite=s==='1'}catch{}
const small=document.createElement('canvas'), sg=small.getContext('2d');
const camera=()=>({facingMode:'user',width:{ideal:lite?480:640},height:{ideal:lite?360:480},frameRate:{ideal:30,max:30}});
const label=()=>document.body.classList.toggle('lite',lite)+($('lite').textContent='Mode ringan: '+(lite?'AKTIF':'mati'));
function detect(){
  const now=performance.now();
  if(!lm||now<nextAt)return raw;
  let input=v;
  if(lite){ // gambar kecil = lebih cepat diproses
    const w=256, h=Math.round(w*v.videoHeight/v.videoWidth);
    if(small.width!==w||small.height!==h){small.width=w;small.height=h}
    sg.drawImage(v,0,0,w,h); input=small;
  }
  const res=lm.detectForVideo(input,now); raw=res.landmarks; world=res.worldLandmarks||[];
  const end=performance.now();
  // beri jeda sesuai beratnya deteksi, supaya video dan sentuhan tetap jalan
  nextAt=lite?end+Math.min((end-now)*(fingerMode?0:.4),fingerMode?0:60):0;
  return raw;
}
const note=m=>NOTES[m%12], note2hz=m=>440*2**((m-69)/12);
const say2=t=>{log.unshift(t);log.length=Math.min(log.length,4)};
function burst(x,y,color,n=18){
  if(lite)n=6;
  for(let i=0;i<n;i++){const a=Math.random()*7,v=1+Math.random()*4;sparks.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,life:1,color})}
  if(sparks.length>150)sparks.splice(0,sparks.length-150);
}
const cache={};
function guitar(m){ // Karplus-Strong: tiruan senar yang dipetik
  if(cache[m])return cache[m];
  const sr=audio.sampleRate, N=Math.round(sr/note2hz(m)), buf=audio.createBuffer(1,sr*2,sr), d=buf.getChannelData(0);
  let prev=0;
  for(let i=0;i<N;i++){prev=(prev+Math.random()*2-1)/2;d[i]=prev*1.6}
  for(let i=N;i<d.length;i++)d[i]=.498*(d[i-N]+d[i-N+1]);
  return cache[m]=buf;
}
// susunan harmonik tiap suara
const WAVES={gitar:[1,.6,.4,.25,.15,.1],piano:[1,.4,.15,.08],pianika:[1,.75,.55,.4,.3,.2,.12],sax:[1,.55,.75,.35,.4,.2,.15,.1]};
const waves={};
function voice(inst,m,out,t,end){
  const o=audio.createOscillator(), amps=WAVES[inst];
  if(amps)o.setPeriodicWave(waves[inst]||=audio.createPeriodicWave(new Float32Array(amps.length+1),new Float32Array([0,...amps])));
  else o.type='triangle';
  o.frequency.value=note2hz(m); o.connect(out); o.start(t); if(end)o.stop(end);
  if(inst==='sax'){ // vibrato
    const lfo=audio.createOscillator(), d=audio.createGain();
    lfo.frequency.value=5.2; d.gain.value=note2hz(m)*.008;
    lfo.connect(d); d.connect(o.frequency); lfo.start(t); if(end)lfo.stop(end);
    o.lfo=lfo;
  }
  return o;
}
// Rekaman alat musik asli: FluidR3 GM oleh Frank Wen (via midi-js-soundfonts, CC BY 3.0)
const SF='https://cdn.jsdelivr.net/gh/gleitz/midi-js-soundfonts@gh-pages/FluidR3_GM/';
const SAMPLE={gitar:'acoustic_guitar_nylon',piano:'acoustic_grand_piano',pianika:'accordion',sax:'alto_sax',trompet:'trumpet',bass:'acoustic_bass',strings:'string_ensemble_1'};
const FLAT=['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
const LONG=['pianika','sax','trompet','strings']; // bisa ditahan terus (di-loop)
let bank={}, loading={};
function loopable(buf){ // sambungan loop dibuat halus dengan crossfade
  const sr=buf.sampleRate, st=Math.round(.8*sr), en=Math.round(Math.min(2.4,buf.duration-.3)*sr), f=Math.round(.3*sr);
  for(let ch=0;ch<buf.numberOfChannels;ch++){
    const d=buf.getChannelData(ch);
    for(let i=0;i<f;i++){const k=i/f; d[en-f+i]=d[en-f+i]*Math.cos(k*Math.PI/2)+d[st-f+i]*Math.sin(k*Math.PI/2)}
  }
  buf.loopA=st/sr; buf.loopB=en/sr;
}
function load(inst,m){
  if(!SAMPLE[inst])return;
  return loading[inst+m]||=fetch(SF+SAMPLE[inst]+'-mp3/'+FLAT[m%12]+(Math.floor(m/12)-1)+'.mp3')
    .then(x=>{if(!x.ok)throw 0;return x.arrayBuffer()}).then(x=>audio.decodeAudioData(x))
    .then(buf=>{
      const d=buf.getChannelData(0); let i=0; while(i<d.length&&Math.abs(d[i])<.01)i++;
      buf.skip=Math.min(i/buf.sampleRate,.5);
      if(LONG.includes(inst))loopable(buf); bank[inst+m]=buf})
    .catch(()=>{}); // gagal: pakai suara cadangan
}
async function preload(){
  const inst=$('inst').value;
  let m=lite?55:45;
  await Promise.all([0,1,2,3].map(async()=>{while(m<=(lite?79:83)&&inst===$('inst').value)await load(inst,m++)}));
}
function sustain(buf){ // salinan yang volumenya diratakan, supaya nada petik bisa di-loop
  if(buf.long)return buf.long;
  const sr=buf.sampleRate, out=audio.createBuffer(1,buf.length,sr), d=out.getChannelData(0);
  d.set(buf.getChannelData(0));
  const st=Math.round(.8*sr), n=Math.round(.05*sr), rms=i=>{let x=0;for(let k=i;k<i+n&&k<d.length;k++)x+=d[k]*d[k];return Math.sqrt(x/n)};
  const ref=rms(st); let prev=1;
  for(let i=st;i<d.length;i+=n){const gain=Math.min(8,ref/(rms(i)||ref||1));for(let k=0;k<n&&i+k<d.length;k++)d[i+k]*=prev+(gain-prev)*k/n;prev=gain}
  loopable(out); return buf.long=out;
}
function sample(inst,m,out,t,long){
  load(inst,m);
  const buf=bank[inst+m];
  if(!buf)return;
  const src=audio.createBufferSource(), use=long&&!LONG.includes(inst)?sustain(buf):buf;
  src.buffer=use; if(long){src.loop=true;src.loopStart=use.loopA;src.loopEnd=use.loopB} src.connect(out); src.start(t,buf.skip);
  return src;
}
let ringing=[];
const hush=()=>{if(audio)for(const a of ringing)a.gain.cancelScheduledValues(0),a.gain.setTargetAtTime(0,audio.currentTime,.05);ringing=[]};
function sound(inst,m,t,vol,dur){
  const a=audio.createGain(), end=t+dur;
  a.connect(fxIn); ringing.push(a);
  if(ringing.length>(lite?8:20))ringing.shift().disconnect(); // batasi suara menumpuk
  const fade=v=>{a.gain.cancelScheduledValues(t);a.gain.setValueAtTime(v,t);a.gain.exponentialRampToValueAtTime(v*.3,t+dur*.7);a.gain.exponentialRampToValueAtTime(.001,end)};
  fade(vol);
  const real=sample(inst,m,a,t,dur>2);
  if(real){fade(vol*1.6);real.stop(end);return}
  if(inst==='gitar'){const src=audio.createBufferSource();src.buffer=guitar(m);src.connect(a);src.start(t);src.stop(end);return}
  if(inst==='pianika'||inst==='sax'){voice(inst,m,a,t,end);return}
  const parts=inst==='piano'?[[1,1,'sine'],[2,.4,'sine'],[3,.15,'sine'],[4,.08,'sine']]:[[1,1,'triangle']];
  for(const [mult,amp,type] of parts){
    const o=audio.createOscillator(), h=audio.createGain();
    o.type=type;o.frequency.value=note2hz(m)*mult;
    h.gain.setValueAtTime(amp*.7,t);h.gain.exponentialRampToValueAtTime(.001,t+dur/mult);
    o.connect(h);h.connect(a);o.start(t);o.stop(end);
  }
}
function length(st){ // detik bunyi satu senar
  const mode=$('dur').value;
  if(mode!=='auto')return mode==='pendek'?.6:8;
  const ratio=st?Math.hypot(st.a.x-st.b.x,st.a.y-st.b.y)/Math.min(c.width,c.height):.4;
  return Math.max(.6,Math.min(9,(ratio-.2)*10+.6));
}
// chord/nada disimpan di senar saat senarnya dibuat
const picked=()=>({root:Number($('root').value),minor:$('mode').value==='min',chord:$('play').value==='chord'});
const nameOf=p=>note(60+p.root)+(p.chord&&p.minor?'m':'');
function pluck(i){
  const st=strings[i]; if(!st)return;
  const p=st.set, b=60+p.root, tones=p.chord?[b,b+(p.minor?3:4),b+7]:[b], inst=$('inst').value;
  // gitar: chord dibunyikan 6 senar berurutan seperti digenjreng
  const voices=inst==='gitar'&&p.chord&&!lite?[b-12,b-5,b,tones[1],tones[2],b+12]:tones;
  if(!sus())hush();
  voices.forEach((m,k)=>sound(inst,m,audio.currentTime+(inst==='gitar'?k*.022:0),.5/Math.sqrt(voices.length),length(st)*(sus()?2:1)));
  lit=tones.map(m=>m%12);
  show(nameOf(p),tones,false); say2('petik '+nameOf(p));
  burst((st.a.x+st.b.x)/2,(st.a.y+st.b.y)/2,HUE[i%4]);
}
function effects(u){
  sparks=sparks.filter(p=>(p.life-=.035)>0);
  for(const p of sparks){p.x+=p.vx*u;p.y+=p.vy*u;p.vy+=.12;g.globalAlpha=p.life;g.fillStyle=p.color;g.fillRect(p.x,p.y,4*u,4*u)}
  g.globalAlpha=1;
}
// nama chord yang sedang bunyi, ditampilkan di tengah spektrum
let shown=null;
const show=(title,tones,hold)=>shown={title,hold,at:performance.now()};
let freq;
function layout(){
  const px=c.height/(c.clientHeight||c.height); // satuan kanvas per piksel layar
  const u=px*Math.min(1.5,Math.max(.8,Math.min(innerWidth,innerHeight)/480));
  const d=$('dock').getBoundingClientRect(), f=$('fx').hidden?null:$('fx').getBoundingClientRect();
  const hidden=document.body.classList.contains('nodock'), side=d.height>d.width;
  const bottom=f?f.top:side||hidden?innerHeight:d.top;
  return {u, mid:bottom*px-(hidden||side?18:24)*u, x0:side&&!hidden?Math.max(8*u,(innerWidth-d.left+8)*px):8*u};
}
function spectrum(){
  if(!eq)return;
  freq||=new Uint8Array(eq.frequencyBinCount); eq.getByteFrequencyData(freq);
  const {u,mid,x0}=layout(), W=c.width, N=lite?16:32;
  const text=shown&&(shown.hold||performance.now()-shown.at<2000)?shown.title:'';
  g.font='800 '+36*u+'px Montserrat,system-ui,sans-serif'; g.textAlign='center';
  const gap=text?g.measureText(text).width/2+6*u:2*u, step=(W/2-gap-x0)/N;
  g.strokeStyle='#eef4f8'; g.globalAlpha=.8; g.lineCap='round'; g.lineWidth=Math.min(step*.4,3.5*u); g.beginPath();
  for(const side of [-1,1])for(let i=0;i<N;i++){ // nada rendah di dekat chord
    const val=(freq[Math.floor(i*48/N)]/255)**1.8, h=1.5*u+val*34*u*(1-i/N*.6), x=W/2+side*(gap+(i+.5)*step);
    g.moveTo(x,mid-h); g.lineTo(x,mid+h);
  }
  g.stroke(); g.globalAlpha=1; g.lineCap='butt';
  if(!text)return;
  g.lineJoin='round'; g.lineWidth=5*u; g.strokeStyle='#001018cc'; g.strokeText(text,W/2,mid+10*u);
  g.fillStyle='#fff'; g.fillText(text,W/2,mid+10*u);
}
function panel(hands){
  const {u}=layout(), W=c.width, top=34*u;
  g.save(); g.textAlign='center'; g.shadowColor='#000c'; g.shadowBlur=lite?0:6*u;
  g.lineJoin='round'; g.strokeStyle='#0009'; g.lineWidth=3*u;
  const text=(t,y,size,color)=>{g.font='800 '+size*u+'px Montserrat,system-ui';g.strokeText(t,W/2,y);g.fillStyle=color;g.fillText(t,W/2,y)};
  if(!fingerMode)text(note(Number($('root').value))+($('mode').value==='maj'?'':'m'),top,30,'#fff');
  text(hands+' tangan  •  '+fps.toFixed(0)+' fps'+(fingerMode?'':'  •  '+strings.length+' senar'),top+23*u,15,'#7feaff');
  g.restore();
}
// Mode jari: tangan KANAN memilih huruf (1 jari: jempol A, telunjuk B, tengah C, manis D, kelingking E; lima jari F; jempol + kelingking G)
// tangan KIRI: kosong = mayor, jempol = minor, telunjuk (boleh + jempol) = # mayor, jari tengah (boleh + jempol) = # minor
const BASE=[57,59,60,62,64,65,67], LETTER=['A','B','C','D','E','F','G'];
const LEFT={'':[0,0],'0':[0,1],'1':[1,0],'0,1':[1,0],'2':[1,1],'0,2':[1,1]}; // [kres, minor]
let fingerMode=true, held=[], heldKey='', pending='', count=0, seenRaw=null;
function pick(hands){ // hands sudah urut dari kiri layar ke kanan
  if(!hands.length||hands.length>2)return null;
  const right=raised(hands[hands.length-1]), left=hands.length===2?raised(hands[0]):[];
  const i=right.length===5?5:right.length===1?right[0]:right.join()==='0,4'?6:-1, mod=LEFT[left.join()];
  if(i<0||!mod)return null;
  const [sharp,minor]=mod, base=BASE[i]+sharp;
  return {tones:[base,base+(minor?3:4),base+7],name:LETTER[i]+(sharp?'#':'')+(minor?'m':'')};
}
function raised(p){
  const q=p.w||p; // koordinat 3D dari model, tidak tertipu sudut kamera
  const vec=(a,b)=>[q[b].x-q[a].x,q[b].y-q[a].y,(q[b].z||0)-(q[a].z||0)];
  const d=(a,b)=>Math.hypot(...vec(a,b));
  const bend=(a,b,c,e)=>{const m=vec(a,b),n=vec(c,e);return Math.acos(Math.max(-1,Math.min(1,(m[0]*n[0]+m[1]*n[1]+m[2]*n[2])/(d(a,b)*d(c,e)||1))))*180/Math.PI};
  const up=[];
  // jempol: harus lurus DAN jauh dari pangkal telunjuk
  if(bend(2,3,3,4)<50&&d(4,5)>.5*d(0,9)&&d(4,17)>d(3,17))up.push(0);
  // jari lain: sendi tengah dan ujung lurus, ujungnya jauh dari pergelangan
  [5,9,13,17].forEach((m,i)=>{if(bend(m,m+1,m+1,m+2)<40&&bend(m+1,m+2,m+2,m+3)<40&&d(0,m+3)>d(0,m+1)*1.15)up.push(i+1)});
  return up;
}
function release(keep){
  if(!audio)return;
  const t=audio.currentTime;
  clearInterval(restrum);
  for(const {o,a} of held){a.gain.cancelScheduledValues(t);a.gain.setTargetAtTime(0,t,sus()?.7:.03);const e=t+(sus()?3:.2);o.stop(e);o.lfo?.stop(e)}
  held=[]; if(keep)return; lit=[]; if(shown?.hold)shown=null;
}
let restrum, lastDet=0;
function hold(m,vol,delay){
  const inst=$('inst').value, a=audio.createGain(), t=audio.currentTime+delay;
  a.gain.setValueAtTime(0,t);a.gain.linearRampToValueAtTime(vol,t+.012);
  a.connect(fxIn);
  let o=sample(inst,m,a,t);
  if(o&&LONG.includes(inst)){o.loop=true;o.loopStart=o.buffer.loopA;o.loopEnd=o.buffer.loopB}
  o||=voice(inst,m,a,t);
  held.push({o,a});
}
function play(tones){
  const inst=$('inst').value, vol=(SAMPLE[inst]?.9:.35)/Math.sqrt(tones.length);
  tones.forEach((m,i)=>hold(m,vol,i*(LONG.includes(inst)?0:.012)));
  // gitar dan piano nadanya meredup, jadi dipetik lagi dengan lembut selama jari terangkat
  if(inst==='gitar'||inst==='piano')restrum=setInterval(()=>{release(true);play(tones)},2600);
}
function fingers(hands){
  if(raw===seenRaw)return; // hitung hanya hasil deteksi baru
  seenRaw=raw;
  const c=pick(hands);
  const key=c?c.name+'|'+$('inst').value:'';
  count=key===pending?count+1:1; pending=key;
  const now=performance.now(), slow=now-lastDet>60; lastDet=now; // HP lambat: langsung bunyi
  if(count<(slow?1:2)||key===heldKey)return; // 2 deteksi harus sama, supaya tidak asal bunyi
  release(); heldKey=key;
  if(!c)return;
  play(c.tones);
  lit=c.tones.map(m=>m%12);
  show(c.name,c.tones,true);
  say2(c.name);
}
const stopFingers=()=>{release();heldKey=pending='';count=0};
document.addEventListener('visibilitychange',()=>{if(document.hidden){stopFingers();hush()}});
const side=(p,a,b)=>Math.sign((b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x));
const crosses=(p,q,a,b)=>side(p,a,b)!==side(q,a,b)&&side(a,p,q)!==side(b,p,q);

function line(a,b,color,shake){
  const mx=(a.x+b.x)/2, my=(a.y+b.y)/2+Math.sin(performance.now()/18)*shake;
    const q=c.width/480;
    for(const [w,col,al] of [[18,color,.3],[8,color,1],[3,'#fff',1]].slice(lite?1:0)){
    g.lineWidth=w*q; g.strokeStyle=col; g.globalAlpha=al; g.beginPath(); g.moveTo(a.x,a.y); g.quadraticCurveTo(mx,my,b.x,b.y); g.stroke();
  }
  g.globalAlpha=1;
}
let seen=-1;
function frame(){
  if(!v.videoWidth||v.currentTime===seen){requestAnimationFrame(frame);return}
  seen=v.currentTime;
  // kanvas mengikuti bentuk layar, video dipotong tengah
  const vw=v.videoWidth, vh=v.videoHeight, ar=innerWidth/innerHeight, k=(lite?640:1600)/Math.max(vw,vh);
  const w=Math.round(vw*k), h=Math.round(vh*k);
  const cw=Math.round(Math.min(w,h*ar)), ch=Math.round(Math.min(h,w/ar));
  if(c.width!==cw||c.height!==ch){c.width=cw;c.height=ch;strings=[];draft=null;last={}}
  const W=cw,H=ch,u=Math.min(W,H)/480, now=performance.now();
  if(then)fps=fps*.9+100/(now-then); then=now;
  const direct=lite&&recorder?.state!=='recording'; // mode ringan: kamera tampil langsung, tidak digambar ulang
  v.style.display=direct?'block':'none';
  if(direct)g.clearRect(0,0,W,H);
  else{g.save(); g.translate(W,0); g.scale(-1,1); g.drawImage(v,(W-w)/2,(H-h)/2,w,h); g.restore()}
  const hands=detect().map((m,i)=>Object.assign(m.map(p=>({x:W-((W-w)/2+p.x*w),y:(H-h)/2+p.y*h})),{w:world[i]}));
  hands.sort((a,b)=>a[0].x-b[0].x);
  if(fingerMode)fingers(hands);
  const pins=[];
  hands.forEach((p,j)=>{
    const d=(a,b)=>Math.hypot(p[a].x-p[b].x,p[a].y-p[b].y), r=d(4,8)/d(0,9);
    pinched[j]=!fingerMode&&(pinched[j]? r<.5 : r<.3);
    if(pinched[j]) pins.push({x:(p[4].x+p[8].x)/2,y:(p[4].y+p[8].y)/2});
    g.strokeStyle='#4fe3ffaa'; g.lineWidth=3*u;
    for(const [a,b] of BONES){g.beginPath();g.moveTo(p[a].x,p[a].y);g.lineTo(p[b].x,p[b].y);g.stroke()}
    g.fillStyle='#e8fdff';
    for(const q of p){g.beginPath();g.arc(q.x,q.y,3*u,0,7);g.fill()}
    const tip=p[8];
    g.strokeStyle='#4fe3ff'; g.lineWidth=2*u;
    for(const [r,dir] of [[14,1],[21,-1]]){const t=now/400*dir;g.beginPath();g.arc(tip.x,tip.y,r*u,t,t+4);g.stroke()}
    if(!fingerMode&&last[j]&&!pinched[j]) strings.forEach((s,i)=>{
      if(performance.now()-s.hit>200&&crosses(last[j],tip,s.a,s.b)){s.hit=performance.now();pluck(i)}
    });
    last[j]=tip;
  });
  if(pins.length===2) draft={a:pins[0],b:pins[1]};
  else if(draft){
    if(Math.hypot(draft.a.x-draft.b.x,draft.a.y-draft.b.y)>100*u){
      strings.push({...draft,hit:0,set:picked()}); if(strings.length>7)strings.shift(); say2('senar baru'); pluck(strings.length-1); burst(draft.a.x,draft.a.y,'#fff'); burst(draft.b.x,draft.b.y,'#fff');
    }
    draft=null;
  }
  strings.forEach((s,i)=>{line(s.a,s.b,HUE[i%4],Math.max(0,1-(performance.now()-s.hit)/600)*26);
    g.font='800 '+18*u+'px Montserrat,system-ui'; g.textAlign='center'; g.fillStyle=HUE[i%4]; g.fillText(nameOf(s.set),(s.a.x+s.b.x)/2,(s.a.y+s.b.y)/2-14*u)});
  if(draft) line(draft.a,draft.b,HUE[strings.length%4],0);
  drawPins();
  effects(u); spectrum(); panel(hands.length);
  requestAnimationFrame(frame);
}
let sayTimer;
const say=t=>{$('s').textContent=t;clearTimeout(sayTimer);sayTimer=setTimeout(()=>$('s').textContent='',5000)};
const sheets={style:'pStyle',set:'pSet',loop:'pLoop'};
for(const id in sheets)$(id).onclick=()=>{pEdit.hidden=true;for(const k in sheets)$(sheets[k]).hidden=k!==id||!$(sheets[k]).hidden};
c.onclick=()=>{pEdit.hidden=true;for(const k in sheets)$(sheets[k]).hidden=true};
const limit=(p,what)=>Promise.race([p,new Promise((_,no)=>setTimeout(()=>no(new Error(what+' kelamaan (lebih dari 60 detik)')),60000))]);
let running=false;
function initAudio(){
    if(!audio){
      audio=new AudioContext({latencyHint:'interactive'}); bus=audio.createDynamicsCompressor(); eq=audio.createAnalyser(); eq.fftSize=256;
      audio.rec=audio.createMediaStreamDestination();
      if(!lite){ // gema ruangan supaya lebih manis
        const ir=audio.createBuffer(2,audio.sampleRate*1.2,audio.sampleRate);
        for(let ch=0;ch<2;ch++){const d=ir.getChannelData(ch);for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*(1-i/d.length)**3}
        const verb=audio.createConvolver(), wet=audio.createGain(); verb.buffer=ir; wet.gain.value=.18;
        bus.connect(verb); verb.connect(wet); wet.connect(audio.destination); wet.connect(audio.rec);
      }
      bus.connect(audio.destination); bus.connect(audio.rec); bus.connect(eq);
      const idle=audio.createConstantSource(); idle.offset.value=0; idle.connect(audio.rec); idle.start(); buildFx();
    }
}
$('go').onclick=async()=>{
  $('go').disabled=true;
  try{
    initAudio();
    audio.resume(); preload();
    if(!v.srcObject){
      say('1/3 Membuka kamera... pilih Izinkan kalau ditanya.');
      v.srcObject=await limit(navigator.mediaDevices.getUserMedia({video:camera()}),'Kamera');
    }
    await v.play();
    if(!running){running=true;frame()}
    say('2/3 Memuat pelacak tangan...');
    const {FilesetResolver,HandLandmarker}=await limit(import(CDN+'/vision_bundle.mjs'),'Pelacak');
    const files=await limit(FilesetResolver.forVisionTasks(CDN+'/wasm'),'Pelacak');
    say('3/3 Mengunduh model tangan (sekitar 8 MB)...');
    const make=delegate=>limit(HandLandmarker.createFromOptions(files,{
      baseOptions:{delegate,modelAssetPath:'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'},
      runningMode:'VIDEO',numHands:2,minHandDetectionConfidence:.6,minHandPresenceConfidence:.6,minTrackingConfidence:.6}),'Model');
    lm=await make('GPU').catch(()=>make('CPU'));
    say(fingerMode?'Siap. Angkat jarimu.':'Siap. Cubit dua tangan, tarik, lepas. Petik pakai telunjuk.');
  }catch(e){ say('Gagal: '+e.message+'. Coba matikan Brave Shields atau pakai Chrome, lalu tekan lagi.'); $('go').disabled=false }
};
$('full').onclick=()=>{
  const d=document, el=d.documentElement;
  if(d.fullscreenElement) d.exitFullscreen();
  else if(el.requestFullscreen) el.requestFullscreen();
  else say('Browser ini tidak mendukung layar penuh.');
};
document.onfullscreenchange=()=>{$('full').classList.toggle('on',!!document.fullscreenElement)};
label();
document.fonts?.load('800 30px Montserrat').catch(()=>{});
$('inst').onchange=async()=>{
  stopFingers(); showFx(); if(!audio)return;
  say('Memuat suara...'); await preload(); say('Suara siap.');
};
$('main').onchange=()=>{
  fingerMode=$('main').value==='jari'; stopFingers(); hush(); draft=null; pinched={}; last={};
  say(fingerMode?'Mode jari. Angkat jarimu.':'Mode senar. Cubit dua tangan, tarik, lepas. Petik pakai telunjuk.');
};
$('lite').onclick=()=>{
  lite=!lite; nextAt=0; label();
  try{localStorage.setItem('senarLite',lite?'1':'0')}catch{}
  v.srcObject?.getVideoTracks()[0].applyConstraints(camera()).catch(()=>{});
};
$('rec').onclick=()=>{
  if(recorder?.state==='recording'){recorder.stop();$('rec').classList.remove('on');say('Video disimpan.');return}
  if(!lm){say('Nyalakan kamera dulu.');return}
  const out=c.captureStream(30);
  audio.resume(); out.addTrack(audio.rec.stream.getAudioTracks()[0]);
  // audio AAC di mp4 supaya kebaca di galeri HP
  const type=['video/mp4;codecs=avc1.42E01E,mp4a.40.2','video/webm;codecs=vp8,opus','video/webm'].find(t=>MediaRecorder.isTypeSupported(t)), parts=[];
  recorder=new MediaRecorder(out,{mimeType:type});
  recorder.ondataavailable=e=>parts.push(e.data);
  recorder.onstop=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(parts,{type}));a.download='object-x.'+type.split(/[\/;]/)[1];a.click()};
  recorder.start(); $('rec').classList.add('on'); say('Merekam...');
};

// ===== Pedal efek =====
const on={dist:false,rev:false,dly:false,sus:false};
const PEDAL={gitar:[['clean','Akustik'],['dist','Distorsi'],['rev','Reverb'],['dly','Delay']],piano:[['sus','Sustain']]};
const sus=()=>$('inst').value==='piano'&&on.sus;
let fxIn, fxNode;
function buildFx(){
  fxIn=audio.createGain(); const post=audio.createGain(), dry=audio.createGain();
  const shaper=audio.createWaveShaper(), drive=audio.createGain(), level=audio.createGain();
  shaper.curve=Float32Array.from({length:1024},(_,i)=>Math.tanh((i/512-1)*4));
  fxIn.connect(dry); dry.connect(post); fxIn.connect(drive); drive.gain.value=5; drive.connect(shaper); shaper.connect(level); level.connect(post); post.connect(bus);
  const dIn=audio.createGain(), delay=audio.createDelay(1), fb=audio.createGain();
  delay.delayTime.value=.32; fb.gain.value=.4; post.connect(dIn); dIn.connect(delay); delay.connect(fb); fb.connect(delay); delay.connect(bus);
  const rIn=audio.createGain(), verb=audio.createConvolver(), len=audio.sampleRate*(lite?1:2), ir=audio.createBuffer(1,len,audio.sampleRate), d=ir.getChannelData(0);
  for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*(1-i/len)**3;
  verb.buffer=ir; post.connect(rIn); rIn.connect(verb); verb.connect(bus);
  fxNode={dry,level,dIn,rIn}; applyFx();
}
function applyFx(){
  if(!fxNode)return; const g=$('inst').value==='gitar', d=g&&on.dist;
  fxNode.dry.gain.value=d?0:1; fxNode.level.gain.value=d?.35:0;
  fxNode.dIn.gain.value=g&&on.dly?.5:0; fxNode.rIn.gain.value=g&&on.rev?.6:0;
}
function showFx(){
  const list=PEDAL[$('inst').value]; $('fx').hidden=!list; $('fx').innerHTML='';
  for(const [k,name] of list||[]){
    const b=document.createElement('button'); b.textContent=name;
    b.className=(k==='clean'?!(on.dist||on.rev||on.dly):on[k])?'on':'';
    b.onclick=()=>{if(k==='clean')on.dist=on.rev=on.dly=false;else on[k]=!on[k];applyFx();showFx()};
    $('fx').append(b);
  }
  applyFx();
}
showFx();

// ===== Loop musik: 1 birama = 8 ketukan, 4 chord =====
const ROWS=[['kick','Kick'],['snare','Snare'],['hat','Hihat'],['bass','Bass'],['piano','Piano'],['gitar','Gitar'],['sax','Sax'],['trompet','Terompet'],['strings','String']];
let song={bpm:90,chords:['C','Am','F','G'],grid:{kick:'10001000',snare:'00100010',hat:'11111111',bass:'10001010'}};
try{song=JSON.parse(localStorage.getItem('objLoop'))||song}catch{}
const save=()=>{try{localStorage.setItem('objLoop',JSON.stringify(song))}catch{}};
const tonesOf=n=>{const base=BASE[LETTER.indexOf(n[0])]+(n.includes('#')?1:0);return [base,base+(n.endsWith('m')?3:4),base+7]};
let noise, timer=null, step=0, next=0;
function drum(k,t){
  const a=audio.createGain(), len=k==='hat'?.05:.18; a.connect(bus);
  a.gain.setValueAtTime(k==='kick'?.9:k==='snare'?.4:.15,t); a.gain.exponentialRampToValueAtTime(.001,t+len);
  let src;
  if(k==='kick'){src=audio.createOscillator();src.frequency.setValueAtTime(150,t);src.frequency.exponentialRampToValueAtTime(45,t+.15);src.connect(a)}
  else{
    if(!noise){noise=audio.createBuffer(1,audio.sampleRate/4,audio.sampleRate);const d=noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1}
    const f=audio.createBiquadFilter(); f.type='highpass'; f.frequency.value=k==='hat'?7000:1200;
    src=audio.createBufferSource(); src.buffer=noise; src.connect(f); f.connect(a);
  }
  src.start(t); src.stop(t+len);
}
const notesOf=(k,tones,i)=>k==='bass'?[tones[0]-24]:k==='sax'||k==='trompet'?[tones[i%3]+12]:tones;
function tone(inst,m,t,dur,vol){
  const a=audio.createGain(); a.connect(bus);
  a.gain.setValueAtTime(vol,t); a.gain.setTargetAtTime(0,t+dur,.08);
  const o=sample(inst,m,a,t)||voice(inst,m,a,t);
  o.stop(t+dur+.4); o.lfo?.stop(t+dur+.4);
}
function tick(){
  while(next<audio.currentTime+.2){
    const i=step%8, bar=Math.floor(step/8)%4, dt=30/song.bpm, tones=tonesOf(song.chords[bar]);
    for(const [k] of ROWS){
      const row=song.grid[k]; if(row?.[i]!=='1')continue;
      if(k==='kick'||k==='snare'||k==='hat'){drum(k,next);continue}
      let n=1; while(i+n<8&&row[i+n]!=='1')n++; // bunyi sampai ketukan aktif berikutnya
      const ns=notesOf(k,tones,i);
      ns.forEach((m,j)=>tone(k,m,next+(k==='gitar'?j*.02:0),n*dt*.95,(k==='bass'?.8:.5)/Math.sqrt(ns.length)));
    }
    [...$('chords').children].forEach((x,j)=>x.classList.toggle('now',j===bar));
    next+=dt; step++;
  }
}
const stopLoop=()=>{clearInterval(timer);timer=null;$('lplay').textContent='Mainkan loop'};
$('lplay').onclick=async()=>{
  if(timer)return stopLoop();
  initAudio(); await audio.resume(); $('lplay').textContent='Memuat...';
  await Promise.all(ROWS.slice(3).flatMap(([k])=>song.grid[k]?.includes('1')?song.chords.flatMap(ch=>[0,1,2].flatMap(i=>notesOf(k,tonesOf(ch),i).map(m=>load(k,m)))):[]));
  step=0; next=audio.currentTime+.1; clearInterval(timer); timer=setInterval(tick,40); $('lplay').textContent='Stop loop';
};
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopLoop()});
song.chords.forEach((ch,j)=>{
  const sel=document.createElement('select'); sel.setAttribute('aria-label','Chord '+(j+1));
  for(const l of LETTER)for(const x of ['','m','#','#m'])sel.add(new Option(l+x));
  sel.value=ch; sel.onchange=()=>{song.chords[j]=sel.value;save()}; $('chords').append(sel);
});
for(const [k,name] of ROWS){
  const row=document.createElement('div'); row.className='row'; row.append(Object.assign(document.createElement('span'),{textContent:name}));
  for(let i=0;i<8;i++){
    const b=document.createElement('button'); b.setAttribute('aria-label',name+' ketukan '+(i+1));
    b.className=song.grid[k]?.[i]==='1'?'on':'';
    b.onclick=()=>{const a=[...(song.grid[k]||'00000000')];a[i]=a[i]==='1'?'0':'1';song.grid[k]=a.join('');b.classList.toggle('on');save()};
    row.append(b);
  }
  $('grid').append(row);
}
$('bpm').value=song.bpm; $('bpm').oninput=()=>{song.bpm=+$('bpm').value;save()};

// ===== Tombol tutup di tiap panel =====
function head(sheet,title){
  const h=document.createElement('div'); h.className='head'; h.innerHTML='<b></b><button aria-label="Tutup">✕</button>';
  h.firstChild.textContent=title; h.lastChild.onclick=()=>sheet.hidden=true; sheet.prepend(h);
}
// ===== Ikon edit & hapus di ujung tiap senar =====
const ICON={edit:'M4 20h4L19 9l-4-4L4 16zM13.5 6.500l4 4',del:'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13'};
const pinBox=document.createElement('div'), pEdit=document.createElement('div'); let editing;
pinBox.id='pins'; pEdit.className='sheet'; pEdit.hidden=true;
pEdit.innerHTML='<label>Nada<select id="eroot"></select></label><label>Jenis<select id="etype"><option value="maj">Chord mayor</option><option value="min">Chord minor</option><option value="note">Nada tunggal</option></select></label>';
document.body.append(pinBox,pEdit); head(pEdit,'Ubah chord');
NOTES.forEach((n,i)=>$('eroot').add(new Option(n,i)));
$('eroot').onchange=$('etype').onchange=()=>{
  const t=$('etype').value; editing.set={root:+$('eroot').value,minor:t==='min',chord:t!=='note'};
  pluck(strings.indexOf(editing));
};
function pin(){
  const box=document.createElement('div');
  for(const [k,name] of [['edit','Ubah chord'],['del','Hapus senar']]){
    const b=document.createElement('button'); b.setAttribute('aria-label',name);
    b.innerHTML='<svg viewBox="0 0 24 24"><path d="'+ICON[k]+'"/></svg>';
    b.onclick=()=>{
      const st=strings[[...pinBox.children].indexOf(box)]; if(!st)return;
      if(k==='del'){hush();strings.splice(strings.indexOf(st),1);pEdit.hidden=true;drawPins();return}
      editing=st; $('eroot').value=st.set.root; $('etype').value=!st.set.chord?'note':st.set.minor?'min':'maj';
      for(const id in sheets)$(sheets[id]).hidden=true; pEdit.hidden=false;
    };
    box.append(b);
  }
  return box;
}
function drawPins(){
  while(pinBox.children.length<strings.length)pinBox.append(pin());
  while(pinBox.children.length>strings.length)pinBox.lastChild.remove();
  const k=Math.max(innerWidth/c.width,innerHeight/c.height), ox=(innerWidth-c.width*k)/2, oy=(innerHeight-c.height*k)/2;
  strings.forEach((st,i)=>{
    const e=st.a.x>st.b.x?st.a:st.b, x=Math.max(4,Math.min(innerWidth-64,ox+e.x*k-14)), y=oy+e.y*k-14;
    pinBox.children[i].style.transform='translate('+x+'px,'+y+'px)';
  });
}
head($('pStyle'),'Musik'); head($('pLoop'),'Loop'); head($('pSet'),'Atur');
