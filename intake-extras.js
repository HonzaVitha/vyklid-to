import {translate as t,language} from './i18n.js';
const tr=(cs,en)=>language==='en'?en:cs;
const element=(tag,text,className)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(className)e.className=className;return e;};
const button=(text,handler)=>{const b=element('button',text,'extras-button');b.type='button';b.addEventListener('click',handler);return b;};
async function compress(file){
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>12*1024*1024)throw Error(tr('Vyberte JPG, PNG nebo WebP do 12 MB.','Choose a JPG, PNG or WebP up to 12 MB.'));
 let image,url;
 try{
  if(typeof createImageBitmap==='function')image=await createImageBitmap(file);
  else {url=URL.createObjectURL(file);image=new Image();image.src=url;await image.decode();}
  const width=image.width,height=image.height;if(!width||!height||width*height>40000000)throw Error(tr('Obrázek je příliš velký.','The image is too large.'));
  const canvas=document.createElement('canvas'),context=canvas.getContext('2d',{alpha:false});
  if(!context)throw Error();
  for(const max of [1200,1000,800,600]){
   const scale=Math.min(1,max/Math.max(width,height));canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale));
   context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(image,0,0,canvas.width,canvas.height);
   for(const quality of [.84,.72,.58]){
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
    if(blob&&blob.type==='image/jpeg'&&blob.size<=210000){
     const bytes=new Uint8Array(await blob.arrayBuffer());let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(binary);
    }
   }
  }
  throw Error(tr('Fotografii se nepodařilo zmenšit.','The photo could not be compressed.'));
 }finally{image?.close?.();if(url)URL.revokeObjectURL(url);}
}
export function photoPicker(anchor,onChange){
 const section=element('fieldset',null,'intake-extras'),legend=element('legend',tr('Fotografie (nepovinné)','Photos (optional)'));
 const label=element('label',tr('Přidat až 2 fotografie','Add up to 2 photos'));
 const input=document.createElement('input');input.type='file';input.accept='image/jpeg,image/png,image/webp';input.multiple=true;input.setAttribute('aria-describedby','photo-guide');label.append(input);
 const guide=element('p',tr('JPG, PNG nebo WebP do 12 MB za kus. Obrázky zmenšíme a odstraníme původní metadata. Nepřikládejte doklady, obličeje ani citlivé údaje. Fotografie odešleme pouze s poptávkou provozovateli.','JPG, PNG or WebP up to 12 MB each. We resize images and remove original metadata. Do not include identity documents, faces or sensitive information. Photos are sent only with your enquiry to the operator.'),'small');guide.id='photo-guide';
 const message=element('p',null,'small');message.setAttribute('role','status');
 const previews=element('div',null,'photo-previews');let photos=[],busy=false,generation=0;
 function render(){previews.replaceChildren();photos.forEach((value,i)=>{const tile=element('div',null,'photo-tile'),img=document.createElement('img');img.src='data:image/jpeg;base64,'+value;img.alt=tr('Fotografie ','Photo ')+(i+1);tile.append(img,button(tr('Odebrat ','Remove ')+(i+1),()=>{photos.splice(i,1);render();onChange();}));previews.append(tile);});}
 const clear=button(tr('Odebrat všechny','Remove all'),()=>{generation++;busy=false;photos=[];input.value='';input.disabled=false;message.textContent='';render();onChange();});
 input.addEventListener('change',async()=>{
  const files=Array.from(input.files||[]);if(!files.length)return;
  const current=++generation;photos=[];render();busy=true;input.disabled=true;message.textContent=tr('Připravuji fotografie…','Preparing photos…');onChange();
  try{
   if(files.length>2)throw Error(tr('Vyberte nejvýše dvě fotografie.','Select no more than two photos.'));
   const next=[];for(const file of files)next.push(await compress(file));if(current!==generation)return;
   photos=next;message.textContent=tr('Fotografie jsou připravené.','Photos are ready.');render();
  }catch(e){if(current===generation){photos=[];message.textContent=e.message||tr('Fotografie nelze přiložit.','Unable to attach photos.');}}
  finally{if(current===generation){busy=false;input.disabled=false;input.value='';onChange();}}
 });
 section.append(legend,guide,label,message,previews,clear);anchor.after(section);
 return {get photos(){return photos.slice()},get busy(){return busy},clear(){generation++;photos=[];busy=false;input.value='';section.remove();}};
}
async function request(path,data,signal){
 const res=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...data,mapy_requested:true,language}),signal});
 if(!res.ok)throw Error('mapy');return await res.json();
}
export function routeTools(form,moving){
 const inputs=moving?[form.elements.from,form.elements.to]:[document.getElementById('address')];
 if(inputs.some(x=>!x))return;
 const km=moving?form.elements.km:null,section=element('section',null,'intake-extras');
 const check=document.createElement('input');check.type='checkbox';
 const label=element('label',null,'route-optin');
 label.append(check,document.createTextNode(tr(' Použít našeptávání adres a výpočet trasy přes Mapy.com',' Use Mapy.com address suggestions and route calculation')));
 const desc=element('p',tr('Volitelné. Po zapnutí předáváme zadané části adres a vybrané souřadnice službě Mapy.com. Bez zapnutí můžete adresu i kilometry zadat ručně.','Optional. When enabled, typed address fragments and selected coordinates are sent to Mapy.com. You can enter addresses and distance manually without enabling it.'),'small');
 const attrib=element('div',null,'mapy-attribution');attrib.hidden=true;
 const status=element('p',null,'small');status.setAttribute('role','status');
 const selected=new Map(),states=new Map();let routeController=null,lastAuto=null,routeGeneration=0,applyingRoute=false;
 section.append(label,desc,attrib,status);inputs[0].closest('label').before(section);
 function clearRoute(){
  routeGeneration++;routeController?.abort();routeController=null;
  if(km&&lastAuto!==null&&km.value===String(lastAuto)){applyingRoute=true;km.value='';km.dispatchEvent(new Event('input',{bubbles:true}));applyingRoute=false;}
  lastAuto=null;
 }
 async function calculate(){
  if(!moving||!check.checked||inputs.some(i=>!selected.has(i)))return;
  clearRoute();const generation=routeGeneration,controller=new AbortController();routeController=controller;
  status.textContent=tr('Zjišťuji délku silniční trasy…','Calculating road distance…');
  try{
   const result=await request('/api/route',{from:selected.get(inputs[0]),to:selected.get(inputs[1])},controller.signal);
   if(generation!==routeGeneration||!check.checked)return;
   if(!Number.isInteger(result.km)||result.km<0||result.km>1500)throw Error();
   applyingRoute=true;lastAuto=result.km;km.value=String(result.km);km.dispatchEvent(new Event('input',{bubbles:true}));applyingRoute=false;
   status.textContent=tr('Délka trasy: ','Route distance: ')+result.km+' km. '+tr('Orientační trasa pro osobní auto; nákladní vůz a přístup potvrdíme individuálně. Kilometry můžete upravit.','Estimated passenger-car route; truck restrictions and access are confirmed individually. You can change the distance.');
  }catch(e){if(e.name!=='AbortError'&&generation===routeGeneration)status.textContent=tr('Trasu nelze spočítat. Zadejte kilometry ručně.','Unable to calculate the route. Enter the distance manually.');}
 }
 for(const input of inputs){
  input.maxLength=160;
  const list=element('div',null,'address-options');list.setAttribute('aria-label',tr('Nabídka adres','Address suggestions'));input.closest('label').after(list);
  const state={list,timer:null,controller:null,seq:0};states.set(input,state);
  const cancel=()=>{clearTimeout(state.timer);state.controller?.abort();state.seq++;list.replaceChildren();};
  const query=()=>{
   cancel();if(!check.checked||input.value.trim().length<4)return;
   const text=input.value.trim().slice(0,120),seq=state.seq;
   state.timer=setTimeout(async()=>{
    const controller=new AbortController();state.controller=controller;
    try{
     const r=await request('/api/address-suggest',{query:text},controller.signal);
     if(seq!==state.seq||!check.checked||input.value.trim().slice(0,120)!==text)return;
     for(const item of Array.isArray(r.items)?r.items.slice(0,5):[]){
      if(typeof item.label!=='string'||!item.position)continue;
      list.append(button(item.label,()=>{cancel();clearRoute();selected.set(input,item.position);input.value=item.label;input.dispatchEvent(new Event('change',{bubbles:true}));input.focus();calculate();}));
     }
     if(!list.children.length)status.textContent=tr('Nenašli jsme odpovídající adresu. Můžete ji zadat ručně.','No matching address. You may enter it manually.');
    }catch(e){if(e.name!=='AbortError'&&seq===state.seq)status.textContent=tr('Našeptávání není dostupné. Adresu zadejte ručně.','Suggestions are unavailable. Enter the address manually.');}
   },450);
  };
  state.query=query;state.cancel=cancel;
  input.addEventListener('input',()=>{selected.delete(input);clearRoute();query();});
  input.addEventListener('keydown',e=>{if(e.key==='Escape')cancel();});
 }
 check.addEventListener('change',()=>{
  if(check.checked){
   if(!attrib.children.length){
    const link=document.createElement('a');link.href='https://mapy.com/';link.target='_blank';link.rel='noopener noreferrer';
    const logo=document.createElement('img');logo.src='https://api.mapy.com/img/api/logo_green.svg';logo.alt='Mapy.com';logo.referrerPolicy='no-referrer';logo.height=20;link.append(logo);
    const copyright=document.createElement('a');copyright.href='https://api.mapy.com/copyright';copyright.textContent='© Seznam.cz a.s. a další';copyright.target='_blank';copyright.rel='noopener noreferrer';attrib.append(link,copyright);
   }
   attrib.hidden=false;states.forEach(state=>state.query());
  }else{
   states.forEach(state=>state.cancel());selected.clear();clearRoute();attrib.replaceChildren();attrib.hidden=true;status.textContent='';
  }
 });
 if(km)km.addEventListener('input',()=>{if(!applyingRoute){routeGeneration++;routeController?.abort();routeController=null;lastAuto=null;status.textContent=tr('Používáme ručně zadané kilometry.','Using manually entered distance.');}});
}
