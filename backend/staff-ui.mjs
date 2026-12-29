// Protected HTML and script are served by the Worker only after verifying Access identity.
export const STAFF_HTML=`<!doctype html><html lang="cs"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Zakázky | Zvládnem.to</title><style>
:root{font:16px system-ui;color:#192f27;background:#f6f5ed}*{box-sizing:border-box}body{margin:0}header{background:#173e32;color:white;padding:1rem max(1rem,calc((100vw - 1060px)/2));font-size:1.2rem;font-weight:700}main{max-width:1060px;margin:auto;padding:1rem}h1{font-size:1.6rem}h2{font-size:1.2rem}nav{display:flex;flex-wrap:wrap;gap:.5rem;margin:1rem 0}article{background:white;border:1px solid #d5ddd1;border-radius:12px;padding:1rem;margin:.75rem 0;overflow-wrap:anywhere}button,input,select,textarea{font:inherit;border:1px solid #79988b;border-radius:7px;padding:.65rem;max-width:100%}button{background:#215d47;color:white;cursor:pointer}button:disabled{opacity:.5}button.secondary{color:#215d47;background:white}label{display:block;margin:.5rem 0}input,select,textarea{display:block;width:100%;margin-top:.25rem}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit}p{line-height:1.5}#status{min-height:1.5rem}small{color:#526a5f}aside{background:#fff4d7;padding:.75rem;border-radius:8px}table{width:100%;border-collapse:collapse;font-size:.9rem}th,td{text-align:left;padding:.45rem;border-bottom:1px solid #ddd}section{overflow:auto}button:focus-visible{outline:3px solid #bb8b21}article button{margin:.25rem .25rem .25rem 0}article p{margin:.5rem 0}td p{margin:0 0 .25rem}textarea{resize:vertical}td button{white-space:normal} .lead-filters{display:flex;flex-wrap:wrap;gap:.8rem;align-items:end}.lead-filters label{min-width:145px;margin:0}.lead-filters button{margin:0}.lead-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:.75rem;margin:.75rem 0}.lead-card{background:white;border:1px solid #d5ddd1;border-radius:12px;padding:1rem;min-width:0}.lead-card strong{display:block;font-size:1.75rem;color:#173e32;font-variant-numeric:tabular-nums;margin:.3rem 0}.lead-card small{display:block}.lead-graph{display:flex;align-items:flex-end;gap:1px;height:110px;border-bottom:1px solid #d5ddd1;padding-top:5px}.lead-graph-day{flex:1;min-width:0;display:flex;flex-direction:column;justify-content:flex-end;height:100%}.lead-graph-day .moving{background:#215d47}.lead-graph-day .clearance{background:#ad7929}.lead-graph-labels{display:flex;justify-content:space-between;font-size:.8rem;color:#526a5f;margin:.4rem 0}.lead-legend{display:flex;gap:1rem;flex-wrap:wrap;font-size:.88rem}.lead-dot{display:inline-block;width:.8rem;height:.8rem;border-radius:2px;margin-right:.25rem}.lead-dot.moving{background:#215d47}.lead-dot.clearance{background:#ad7929}.lead-table{overflow:auto;max-width:100%}.lead-table table{min-width:560px}.lead-detail{display:flex;gap:.75rem;flex-wrap:wrap}.lead-detail>div{flex:1;min-width:140px}.lead-good{color:#215d47;font-weight:600}.lead-muted{color:#526a5f}.lead-warning{color:#925410;font-weight:600}@media(max-width:520px){.lead-card strong{font-size:1.5rem}.lead-filters label{flex:1;min-width:120px}.lead-cards{grid-template-columns:repeat(2,minmax(0,1fr))}.lead-card{padding:.75rem}}</style></head>
<body><header>Zvládnem.to · Zakázky</header><main><h1 id="title">Přehled</h1><p id="status" role="status">Ověřuji přihlášení…</p><nav id="nav" aria-label="Sekce"></nav><section id="content"></section></main><script src="/staff.js" defer></script></body></html>`;
function browserApp(){
 'use strict';
 const $=id=>document.getElementById(id);
 const nav=$('nav'),root=$('content'),status=$('status');
 const labels={moving:'Stěhování',item:'Odvoz nábytku',flat:'Vyklízení bytu',house:'Vyklízení domu',cellar:'Vyklízení sklepa',new:'Nová',offered:'Nabídnuta',assigned:'Přidělena',confirm:'Čeká na potvrzení',done:'Dokončena',archive:'Archiv',draft:'Podklad k vyúčtování',issued:'Vystavena',paid:'Zaplacena',overdue:'Po splatnosti',void:'Zrušena'};
 let role,partners=[],active='jobs',busy=false;
 const el=(tag,txt,parent)=>{const a=document.createElement(tag);if(txt!==undefined)a.textContent=String(txt);if(parent)parent.append(a);return a;};
 const money=n=>Number.isFinite(n)?n.toLocaleString('cs-CZ')+' Kč':'—';
 async function api(path,data){const r=await fetch('/api/portal/'+path,{cache:'no-store',...(data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})});if(!r.ok)throw Error(r.status===401?'Přihlášení není platné.':r.status===409?'Stav se mezitím změnil. Obnovte seznam.':'Operace nebyla potvrzena ('+r.status+').');return r.json();}
 function button(parent,txt,fn){const b=el('button',txt,parent);b.type='button';b.addEventListener('click',async()=>{if(busy)return;busy=true;b.disabled=true;try{await fn();status.textContent='Operace potvrzena.';}catch(e){status.textContent=e.message;}finally{busy=false;b.disabled=false;}});return b;}
 function field(parent,label,kind='text'){const l=el('label',label,parent),i=el(kind==='textarea'?'textarea':'input',undefined,l);if(kind!=='textarea')i.type=kind;i.required=true;return i;}
 function detail(parent,row){el('p',[row.name,row.phone,row.email].filter(Boolean).join(' · '),parent);if(row.scope_json){try{const s=JSON.parse(row.scope_json);el('p',[s.address,s.from_address,s.to_address].filter(Boolean).join(' → '),parent);el('pre',JSON.stringify(s,null,2),parent);}catch{el('p','Rozsah nelze načíst.',parent);}}if(row.note)el('p',row.note,parent);}
 function table(rows,fields){const t=el('table',undefined,root),head=el('tr',undefined,el('thead',undefined,t));fields.forEach(([_,title])=>el('th',title,head));const body=el('tbody',undefined,t);for(const row of rows){const tr=el('tr',undefined,body);for(const [k] of fields)el('td',row[k]??'—',tr);}}
 const contactStatus={eligible:'Způsobilý pro pilot',converted:'Podaná poptávka – zastavit připomínky',suppressed:'Zakázaná rozesílka',review:'Karanténa',unverified:'Neověřený e-mail',no_consent:'Mimo aktivní segment / bez souhlasu'};
 const serviceName={moving:'Stěhování',clearance:'Vyklízení'},sourceName={popup:'Pop-up',calculator:'Kalkulačka',inquiry:'Poptávka'};
 const stateName={draft:'Koncept',ready:'Připraveno',paused:'Pozastaveno'};let campaignSending=false;
 const pragueDate=s=>{if(!s)return '—';const d=new Date(s.includes('T')?s:s.replace(' ','T')+'Z');return Number.isNaN(+d)?s:new Intl.DateTimeFormat('cs-CZ',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Prague'}).format(d);};
 function selectField(parent,label,options,selected){const l=el('label',label,parent),i=el('select',undefined,l);for(const [v,t] of options){const o=el('option',t,i);o.value=v;}i.value=selected;return i;}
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
  card('Evidovaná provize',money(s.commission),'Zaplaceno: '+money(s.paid));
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
  const data=tab==='marketing/contacts'?await api('marketing/contacts/search',contactFilters):tab==='marketing/dashboard'?await api('marketing/dashboard?days='+dashboardFilters.days+'&service='+dashboardFilters.service):await api(tab);
  if(tab==='marketing/dashboard'){renderLeadDashboard(data);}
  else if(tab==='marketing/contacts'){await showContacts(data);}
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
   for(const row of rows){
    const c=el('article',undefined,root);el('h2',(labels[row.service]||row.service)+' · '+row.postcode,c);el('small',row.id,c);
    if(row.status)el('p',labels[row.status]||row.status,c);
    el('p','Odhad '+money(row.estimate_min_czk)+' – '+money(row.estimate_max_czk),c);detail(c,row);
    if(tab==='review'){
     el('p','Důvody kontroly: '+row.spam_reasons,c);const evidence=field(c,'Důvod rozhodnutí','textarea');evidence.maxLength=500;
     for(const [decision,label] of [['clear','Ověřeno – uvolnit e-maily'],['rejected','Odmítnout jako spam']])button(c,label,async()=>{if(evidence.value.trim().length<5)throw Error('Zadejte důvod kontroly.');if(!confirm(label+'?'))return;await api('review/decide',{id:row.id,decision,evidence:evidence.value});await show(active);});
    }
    if(tab==='inquiries'){
     const discount=JSON.parse(row.scope_json||'{}').voucher?.percent===10;if(discount)el('aside','Platný poukaz: 10 %. Zadejte běžnou cenu před slevou; systém uloží 90 % jako konečnou cenu.',c);
     const price=field(c,discount?'Běžná dohodnutá cena před slevou (Kč)':'Dohodnutá cena (Kč)','number'),fee=field(c,'Dohodnutá provize (Kč)','number');price.min=1;fee.min=0;price.step=fee.step=1;
     button(c,'Vytvořit zakázku',async()=>{if(!price.value||!fee.value||!price.checkValidity()||!fee.checkValidity())throw Error('Vyplňte cenu i provizi.');await api('jobs/create',{id:row.id,price_czk:Number(price.value),fee_czk:Number(fee.value)});await show('jobs');});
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
  }
  status.textContent='Aktuální údaje ze systému.';
 }
 async function start(){try{
  ({role}=await api('me'));$('title').textContent=role==='admin'?'Administrace':'Moje zakázky';
  if(role==='admin')partners=(await api('partners')).partners;
  const tabs=role==='admin'?[['inquiries','Poptávky'],['review','Karanténa'],['jobs','Zakázky'],['partners','Dodavatelé'],['invoices','Provize'],['operations','Provoz a měření'],['marketing/dashboard','Přehled leadů'],['marketing/contacts','E-mailové kontakty'],['marketing/campaigns','E-mailové kampaně']]:[['jobs','Zakázky'],['invoices','Provize']];
  for(const [id,title] of tabs)button(nav,title,()=>show(id));await show(role==='admin'&&location.hash==='#leads'?'marketing/dashboard':role==='admin'&&location.hash==='#operations'?'operations':tabs[0][0]);
 }catch(e){status.textContent=e.message;root.replaceChildren();}}
 start();
}
export const STAFF_JS='('+browserApp.toString()+')();';
