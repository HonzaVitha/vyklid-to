// Protected HTML and script are served by the Worker only after verifying Access identity.
import {STAFF_LAYOUT_CSS} from "./staff-layout.mjs";
export const STAFF_HTML=`<!doctype html><html lang="cs"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Zakázky | Zvládnem.to</title><style>
:root{font:16px system-ui;color:#192f27;background:#f6f5ed}*{box-sizing:border-box}body{margin:0}header{background:#173e32;color:white;padding:1rem max(1rem,calc((100vw - 1060px)/2));font-size:1.2rem;font-weight:700}main{max-width:1060px;margin:auto;padding:1rem}h1{font-size:1.6rem}h2{font-size:1.2rem}nav{display:flex;flex-wrap:wrap;gap:.5rem;margin:1rem 0}article{background:white;border:1px solid #d5ddd1;border-radius:12px;padding:1rem;margin:.75rem 0;overflow-wrap:anywhere}button,input,select,textarea{font:inherit;border:1px solid #79988b;border-radius:7px;padding:.65rem;max-width:100%}button{background:#215d47;color:white;cursor:pointer}button:disabled{opacity:.5}button.secondary{color:#215d47;background:white}label{display:block;margin:.5rem 0}input,select,textarea{display:block;width:100%;margin-top:.25rem}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit}p{line-height:1.5}#status{min-height:1.5rem}small{color:#526a5f}aside{background:#fff4d7;padding:.75rem;border-radius:8px}table{width:100%;border-collapse:collapse;font-size:.9rem}th,td{text-align:left;padding:.45rem;border-bottom:1px solid #ddd}section{overflow:auto}button:focus-visible{outline:3px solid #bb8b21}article button{margin:.25rem .25rem .25rem 0}article p{margin:.5rem 0}td p{margin:0 0 .25rem}textarea{resize:vertical}td button{white-space:normal}</style></head>
<body><header>Zvládnem.to · Zakázky</header><main><h1 id="title">Přehled</h1><p id="status" role="status">Ověřuji přihlášení…</p><label id="section-picker">Sekce<select id="section-select" aria-label="Sekce administrace"></select></label><nav id="nav" aria-label="Sekce"></nav><section id="content"></section></main><script src="/staff.js" defer></script></body></html>`.replace("</style>",STAFF_LAYOUT_CSS+"</style>");
// Keep browser source as raw text: bundler helpers (e.g. __name) must not leak into a serialized function.
export const STAFF_JS=String.raw`(function browserApp(){
 'use strict';
 const $=id=>document.getElementById(id);
 const nav=$('nav'),root=$('content'),status=$('status');
 const labels={moving:'Stěhování',item:'Odvoz nábytku',flat:'Vyklízení bytu',house:'Vyklízení domu',cellar:'Vyklízení sklepa',new:'Nová',offered:'Nabídnuta',assigned:'Přidělena',confirm:'Čeká na potvrzení',done:'Dokončena',archive:'Archiv',draft:'Podklad k vyúčtování',issued:'Vystavena',paid:'Zaplacena',overdue:'Po splatnosti',void:'Zrušena'};
 let role,partners=[],active='jobs',busy=false,navTabs=[];
 const el=(tag,txt,parent)=>{const a=document.createElement(tag);if(txt!==undefined)a.textContent=String(txt);if(parent)parent.append(a);return a;};
 const money=n=>Number.isFinite(n)?n.toLocaleString('cs-CZ')+' Kč':'—';
 async function api(path,data){const r=await fetch('/api/portal/'+path,{cache:'no-store',...(data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})});if(!r.ok)throw Error(r.status===401?'Přihlášení není platné.':r.status===409?'Stav se mezitím změnil. Obnovte seznam.':'Operace nebyla potvrzena ('+r.status+').');return r.json();}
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
   const headers=Array.from(t.querySelectorAll('thead th'));if(!headers.length)continue;
   t.classList.add('responsive-table');t.setAttribute('role','table');
   for(const h of headers){h.scope='col';h.setAttribute('role','columnheader');}
   for(const row of t.querySelectorAll('tr'))row.setAttribute('role','row');
   for(const body of t.querySelectorAll('thead,tbody'))body.setAttribute('role','rowgroup');
   for(const tr of t.querySelectorAll('tbody tr'))Array.from(tr.cells).forEach((cell,i)=>{cell.setAttribute('role','cell');cell.setAttribute('data-label',headers[i]?.textContent||'');});
  }
 }
 const isTestRecord=row=>/(?:^|\s)(?:TEST|REG)(?:[\s–—:#-]|$)/i.test(String(row.name||'')+' '+String(row.note||''));
 function recordFilter(rows){
  const toolbar=el('div',undefined,root);toolbar.className='record-toolbar';
  const search=field(toolbar,'Hledat v seznamu','search');search.required=false;search.placeholder='Jméno, e-mail, PSČ…';search.setAttribute('autocomplete','off');
  const label=el('label','Záznamy',toolbar),select=el('select',undefined,label);select.setAttribute('aria-label','Záznamy');
  for(const [id,title] of [['all','Všechny'],['test','Označené TEST'],['other','Bez TEST označení']]){const opt=el('option',title,select);opt.value=id;}
  select.value='all';const count=el('p',undefined,toolbar);count.className='record-count';count.setAttribute('role','status');
  const list=el('div',undefined,root);list.className='records-list';const cards=[];
  const apply=()=>{const q=search.value.trim().toLocaleLowerCase('cs-CZ');let visible=0;for(let i=0;i<cards.length;i++){const card=cards[i],row=rows[i],matchesType=select.value==='all'||(select.value==='test')===isTestRecord(row);const haystack=[row.id,row.name,row.email,row.phone,row.postcode,labels[row.service],row.note,row.scope_json].filter(Boolean).join(' ').toLocaleLowerCase('cs-CZ');card.hidden=!(matchesType&&(!q||haystack.includes(q)));if(!card.hidden)visible++;}count.textContent=visible+' z '+rows.length+' načtených záznamů'+(visible?'':' – žádná shoda');};
  search.addEventListener('input',apply);select.addEventListener('change',apply);
  return {list,cards,apply};
 }
 function field(parent,label,kind='text'){const l=el('label',label,parent),i=el(kind==='textarea'?'textarea':'input',undefined,l);if(kind!=='textarea')i.type=kind;i.required=true;return i;}
 function detail(parent,row){
  if(row.name){const name=el('p',row.name,parent);name.className='record-name';}
  let scope=null;try{if(row.scope_json)scope=JSON.parse(row.scope_json);}catch{}
  const route=scope&&[scope.address,scope.from_address,scope.to_address].filter(Boolean).join(' → ');
  if(route){const p=el('p',route,parent);p.className='record-route';}
  const panel=el('details',undefined,parent);panel.className='record-details';el('summary','Kontakt a podrobnosti',panel);
  if(row.phone)el('p','Telefon: '+row.phone,panel);
  if(row.email)el('p','E-mail: '+row.email,panel);
  if(row.note)el('p',row.note,panel);
  if(row.timing||row.preferred_date)el('p','Termín: '+[row.timing,row.preferred_date].filter(Boolean).join(' · '),panel);
  if(scope?.photo_count!==undefined)el('p','Fotografie: '+scope.photo_count,panel);
  if(scope?.km!==undefined&&scope.km!==null)el('p','Vzdálenost: '+scope.km+' km',panel);
  if(row.scope_json&&!scope)el('p','Rozsah nelze načíst.',panel);
  const technical=el('details',undefined,panel);technical.className='technical-details';el('summary','Technické údaje a ID',technical);el('small',row.id,technical);if(scope)el('pre',JSON.stringify(scope,null,2),technical);
 }
 function table(rows,fields){const t=el('table',undefined,root),head=el('tr',undefined,el('thead',undefined,t));fields.forEach(([_,title])=>el('th',title,head));const body=el('tbody',undefined,t);for(const row of rows){const tr=el('tr',undefined,body);for(const [k] of fields)el('td',row[k]??'—',tr);}}
 const contactStatus={eligible:'Způsobilý pro pilot',converted:'Podaná poptávka – zastavit připomínky',suppressed:'Zakázaná rozesílka',review:'Karanténa',unverified:'Neověřený e-mail',no_consent:'Mimo aktivní segment / bez souhlasu'};
 const serviceName={moving:'Stěhování',clearance:'Vyklízení'},sourceName={popup:'Pop-up',calculator:'Kalkulačka',inquiry:'Poptávka'};
 const stateName={draft:'Koncept',ready:'Připraveno',paused:'Pozastaveno'};let campaignSending=false;
 const pragueDate=s=>{if(!s)return '—';const d=new Date(s.includes('T')?s:s.replace(' ','T')+'Z');return Number.isNaN(+d)?s:new Intl.DateTimeFormat('cs-CZ',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Prague'}).format(d);};
 function selectField(parent,label,options,selected){const l=el('label',label,parent),i=el('select',undefined,l);for(const [v,t] of options){const o=el('option',t,i);o.value=v;}i.value=selected;return i;}
 let contactFilters={search:'',service:'all',status:'all',offset:0};
 async function showContacts(data){
  const toolbar=el('article',undefined,root);el('h2','Adresář kontaktů',toolbar);
  if(data.vouchers){const v=data.vouchers;el('aside','Poukazy (bez TEST): žádosti '+v.requested+' · potvrzeno poskytovatelem '+v.sent+' · ověřeno '+v.verified+' · uplatněno '+v.redeemed+' · e-maily ke kontrole '+v.delivery_review,toolbar);}
  el('p','E-maily z přijatých poptávek a žádostí o poukaz; stejná adresa je uvedena jednou. Souhlas s poptávkou není marketingový souhlas.',toolbar);
  const search=field(toolbar,'Hledat e-mail','search');search.required=false;search.value=contactFilters.search;search.maxLength=254;
  const service=selectField(toolbar,'Služba',[['all','Všechny'],...Object.entries(serviceName)],contactFilters.service);
  const state=selectField(toolbar,'Stav',[['all','Všechny'],...Object.entries(contactStatus)],contactFilters.status);
  button(toolbar,'Vyhledat',async()=>{contactFilters={search:search.value,service:service.value,status:state.value,offset:0};await show('marketing/contacts');});
  el('p',data.total+' kontaktů ve výběru · '+data.eligible+' způsobilých pro pilot',root);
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
  if(data.delivery)el('p','Fronta celkem: '+data.delivery.queued+' · Přijato poskytovatelem: '+data.delivery.accepted+' · Ke kontrole: '+data.delivery.review+' · Zrušeno: '+data.delivery.cancelled+' · Poslední běh: '+pragueDate(data.last_run?.checked_at),root);
  const list=el('section',undefined,root),edit=el('section',undefined,root);
  button(list,'Nový koncept',async()=>{edit.replaceChildren();campaignEditor(edit,{title:'',service:'moving',language:'cs',state:'draft',revision:0,steps:[{day:0,subject:'',preheader:'',body:[''],cta:''}]});edit.scrollIntoView({block:'start'});});
  for(const c of data.campaigns){
   const item=el('article',undefined,list);el('h2',c.title,item);
   el('small',(c.active?'Aktivní':stateName[c.state])+' · '+serviceName[c.service]+' · '+c.language.toUpperCase()+' · '+c.steps.length+' e-mailů · '+c.eligible_contacts+' způsobilých kontaktů',item);
   button(item,'Upravit / náhled',async()=>{edit.replaceChildren();campaignEditor(edit,c);edit.scrollIntoView({block:'start'});});
  }
 }
 async function show(tab){
  active=tab;root.replaceChildren();status.textContent='Načítám…';
  const data=tab==='marketing/contacts'?await api('marketing/contacts/search',contactFilters):await api(tab);
  if(tab==='marketing/contacts'){await showContacts(data);}
  else if(tab==='marketing/campaigns'){showCampaigns(data);}
  else if(tab==='operations'){const s=data.summary;el('h2','Kontrola provozu',root);el('aside','Karanténa: '+s.review_count+' · E-maily k prověření: '+s.mail_review+' · Zpožděné e-maily: '+s.mail_delayed,root);if(data.behavior_error)el('aside','Podrobné měření je povolené, ale přehled nelze načíst. Ověřte migraci a stav databáze.',root);else if(!data.behavior_enabled)el('p','Podrobnější měření není aktivní.',root);
   if(data.behavior){
    const r=data.behavior,fmt=n=>Number(n||0).toLocaleString('cs-CZ');
    el('h2','Týdenní vyhodnocení · '+r.start+' až '+r.end+' (konec nezahrnut, Praha)',root);
    el('p','Pouze výslovně povolené měření. Souhrny nejsou unikátní návštěvníci ani sledované relace; poměry jsou orientační. TEST režim je oddělen. Minulá v2 data nejsou srovnatelná.',root);
    const events=[['page_view','Zobrazení'],['service_click','Výběr služby'],['estimate_start','Zahájení kalkulace'],['estimate_completed','Dokončení kalkulace'],['inquiry_start','Zahájení poptávky'],['submit_attempt','Pokusy o odeslání'],['generate_lead','Přijetí (se souhlasem)'],['validation_error','Validace'],['submit_error','Chyba odeslání'],['scroll_50','Posun 50 %'],['scroll_90','Posun 90 %'],['engaged_30','Aktivní stránka 30 s']];
    table(events.map(([e,label])=>({label,now:fmt(r.total[e]),previous:fmt(r.previous[e]),qa:fmt(r.qa[e])})),[['label','Událost'],['now','Poslední celý týden'],['previous','Předchozí týden'],['qa','Pouze TEST']]);
    const stored=data.behavior_status?.saved;
    el('p',stored?'Týdenní report uložen: '+stored.week_end+' (konec období).':'Týdenní report dosud neuložen.',root);
    button(root,'Vygenerovat týdenní report',async()=>{await api('behavior/report',{});await show('operations');});
    el('h2','TEST události aktuálního týdne (odděleně)',root);
    table((data.behavior_status?.qaCurrent||[]).map(x=>({...x,label:events.find(([key])=>key===x.event)?.[1]||x.event})),[['label','Událost'],['total','Pouze TEST']]);
    el('h2','Skutečný provoz (nezávisle na souhlasu)',root);
    table([['Přijaté poptávky',r.business.inquiries],['Vytvořené zakázky',r.business.jobs_created],['Dokončené zakázky',r.business.jobs_completed],['Evidovaná provize (Kč, nikoli inkaso)',r.business.commission_recorded]].map(([label,total])=>({label,total:fmt(total)})),[['label','Ukazatel'],['total','Počet / Kč']]);
    el('h2','Co zlepšit',root);
    for(const x of r.suggestions){const a=el('article',undefined,root);el('p',x.text,a);el('small',x.evidence,a);}
    for(const [key,title] of [['service','Služba'],['source','Zdroj'],['region','Region poptávané služby (nikoli poloha návštěvníka)'],['screen','Šířka obrazovky (nikoli typ zařízení)']]){
     el('h2',title,root);table(r[key].map(x=>({...x,[key]:labels[x[key]]||x[key]})),[[key,title],['page_view','Zobrazení'],['estimate_completed','Kalkulace'],['inquiry_start','Poptávky zahájeny'],['generate_lead','Přijetí'],['submit_error','Chyby odeslání']]);
    }
   }
   el('h2','Starší souhrny v2 podle zdroje (30 dní, mohou obsahovat TEST)',root);table(data.sources,[['day','Den'],['source','Zdroj'],['event','Událost'],['service','Služba'],['total','Počet']]);}
  else if(tab==='partners'){table(data.partners,[['company_name','Dodavatel'],['company_id','IČO'],['status','Stav'],['contract_accepted_at','Smlouva']]);}
  else if(tab==='invoices'){el('p','Pouze evidence podkladů. Žádné automatické vystavování faktur ani převody peněz.',root);table(data.invoices.map(x=>({...x,fee_czk:money(x.fee_czk),status:labels[x.status]||x.status})),[['job_id','Zakázka'],['fee_czk','Provize'],['status','Stav'],['invoice_number','Číslo faktury']]);}
  else{
   const rows=data.inquiries||data.jobs||[];
   if(!rows.length)el('p','V této sekci nejsou žádné záznamy.',root);
   const filter=rows.length?recordFilter(rows):null;
   for(const row of rows){
    const c=el('article',undefined,filter.list);c.className='record-card';filter.cards.push(c);
    const top=el('div',undefined,c);top.className='record-top';el('h2',(labels[row.service]||row.service)+' · '+row.postcode,top);
    const badges=el('div',undefined,top);badges.className='record-badges';
    if(row.status){const badge=el('span',labels[row.status]||row.status,badges);badge.className='record-badge';}
    if(isTestRecord(row)){const badge=el('span','TEST',badges);badge.className='record-badge test';}
    const manual=row.pricing_version==='manual-photo-v1';const estimate=el('p',manual?'Čeká na individuální nacenění z fotografií':'Nezávazný odhad',c);estimate.className='record-estimate';if(!manual)el('strong',money(row.estimate_min_czk)+' – '+money(row.estimate_max_czk),estimate);detail(c,row);
    if(tab==='review'){
     el('p','Důvody kontroly: '+row.spam_reasons,c);const evidence=field(c,'Důvod rozhodnutí','textarea');evidence.maxLength=500;
     for(const [decision,label] of [['clear','Ověřeno – uvolnit e-maily'],['rejected','Odmítnout jako spam']])button(c,label,async()=>{if(evidence.value.trim().length<5)throw Error('Zadejte důvod kontroly.');if(!confirm(label+'?'))return;await api('review/decide',{id:row.id,decision,evidence:evidence.value});await show(active);});
    }
    if(tab==='inquiries'){
     const action=el('details',undefined,c);action.className='record-action';el('summary','Zadat cenu a provizi',action);
     const discount=JSON.parse(row.scope_json||'{}').voucher?.percent===10;if(discount)el('aside','Platný poukaz: 10 %. Zadejte běžnou cenu před slevou; systém uloží 90 % jako konečnou cenu.',action);
     const fields=el('div',undefined,action);fields.className='quote-fields';
     const price=field(fields,discount?'Běžná dohodnutá cena před slevou (Kč)':'Dohodnutá cena (Kč)','number'),fee=field(fields,'Dohodnutá provize (Kč)','number');price.min=1;fee.min=0;price.step=fee.step=1;
     button(action,'Vytvořit zakázku',async()=>{if(!price.value||!fee.value||!price.checkValidity()||!fee.checkValidity())throw Error('Vyplňte cenu i provizi.');await api('jobs/create',{id:row.id,price_czk:Number(price.value),fee_czk:Number(fee.value)});await show('jobs');});
    }
    if(tab==='jobs'){
     el('p','Dohodnutá cena '+money(row.price_czk)+' · Provize '+money(row.fee_czk),c);
     if(role==='admin'&&['new','offered'].includes(row.status)){
      const l=el('label','Schválený dodavatel',c),select=el('select',undefined,l);const choose=el('option','Vyberte',select);choose.value='';
      for(const p of partners.filter(p=>p.status==='approved'&&p.contract_accepted_at)){const o=el('option',p.company_name,select);o.value=p.id;}
      button(c,'Nabídnout dodavateli',async()=>{if(!select.value)throw Error('Vyberte schváleného dodavatele.');if(!confirm('Nabídnout zakázku vybranému dodavateli?'))return;await api('jobs/offer',{id:row.id,revision:row.revision,partner_id:select.value});await show(active);});
     }
     if(role==='partner'&&row.status==='offered')button(c,'Přijmout nabídku',async()=>{if(!confirm('Přijmout zakázku za uvedených podmínek?'))return;await api('jobs/accept',{id:row.id});await show(active);});
     if(role==='partner'&&row.status==='assigned')button(c,'Nahlásit dokončení',async()=>{if(!confirm('Zakázka skutečně dokončena?'))return;await api('jobs/complete',{id:row.id});await show(active);});
     if(role==='admin'&&row.status==='confirm'){
      const evidence=field(c,'Doklad o potvrzení zákazníkem','textarea');evidence.maxLength=500;
      button(c,'Potvrdit a založit podklad k provizi',async()=>{if(evidence.value.trim().length<5)throw Error('Zadejte, jak zákazník potvrdil dokončení.');if(!confirm('Potvrzení zákazníkem bylo ověřeno?'))return;await api('jobs/confirm',{id:row.id,customer_confirmation_verified:true,evidence:evidence.value});await show(active);});
     }
    }
   }
   filter?.apply();
  }
  formatTables();syncNavigation();
  status.textContent='Aktuální údaje ze systému.';
 }
 async function start(){try{
  ({role}=await api('me'));$('title').textContent=role==='admin'?'Administrace':'Moje zakázky';
  if(role==='admin')partners=(await api('partners')).partners;
  const tabs=role==='admin'?[['inquiries','Poptávky'],['review','Karanténa'],['jobs','Zakázky'],['partners','Dodavatelé'],['invoices','Provize'],['operations','Provoz a měření'],['marketing/contacts','E-mailové kontakty'],['marketing/campaigns','E-mailové kampaně']]:[['jobs','Zakázky'],['invoices','Provize']];
  for(const [id,title] of tabs)button(nav,title,()=>show(id));await show(role==='admin'&&location.hash==='#operations'?'operations':tabs[0][0]);
  installSectionPicker(tabs);
 }catch(e){status.textContent=e.message;root.replaceChildren();}}
 start();
})();`;
