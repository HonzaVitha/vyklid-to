import {language} from './i18n.js';
import {postalCodes} from './postal-codes.js';
const tr=(a,b)=>language==='en'?b:a;
const clean=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\bnamesti\b/g,'nam').replace(/\btrida\b/g,'tr').replace(/[^a-z0-9/]+/g,' ').trim();
const cache=new Map(),chosen=new WeakMap();
const sourcePath='/assets/ruian-20261130/';
const options={referrerPolicy:'no-referrer',credentials:'omit',cache:'force-cache',redirect:'error'};
function read(name){
 if(!cache.has(name))cache.set(name,fetch(sourcePath+name+'.json',options).then(r=>{if(!r.ok)throw Error();return r.json()}).catch(e=>{cache.delete(name);throw e}));
 return cache.get(name);
}
// Keep the query in this tab. The same compact index serves every Czech town.
// Consecutive streets share city and postcode. Their order is also the ID used
// by the house-number and coordinate files, including repeated street names.
async function streets(){
 const packed=typeof DecompressionStream==='function';
 const response=await fetch(sourcePath+'streets-v1.'+(packed?'bin':'json'),options);
 if(!response.ok)throw Error('Street index');
 const rows=await (packed?new Response(response.body.pipeThrough(new DecompressionStream('gzip'))):response).json();
 const groups=[];
 for(const row of rows){
  const [city,zip]=row,suffix=clean(city+' '+zip);
  for(let i=2;i<row.length;i++){
   const street=row[i];
   groups.push({street,city,zip,id:groups.length,key:clean(street)+' '+suffix});
  }
 }
 return groups;
}
// Rank the complete orientation number (/10) before 10a, /100 or 1021/19.
// Keep each house's original array offset: the routing coordinates use that ID.
function houseRank(value,number){
 const n=value.toLowerCase(),slash=n.indexOf('/');
 if(number.includes('/'))return n===number?0:n.startsWith(number)?3:Infinity;
 const orientation=slash<0?'':n.slice(slash+1);
 if(orientation===number)return 0;
 if(n===number)return 1;
 if(slash>=0&&n.slice(0,slash)===number)return 2;
 if(orientation.startsWith(number))return 3;
 return n.startsWith(number)?4:Infinity;
}
// City links carry a public slug, never an address, postcode or route.
// Only names generated from the same directory as the public pages are shown.
export function areaPreset(params,names){
 const [id,...extra]=params.getAll('locality');
 if(!id||extra.length||!/^[a-z0-9-]{1,80}$/.test(id)||!Object.hasOwn(names,id))return null;
 return {id,name:names[id]};
}
export function roomPreset(params){
 const [rooms,...extra]=params.getAll('rooms');
 // Leave the full share and its validation to applyMovingShare in intake.js.
 if(extra.length||['vehicle','size','f0','l0','f1','l1','km','minutes','extras'].some(k=>params.has(k)))return null;
 return /^(?:[1-9]|1\d|20)$/.test(rooms)?rooms:null;
}
function localRank({city,zip},area){
 if(city===area.name)return 0;
 if(!area.id.startsWith('praha-')||!/(?:^|, )Praha \d+$/.test(city))return 2;
 // RÚIAN uses e.g. "Vinohrady, Praha 2" and older postal districts.
 if(city.endsWith(', '+area.name)||city.startsWith(area.name.replace(/^Praha(?: – |-)/,'')+', '))return 0;
 if(/^praha-\d+$/.test(area.id)&&postalCodes[area.id]?.codes.includes(zip))return 0;
 return 1;
}
let index;
export async function lookup(text,current=()=>true,area=null){
 const terms=clean(text).replace(/ *\/ */g,'/').split(' ').filter(Boolean);
 const pos=terms.findLastIndex((w,i)=>terms[i-1]!=='praha'&&/^\d{1,4}(?:[a-z]|\/\d*[a-z]?)?$/.test(w));
 const number=pos<0?'':terms.splice(pos,1)[0];
 if(!terms.length||text.trim().length<3)return [];
 index??=streets().catch(error=>{index=null;throw error});
 const groups=await index;
 if(!current())return [];
 const matches=[];
 for(const g of groups){
  if(terms.every(w=>/^\d+$/.test(w)?(' '+g.key+' ').includes(' '+w+' '):g.key.includes(w)))matches.push(g);
 }
 const score=g=>(g.key.startsWith(terms[0])?0:4)+(terms.every(t=>(' '+g.key+' ').includes(' '+t+' '))?0:2);
 // A preference changes ranking only. Explicit mentions of another town
 // still work and the user always chooses the actual house number.
 matches.sort((a,b)=>(area?localRank(a,area)-localRank(b,area):0)||score(a)-score(b));
 const output=[];
 for(const g of matches.slice(0,16)){
  if(!current())return [];
  const nums=(await read(Math.floor(g.id/256)))[g.id%256];
  const limit=matches.length===1?6:2;
  const options=number?nums.map((n,index)=>({n,index,rank:houseRank(n,number)}))
   .filter(item=>Number.isFinite(item.rank)).sort((a,b)=>a.rank-b.rank)
   :nums.slice(0,limit).map((n,index)=>({n,index,rank:0}));
  for(const {n,index,rank} of options.slice(0,limit)){
   const address=g.street+' '+n+', '+(g.city?g.city+', ':'')+g.zip;
   output.push({rank,priority:area?localRank(g,area):0,row:{address,zip:g.zip,group:g.id,index,exact:!!number&&rank<=1}});
  }
  if(output.length>=6&&(!number||output.filter(x=>x.rank===0).length>=6))break;
 }
 // A partial house number should never outrank an exact match.
 return output.sort((a,b)=>(a.rank>=3)-(b.rank>=3)||a.priority-b.priority||a.rank-b.rank).slice(0,6).map(x=>x.row);
}
function el(tag,cls,text){const e=document.createElement(tag);e.className=cls;if(text)e.textContent=text;return e}
function suggest(input,postal,params){
 const label=input.closest('label'),wrap=el('div','adr-wrap'),list=el('div','adr-list');
 const view=el('button','address-value');
 view.type='button';view.hidden=true;
 label.before(wrap);wrap.append(label,view,list);
 view.onclick=()=>{view.hidden=true;label.hidden=false;input.focus();input.select()};
 input.addEventListener('blur',()=>{
  if(input.value.trim()&&!list.children.length&&input.scrollWidth>input.clientWidth){
   view.textContent=input.value;view.setAttribute('aria-label',tr('Upravit adresu ','Edit address ')+input.value);
   view.hidden=false;label.hidden=true;
  }
 });
 input.maxLength=160;input.autocomplete='off';input.placeholder=tr('Ulice, číslo domu, obec','Street, house number, town');
 let generation=0,timer,active=-1,auto='',area=null;
 function close(){generation++;clearTimeout(timer);list.replaceChildren();active=-1;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant')}
 input.setAttribute('role','combobox');input.setAttribute('aria-autocomplete','list');list.id='addr-'+crypto.randomUUID();input.setAttribute('aria-controls',list.id);list.setAttribute('role','listbox');close();
 if(params?.get('locality')){
  // Optional hint. Loading it must never block manual entry or pricing.
  import('./area-names.js').then(({areaNames})=>{
   const preset=areaPreset(params,areaNames);
   if(!preset||!input.isConnected||chosen.has(input))return;
   area=preset;
   const original=input.placeholder;
   const hint=el('button','extras-button area-hint',tr('Přednostně ','Prefer ')+area.name+' ×');
   hint.type='button';
   hint.setAttribute('aria-label',tr('Zrušit přednost pro ','Remove preference for ')+area.name);
   input.placeholder=tr('Ulice a číslo, ','Street and number, ')+area.name;
   hint.onclick=()=>{
    close();area=null;input.placeholder=original;hint.remove();
    for(const link of document.querySelectorAll('[data-language-switch]')){
     const url=new URL(link.href);url.searchParams.delete('locality');link.href=url.href;
    }
    if(label.hidden)view.click();else input.focus();
    if(!chosen.has(input))search();
   };
   label.before(hint);
   if(document.activeElement===input){close();search()}
  }).catch(()=>{area=null});
 }
 input.addEventListener('input',()=>{
  close();chosen.delete(input);
  if(postal)postal.closest('label').hidden=false;
  if(postal&&auto&&postal.value===auto){postal.value='';postal.dispatchEvent(new Event('input',{bubbles:true}))}
  auto='';
  search();
 });
 function search(){
  const q=input.value.trim(),gen=generation;if(q.length<3)return;
  timer=setTimeout(async()=>{
   try{
    const rows=await lookup(q,()=>gen===generation&&input.isConnected,area);
    if(gen!==generation||!input.isConnected)return;
    for(const row of rows){
     const b=el('button','adr-choice',row.address);b.type='button';b.tabIndex=-1;b.id=list.id+'-'+list.children.length;b.setAttribute('role','option');
     b.onmousedown=e=>e.preventDefault();
     b.onclick=()=>{if(gen!==generation||input.value.trim()!==q)return;close();input.value=row.address;chosen.set(input,row);input.dispatchEvent(new Event("chosen-address",{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));if(postal){postal.value=auto=row.zip;postal.closest('label').hidden=true;postal.dispatchEvent(new Event('input',{bubbles:true}))}input.focus();input.blur()};
     list.append(b);
    }
    if(!rows.length)list.textContent=tr('Doplňte ulici i obec, případně adresu vepište ručně.','Include street and town or enter manually.');
    input.setAttribute('aria-expanded','true');
   }catch{if(gen===generation)list.textContent=tr('Adresu prosím vyplňte ručně.','Please enter the address manually.')}
  },240);
 }
 input.onkeydown=e=>{
  if(e.isComposing)return;
  if(e.key==='Escape'){close();return}
  const items=list.children;
  if(e.key==='Enter'){
   // Never replace a manually typed address with an unselected suggestion.
   e.preventDefault();
   if(active>=0)items[active]?.click();
   return;
  }
  if(!items.length||!['ArrowDown','ArrowUp'].includes(e.key))return;
  e.preventDefault();
  active=e.key==='ArrowDown'?(active+1)%items.length:active<=0?items.length-1:active-1;
  for(const b of items)b.setAttribute('aria-selected',String(b===items[active]));
  input.setAttribute('aria-activedescendant',items[active].id);items[active].scrollIntoView({block:'nearest'});
 };
 wrap.addEventListener('focusout',()=>setTimeout(()=>{if(!wrap.contains(document.activeElement))close()},160));
}
const stops=()=>[...document.querySelectorAll('.route-stop')];
export function stopNote(){
 return stops().map((s,i)=>tr('Zastávka ','Stop ')+(i+1)+': '+s.querySelector('input').value.trim()+' · '+[...s.querySelectorAll('select')].map(e=>e.selectedOptions[0].textContent).join(', ')+'\n').join('');
}
export function addresses(form,moving){
 const params=new URLSearchParams(location.search);
 const source=el('small','adr-source',tr('Zadejte ulici, číslo a město. Adresy ČÚZK · RÚIAN 11/2026. Lze zadat i ručně.','Enter street, house number and town. Addresses ČÚZK · RÚIAN 11/2026. Manual entry available.'));
 if(!moving){
  const addr=document.querySelector('#address'),local=document.querySelector('#locality');
  local.value='';local.closest('label').hidden=true;
  const carry=document.querySelector('#carry');carry.closest('label').hidden=true;
  addr.setAttribute('form','result');
  const label=addr.closest('label');label.firstChild.textContent=tr('Adresa vyklízení','Clearance address');
  const access=document.querySelector('#access-label');
  access.before(label,source);suggest(addr,document.querySelector('#postcode'),params);
  return;
 }
 const rooms=roomPreset(params);
 if(rooms&&[...form.elements.rooms.options].some(o=>o.value===rooms))form.elements.rooms.value=rooms;
 const route=form.querySelector('.access-fields'),[start,end]=route.querySelectorAll('fieldset');
 const add=el('button','route-add',tr('＋ Přidat zastávku','＋ Add stop'));add.type='button';
 const info=el('p','small route-message',tr('Práci na zastávkách firma nacení zvlášť.','Work at stops is quoted separately.'));
 info.hidden=true;
 const manual=form.querySelector('.manual-km'),old=manual.parentElement;
 route.before(source);route.after(info,manual,old.nextElementSibling);
 function point(section,input,title,postal){
  const label=input.closest('label');label.firstChild.textContent=title;
  section.querySelector('legend').after(label);suggest(input,postal,section===start?params:null);
 }
 point(start,form.elements.from,tr('Adresa nakládky','Pickup address'),form.elements.postcode);
 point(end,form.elements.to,tr('Adresa vykládky','Delivery address'));
 old.remove();
 end.before(add);
 const km=form.elements.km,notice=el('p','small road-result');
 notice.setAttribute('role','status');
 const credit=el('a','',tr('© Přispěvatelé OpenStreetMap · ODbL','© OpenStreetMap contributors · ODbL'));
 credit.href='https://www.openstreetmap.org/copyright';credit.target='_blank';credit.rel='noreferrer';
 const download=el('a','',tr('Silniční data','Road data'));download.href='/assets/cz-261228.bin';download.download='cz-261228.bin';
 source.append(' · ',credit,' · ',download);
 manual.before(notice);
 manual.querySelector('summary').textContent=tr('Upravit kilometry ručně','Adjust distance manually');
 const note=form.querySelector('.distance-note');
 if(note)note.textContent=tr('Vyberte adresy z nabídky. Délku trasy po ČR odhadneme bez aktuálních uzavírek a omezení pro nákladní auta. Bez kilometrů je cena bez dopravy.','Choose suggested addresses. Czech road distances exclude live closures and truck restrictions. Without a distance, transport is excluded.');
 let seq=0,worker,timer;
 const prompt=tr('Pro výpočet kilometrů vyberte všechny adresy z nabídky.','Select each address from the list to calculate distance.');
 function report(distance,message,state,minutes){
  if(minutes==null)delete km.dataset.minutes;else km.dataset.minutes=String(minutes);
  clearTimeout(timer);
  notice.dataset.state=state;
  notice.textContent=message;
  form.dataset.routing=state;
  km.value=distance;km.dispatchEvent(new Event('input',{bubbles:true}));
 }
 function fail(id){
  if(id!==seq)return;
  seq++;worker?.terminate();worker=null;manual.open=true;
  report('',tr('Trasu se nepodařilo spočítat. Zadejte kilometry jedním směrem nebo pokračujte bez dopravy.','Route unavailable. Enter one-way distance or continue without transport.'),'error');
 }
 function recalc(){
  const id=++seq;
  const inputs=[form.elements.from,...stops().map(s=>s.querySelector('input')),form.elements.to];
  const rows=inputs.map(i=>chosen.get(i));
  if(rows.some((r,i)=>!r||r.address!==inputs[i].value)){
   if(km.value!==''||form.dataset.routing!=='waiting')report('',prompt,'waiting');
   return;
  }
  manual.open=false;
  report('',tr('Počítám trasu po silnici…','Calculating road distance…'),'pending');
  timer=setTimeout(()=>fail(id),30000);
  Promise.all(rows.map(async r=>{
   const xy=(await read('xy'+(r.group>>8)))[r.group%256][r.index];
   if(!xy?.[0]||!xy[1])throw Error();
   return xy;
  })).then(points=>{
   if(id!==seq)return;
   worker??=new Worker(new URL('./road-worker.js',import.meta.url),{type:'module'});
   worker.onerror=()=>fail(id);
   worker.onmessage=({data})=>{
    if(data.id!==id||seq!==id)return;
    if(data.failed)return fail(id);
    const detail=data.legs.length>1?' ('+data.legs.map(m=>(m/1000).toLocaleString(language==='en'?'en':'cs',{maximumFractionDigits:1})).join(' + ')+' km)':'';
    report(data.km,tr('Trasa jedním směrem přibližně ','Estimated one-way route ')+data.km+' km'+detail+' · '+data.minutes+' min'+(detail?tr('. Celou trasu zaokrouhlujeme nahoru na km, úseky na desetiny.','. Total rounded up to full km, legs to tenths.') : ''),'ready',data.minutes);
   };
   worker.postMessage({id,points});
  }).catch(()=>fail(id));
 }
 form.addEventListener('input',e=>{
  if(e.target===form.elements.from||e.target===form.elements.to||e.target.matches('.route-stop input'))recalc();
 });
 form.addEventListener('chosen-address',recalc);
 km.addEventListener('input',e=>{
  if(!e.isTrusted)return;delete km.dataset.minutes;
  seq++;clearTimeout(timer);form.dataset.routing=notice.dataset.state='manual';
  notice.textContent=km.value?tr('Ručně zadaná vzdálenost','Manual distance'):prompt;
 });
 function sync(){
  stops().forEach((s,i)=>s.querySelector('legend').textContent=tr('Zastávka ','Stop ')+(i+1));
  info.hidden=!stops().length;
  manual.open=!info.hidden;
  recalc();
 }
 add.onclick=()=>{
  const section=el('fieldset','route-stop'),label=el('label','',tr('Adresa zastávky','Stop address')),input=el('input','');
  input.required=true;label.append(input);section.append(el('legend',''),label);
  for(const n of ['floor0','lift0']){
   const l=form.elements[n].closest('label').cloneNode(true),sel=l.querySelector('select');
   sel.removeAttribute('name');sel.value=n==='floor0'?'0':sel.options[0].value;section.append(l);
  }
  const remove=el('button','route-remove',tr('Odebrat zastávku','Remove stop'));remove.type='button';remove.onclick=()=>{section.remove();sync();add.focus()};
  section.append(remove);add.before(section);suggest(input);sync();input.focus();
 };
}
