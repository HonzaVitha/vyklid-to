import {testLabel} from './inquiry-kind.mjs';
// Protected HTML and script are served by the Worker only after verifying Access identity.
import {STAFF_LAYOUT_CSS,PRICING_LAYOUT_CSS} from "./staff-layout.mjs";
export const STAFF_HTML=`<!doctype html><html lang="cs"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Zakázky | Zvládnem.to</title><style>
:root{font:16px system-ui;color:#192f27;background:#f6f5ed}*{box-sizing:border-box}body{margin:0}header{background:#173e32;color:white;padding:1rem max(1rem,calc((100vw - 1060px)/2));font-size:1.2rem;font-weight:700}main{max-width:1060px;margin:auto;padding:1rem}h1{font-size:1.6rem}h2{font-size:1.2rem}nav{display:flex;flex-wrap:wrap;gap:.5rem;margin:1rem 0}article{background:white;border:1px solid #d5ddd1;border-radius:12px;padding:1rem;margin:.75rem 0;overflow-wrap:anywhere}button,input,select,textarea{font:inherit;border:1px solid #79988b;border-radius:7px;padding:.65rem;max-width:100%}button{background:#215d47;color:white;cursor:pointer}button:disabled{opacity:.5}button.secondary{color:#215d47;background:white}label{display:block;margin:.5rem 0}input,select,textarea{display:block;width:100%;margin-top:.25rem}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit}p{line-height:1.5}#status{min-height:1.5rem}small{color:#526a5f}aside{background:#fff4d7;padding:.75rem;border-radius:8px}table{width:100%;border-collapse:collapse;font-size:.9rem}th,td{text-align:left;padding:.45rem;border-bottom:1px solid #ddd}section{overflow:auto}button:focus-visible{outline:3px solid #bb8b21}article button{margin:.25rem .25rem .25rem 0}article p{margin:.5rem 0}td p{margin:0 0 .25rem}textarea{resize:vertical}td button{white-space:normal}[hidden]{display:none!important}fieldset{min-width:0;max-width:100%;margin:12px 0;padding:10px;border:1px solid #c9dcd4;border-radius:8px}fieldset label{display:flex;align-items:center;gap:8px}fieldset input[type=checkbox]{width:20px;min-height:20px}summary{overflow-wrap:anywhere;cursor:pointer}.ga-link{display:inline-block;padding:12px 16px;background:#075985;color:white;border-radius:8px;text-decoration:none;font-weight:600}.ga-link:hover{text-decoration:underline}</style></head>
<body><header>Zvládnem.to · Zakázky</header><main><h1 id="title">Přehled</h1><p id="status" role="status">Ověřuji přihlášení…</p><label id="section-picker">Sekce<select id="section-select" aria-label="Sekce administrace"></select></label><nav id="nav" aria-label="Sekce"></nav><section id="content"></section></main><script src="/staff.js" defer></script></body></html>`.replace("</style>",STAFF_LAYOUT_CSS+PRICING_LAYOUT_CSS+"</style>");
// Keep browser source as raw text: bundler helpers (e.g. __name) must not leak into a serialized function.
export const STAFF_JS=String.raw`(function browserApp(){
 'use strict';
 const $=id=>document.getElementById(id);
 const nav=$('nav'),root=$('content'),status=$('status');
 const labels={clearance:'Vyklízení',moving:'Stěhování',item:'Odvoz nábytku',flat:'Vyklízení bytu',house:'Vyklízení domu',cellar:'Vyklízení sklepa',new:'Nová',contacted:'Kontaktován zákazník',quoted:'Nabídka odeslána',awaiting:'Čeká na odpověď',no_response:'Bez odpovědi',lost:'Nezískaná',cancelled:'Zrušená',offered:'Nabídnuta partnerovi',assigned:'Převzata partnerem',confirm:'Čeká na potvrzení zákazníka',done:'Dokončena',archive:'Archivována',draft:'Podklad k vyúčtování',issued:'Vystavena',paid:'Zaplacena',overdue:'Po splatnosti',void:'Zrušena'};
 const inquiryStates=['new','contacted','quoted','awaiting','no_response','lost','cancelled'];
 const jobStates=['new','offered','assigned','confirm','done','archive'];
 const closedInquiry=state=>['lost','cancelled'].includes(state);
 const recordFilters={};
 let role,partners=[],active='jobs',busy=false,navTabs=[];
 const el=(tag,txt,parent)=>{const a=document.createElement(tag);if(txt!==undefined)a.textContent=String(txt);if(parent)parent.append(a);return a;};
 const feeInfo=net=>'Provize bez DPH '+money(net)+' · DPH 21 % '+money(net*21/100)+' · včetně DPH '+money(net*121/100);
 const money=n=>Number.isFinite(n)?n.toLocaleString('cs-CZ')+' Kč':'—';
 async function api(path,data){const r=await fetch('/api/portal/'+path,{cache:'no-store',...(data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})});if(!r.ok&&(path==='ad-results'||path==='pricing'||path.startsWith('partners/'))&&r.status===400){const body=await r.json();throw Error(body.error||'Zkontrolujte zadané údaje.');}if(!r.ok)throw Error(r.status===401?'Přihlášení není platné.':r.status===409?'Stav se mezitím změnil. Obnovte seznam.':'Operace nebyla potvrzena ('+r.status+').');return r.json();}
 function button(parent,txt,fn){const b=el('button',txt,parent);b.type='button';b.addEventListener('click',async()=>{if(busy)return;busy=true;b.disabled=true;const picker=$('section-select');if(parent===nav&&picker)picker.disabled=true;try{await fn();if(parent!==nav)status.textContent='Operace potvrzena.';}catch(e){status.textContent=e.message;}finally{busy=false;b.disabled=false;if(parent===nav&&picker)picker.disabled=false;syncNavigation();}});return b;}
 function syncNavigation(){
  const selected=navTabs.find(([id])=>id===active),picker=$('section-select');
  for(const b of nav.children){if(selected&&b.textContent===selected[1])b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}
  if(picker&&selected)picker.value=selected[0];
 }
 function installSectionPicker(tabs){
  navTabs=tabs;const picker=$('section-select');if(!picker)return;
  for(const [id,title] of tabs){const option=el('option',title,picker);option.value=id;}
  picker.addEventListener('change',()=>{const index=navTabs.findIndex(([id])=>id===picker.value);if(index>=0){nav.children[index].click();window.scrollTo(0,0);}});
  syncNavigation();
 }
 function formatTables(){
  for(const t of root.querySelectorAll('table')){
   if(t.classList.contains('record-table'))continue;
   const headers=Array.from(t.querySelectorAll('thead th'));if(!headers.length)continue;
   t.classList.add('responsive-table');t.setAttribute('role','table');
   for(const h of headers){h.scope='col';h.setAttribute('role','columnheader');}
   for(const row of t.querySelectorAll('tr'))row.setAttribute('role','row');
   for(const body of t.querySelectorAll('thead,tbody'))body.setAttribute('role','rowgroup');
   for(const tr of t.querySelectorAll('tbody tr'))Array.from(tr.cells).forEach((cell,i)=>{cell.setAttribute('role','cell');cell.setAttribute('data-label',headers[i]?.textContent||'');});
  }
 }
 const isTestRecord=row=>row.is_test!=null?Boolean(row.is_test):${testLabel}.test(String(row.name||'')+' '+String(row.note||''));
 function recordFilter(rows,tab){
  const toolbar=el('div',undefined,root);toolbar.className='record-toolbar';
  const search=field(toolbar,'Hledat v seznamu','search');search.required=false;search.placeholder='Jméno, e-mail, PSČ…';search.setAttribute('autocomplete','off');
  const label=el('label','Záznamy',toolbar),select=el('select',undefined,label);select.setAttribute('aria-label','Záznamy');
  for(const [id,title] of [['all','Všechny'],['test','Označené TEST'],['other','Bez TEST označení']]){const opt=el('option',title,select);opt.value=id;}
  const remembered=recordFilters[tab]||{search:'',type:'all',state:'all'};
  search.value=remembered.search;select.value=remembered.type;
  const states=tab==='inquiries'?inquiryStates:tab==='jobs'?jobStates:null;
  const stage=states?selectField(toolbar,'Stav',[['all','Všechny stavy'],...states.map(s=>[s,labels[s]])],remembered.state):null;
  if(stage)stage.setAttribute('aria-label','Filtrovat podle stavu');
  const count=el('p',undefined,toolbar);count.className='record-count';count.setAttribute('role','status');
  const wrap=el('div',undefined,root);wrap.className='record-table-scroll';wrap.setAttribute('role','region');wrap.setAttribute('aria-label','Seznam záznamů, posun do stran');wrap.tabIndex=0;
  const list=el('table',undefined,wrap);list.className='record-table'+(tab==='jobs'?' job-table':'');
  const headers=['Jméno','Služba',tab==='jobs'?'Dohodnutá cena':'Odhad ceny','Odkud / adresa','Kam',...(tab==='jobs'?['Partner']:[]),'Změnit stav / detail','Stav','Štítky'];
  const head=el('tr',undefined,el('thead',undefined,list));
  for(const label of headers){const th=el('th',label,head);th.scope='col';}
  const cards=[];
  const apply=()=>{recordFilters[tab]={search:search.value,type:select.value,state:stage?.value||'all'};const q=search.value.trim().toLocaleLowerCase('cs-CZ');let visible=0;for(let i=0;i<cards.length;i++){const card=cards[i],row=rows[i],matchesType=select.value==='all'||(select.value==='test')===isTestRecord(row);const haystack=[row.id,row.name,row.email,row.phone,row.postcode,labels[row.service],row.note,row.scope_json,row.partner_name,row.open_offers_json,labels[row.status]].filter(Boolean).join(' ').toLocaleLowerCase('cs-CZ');card.hidden=!(matchesType&&(!stage||stage.value==='all'||stage.value===(row.status||'new'))&&(!q||haystack.includes(q)));if(!card.hidden)visible++;}count.textContent=visible+' z '+rows.length+' načtených záznamů'+(visible?'':' – žádná shoda');};
  search.addEventListener('input',apply);select.addEventListener('change',apply);stage?.addEventListener('change',apply);
  return {list,cards,apply};
 }
 function field(parent,label,kind='text'){const l=el('label',label,parent),i=el(kind==='textarea'?'textarea':'input',undefined,l);if(kind!=='textarea')i.type=kind;i.required=true;return i;}
 function inquiryLabel(row){const s=parseScope(row);return (s?.business?(row.service==='moving'?'Stěhování firmy':'Vyklízení kanceláří'):labels[row.service]||row.service)+(s?.heavy?' · těžké břemeno zvlášť':'')+(s?.cleaning?' · úklid zvlášť':'');}
 function parseScope(row){try{return JSON.parse(row.scope_json||'{}')||{};}catch{return null;}}
 function detail(parent,row){
  const scope=parseScope(row);
  const route=scope&&[scope.address,scope.from_address,scope.to_address].filter(Boolean).join(' → ');
  const panel=el('details',undefined,parent);panel.className='record-details';el('summary','Kontakt a podrobnosti',panel);
  if(route)el('p','Adresa: '+route,panel);
  el('p','Služba: '+inquiryLabel(row)+(row.postcode?' · PSČ '+row.postcode:''),panel);
  if(scope?.quote_mode==='callback'){
   el('p',isTestRecord(row)?'TEST – nevolat':'Žádost o zavolání. Upřesněte rozsah práce, adresu a termín.',panel);
   if(scope.locality_name)el('p','Vybraná lokalita: '+scope.locality_name,panel);
   if(scope.language==='en')el('p','Jazyk komunikace: angličtina',panel);
  }
  if(row.created_at)el('p','Přijato: '+pragueDate(row.created_at),panel);
  if(row.phone)el('p','Telefon: '+row.phone,panel);
  if(row.email)el('p','E-mail: '+row.email,panel);
  if(row.note)el('p','Poznámka: '+row.note,panel);
  if(row.timing||row.preferred_date)el('p','Termín: '+[{asap:'Co nejdříve',week:'Během týdne',flexible:'Nespěchá',specific:'Konkrétní datum'}[row.timing]||row.timing,row.preferred_date].filter(Boolean).join(' · '),panel);
  if(scope?.photo_count!==undefined)el('p','Fotografie: '+scope.photo_count,panel);
  if(scope?.km!==undefined)el('p','Vzdálenost: '+(scope.km===null?'Neznámá':scope.km+' km'),panel);
  const lift=['Bez výtahu','Osobní výtah','Velký výtah'],carry=['do 10 m','11–30 m','31–60 m','nad 60 m / nejasné'];
  function access(label,a){if(!a)return;const floor=Number.isInteger(a.floor)?(a.floor===0?'přízemí':a.floor+'. patro'):null;const l=lift[a.lift],c=carry[a.carry];if(floor||l||c)el('p',label+': '+[floor,l,c&&'přenášení '+c].filter(Boolean).join(' · '),panel);}
  if(row.service==='moving'&&scope){
   const sizes=['Jednotlivý nábytek','1+kk / 1+1','2+kk / 2+1','3+kk / 3+1','4+kk a větší','Rodinný dům','Kancelář'];
   if(Number.isInteger(scope.rooms)){el('p','Počet místností: '+scope.rooms,panel);el('p','Vozidlo: '+(scope.vehicle==='large'?'Velké auto':'Dodávka'),panel);}
   else if(sizes[scope.size])el('p','Velikost: '+sizes[scope.size],panel);
   if(scope.fill!==undefined)el('p','Vybavení: '+(['Část vybavení','Běžně zařízeno','Hodně vybaveno'][scope.fill]||scope.fill),panel);
   if(scope.minutes)el('p','Odhad jízdy jedním směrem: '+scope.minutes+' min',panel);
   access('Nakládka',scope.from);access('Vykládka',scope.to);
   if(scope.extras?.length)el('p','Doplňky: '+scope.extras.join(', '),panel);
  }else if(scope){
   if(scope.clearancePlan){
    const p=scope.clearancePlan;
    el('p','Odhadovaný objem: '+p.volume.toLocaleString('cs-CZ')+' m³',panel);
    if(p.total!=null){
     const fmt=n=>n.toLocaleString('cs-CZ')+' Kč';
     el('p','Nájezd '+fmt(p.base)+' · práce ('+p.hours+' h) '+fmt(p.labor)+' · vůz s řidičem ('+p.distance+' km) '+fmt(p.driver)+' · druhý pracovník ('+p.minutes+' min) '+fmt(p.helper)+' · likvidace '+fmt(p.disposal),panel);
     if(p.volumeAdjustment>0)el('p','Dorovnání do sazby za objem '+fmt(p.volumeAdjustment),panel);
     el('p','Modelová cena včetně případného minima '+fmt(p.total),panel);
    }
    el('p','Doporučené vozidlo: '+(p.vehicle==='large'?'Velké auto':'Dodávka')+' · počet jízd: '+p.trips,panel);
   }else if(scope.size!==undefined)el('p','Odhadovaný objem: '+scope.size+' m³',panel);
   if(scope.fill!==undefined)el('p','Zaplnění: '+({0.35:'Téměř prázdné',0.65:'Částečně vybavené',1:'Běžné',1.5:'Hodně vybavené',2:'Velmi plné'}[scope.fill]||scope.fill),panel);
   access('Přístup',{floor:scope.floor,lift:{none:0,small:1,large:2}[scope.elevator]});
   if(scope.combined)el('p','Zájem o doplňkové služby',panel);
  }
  if(scope?.voucher?.percent===10)el('p','Poukaz: 10 % z dohodnuté běžné ceny',panel);
  if(row.scope_json&&!scope)el('p','Rozsah nelze načíst.',panel);
  const technical=el('details',undefined,panel);technical.className='technical-details';el('summary','Technické údaje a ID',technical);el('small',row.id,technical);if(scope)el('pre',JSON.stringify(scope,null,2),technical);
  return panel;
 }
 function summaryGroup(parent,items){const group=el('div',undefined,parent);group.className='summary-grid';for(const [label,value] of items){const card=el('div',undefined,group);card.className='summary-tile';el('small',label,card);el('strong',value??'—',card);}return group;}
 function fold(parent,label){const d=el('details',undefined,parent);d.className='admin-fold';el('summary',label,d);return d;}
 function table(rows,fields,parent=root){if(!rows.length){el('p','Zatím žádná data.',parent);return;}const t=el('table',undefined,parent),head=el('tr',undefined,el('thead',undefined,t));fields.forEach(([_,title])=>el('th',title,head));const body=el('tbody',undefined,t);for(const row of rows){const tr=el('tr',undefined,body);for(const [k] of fields)el('td',row[k]??'—',tr);}}
 const contactStatus={eligible:'Způsobilý pro pilot',converted:'Podaná poptávka – zastavit připomínky',suppressed:'Zakázaná rozesílka',review:'Karanténa',unverified:'Neověřený e-mail',no_consent:'Mimo aktivní segment / bez souhlasu'};
 const serviceName={moving:'Stěhování',clearance:'Vyklízení'},sourceName={popup:'Pop-up',calculator:'Kalkulačka',inquiry:'Poptávka'};
 const stateName={draft:'Koncept',ready:'Připraveno',paused:'Pozastaveno'};let campaignSending=false;
 const pragueDate=s=>{if(!s)return '—';const d=new Date(s.includes('T')?s:s.replace(' ','T')+'Z');return Number.isNaN(+d)?s:new Intl.DateTimeFormat('cs-CZ',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Prague'}).format(d);};
 function selectField(parent,label,options,selected){const l=el('label',label,parent),i=el('select',undefined,l);i.setAttribute('aria-label',label);for(const [v,t] of options){const o=el('option',t,i);o.value=v;}i.value=selected;return i;}
 let contactFilters={search:'',service:'all',status:'all',offset:0};
 let dashboardFilters={days:30,service:'all'};
 const fmt=n=>Number(n||0).toLocaleString('cs-CZ');
 const rate=(n,d)=>d?new Intl.NumberFormat('cs-CZ',{style:'percent',maximumFractionDigits:1}).format(n/d):'—';
 const shortDay=d=>new Intl.DateTimeFormat('cs-CZ',{day:'numeric',month:'numeric',year:'numeric',timeZone:'Europe/Prague'}).format(new Date(d+'T12:00:00Z'));
 function dashboardTable(parent,rows,fields){const wrap=el('div',undefined,parent);wrap.className='lead-table';const t=el('table',undefined,wrap),h=el('tr',undefined,el('thead',undefined,t));for(const [,name] of fields){const th=el('th',name,h);th.scope='col';}const body=el('tbody',undefined,t);for(const row of rows){const tr=el('tr',undefined,body);for(const [key] of fields)el('td',row[key]??'—',tr);}return body;}
 function renderLeadDashboard(data){
  const controls=el('article',undefined,root);el('h2','Přehled leadů',controls);
  const filters=el('div',undefined,controls);filters.className='lead-filters';
  const days=selectField(filters,'Období',[['7','7 dní'],['30','30 dní'],['90','90 dní']],String(dashboardFilters.days));
  const service=selectField(filters,'Služba',[['all','Obě služby'],...Object.entries(serviceName)],dashboardFilters.service);days.setAttribute('aria-label','Období');service.setAttribute('aria-label','Služba');days.id='lead-period';service.id='lead-service';
  button(filters,'Zobrazit',async()=>{dashboardFilters={days:Number(days.value),service:service.value};await show('marketing/dashboard');});
  const lastDay=new Date(Date.parse(data.period.end+'T00:00:00Z')-86400000).toISOString().slice(0,10);
  el('small',shortDay(data.period.start)+' – '+shortDay(lastDay)+' · čas Praha · aktualizace '+pragueDate(data.generated_at),controls);
  const s=data.summary;
  const cards=el('div',undefined,root);cards.className='lead-cards';
  function card(label,value,detail){const c=el('div',undefined,cards);c.className='lead-card';el('small',label,c);el('strong',value,c);el('small',detail,c);}
  card('Získané leady',fmt(s.unique_emails),'Žádosti o poukaz: '+fmt(s.leads));
  card('Poukaz přijat poštovní službou',fmt(s.voucher_sent),'Podíl žádostí: '+rate(s.voucher_sent,s.leads));
  card('Ověřené e-maily',fmt(s.verified),'Podíl žádostí: '+rate(s.verified,s.leads));
  card('Marketingový souhlas',fmt(s.consent),fmt(s.eligible)+' způsobilých pro připomínky');
  card('Poukaz v přijaté poptávce',fmt(s.voucher_used),'Podíl žádostí: '+rate(s.voucher_used,s.leads));
  card('Dokončené zakázky s poukazem',fmt(s.completed),'Založené zakázky: '+fmt(s.job));
  card('Všechny přijaté poptávky',fmt(data.inquiries.total),fmt(data.inquiries.without_voucher)+' bez přímé vazby na poukaz');
  el('p','Výsledky poukazů patří k leadům získaným ve zvoleném období (včetně jejich pozdějšího vývoje). Poptávky v poslední kartě jsou samostatný počet podle data přijetí. Přijetí e-mailu poskytovatelem není potvrzené doručení do schránky.',root);
  const graph=el('article',undefined,root);el('h2','Nové žádosti o poukaz podle dne',graph);
  if(!s.leads)el('p','Ve zvoleném období zatím nejsou skutečné leady.',graph);
  const bars=el('div',undefined,graph);bars.className='lead-graph';bars.setAttribute('role','group');bars.setAttribute('aria-label','Denní počty žádostí o poukaz');
  const max=Math.max(1,...data.daily.map(d=>d.leads));
  for(const d of data.daily){const day=el('div',undefined,bars);day.className='lead-graph-day';day.title=shortDay(d.day)+': stěhování '+fmt(d.moving)+', vyklízení '+fmt(d.clearance);day.setAttribute('aria-label',day.title);day.setAttribute('role','img');for(const k of ['moving','clearance']){const bar=el('div',undefined,day);bar.className=k;bar.style.height=(100*Number(d[k]||0)/max)+'%';}}
  const axis=el('div',undefined,graph);axis.className='lead-graph-labels';el('span',shortDay(data.period.start),axis);el('span','Maximum '+fmt(max===1&&!s.leads?0:max)+' / den',axis);el('span',shortDay(lastDay),axis);
  const legend=el('div',undefined,graph);legend.className='lead-legend';for(const k of ['moving','clearance']){const item=el('span',undefined,legend);const dot=el('span',undefined,item);dot.className='lead-dot '+k;item.append(document.createTextNode(serviceName[k]));}
  const split=el('article',undefined,root);el('h2','Podle služby a zdroje',split);
  const fields=[['label','Služba / zdroj'],['leads','Žádosti'],['verified','Ověřeno'],['consent','Souhlas'],['voucher_used','Poukaz v poptávce'],['completed','Dokončeno']];
  const serviceRows=Object.keys(serviceName).filter(k=>data.period.service==='all'||data.period.service===k).map(k=>({label:serviceName[k],...(data.services.find(x=>x.service===k)||{leads:0,verified:0,consent:0,voucher_used:0,completed:0})}));
  dashboardTable(split,serviceRows,fields);
  el('h3','Způsob získání',split);dashboardTable(split,['popup','calculator'].map(k=>({label:sourceName[k],...(data.sources.find(x=>x.source===k)||{leads:0,verified:0,consent:0,voucher_used:0,completed:0})})),fields);
  const flow=el('article',undefined,root);el('h2','Stav zpracování a následné e-maily',flow);
  const details=[['Poptávka po získání leadu (shodný e-mail a služba, nemusí jít o využití poukazu)',s.inquiry_match],['Čeká na prověření poukazu v poptávce',s.voucher_review],['Vypršelé poukazy',s.expired],['Odhlášené nebo blokované adresy',s.suppressed],['Připomínky přijaté poskytovatelem',s.followups],['E-maily ke kontrole',s.delivery_review+s.followup_review],['Oddělené TEST leady (mimo všechny ukazatele)',data.tests.leads]];
  dashboardTable(flow,details.map(([label,n])=>({label,n:fmt(n)})),[['label','Ukazatel'],['n','Počet']]);
  el('small',data.marketing_enabled?'Automatické kampaně jsou zapnuté; pouze způsobilé kontakty.':'Automatické kampaně jsou vypnuté.',flow);
  const recent=el('article',undefined,root);el('h2','Poslední skutečné leady',recent);
  if(!data.recent.length)el('p','Žádné skutečné kontakty v tomto období.',recent);
  const tbody=dashboardTable(recent,[],[['email','E-mail'],['service','Služba / zdroj'],['created','Získáno'],['state','Stav'],['action','Akce']]);
  for(const l of data.recent){const tr=el('tr',undefined,tbody);el('td',l.email,tr);const svc=el('td',undefined,tr);el('p',serviceName[l.service],svc);el('small',sourceName[l.source]+' · '+l.language.toUpperCase(),svc);el('td',pragueDate(l.created_at),tr);const state=el('td',undefined,tr);const label=l.completed?'Dokončená zakázka':l.job?'Zakázka':l.voucher_used?'Poukaz v poptávce':l.voucher_review||l.review_state==='review'?'Ke kontrole':l.inquiry_match?'Navazující poptávka':l.expired?'Poukaz vypršel':l.verified?'Ověřený e-mail':l.voucher_sent?'Poukaz přijat poskytovatelem':'Nový lead';el('p',label,state);el('small',l.suppressed?'Marketing blokován':l.consent?'Marketing potvrzen':'Bez potvrzeného souhlasu',state);if(l.followups)el('small',' · Připomínek: '+fmt(l.followups),state);button(el('td',undefined,tr),'Kontakt',async()=>{contactFilters={search:l.email,service:l.service,status:'all',offset:0};await show('marketing/contacts');});}
  button(recent,'Všechny kontakty',async()=>{contactFilters={search:'',service:'all',status:'all',offset:0};await show('marketing/contacts');});
 }

 async function showContacts(data){
  const toolbar=el('article',undefined,root);el('h2','Adresář kontaktů',toolbar);
  summaryGroup(toolbar,[['Kontakty ve výběru',data.total],['Způsobilé pro marketing',data.eligible]]);
  if(data.vouchers){const v=data.vouchers;const d=fold(toolbar,'Poukazy – podrobnosti (bez TEST)');summaryGroup(d,[['Žádosti',v.requested],['Přijato poskytovatelem',v.sent],['Ověřeno',v.verified],['Uplatněno',v.redeemed],['E-maily ke kontrole',v.delivery_review]]);}
  el('p','E-maily z přijatých poptávek a žádostí o poukaz; stejná adresa je uvedena jednou. Souhlas s poptávkou není marketingový souhlas.',toolbar);
  const search=field(toolbar,'Hledat e-mail','search');search.required=false;search.value=contactFilters.search;search.maxLength=254;
  const service=selectField(toolbar,'Služba',[['all','Všechny'],...Object.entries(serviceName)],contactFilters.service);
  const state=selectField(toolbar,'Stav',[['all','Všechny'],...Object.entries(contactStatus)],contactFilters.status);
  button(toolbar,'Vyhledat',async()=>{contactFilters={search:search.value,service:service.value,status:state.value,offset:0};await show('marketing/contacts');});
  
  if(!data.total)el('p','Žádné kontakty v tomto výběru.',root);
  const t=el('table',undefined,root),head=el('tr',undefined,el('thead',undefined,t));for(const title of ['E-mail','Služba / zdroj','Souhlas a stav','Poslední aktivita','Akce'])el('th',title,head);
  const tbody=el('tbody',undefined,t);
  for(const row of data.contacts){
   const tr=el('tr',undefined,tbody);
   el('td',row.email,tr);
   const detail=el('td',undefined,tr);
   el('p',row.services.split(',').map(s=>serviceName[s]||s).join(', '),detail);
   el('small',row.sources.split(',').map(s=>sourceName[s]||s).join(', ')+(row.languages?' · '+row.languages.toUpperCase():''),detail);
   const statusCell=el('td',undefined,tr);
   el('p',contactStatus[row.status]||row.status,statusCell);
   if(row.is_test)el('small','TEST – nezahrnuto do kampaní',statusCell);
   el('small',row.consent?'Potvrzený marketingový souhlas alespoň pro jednu službu':row.revoked?'Odvolaný souhlas':'Marketingový souhlas nedoložen',statusCell);
   el('td',pragueDate(row.last_seen),tr);const action=el('td',undefined,tr);
   if(row.status!=='suppressed')button(action,'Nezasílat marketing',async()=>{if(!confirm('Trvale zablokovat marketing pro tento e-mail? Transakční potvrzení poptávky zůstane funkční.'))return;await api('marketing/contacts/suppress',{email:row.email,reason:'manual'});await show(active);});
   else el('small','Blokováno: '+({manual:'ručně',unsubscribe:'odhlášení',bounce:'nedostupná adresa',complaint:'stížnost'}[row.suppression_reason]||row.suppression_reason),action);
  }
  const pager=el('nav',undefined,root);
  if(data.offset>0)button(pager,'Předchozí',async()=>{contactFilters.offset=Math.max(0,data.offset-data.limit);await show(active);});
  el('small',data.total?(data.offset+1)+'–'+Math.min(data.offset+data.limit,data.total)+' z '+data.total:'0 z 0',pager);
  if(data.offset+data.limit<data.total)button(pager,'Další',async()=>{contactFilters.offset=data.offset+data.limit;await show(active);});
 }
 function campaignEditor(parent,campaign){
  const c=el('article',undefined,parent);el('h2',campaign.title||'Nová kampaň',c);
  if(campaign.id){el('small',(campaign.active?'Aktivní':stateName[campaign.state])+' · '+serviceName[campaign.service]+' · '+campaign.language.toUpperCase()+' · '+campaign.eligible_contacts+' způsobilých kontaktů · aktualizace '+pragueDate(campaign.updated_at),c);}
  const title=field(c,'Název kampaně');title.value=campaign.title;title.maxLength=100;
  const service=selectField(c,'Služba',Object.entries(serviceName),campaign.service),language=selectField(c,'Jazyk',[['cs','Čeština'],['en','Angličtina']],campaign.language);
  service.disabled=language.disabled=!!campaign.id;
  const stepsRoot=el('section',undefined,c),steps=[];
  function addStep(m){
   if(steps.length>=5)return;
   const box=el('article',undefined,stepsRoot);
   const day=field(box,'Den od získání kontaktu (0–13)','number');day.min=0;day.max=13;day.step=1;day.value=m.day;
   const subject=field(box,'Předmět');subject.value=m.subject;subject.maxLength=160;
   const preheader=field(box,'Krátký náhled předmětu');preheader.value=m.preheader;preheader.maxLength=220;
   const body=field(box,'Text e-mailu (odstavce oddělené prázdným řádkem)','textarea');body.value=m.body.join('\n\n');body.rows=6;body.maxLength=12000;
   const cta=field(box,'Text tlačítka');cta.value=m.cta;cta.maxLength=100;
   const record={day,subject,preheader,body,cta};steps.push(record);
   const preview=el('section',undefined,box);
   button(box,'Náhled',async()=>{preview.replaceChildren();el('h2',subject.value,preview);el('small',preheader.value,preview);for(const p of body.value.split(/\n\s*\n/))el('p',p,preview);el('p','Tlačítko: '+cta.value,preview);el('small','Odkaz, podmínky, platnost poukazu a odhlášení doplní systém. Krok 0 je samostatný transakční poukaz a z tohoto editoru se neodesílá. Náhled nic neodesílá.',preview);});
   button(box,'Odebrat krok',async()=>{if(steps.length<=1)throw Error('Kampaň musí mít alespoň jeden krok.');steps.splice(steps.indexOf(record),1);box.remove();});
  }
  campaign.steps.forEach(addStep);
  button(c,'Přidat e-mail',async()=>{if(steps.length>=5)throw Error('Pilot má nejvýše pět e-mailů.');addStep({day:'',subject:'',preheader:'',body:[''],cta:''});});
  async function save(state){
   const inputs=[title,...steps.flatMap(s=>Object.values(s))];
   if(inputs.some(i=>!i.checkValidity()||!i.value.trim()))throw Error('Vyplňte všechny povinné údaje.');
   const content=steps.map(s=>({day:Number(s.day.value),subject:s.subject.value,preheader:s.preheader.value,body:s.body.value.split(/\n\s*\n/).map(x=>x.trim()).filter(Boolean),cta:s.cta.value}));
   if(new Set(content.map(s=>s.day)).size!==content.length||content.filter(s=>s.day>0).length>4)throw Error('Každý den musí být jedinečný; nejvýše čtyři připomínky.');
   if(state==='ready'&&!confirm(campaignSending&&campaign.automatic?'Aktivovat tuto automatickou kampaň? Odesílá se jen při potvrzeném souhlasu a platném poukazu.':'Označit texty jako připravené? Tento koncept nic neodesílá.'))return;
   await api('marketing/campaigns/save',{id:campaign.id,revision:campaign.revision,title:title.value,service:service.value,language:language.value,state,steps:content});await show(active);
  }
  button(c,'Uložit koncept',()=>save('draft'));
  if(campaign.id){button(c,campaignSending&&campaign.automatic?'Aktivovat / uložit aktivní':'Označit připravenou',()=>save('ready'));button(c,'Pozastavit',()=>save('paused'));}
 }
 function showCampaigns(data){
  campaignSending=data.sending_enabled;el('aside',campaignSending?'Automatické připomínky jsou zapnuté pro výchozí kampaně. Pouze potvrzený souhlas, platný poukaz a žádná poptávka; nejvýše čtyři zprávy. Vlastní koncepty nic neodesílají.':'Odesílání je vypnuté; pouze koncepty.',root);
  if(data.delivery){summaryGroup(root,[['Ve frontě',data.delivery.queued],['Přijato poskytovatelem',data.delivery.accepted],['Ke kontrole',data.delivery.review],['Zrušeno',data.delivery.cancelled]]);el('small','Poslední běh: '+pragueDate(data.last_run?.checked_at)+' · Přijetí poskytovatelem není doručení do schránky.',root);}
  const list=el('section',undefined,root),edit=el('section',undefined,root);
  button(list,'Nový koncept',async()=>{edit.replaceChildren();campaignEditor(edit,{title:'',service:'moving',language:'cs',state:'draft',revision:0,steps:[{day:0,subject:'',preheader:'',body:[''],cta:''}]});edit.scrollIntoView({block:'start'});});
  for(const c of data.campaigns){
   const item=el('article',undefined,list);el('h2',c.title,item);
   el('small',(c.active?'Aktivní':stateName[c.state])+' · '+serviceName[c.service]+' · '+c.language.toUpperCase()+' · '+c.steps.length+' e-mailů · '+c.eligible_contacts+' způsobilých kontaktů',item);
   button(item,'Upravit / náhled',async()=>{edit.replaceChildren();campaignEditor(edit,c);edit.scrollIntoView({block:'start'});});
  }
 }
 function renderPricing(data){
  el('h2','Ceník kalkulaček',root);
  el('p','Verze '+data.revision+' · Změny se po uložení použijí v obou zákaznických kalkulačkách. Uložené poptávky se nepřecení.',root);
  const draft=JSON.parse(JSON.stringify(data.config)),inputs=[];
  const section=(title)=>{const a=el('article',undefined,root);el('h3',title,a);const g=el('div',undefined,a);g.className='pricing-grid';return g;};
  const add=(g,obj,key,label,unit)=>{const i=field(g,label+' ('+unit+')','number');i.min='0';i.max='1000000';i.step=key==='volumeRate'?'0.0001':'0.01';i.value=String(obj[key]);inputs.push({i,obj,key});};
  const rows=(g,obj,fields)=>fields.forEach(([key,label,unit])=>add(g,obj,key,label,unit));
  const array=(g,values,labels,unit)=>labels.forEach((label,i)=>add(g,values,i,label,unit));
  const m=draft.moving,c=draft.clearance;
  el('p','Každá služba má vlastní hodinovou sazbu dvojice. Obě služby sdílejí kapacity aut, kilometrovné, čas druhého pracovníka při jízdě a násobek trasy.',root);
  rows(section('Stěhování · práce dvou pracovníků'),m,[['base','Nájezd','Kč'],['hourly','Práce dvou pracovníků','Kč/h'],['minimum','Minimální cena','Kč'],['roomHours','Čas na jednu místnost','h'],['roomVolume','Odhad objemu na jednu místnost','m³']]);
  rows(section('Obě služby · malý a velký vůz'),m,[['helperHourly','Druhý pracovník za jízdy tam i zpět','Kč/h'],['smallCapacity','Kapacita dodávky','m³'],['smallKm','Dodávka','Kč/km'],['largeCapacity','Kapacita velkého auta','m³'],['largeKm','Velké auto','Kč/km'],['roundTrip','Násobek trasy tam a zpět','×']]);
  rows(section('Stěhování · příplatky za každé patro a rozpětí'),m,[['roomStairs','Bez výtahu za patro','% navíc'],['roomSmallLift','Osobní výtah za patro','% navíc'],['roomLargeLift','Velký výtah za patro','% navíc'],['low','Dolní hranice odhadu','%'],['high','Horní hranice odhadu','%']]);
  el('p','U bytů a domů platí vyšší z položkové ceny a objemového tarifu s příplatky za přístup. Nulová sazba vypne objemový tarif. Poukaz se odečte až z dohodnuté ceny.',root);
  rows(section('Vyklízení · práce a základ'),c,[['hourly','Práce dvou pracovníků při vyklízení','Kč/h'],['volumeRate','Byty a domy · objemový tarif před slevou','Kč/m³'],['base','Nájezd vyklízení','Kč'],['rate','Likvidace odpadu','Kč/m³'],['haulKm','Odvoz jedním směrem','km'],['haulMinutes','Čas jedním směrem','min'],['minimum','Minimální cena','Kč'],['laborShare','Podíl práce pro příplatky','%']]);
  for(const [key,title,labels] of [
   ['item','Nábytek',['Menší kus','Sedačka / skříň','Několik kusů','Celá místnost']],
   ['flat','Byt',['1+kk','1+1 / 2+kk','2+1 / 3+kk','3+1 / 4+kk','4+1 / 5+kk','5+1 a větší']],
   ['house','Dům',['1–2 místnosti','3–4 místnosti','5–6 místností','7 a více']],
   ['cellar','Sklep / garáž',['Malý sklep','Větší sklep','Garáž','Půda / dvojgaráž']]
  ]){
   const grid=section('Vyklízení · '+title);
   labels.forEach((label,i)=>{add(grid,c.volumes[key],i,label,'m³');add(grid,c.hours[key],i,label+' · práce dvojice','h');});
  }
  array(section('Vyklízení · zaplnění'),c.fill,['Jen několik věcí','Částečně vybaveno','Běžné vybavení','Hodně vybaveno','Přeplněný prostor'],'% objemu');
  rows(section('Vyklízení · přístup a rozpětí'),c,[['stairs','Bez výtahu za patro','% navíc'],['smallLift','Malý výtah','% navíc'],['largeLift','Velký výtah','% navíc'],['low','Dolní hranice odhadu','%'],['high','Horní hranice odhadu','%']]);
  array(section('Vyklízení · přenášení (pokud zadáno)'),c.carry,['Do 10 m','11–30 m','31–60 m','Nad 60 m / nejasné'],'% navíc');
  const controls=el('article',undefined,root);controls.className='pricing-actions';
  const save=button(controls,'Uložit a použít ceník',async()=>{
   for(const {i,obj,key} of inputs){if(!i.reportValidity()||i.value.trim()===''||!Number.isFinite(Number(i.value)))throw Error('Zkontrolujte všechny sazby.');obj[key]=Number(i.value);}
   if(!confirm('Použít nové sazby v obou kalkulačkách? Změna se projeví ihned.'))return;
   const result=await api('pricing',{revision:data.revision,config:draft});await show('pricing');status.textContent='Ceník verze '+result.revision+' byl uložen.';
  });
  const reset=button(controls,'Zahodit neuložené změny',async()=>{if(confirm('Zahodit neuložené změny?'))await show('pricing');});reset.className='secondary';
 }
 function partnerList(rows){
  partners=rows;
  el('h2','Partneři',root);
  el('p','Po uložení rozbalte profil a pošlete pozvánku k nastavení hesla. Pro skutečné zakázky je nutné schválení a potvrzená smlouva.',root);
  const regions='Praha|Středočeský|Jihočeský|Plzeňský|Karlovarský|Ústecký|Liberecký|Královéhradecký|Pardubický|Vysočina|Jihomoravský|Olomoucký|Zlínský|Moravskoslezský'.split('|');
  function editor(x={}){
   const info=JSON.parse(x.profile_json||'{}'),inputs={};
   function requireSavedIdentity(){
    if(inputs.email&&(inputs.email.value.trim().toLowerCase()!==x.email.toLowerCase()||inputs.company_id.value.trim()!==(x.company_id||'')||inputs.company_name.value.trim()!==x.company_name))throw Error('Nejdřív uložte změny údajů firmy.');
   }
   const d=el('details',undefined,root);
   const state=({pending:x.activated?'Čeká na schválení':'Čeká na nastavení hesla',approved:'Schválen',suspended:'Pozastaven'})[x.status];
   el('summary',x.id?x.company_name+' · '+(info.name||x.email)+' · '+state:'Přidat partnera',d);
   if(x.id){
    el('p',[x.email,info.phone,x.company_id?'IČO '+x.company_id:'',info.address].filter(Boolean).join(' · '),d);
    el('p',[info.fleet,info.radius?info.radius+' km od sídla':(info.regions||[]).join(', ')].filter(Boolean).join(' · '),d);
    el('p',x.activated?'Heslo nastaveno · přihlášení e-mailem':'Heslo zatím nenastaveno',d);
    if(!x.activated&&x.status!=='suspended')button(d,'Poslat pozvánku k nastavení hesla',async()=>{
     requireSavedIdentity();
     if(!confirm('Poslat jednorázovou pozvánku na '+x.email+'?'))return;
     await api('partners/invite',{id:x.id,email:x.email.toLowerCase()});el('p','Pozvánka odeslána. Platnost 24 hodin.',d);
    });
    if(x.contract_accepted_at)el('p','Smlouva přijata dne '+(x.contract_accepted_at.length===10?shortDay(x.contract_accepted_at):pragueDate(x.contract_accepted_at)),d);
    if(x.id==='TEST-mail-partner'||isTestRecord({name:x.company_name}))return;
    if(x.status==='pending'&&(!x.activated||!x.profile_json)){
     el('p',!x.profile_json?'Nejdřív doplňte a uložte celý profil.':'Po nastavení hesla partnerem obnovte seznam. Potom zadejte datum a doklad o přijetí smlouvy.',d);
     const approve=el('button','Schválit partnera',d);approve.disabled=true;
     button(d,'Obnovit seznam partnerů',()=>show('partners')).className='secondary';
    }else if(x.status==='pending'){
     const date=field(d,'Datum přijetí smlouvy','date');date.max=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Prague'});
     const evidence=field(d,'Doklad o přijetí smlouvy (číslo nebo odkaz na záznam)');evidence.maxLength=300;
     button(d,'Schválit partnera',async()=>{
      requireSavedIdentity();
      if(!date.reportValidity())throw Error('Zadejte platné datum přijetí smlouvy nejpozději dnes.');
      if(evidence.value.trim().length<5)throw Error('Doplňte doklad o přijetí smlouvy.');
      if(!confirm('Přijala firma '+x.company_name+' (IČO '+x.company_id+', '+x.email+') smlouvu dne '+shortDay(date.value)+'? Po ověření identity jí zpřístupníte i dříve přidělené zakázky.'))return;
      await api('partners/approve',{id:x.id,revision:x.revision,contract_date:date.value,evidence:evidence.value});await show('partners');
     });
    }
    el('small','E-mail nebo IČO opravujte jen u stejné firmy. Změna zruší původní přístup a vyžádá novou pozvánku a schválení.',d);
   }
   for(const [key,title,kind] of [['name','Jméno a příjmení'],['company_name','Firma / OSVČ'],['company_id','IČO (8 číslic)'],['dic','DIČ (nepovinné)'],['email','E-mail','email'],['phone','Telefon','tel'],['address','Sídlo včetně PSČ'],['billing','Fakturační adresa, pokud se liší'],['fleet','Vozový park – typ, počet vozů, objem, nosnost a výbava','textarea'],['notes','Poznámky (nepovinné)','textarea']]){
    const i=field(d,title,kind||'text');inputs[key]=i;i.value=x[key]||info[key]||'';i.required=!['notes','billing','dic'].includes(key);i.maxLength=kind==='textarea'?1200:220;
    if(key==='company_name')i.maxLength=160;
    if(key==='email')i.maxLength=254;
    if(key==='company_id'){i.pattern='[0-9]{8}';i.maxLength=8;i.inputMode='numeric'}
   }
   const mode=selectField(d,'Území působnosti',[['regions','Podle krajů'],['radius','Podle vzdálenosti od sídla']],info.radius?'radius':'regions');
   const area=el('fieldset',undefined,d);el('legend','Vyberte jeden nebo více krajů',area);
   const boxes=regions.map(r=>{const box=field(area,r,'checkbox');box.required=false;box.checked=(info.regions||[]).includes(r);return box});
   const radius=field(d,'Maximální vzdálenost od sídla (km)','number');radius.min=1;radius.max=2000;radius.value=info.radius||'';
   const sync=()=>{area.hidden=mode.value==='radius';radius.parentNode.hidden=!area.hidden;radius.required=area.hidden};
   mode.onchange=sync;sync();
   button(d,x.id?'Uložit změny':'Uložit partnera',async()=>{
    for(const input of [...Object.values(inputs),radius])if(!input.reportValidity())throw Error('Zkontrolujte údaje partnera.');
    const selected=regions.filter((_,i)=>boxes[i].checked);
    if(mode.value==='regions'&&!selected.length)throw Error('Vyberte alespoň jeden kraj.');
    const values=Object.fromEntries(Object.entries(inputs).map(([k,i])=>[k,i.value.trim()]));
    if(x.id&&(values.email.toLowerCase()!==x.email.toLowerCase()||values.company_id!==x.company_id)&&!confirm('Jde o opravu údajů stejné firmy? Staré přihlášení i odkazy přestanou fungovat. Po uložení pošlete novou pozvánku a znovu ověřte smlouvu.'))return;
    const saved=await api('partners/save',{...values,id:x.id,revision:x.revision,regions:selected,mode:mode.value,radius:radius.value});await show('partners');
    if(saved.identityChanged&&x.status!=='suspended')el('aside','Změna údajů je uložená. Pošlete novou pozvánku a po nastavení hesla partnera znovu schvalte.',root);
   });
  }
  editor();
  if(!rows.some(x=>x.id==='TEST-mail-partner'))button(root,'Založit TEST partnera pro schránku provozovatele',async()=>{if(confirm('Založit TEST partnera výhradně pro testovací nabídky?')){await api('partners/save',{test:true});await show('partners')}});
  rows.forEach(editor);
 }
 let adRange={days:7,end:''};
 function adDashboard(data){
  const platforms=[['google_ads','Google Ads'],['sklik','Sklik']],services=[['moving','Stěhování'],['clearance','Vyklízení']];
  const names=Object.fromEntries([...platforms,...services,['unknown','Bez přiřazení'],['other','Ostatní zdroje']]);
  const czk=v=>v==null?'—':v.toLocaleString('cs-CZ',{maximumFractionDigits:2})+' Kč';
  const box=el('article',undefined,root);
  el('h2','Reklama a provize',box);
  const filters=el('div',undefined,box);filters.className='lead-filters';
  const days=selectField(filters,'Období',[['1','1 den'],['7','7 dní'],['30','30 dní'],['90','90 dní']],String(data.days));
  const end=field(filters,'Do dne včetně','date');end.value=data.end;end.max=data.today;end.min='2026-01-01';
  button(filters,'Zobrazit',async()=>{if(!end.reportValidity())throw Error('Zkontrolujte datum.');adRange={days:Number(days.value),end:end.value};await show('ad-results')});
  el('p',shortDay(data.start)+' – '+shortDay(data.end)+' · Praha. Rozhoduje den přijetí poptávky. Pozdější dokončení a úhrady se promítnou zpětně. Mimo přehled je '+data.excluded+' testovacích záznamů.',box);
  el('p','Výsledek počítáme až po zadání všech denních nákladů kanálu a služby. Nulu zadejte jen za ověřený den bez útraty. Bez přiřazení zůstávají i starší poptávky a poptávky bez souhlasu.',box);
  const rows=data.rows.map(r=>({...r,label:names[r.channel]+' · '+names[r.service],coverage:r.covered+'/'+data.days,spend:czk(r.spent),costLead:czk(r.cpl),costJob:czk(r.cpa),net:czk(r.balance),received:czk(r.cash),multiple:r.roas==null?'—':r.roas.toLocaleString('cs-CZ',{maximumFractionDigits:2})+'×',commission:czk(r.fees),revenue:czk(r.turnover),paidTotal:czk(r.paid)}));
  const paid=rows.filter(r=>['google_ads','sklik'].includes(r.channel));
  el('h3','Kolik stojí získání zákazníka',box);
  dashboardTable(box,paid,[['label','Zdroj a služba'],['coverage','Dny s náklady'],['spend','Zadaná útrata'],['leads','Poptávky'],['costLead','Za poptávku'],['done','Dokončeno'],['costJob','Za dokončení']]);
  el('h3','Zakázky a provize',box);
  dashboardTable(box,rows.filter(r=>paid.includes(r)||r.leads),[['label','Zdroj a služba'],['leads','Poptávky'],['jobs','Zakázky'],['done','Dokončeno'],['revenue','Cena dokončených'],['commission','Provize bez DPH'],['paidTotal','Uhrazeno']]);
  el('h3','Výsledek po odečtení reklamy',box);
  el('p','Provize zahrnuje i návrhy vyúčtování za dokončené zakázky. Uhrazeno počítá pouze doložené platby. Další náklady firmy zde nejsou zahrnuté.',box);
  dashboardTable(box,paid,[['label','Zdroj a služba'],['multiple','Provize / reklama'],['net','Provize − reklama'],['received','Uhrazeno − reklama']]);
  const entry=el('article',undefined,root);el('h3','Skutečná denní útrata bez DPH',entry);
  el('p','Zadejte součet všech kampaní dané služby za den v Kč. Nezadávejte dobití kreditu ani rozpočet. Uložením nahradíte dosavadní částku pro stejný den, zdroj a službu.',entry);
  const fields=el('div',undefined,entry);fields.className='lead-filters';
  const day=field(fields,'Den útraty','date');day.value=data.end;day.max=data.today;day.min=data.start;
  const channel=selectField(fields,'Reklamní systém',platforms,'google_ads'),service=selectField(fields,'Služba reklamy',services,'moving'),amount=field(fields,'Útrata v Kč','number');
  amount.min='0';amount.max='10000000';amount.step='0.01';
  const persist=async rows=>{
   if(rows.length<1||rows.length>90||rows.some(r=>r.day<data.start||r.day>data.end))throw Error('Vyberte 1 až 90 položek ve zobrazeném období.');
   const matches=rows.filter(r=>data.costs.some(x=>x.day===r.day&&x.service===r.service&&x.channel===r.channel&&x.halere!==r.halere));
   if(matches.length&&!confirm('Změnit již uložené částky? Počet změn '+matches.length+'.'))return;
   await api('ad-results',{rows});await show('ad-results');
  };
  button(fields,'Uložit náklad',async()=>{
   if(!day.reportValidity()||!amount.reportValidity())throw Error('Vyplňte den a útratu v Kč.');
   await persist([{day:day.value,channel:channel.value,service:service.value,halere:Math.round(Number(amount.value)*100)}]);
  });
  const bulk=el('details',undefined,entry);el('summary','Hromadný import denních součtů',bulk);
  el('p','Jeden řádek na den, systém a službu. Bez záhlaví. Oddělte středníkem nebo tabulátorem. Použijte google_ads nebo sklik a moving nebo clearance.',bulk);
  const input=field(bulk,'Datum RRRR-MM-DD · systém · služba · Kč','textarea');input.rows=5;input.placeholder='RRRR-MM-DD;google_ads;moving;částka';
  button(bulk,'Importovat náklady',async()=>{
   if(!input.value.trim())throw Error('Vložte řádky s náklady.');
   const rows=input.value.trim().split(/\r?\n/).map((line,i)=>{
    const parts=line.split(/[;\t]/).map(s=>s.trim()),[day,channel,service,value]=parts;
    if(parts.length!==4||!/^\d{4}-\d{2}-\d{2}$/.test(day)||!platforms.some(v=>v[0]===channel)||!services.some(v=>v[0]===service)||!/^\d+(?:[.,]\d{1,2})?$/.test(value))throw Error('Zkontrolujte řádek '+(i+1));
    return {day,channel,service,halere:Math.round(Number(value.replace(',','.'))*100)};
   });await persist(rows);
  });
  el('h3','Uložené denní náklady',entry);
  if(!data.costs.length)el('p','Za vybrané období nejsou doložené náklady.',entry);
  else dashboardTable(entry,data.costs.map(r=>({date:shortDay(r.day),system:names[r.channel],service:names[r.service],sum:czk(r.halere/100)})),[['date','Den'],['system','Systém'],['service','Služba'],['sum','Kč bez DPH']]);
 }
 async function show(tab){
  active=tab;root.replaceChildren();status.textContent='Načítám…';
  const data=tab==='ad-results'?await api('ad-results?days='+adRange.days+'&end='+adRange.end):tab==='marketing/contacts'?await api('marketing/contacts/search',contactFilters):tab==='marketing/dashboard'?await api('marketing/dashboard?days='+dashboardFilters.days+'&service='+dashboardFilters.service):await api(tab);
  if(tab==='ad-results'){adDashboard(data);}
  else if(tab==='pricing'){renderPricing(data);}
  else if(tab==='marketing/dashboard'){renderLeadDashboard(data);}
  else if(tab==='marketing/contacts'){await showContacts(data);}
  else if(tab==='marketing/campaigns'){showCampaigns(data);}
  else if(tab==='operations'){const s=data.summary;el('h2','Kontrola provozu',root);
   const ga=el('a','Otevřít Google Analytics',el('p',undefined,root));
   ga.href='https://analytics.google.com/analytics/web/#/a422212815p572003805/reports/intelligenthome';
   ga.setAttribute('aria-label','Otevřít Google Analytics – Zvládnem.to (nová karta)');
   ga.target='_blank';
   ga.rel='noopener noreferrer';
   ga.className='ga-link';
   summaryGroup(root,[['Poptávky ke kontrole',s.review_count],['Neodeslané e-maily',s.mail_pending_live],['Neodeslané e-maily TEST',s.mail_pending_test],['E-maily k prověření',s.mail_review],['Zpožděné e-maily',s.mail_delayed]]);if(data.behavior_error)el('aside','Podrobné měření je povolené, ale přehled nelze načíst. Ověřte migraci a stav databáze.',root);else if(!data.behavior_enabled)el('p','Podrobnější měření není aktivní.',root);
   if(data.behavior){
    const r=data.behavior,fmt=n=>Number(n||0).toLocaleString('cs-CZ');
    el('h2','Týdenní vyhodnocení · '+r.start+' až '+r.end+' (konec nezahrnut, Praha)',root);
    el('p','Pouze výslovně povolené měření. Souhrny nejsou unikátní návštěvníci ani sledované relace; poměry jsou orientační. TEST režim je oddělen. Minulá v2 data nejsou srovnatelná.',root);
    const events=[['page_view','Zobrazení'],['service_click','Výběr služby'],['estimate_start','Zahájení kalkulace'],['estimate_completed','Dokončení kalkulace'],['inquiry_start','Zahájení poptávky'],['submit_attempt','Pokusy o odeslání'],['generate_lead','Přijetí (se souhlasem)'],['validation_error','Validace'],['submit_error','Chyba odeslání'],['scroll_50','Posun 50 %'],['scroll_90','Posun 90 %'],['engaged_30','Aktivní stránka 30 s']];
    summaryGroup(root,[['Zobrazení (se souhlasem)',fmt(r.total.page_view)],['Dokončené kalkulace',fmt(r.total.estimate_completed)],['Přijaté poptávky (všechny)',fmt(r.business.inquiries)],['Dokončené zakázky',fmt(r.business.jobs_completed)]]);
    const eventDetails=fold(root,'Podrobné týdenní měření');table(events.map(([e,label])=>({label,now:fmt(r.total[e]),previous:fmt(r.previous[e]),qa:fmt(r.qa[e])})),[['label','Událost'],['now','Poslední celý týden'],['previous','Předchozí týden'],['qa','Pouze TEST']],eventDetails);
    const stored=data.behavior_status?.saved;
    el('p',stored?'Týdenní report uložen: '+stored.week_end+' (konec období).':'Týdenní report dosud neuložen.',root);
    button(root,'Vygenerovat týdenní report',async()=>{await api('behavior/report',{});await show('operations');});
    const testDetails=fold(root,'TEST události aktuálního týdne (odděleně)');
    table((data.behavior_status?.qaCurrent||[]).map(x=>({...x,label:events.find(([key])=>key===x.event)?.[1]||x.event})),[['label','Událost'],['total','Pouze TEST']],testDetails);
    const businessDetails=fold(root,'Skutečný provoz (nezávisle na souhlasu)');
    table([['Přijaté poptávky',r.business.inquiries],['Vytvořené zakázky',r.business.jobs_created],['Dokončené zakázky',r.business.jobs_completed]].map(([label,total])=>({label,total:fmt(total)})),[['label','Ukazatel'],['total','Počet']],businessDetails);
    el('h2','Co zlepšit',root);
    for(const x of r.suggestions){const a=el('article',undefined,root);el('p',x.text,a);el('small',x.evidence,a);}
    for(const [key,title] of [['service','Služba'],['source','Zdroj'],['region','Region poptávané služby (nikoli poloha návštěvníka)'],['screen','Šířka obrazovky (nikoli typ zařízení)']]){
     const d=fold(root,title);table(r[key].map(x=>({...x,[key]:labels[x[key]]||x[key]})),[[key,title],['page_view','Zobrazení'],['estimate_completed','Kalkulace'],['inquiry_start','Poptávky zahájeny'],['generate_lead','Přijetí'],['submit_error','Chyby odeslání']],d);
    }
   }
   const history=fold(root,'Starší souhrny v2 (mohou obsahovat TEST)');table(data.sources,[['day','Den'],['source','Zdroj'],['event','Událost'],['service','Služba'],['total','Počet']],history);}
  else if(tab==='partners'){partnerList(data.partners)}
  else if(tab==='invoices'){el('p','Pouze evidence podkladů. Žádné automatické vystavování faktur ani převody peněz.',root);table(data.invoices.map(x=>({...x,fee_czk:money(x.fee_czk),vat:x.standard_fee?money(x.fee_czk*21/100):'—',gross:x.standard_fee?money(x.fee_czk*121/100):'—',status:labels[x.status]||x.status})),[['customer','Jméno'],['job_id','Zakázka'],['fee_czk','Provize'],['vat','DPH 21 %'],['gross','Celkem'],['status','Stav'],['invoice_number','Číslo faktury']]);}
  else{
   const rows=data.inquiries||data.jobs||[];
   if(tab==='review')el('aside','Podezřelé poptávky čekají na ruční kontrolu. Dokud je neprověříte, neodesílá se potvrzení a nelze z nich vytvořit zakázku.',root);
   if(!rows.length)el('p','V této sekci nejsou žádné záznamy.',root);
   const filter=rows.length?recordFilter(rows,tab):null;
   for(const row of rows){
    // One tabular row per record; the following row is hidden until any cell is activated.
    const c=el('tbody',undefined,filter.list);c.className='record-card compact-record';filter.cards.push(c);
    const top=el('tr',undefined,c);top.className='record-row';
    const name=row.name||labels[row.service]||row.service;
    const cell=(value,cls)=>{const td=el('td',value,top);td.className=cls;td.title=String(value);return td;};
    cell(name,'record-row-name');cell(inquiryLabel(row),'record-row-service');
    const scope=parseScope(row),from=scope?.from_address||scope?.address||scope?.locality_name||row.postcode||'—',to=scope?.to_address||'—';
    const route=scope&&[scope.address,scope.from_address,scope.to_address].filter(Boolean).join(' → ');
    const state=tab==='review'?'review':row.status||'new',stateLabel=tab==='review'?'Ke kontrole':labels[state]||state;
    const manual=row.pricing_version==='manual-photo-v1',callback=row.pricing_version==='callback-v1';
    const priceText=tab==='jobs'?money(row.price_czk):callback?(isTestRecord(row)?'TEST – nevolat':'Zavolat'):manual?'Dle fotografií':Number.isFinite(row.estimate_min_czk)?row.estimate_min_czk.toLocaleString('cs-CZ')+'–'+money(row.estimate_max_czk):'—';
    cell(priceText,'record-row-price');cell(from,'record-row-address record-row-from');cell(to,'record-row-address record-row-to');
    let offers=[];try{offers=JSON.parse(row.open_offers_json||'[]');if(!Array.isArray(offers))offers=[];}catch{}
    let supplier='';
    if(tab==='jobs'){
     supplier=role==='admin'?(row.partner_name||(row.partner_id?'Přidělený partner (název nedostupný)':'Nepřiděleno')):(state==='offered'?'Čeká na vaše přijetí':'Přiděleno vám');
     cell(supplier,'record-row-supplier');
    }
    const actionCell=el('td',undefined,top);actionCell.className='record-row-action';
    const toggle=el('button','Detail ›',actionCell);toggle.type='button';toggle.className='record-row-toggle';
    const detailId='record-detail-'+filter.cards.length;toggle.setAttribute('aria-controls',detailId);toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-label','Změnit stav / detail: '+name);
    const stateCell=el('td',undefined,top);stateCell.className='record-row-state';stateCell.title=stateLabel;
    const badge=el('span',stateLabel,stateCell);badge.className='record-badge';badge.dataset.state=state;
    const tags=el('td',undefined,top);tags.className='record-row-tags';
    if(isTestRecord(row)){const test=el('span','TEST',tags);test.className='record-badge test';}
    const detailRow=el('tr',undefined,c);detailRow.className='record-detail-row';detailRow.hidden=true;detailRow.id=detailId;
    const detailCell=el('td',undefined,detailRow);detailCell.colSpan=tab==='jobs'?9:8;
    const controls=el('div',undefined,detailCell);controls.className='record-controls';
    top.addEventListener('click',()=>{detailRow.hidden=!detailRow.hidden;toggle.setAttribute('aria-expanded',String(!detailRow.hidden));toggle.textContent=detailRow.hidden?'Detail ›':'Detail ⌄';});
    const overview=el('div',undefined,controls);overview.className='record-overview';
    el('h2',name,overview);
    el('p',inquiryLabel(row)+' · '+stateLabel+(isTestRecord(row)?' · TEST':''),overview);
    if(callback&&tab!=='jobs'){
     el('p','Žádost o zavolání · bez odhadu ceny',overview);
     if(isTestRecord(row))el('p','TEST – nevolat',overview);
     else if(tab==='inquiries'&&/^\+?\d{9,15}$/.test(row.phone))el('a','Zavolat na '+row.phone,overview).href='tel:'+row.phone;
    }else el('p',(tab==='jobs'?'Dohodnutá cena: ':'Odhad: ')+priceText,overview);
    if(manual&&tab!=='jobs')el('p','Čeká na individuální nacenění z fotografií',overview);
    if(route)el('p',route,overview);
    if(tab==='jobs'){
     el('p','Partner: '+supplier,overview);
     if(row.standard_fee)el('p',feeInfo(row.fee_czk),overview);
     if(role==='admin'&&state==='offered'&&offers.length)el('p','Nabídnuto: '+offers.map(p=>p.company_name).join(', '),overview);
    }
    if(row.scheduled_at||row.preferred_date)el('p','Termín: '+(row.scheduled_at?pragueDate(row.scheduled_at):row.preferred_date),overview);
    if(tab==='review'){
     el('p','Důvody kontroly: '+row.spam_reasons,controls);const evidence=field(controls,'Důvod rozhodnutí','textarea');evidence.maxLength=500;
     for(const [decision,label] of [['clear','Ověřeno – uvolnit e-maily'],['rejected','Odmítnout jako spam']])button(controls,label,async()=>{if(evidence.value.trim().length<5)throw Error('Zadejte důvod kontroly.');if(!confirm(label+'?'))return;await api('review/decide',{id:row.id,decision,evidence:evidence.value});await show(active);});
    }
    if(tab==='inquiries'){
     const stateSelect=selectField(controls,'Stav poptávky',inquiryStates.map(s=>[s,labels[s]]),state);
     const save=button(controls,'Uložit stav',async()=>{if(stateSelect.value===state)return;await api('inquiries/status',{id:row.id,previous_status:state,status:stateSelect.value});await show(active);});
     save.disabled=true;stateSelect.addEventListener('change',()=>{save.disabled=stateSelect.value===state||!stateSelect.value});
     if(!closedInquiry(state)&&inquiryStates.includes(state)){
      const action=el('details',undefined,controls);action.className='record-action';el('summary','Zadat dohodnutou cenu',action);
      let scope={};try{scope=JSON.parse(row.scope_json||'{}');}catch{}
      const discount=scope?.voucher?.percent===10;
      const minimum=row.service==='moving'?(data.moving_minimum??2500):0;
      if(discount)el('aside','Platný poukaz: 10 %. Zadejte cenu před slevou.'+(minimum?' I po slevě zákazník zaplatí minimálně '+money(minimum)+'.':''),action);
      const fields=el('div',undefined,action);fields.className='quote-fields';
      const price=field(fields,discount?'Běžná dohodnutá cena před slevou (Kč)':'Dohodnutá cena (Kč)','number');price.min=Math.max(1,minimum);price.step=1;
      const preview=el('p','Provize 20 % z konečné ceny + DPH. Základ provize zaokrouhlujeme na celé Kč.',action);
      const finalPrice=()=>discount?Math.max(minimum,Math.round(Number(price.value)*.9)):Number(price.value);
      function feePreview(){return 'Zákazník zaplatí '+money(finalPrice())+' · '+feeInfo(Math.round(finalPrice()/5));}
      price.addEventListener('input',()=>{preview.textContent=price.value&&price.checkValidity()?feePreview():minimum?'Minimální cena je '+money(minimum)+'.':'Zadejte platnou cenu.'});
      button(action,'Vytvořit zakázku',async()=>{if(!price.value||!price.checkValidity())throw Error('Vyplňte dohodnutou cenu.');if(!confirm(feePreview()+' · Vytvořit zakázku?'))return;await api('jobs/create',{id:row.id,previous_status:state,price_czk:Number(price.value),commission:'standard20',confirmed_total:finalPrice()});await show('jobs');});
     }else el('small','Uzavřenou poptávku nejdřív znovu otevřete změnou stavu.',controls);
    }
    if(tab==='jobs'){
     if(role==='admin'&&['new','offered'].includes(state)){
      const select=selectField(controls,'Schválený partner',[['','Vyberte'],...partners.filter(p=>p.status==='approved'&&(p.contract_accepted_at||p.id==='TEST-mail-partner')&&isTestRecord(row)===p.id.startsWith('TEST-')&&(isTestRecord(row)||!isTestRecord({name:p.company_name,note:p.id}))).map(p=>[p.id,p.company_name])],'');
      button(controls,'Nabídnout partnerovi',async()=>{if(!select.value)throw Error('Vyberte schváleného partnera.');if(!confirm('Nabídnout zakázku vybranému partnerovi?'))return;const out=await api('jobs/offer',{notify:true,id:row.id,revision:row.revision,partner_id:select.value});await show(active);if(out.sent===false)throw Error('Nabídka uložena, odeslání e-mailu se nepodařilo potvrdit.');});
     }
     if(role==='admin'&&state==='offered'&&offers.length){
      const choice=selectField(controls,'Partner, který potvrdil přijetí',[['','Vyberte'],...offers.map(p=>[p.id,p.company_name])],'');
      const evidence=field(controls,'Doklad přijetí partnerem','textarea');evidence.maxLength=500;
      button(controls,'Zapsat potvrzené převzetí',async()=>{if(!choice.value||evidence.value.trim().length<5)throw Error('Vyberte partnera a doložte potvrzení.');if(!confirm('Dodavatel skutečně potvrdil převzetí?'))return;await api('jobs/progress',{id:row.id,revision:row.revision,action:'accept',partner_id:choice.value,evidence:evidence.value});await show(active);});
     }
     if(role==='partner'&&state==='offered')button(controls,'Přijmout nabídku',async()=>{if(!confirm('Přijmout zakázku za uvedených podmínek?'))return;await api('jobs/accept',{id:row.id});await show(active);});
     if(role==='partner'&&state==='assigned')button(controls,'Nahlásit dokončení',async()=>{if(!confirm('Zakázka skutečně dokončena?'))return;await api('jobs/complete',{id:row.id});await show(active);});
     if(role==='admin'&&state==='assigned'){
      const evidence=field(controls,'Doklad dokončení od partnera','textarea');evidence.maxLength=500;
      button(controls,'Zapsat dokončení partnerem',async()=>{if(evidence.value.trim().length<5)throw Error('Doložte potvrzené dokončení.');if(!confirm('Dodavatel skutečně oznámil dokončení?'))return;await api('jobs/progress',{id:row.id,revision:row.revision,action:'complete',evidence:evidence.value});await show(active);});
     }
     if(role==='admin'&&state==='confirm'){
      const evidence=field(controls,'Doklad o potvrzení zákazníkem','textarea');evidence.maxLength=500;
      button(controls,'Potvrdit dokončení',async()=>{if(evidence.value.trim().length<5)throw Error('Zadejte, jak zákazník potvrdil dokončení.');if(!confirm('Potvrzení zákazníkem bylo ověřeno?'))return;await api('jobs/confirm',{id:row.id,customer_confirmation_verified:true,evidence:evidence.value});await show(active);});
     }
     if(role==='admin'&&state==='done')button(controls,'Archivovat dokončenou zakázku',async()=>{if(!confirm('Archivovat již dokončenou zakázku?'))return;await api('jobs/progress',{id:row.id,revision:row.revision,action:'archive',evidence:'Ruční archivace dokončené zakázky'});await show(active);});
     if(state==='archive')el('small','Zakázka je archivovaná.',controls);
    }
    detail(controls,row).open=true;
   }
   filter?.apply();
  }
  formatTables();syncNavigation();
  status.textContent='Aktuální údaje ze systému.';
 }
 async function start(){try{
  ({role}=await api('me'));$('title').textContent=role==='admin'?'Administrace':'Moje zakázky';
  if(role==='admin')partners=(await api('partners')).partners;
  const tabs=role==='admin'?[['inquiries','Poptávky'],['review','Ke kontrole'],['jobs','Zakázky'],['partners','Partneři'],['invoices','Provize'],['operations','Provoz a měření'],['ad-results','Reklama a provize'],['marketing/dashboard','Přehled leadů'],['marketing/contacts','E-mailové kontakty'],['marketing/campaigns','E-mailové kampaně'],['pricing','Ceník']]:[['jobs','Zakázky']];
  for(const [id,title] of tabs)button(nav,title,()=>show(id));
  const section=location.hash==='#leads'?'marketing/dashboard':location.hash.slice(1);
  await show(tabs.some(([id])=>id===section)?section:tabs[0][0]);
  installSectionPicker(tabs);
 }catch(e){status.textContent=e.message;root.replaceChildren();}}
 start();
})();`;
