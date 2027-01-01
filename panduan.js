(()=>{
const $=id=>document.getElementById(id), N=['jempol','telunjuk','tengah','manis','kelingking'];
// tiap contoh: [nama, jari tangan kanan/satu tangan, jari tangan kiri]
const ROOT=['A','B','C','D','E','F','G'], RIGHT=[[0],[1],[2],[3],[4],[0,1,2,3,4],[0,4]];
const chords=(suffix,left)=>ROOT.map((n,k)=>[n+suffix,RIGHT[k],left]);
const TABS=[
 ['Mayor','Tangan kanan saja.',chords('')],
 ['Minor','Tangan kanan + jempol kiri.',chords('m',[0])],
 ['# Mayor','Tangan kanan + telunjuk kiri (jempol + telunjuk juga bisa).',chords('#',[1])],
 ['# Minor','Tangan kanan + jempol dan jari tengah kiri (jari tengah saja juga bisa).',chords('#m',[0,2])],
 ['Stop','Kepalkan tangan kanan untuk menghentikan bunyi.',[['■',[]]]],
 ['Senar','Pilih Mode senar di Atur. Cubit dua tangan, tarik, lepas, lalu petik dengan telunjuk. Pindah senar, bunyi sebelumnya berhenti.',[['♪']]]
];
// [x pangkal, y pangkal, x ujung, y ujung] untuk tangan kanan seperti di layar
const F=[[38,108,6,76],[43,80,36,20],[61,77,60,8],[79,80,84,18],[95,87,108,40]];
const hand=label=>'<svg viewBox="0 0 120 165">'+(label==='KIRI'?'<g transform="matrix(-1 0 0 1 120 0)">':'<g>')+
  F.map(([a,b,c,d])=>`<line class="f" x1="${a}" y1="${b}" x2="${c}" y2="${d}" style="transform-origin:${a}px ${b}px"/>`).join('')+
  '<path class="palm" d="M34 82Q60 66 104 84Q108 125 88 142H48Q30 128 34 82Z"/></g>'+`<text x="60" y="160">${label}</text></svg>`;
const STRING='<svg viewBox="0 0 240 140" style="max-width:100%"><path class="str" d="M30 70Q120 70 210 70"/><circle class="pl" cx="30" cy="70" r="11"/><circle class="pr" cx="210" cy="70" r="11"/><circle class="tip" cx="120" cy="70" r="10"/></svg>';
let tab=0, i=0, timer, kind='';
const set=(svg,up)=>svg.querySelectorAll('.f').forEach((l,k)=>{const on=up.includes(k);l.classList.toggle('up',on);l.style.transform=on?'none':'scale(.34)'});
function show(){
  const [,text,list]=TABS[tab], [name,r,l]=list[i];
  const now=tab===5?'s':l?'2':'1';
  if(now!==kind){kind=now;$('stage').innerHTML=now==='s'?STRING:now==='2'?hand('KIRI')+hand('KANAN'):hand('KANAN')}
  if(now!=='s'){const svg=$('stage').querySelectorAll('svg');requestAnimationFrame(()=>{if(l){set(svg[0],l);set(svg[1],r)}else set(svg[0],r)})}
  const g=$('gname');g.textContent=name;g.classList.remove('pop');void g.offsetWidth;g.classList.add('pop');
  const names=a=>a.map(k=>N[k]).join(' + ')||'kepalan';
  $('gtext').innerHTML=text+(tab<4?'<br><b>'+(l?'Kiri: '+names(l)+'<br>Kanan: '+names(r):names(r))+'</b>':'');
  [...$('tabs').children].forEach((b,k)=>b.classList.toggle('on',k===tab));
  $('dots').innerHTML='';
  if(list.length>1)list.forEach((x,k)=>{const b=document.createElement('button');b.textContent=x[0];b.className=k===i?'on':'';b.onclick=()=>{i=k;show();play()};$('dots').append(b)});
}
const play=()=>{clearInterval(timer);timer=setInterval(()=>{i=(i+1)%TABS[tab][2].length;if(TABS[tab][2].length>1)show()},2200)};
TABS.forEach((t,k)=>{const b=document.createElement('button');b.textContent=t[0];b.onclick=()=>{tab=k;i=0;show();play()};$('tabs').append(b)});
const close=()=>{$('guide').hidden=true;clearInterval(timer)};
$('help').onclick=()=>{$('guide').hidden=false;show();play()};
$('gx').onclick=close; $('guide').onclick=e=>{if(e.target===$('guide'))close()};
$('hide').onclick=()=>{document.body.classList.add('nodock');$('pStyle').hidden=$('pSet').hidden=true};
$('show').onclick=()=>document.body.classList.remove('nodock');
})();
(()=>{
const pick=document.getElementById('theme'), apply=t=>{if(t==='neon')delete document.body.dataset.theme;else document.body.dataset.theme=t;pick.value=t};
let t='kaca'; try{t=localStorage.getItem('senarTema')||t}catch{}
apply(t); if(!pick.value)apply('kaca');
pick.onchange=()=>{apply(pick.value);try{localStorage.setItem('senarTema',pick.value)}catch{}};
})();
