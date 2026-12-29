// Protected HTML and script are served by the Worker only after verifying Access identity.
export const STAFF_HTML=`<!doctype html><html lang="cs"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Zakázky | Zvládnem.to</title><style>
:root{font:16px system-ui;color:#192f27;background:#f6f5ed}*{box-sizing:border-box}body{margin:0}header{background:#173e32;color:white;padding:1rem max(1rem,calc((100vw - 1060px)/2));font-size:1.2rem;font-weight:700}main{max-width:1060px;margin:auto;padding:1rem}h1{font-size:1.6rem}h2{font-size:1.2rem}nav{display:flex;flex-wrap:wrap;gap:.5rem;margin:1rem 0}article{background:white;border:1px solid #d5ddd1;border-radius:12px;padding:1rem;margin:.75rem 0;overflow-wrap:anywhere}button,input,select,textarea{font:inherit;border:1px solid #79988b;border-radius:7px;padding:.65rem;max-width:100%}button{background:#215d47;color:white;cursor:pointer}button:disabled{opacity:.5}button.secondary{color:#215d47;background:white}label{display:block;margin:.5rem 0}input,select,textarea{display:block;width:100%;margin-top:.25rem}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit}p{line-height:1.5}#status{min-height:1.5rem}small{color:#526a5f}aside{background:#fff4d7;padding:.75rem;border-radius:8px}table{width:100%;border-collapse:collapse;font-size:.9rem}th,td{text-align:left;padding:.45rem;border-bottom:1px solid #ddd}section{overflow:auto}button:focus-visible{outline:3px solid #bb8b21}</style></head>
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
 async function show(tab){
  active=tab;root.replaceChildren();status.textContent='Načítám…';
  const data=await api(tab);
  if(tab==='operations'){const s=data.summary;el('h2','Kontrola provozu',root);el('aside','Karanténa: '+s.review_count+' · E-maily k prověření: '+s.mail_review+' · Zpožděné e-maily: '+s.mail_delayed,root);if(data.behavior_error)el('aside','Podrobné měření je povolené, ale přehled nelze načíst. Ověřte migraci a stav databáze.',root);else if(!data.behavior_enabled)el('p','Podrobnější měření není aktivní.',root);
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
     const price=field(c,'Dohodnutá cena (Kč)','number'),fee=field(c,'Dohodnutá provize (Kč)','number');price.min=1;fee.min=0;price.step=fee.step=1;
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
  const tabs=role==='admin'?[['inquiries','Poptávky'],['review','Karanténa'],['jobs','Zakázky'],['partners','Dodavatelé'],['invoices','Provize'],['operations','Provoz a měření']]:[['jobs','Zakázky'],['invoices','Provize']];
  for(const [id,title] of tabs)button(nav,title,()=>show(id));await show(role==='admin'&&location.hash==='#operations'?'operations':tabs[0][0]);
 }catch(e){status.textContent=e.message;root.replaceChildren();}}
 start();
}
export const STAFF_JS='('+browserApp.toString()+')();';
