// Lirik dari lrclib.net. Chord diketik sendiri lalu disimpan di HP ini.
(()=>{
const el=(t,o={},...kids)=>{const e=Object.assign(document.createElement(t),o);e.append(...kids);return e};
const store=()=>{try{return JSON.parse(localStorage.getItem('objLirik'))||{}}catch{return {}}};
let key='', timer=null;
const input=el('input',{placeholder:'Judul lagu + penyanyi',type:'search'}), find=el('button',{textContent:'Cari'}), list=el('div',{id:'lhasil'});
const text=el('div',{id:'lteks'}), edit=el('textarea',{hidden:true,placeholder:'Tulis chord di atas baris lirik'});
const chord=el('a',{textContent:'Cari chord',target:'_blank',rel:'noopener',hidden:true});
const btnEdit=el('button',{textContent:'Edit chord',hidden:true}), btnScroll=el('button',{textContent:'Gulir',hidden:true});
const panel=el('div',{id:'lpanel',hidden:true},el('div',{className:'bar'},input,find),list,el('div',{className:'bar'},btnScroll,btnEdit,chord),text,edit);
const open=el('button',{id:'lbuka',textContent:'Lirik'});
document.body.append(open,panel);
const stop=()=>{clearInterval(timer);timer=null;btnScroll.textContent='Gulir'};
open.onclick=()=>{panel.hidden=!panel.hidden;open.textContent=panel.hidden?'Lirik':'Tutup';stop()};
function load(title,lyrics){
  stop(); key=title; text.textContent=store()[key]??lyrics; list.innerHTML=''; text.scrollTop=0;
  edit.hidden=true; text.hidden=false; btnEdit.textContent='Edit chord';
  btnEdit.hidden=btnScroll.hidden=chord.hidden=false;
  chord.href='https://www.google.com/search?q='+encodeURIComponent('chord '+title);
}
async function search(){
  const q=input.value.trim(); if(!q)return;
  list.textContent='Mencari...';
  try{
    const res=await fetch('https://lrclib.net/api/search?q='+encodeURIComponent(q)); if(!res.ok)throw 0;
    const found=(await res.json()).filter(x=>x.plainLyrics).slice(0,5);
    list.innerHTML=found.length?'':'Lirik tidak ditemukan. Coba judul lain.';
    for(const x of found){const title=x.trackName+' - '+x.artistName;list.append(el('button',{textContent:title,onclick:()=>load(title,x.plainLyrics)}))}
  }catch{list.textContent='Pencarian gagal. Cek internet lalu coba lagi.'}
}
find.onclick=search; input.onkeydown=e=>{if(e.key==='Enter')search()};
btnEdit.onclick=()=>{
  stop();
  if(edit.hidden){edit.value=text.textContent;edit.hidden=false;text.hidden=true;btnEdit.textContent='Simpan';return}
  text.textContent=edit.value; const all=store(); all[key]=edit.value;
  try{localStorage.setItem('objLirik',JSON.stringify(all))}catch{}
  edit.hidden=true;text.hidden=false;btnEdit.textContent='Edit chord';
};
btnScroll.onclick=()=>{if(timer)return stop();btnScroll.textContent='Berhenti';timer=setInterval(()=>text.scrollTop+=1,90)};
})();
