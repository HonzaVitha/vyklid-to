import {voucherPrice,clearanceBreakdown,estimate,getPriceList,watchPricing,refreshPricing} from './pricing.js';
import {translate as t,language,numberLocale} from './i18n.js';
const vol=document.querySelector('#volume'),access=document.querySelector('#access'),price=document.querySelector('#price');const fmt=n=>(Math.round(n/100)*100).toLocaleString(numberLocale);const configs={item:{unit:'m³',values:[1,4,12,24],def:1},flat:{unit:'m³',values:[4,8,12,15,20,24,30,36],def:12},house:{unit:'m³',values:[12,24,36,48],def:24},cellar:{unit:'m³',values:[1,4,12,24],def:4},clean:{unit:'m²',values:[30,60,90,150],def:60,help:t('Model generálního úklidu. Stav prostoru a typ úklidu upřesníme individuálně.')},garden:{unit:'m²',values:[50,150,300,600],def:150,help:t('Model úklidu zahrady bez kácení a odvozu odpadu. Rozsah prací upřesníme.')},green:{unit:'m³',values:[1,3,6,12],def:3,help:t('Cena závisí na druhu odpadu, nakládce a vzdálenosti.')},rubble:{unit:'t',values:[0.5,1,2,4],def:1,help:t('Pouze orientační odhad pro běžnou suť. Ověříme složení, hmotnost, nosnost vozidla a místo předání. Azbest a nebezpečný odpad vyžadují specializované řešení.')}};const fill=document.querySelector('#fill');const sizeOptions={item:[[1,t('Jeden menší kus')],[2.5,t('Sedačka / velká skříň')],[4,t('Několik kusů nábytku')],[8,t('Vybavení celé místnosti')]],flat:[[7,t('1+kk / 1 místnost')],[10,t('1+1 / 2+kk')],[15,t('2+1 / 3+kk')],[20,t('3+1 / 4+kk')],[26,t('4+1 / 5+kk')],[34,t('5+1 a větší')]],house:[[15,t('1–2 místnosti')],[24,t('3–4 místnosti')],[36,t('5–6 místností')],[48,t('7 a více místností')]],cellar:[[3,t('Malý sklep')],[6,t('Větší sklep')],[12,t('Garáž')],[20,t('Velká půda / dvojgaráž')]],green:[[1,t('Několik pytlů')],[3,t('Menší hromada větví')],[6,t('Velká hromada')],[12,t('Více hromad / celá zahrada')]],rubble:[[0.5,t('Několik pytlů / malá oprava')],[1,t('Menší hromada')],[2,t('Rekonstrukce jedné místnosti')],[4,t('Rozsáhlejší rekonstrukce')]]};let type='item';function hasFill(){return ['flat','house','cellar'].includes(type)}const floor=document.querySelector('#floor');const carry=document.querySelector('#carry');
const transport=document.createElement('small');
transport.id='clearance-plan';transport.setAttribute('role','status');
price.after(transport);
const breakdown=document.createElement('details');
breakdown.id='clearance-breakdown';breakdown.hidden=true;
const caption=document.createElement('summary'),lines=document.createElement('div');
caption.style.cssText='cursor:pointer;padding:9px 0;font-weight:600';
lines.style.cssText='display:grid;gap:6px;padding:4px 0 10px;font-size:14px';
breakdown.append(caption,lines);
price.closest('.estimate').after(breakdown);
function showTransport(x,list){
 const plan=clearanceBreakdown(x,list);if(!plan)return;
 const {vehicle,trips,volume}=plan,en=language==='en';
 const name=vehicle==='large'?(en?'Large truck':'Velké auto'):(en?'Van':'Dodávka');
 const unit=en?(trips===1?'trip':'trips'):(trips===1?'jízda':trips<5?'jízdy':'jízd');
 transport.textContent=(en?'Suggested vehicle · ':'Doporučujeme · ')+name+' · '+volume.toLocaleString(numberLocale,{maximumFractionDigits:4})+' m³ · '+trips+' '+unit;
 // Shared estimates can still specify a longer carry than today's default.
 const distance=carry.selectedOptions[0].textContent.toLocaleLowerCase(numberLocale);
 transport.textContent+=(en?' · Entrance to vehicle: ':' · Od vchodu k autu ')+distance;
 transport.dataset.vehicle=vehicle;transport.dataset.trips=String(trips);transport.hidden=false;
 const money=n=>n.toLocaleString(numberLocale,{maximumFractionDigits:2})+' Kč';
 const number=n=>n.toLocaleString(numberLocale,{maximumFractionDigits:4});
 caption.textContent=(en?'Estimated cost breakdown':'Rozpis orientační ceny')+' · '+money(plan.total);
 lines.replaceChildren();
 function row(title,n){
  const line=document.createElement('div'),amount=document.createElement('strong');
  line.style.cssText='display:flex;justify-content:space-between;gap:10px';
  amount.style.whiteSpace='nowrap';amount.textContent=money(n);
  line.append(title,amount);lines.append(line);
 }
 row(en?'Call-out':'Nájezd',plan.base);
 row((en?'Two workers':'Práce dvojice')+' · '+number(plan.hours)+' h',plan.labor);
 row((en?'Vehicle with driver':'Auto s řidičem')+' · '+number(plan.distance)+' km',plan.driver);
 row((en?'Second worker in transit':'Druhý pracovník na cestě')+' · '+number(plan.minutes)+' min',plan.helper);
 row((en?'Disposal':'Likvidace')+' · '+number(volume)+' m³ × '+money(plan.rate),plan.disposal);
 if(plan.standard>0){
  row(en?'Itemised estimate':'Součet položek',plan.components);
  const comparison=document.createElement('p');
  comparison.textContent=(en?'For flats and houses we use the higher of the itemised estimate and the volume tariff including access. The two prices are not added together.':'U bytů a domů platí vyšší ze dvou cen. Porovnáváme součet položek s cenou podle objemu včetně přístupu. Obě ceny se nesčítají.');
  lines.append(comparison);
  const rate=list.config.clearance.volumeRate.toLocaleString(numberLocale,{maximumFractionDigits:4});
  row((en?'Volume tariff':'Objemový tarif')+' · '+number(volume)+' m³ × '+rate+' Kč',plan.standard);
  if(plan.access)row(en?'Access charge in volume tariff':'Přístup v objemovém tarifu',plan.access);
  row(en?'Volume estimate incl. access':'Cena podle objemu včetně přístupu',plan.standard+plan.access);
 }
 if(plan.total>plan.subtotal)row(en?'Minimum fee adjustment':'Doplatek do minima',plan.total-plan.subtotal);
 const note=document.createElement('small');
 note.textContent=(en?'Estimated one-way haul':'Modelový odvoz jedním směrem')+' · '+number(list.config.clearance.haulKm)+' km / '+list.config.clearance.haulMinutes+' min. '+(en?'Final price depends on actual conditions.':'Konečnou cenu potvrdíme podle skutečného rozsahu a trasy.');
 if(plan.standard>0)note.textContent+=en?' The range is before discount. The voucher applies to the calculated price.':' Rozpětí odhadu je před slevou. Částka s poukazem vychází z rozpisu.';
 if(plan.standard>0){
  const discounted=voucherPrice(plan.total);
  row(en?'Estimate before discount':'Odhad před slevou',plan.total);
  row(en?'10% off with a voucher':'Sleva 10 % s poukazem',discounted-plan.total);
  row(en?'With a valid 10% voucher':'S platným 10% poukazem',discounted);
 }
 lines.append(note);breakdown.hidden=false;breakdown.dataset.total=String(plan.total);
}
function calc(){breakdown.hidden=true;transport.hidden=true;transport.textContent='';const next=document.querySelector('#next');if(document.getElementById('manual-photo-mode')?.checked){price.textContent=language==='en'?'By email after review':'E-mailem po posouzení';next.disabled=false;return;}const list=getPriceList();if(!list){price.textContent=t('Ceník se načítá nebo není dostupný.');next.disabled=true;return;}try{const x={service:type,size:Number(vol.value),fill:hasFill()?Number(fill.value):1,floor:Number(floor.value),elevator:access.value,carry:Number(carry.value)},q=estimate(x,list);showTransport(x,list);price.textContent=fmt(q.min_czk)+'–'+fmt(q.max_czk)+t(' Kč');next.disabled=false;}catch{price.textContent=t('Cenu nelze vypočítat.');next.disabled=true;}}
function examples(){const list=getPriceList();const rows=document.querySelectorAll('.price-example .price-range strong');const scopes=[['item',4],['flat',15],['house',36]];rows.forEach((row,i)=>{if(!scopes[i])return;if(!list){row.textContent='—';return;}const [service,size]=scopes[i],q=estimate({service,size,fill:1,floor:0,elevator:'none',carry:0},list);row.textContent=fmt(q.min_czk)+'–'+fmt(q.max_czk)+t(' Kč');});}
watchPricing(()=>{calc();examples();});
function choose(b){type=b.dataset.type;let c=configs[type];document.querySelectorAll('.option').forEach(x=>{x.classList.toggle('active',x===b);x.setAttribute('aria-pressed',x===b)});const options=sizeOptions[type]||c.values.map(v=>[v,v.toLocaleString(numberLocale)+' '+c.unit]);vol.replaceChildren(...options.map(([v,label])=>new Option(label+(type==='cellar'?' · '+v+' m³':''),v)));vol.selectedIndex=type==='flat'?2:type==='house'?1:0;fill.value='1';document.querySelector('#fill-label').style.display=hasFill()?'block':'none';document.querySelector('#quantity-label').textContent=type==='flat'?t('Dispozice bytu'):type==='house'?t('Počet místností'):type==='cellar'?t('Velikost prostoru'):type==='item'?t('Co potřebujete odvézt?'):c.unit==='m²'?t('Přibližná plocha'):t('Rozsah odpadu');const moving=['item','flat','house','cellar','green','rubble'].includes(type);document.querySelector('#access-label').style.display=moving&&type!=='green'?'block':'none';floor.value='0';carry.value='0';access.value='none';document.querySelector('#service-help').textContent=c.help||t('Odhad podle velikosti prostoru a množství věcí. Fotografie lze přiložit podle dostupnosti ve formuláři.');calc()}document.querySelectorAll('.option').forEach(b=>b.onclick=()=>{choose(b);refreshPricing();});document.querySelectorAll('[data-service]').forEach(a=>a.onclick=()=>choose(document.querySelector('[data-type="'+a.dataset.service+'"]')));carry.onchange=vol.onchange=fill.onchange=access.onchange=floor.onchange=()=>{calc();refreshPricing();};choose(document.querySelector('.option.active'));examples();const p=document.querySelector('#postcode');document.querySelector('#next').onclick=()=>{if(!p.reportValidity())return;document.querySelector('#result').style.display='block';document.querySelector('#next').style.display='none';document.querySelector('#result').scrollIntoView({block:'start'});document.querySelector('#result input').focus({preventScroll:true})};calc();const form=document.querySelector('#result');const timing=()=>form.querySelector('input[name="timing"]:checked').value;const dateInput=document.querySelector('#date');function syncTiming(){const specific=timing()==='specific';document.querySelector('#date-wrap').hidden=!specific;dateInput.disabled=!specific;dateInput.required=specific;if(!specific)dateInput.value=''}form.querySelectorAll('input[name="timing"]').forEach(el=>el.addEventListener('change',syncTiming));syncTiming();function shareUrl(){const u=new URL(location.href);u.search='';u.hash='kalkulace';if(document.getElementById('company-job').checked)u.searchParams.set('firma','1');for(const [k,v] of Object.entries({service:type,size:vol.value,fill:fill.value,floor:floor.value,lift:access.value,carry:carry.value}))u.searchParams.set(k,v);return u.href}
// The address book uses the locality as a search preference only.
// Restore calculator controls from valid options, never customer data.
const params=new URLSearchParams(location.search);
if(params.get('firma')==='1'&&!params.has('service')){
 params.set('service','item');
 params.set('size','4');
}
const selected=Array.from(document.querySelectorAll('.option')).find(b=>b.dataset.type===params.get('service'));
if(selected&&params.getAll('service').length===1){
 choose(selected);
 for(const [el,key] of [[vol,'size'],[fill,'fill'],[floor,'floor'],[access,'lift'],[carry,'carry']]){
  const values=params.getAll(key);
  if(values.length===1&&Array.from(el.options).some(o=>o.value===values[0]))el.value=values[0];
 }
 calc();
}
document.querySelector('#share').onclick=()=>{const service=document.querySelector('.option.active').textContent.trim();const body=[t('Dobrý den,'),t('posílám odkaz na službu vyklízení.'),'',t('Služba: ')+service,t('Rozsah: ')+vol.selectedOptions[0].textContent,t('Orientační cena: ')+price.textContent,'',t('Kalkulace: ')+shareUrl(),t('Cena není závazná.')].join('\n');location.href='mailto:?subject='+encodeURIComponent(t('Orientační kalkulace – Zvládnem.to'))+'&body='+encodeURIComponent(body)};document.querySelector('#copy').onclick=async()=>{try{await navigator.clipboard.writeText(shareUrl());document.querySelector('#share-status').textContent=t('Odkaz zkopírován.')}catch(e){document.querySelector('#share-status').textContent=t('Odkaz: ')+shareUrl()}};document.querySelector('#date').min=new Date().toLocaleDateString('sv-SE');


document.addEventListener('manual-photo-mode',calc);
