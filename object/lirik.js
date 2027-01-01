// Lirik dari lrclib.net. Chord diketik atau ditempel sendiri lalu disimpan di HP ini.
(()=>{
const el=(t,o={},...kids)=>{const e=Object.assign(document.createElement(t),o);e.append(...kids);return e};
const GLASS='<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>';
const store=()=>{try{return JSON.parse(localStorage.getItem('objLirik'))||{}}catch{return {}}};
const CHORD=/^[A-G](#|b)?(maj|min|dim|aug|sus|add|m)?\d*((sus|add)\d+)?(\/[A-G](#|b)?)?$/;
let key='', raw='', timer=null;
const input=el('input',{placeholder:'Cari judul atau penyanyi',type:'search'}), find=el('button',{innerHTML:GLASS,ariaLabel:'Cari'});
const list=el('div',{id:'lhasil'}), title=el('div',{id:'ljudul'}), text=el('div',{id:'lteks',hidden:true});
const edit=el('textarea',{hidden:true,placeholder:'Tempel chord dan lirik di sini'});
const btnScroll=el('button',{textContent:'Gulir'}), btnEdit=el('button',{textContent:'Edit chord'}), chord=el('a',{textContent:'Cari chord',target:'_blank',rel:'noopener'});
const tools=el('div',{className:'alat',hidden:true},btnScroll,btnEdit,chord);
const panel=el('div',{id:'lpanel',hidden:true},el('div',{className:'cari'},input,find),list,title,tools,text,edit);
const open=el('button',{id:'lbuka',innerHTML:GLASS,ariaLabel:'Cari lirik dan chord'});
document.body.append(open,panel);
// chord diberi warna: baris yang isinya chord semua, atau chord dalam [kurung]
function render(){
  text.textContent='';
  for(const line of raw.split('\n')){
    const words=line.trim().split(/\s+/).filter(w=>!/^([|\-.:()]+|x\d+|\d+x|intro:?|reff:?)$/i.test(w));
    const all=words.length&&words.every(w=>CHORD.test(w.replace(/^[(\[|]+|[)\]|,]+$/g,'')));
    for(const part of line.split(all?/(\s+)/:/(\[[^\]]+\])/)){
      const hit=all?CHORD.test(part.replace(/^[(\[|]+|[)\]|,]+$/g,'')):/^\[.+\]$/.test(part)&&CHORD.test(part.slice(1,-1));
      text.append(hit?el('span',{className:'ch',textContent:part}):part);
    }
    text.append('\n');
  }
}
const stop=()=>{clearInterval(timer);timer=null;btnScroll.textContent='Gulir'};
const editing=on=>{edit.hidden=!on;text.hidden=on;btnEdit.textContent=on?'Simpan':'Edit chord'};
open.onclick=()=>{panel.hidden=!panel.hidden;open.innerHTML=panel.hidden?GLASS:'<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>';stop()};
function load(name,lyrics){
  stop(); key=name; raw=store()[key]??lyrics; render(); list.textContent=''; title.textContent=name; tools.hidden=false; editing(false); text.scrollTop=0;
  chord.href='https://www.google.com/search?q='+encodeURIComponent('chord '+name);
}
async function search(){
  const q=input.value.trim(); if(!q)return;
  list.textContent='Mencari...';
  try{
    const res=await fetch('https://lrclib.net/api/search?q='+encodeURIComponent(q)); if(!res.ok)throw 0;
    const found=(await res.json()).filter(x=>x.plainLyrics).slice(0,5);
    list.textContent=found.length?'':'Lirik tidak ditemukan. Coba judul lain.';
    for(const x of found)list.append(el('button',{onclick:()=>load(x.trackName+' - '+x.artistName,x.plainLyrics)},x.trackName,el('small',{textContent:x.artistName})));
  }catch{list.textContent='Pencarian gagal. Cek internet lalu coba lagi.'}
}
find.onclick=search; input.onkeydown=e=>{if(e.key==='Enter')search()};
btnEdit.onclick=()=>{
  stop();
  if(edit.hidden){edit.value=raw;editing(true);return}
  raw=edit.value; const all=store(); all[key]=raw;
  try{localStorage.setItem('objLirik',JSON.stringify(all))}catch{}
  render(); editing(false);
};
btnScroll.onclick=()=>{if(timer)return stop();btnScroll.textContent='Berhenti';timer=setInterval(()=>text.scrollTop+=1,90)};
})();
