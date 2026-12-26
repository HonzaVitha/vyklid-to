// The only optional integration is first-party aggregated measurement. Ads remain disabled.
// Changes in scope/provider require a new policy version and a new choice.
export const POLICY_VERSION='2026-12-26-first-party-v2';
export const KEY='vyresime-privacy-v1';
export const MAX_AGE=180*24*60*60*1000;
export const CONFIG=Object.freeze({analytics:false,marketing:false});
let active=CONFIG;
export function classifySource(url,referrer=''){
 let page,ref;try{page=new URL(url)}catch{return 'other'}
 try{ref=new URL(referrer)}catch{}
 const tag=(page.searchParams.get('utm_source')||'').toLowerCase();
 const med=(page.searchParams.get('utm_medium')||'').toLowerCase();
 if(['cpc','ppc','paid','paidsearch','paid-social'].includes(med))return 'paid';
 if(['google','seznam','bing','advitha','magazine','social','ai'].includes(tag))return tag;
 if(['chatgpt','perplexity','claude','gemini','copilot'].includes(tag))return 'ai';
 const host=ref?.hostname?.toLowerCase()||'';
 const domain=d=>host===d||host.endsWith('.'+d);
 if(domain('advitha.cz'))return 'advitha';
 if(domain('magazin.calverdeneditorial.com'))return 'magazine';
 if(domain('chatgpt.com')||domain('perplexity.ai')||domain('claude.ai')||domain('copilot.microsoft.com')||domain('gemini.google.com'))return 'ai';
 if(domain('google.com')||domain('google.cz'))return 'google';
 if(domain('seznam.cz'))return 'seznam';if(domain('bing.com'))return 'bing';
 if(['facebook.com','instagram.com','tiktok.com','linkedin.com'].some(domain))return 'social';
 if(!host||host===page.hostname)return 'direct';return 'other';
}
function currentSource(){
 if(typeof window==='undefined')return 'direct';
 const source=classifySource(location.href,document.referrer);
 try{
  const prior=sessionStorage.getItem('vyresime-source-v2');
  const valid=['direct','google','seznam','bing','ai','advitha','magazine','social','paid','other'];
  const selected=source==='direct'&&valid.includes(prior)?prior:source;
  sessionStorage.setItem('vyresime-source-v2',selected);return selected;
 }catch{return source;}
}
const denied=()=>({analytics:false,marketing:false});
export function readChoice(raw,config=CONFIG,now=Date.now()){
 try{
  const x=JSON.parse(raw);
  if(!x||x.version!==POLICY_VERSION||!Number.isFinite(x.at)||x.at>now||now-x.at>=MAX_AGE||typeof x.analytics!=='boolean'||typeof x.marketing!=='boolean')return null;
  return {analytics:!!config.analytics&&x.analytics,marketing:!!config.marketing&&x.marketing};
 }catch{return null;}
}
export function serializeChoice(choice,config=CONFIG,now=Date.now()){
 return JSON.stringify({version:POLICY_VERSION,at:now,analytics:!!config.analytics&&choice.analytics===true,marketing:!!config.marketing&&choice.marketing===true});
}
export function eventPayload(name,service,id,choice,config=CONFIG){
 if(!config.analytics||choice?.analytics!==true||!['page_view','estimate_completed','inquiry_start'].includes(name)||!['moving','item','flat','house','cellar','clearance','process','privacy','removal','localities'].includes(service))return null;
 // No URLs, contact details, note, session, event or customer identifiers are transmitted.
 return {event:name,service,analytics_consent:true,analytics_policy:POLICY_VERSION};
}
function loadChoice(){try{return readChoice(localStorage.getItem(KEY),active);}catch{return null;}}
function persistChoice(choice){try{localStorage.setItem(KEY,serializeChoice(choice,active));return true;}catch{return false;}}
export function analyticsConsent(){
 return active.analytics&&loadChoice()?.analytics===true?{analytics_consent:true,analytics_policy:POLICY_VERSION,analytics_source:currentSource()}:{};
}
export function emitEvent(name,service,id){
 if(typeof window==='undefined')return;
 const payload=eventPayload(name,service,id,loadChoice(),active);
 // generate_lead is counted only by the server after a new successful inquiry insert.
 if(payload)fetch('/api/metrics',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,analytics_source:currentSource()}),keepalive:true}).catch(()=>{});
}
function pageService(){
 // A hub visit is not a clearance view. No new metric category without approved schema migration.
 if(document.body?.dataset?.layout==='service-hub')return null;
 const path=location.pathname.replace(/^\/en(?=\/)/,'').replace(/\.html$/,'');
 if(location.hostname==='stehovani.zvladnem.to'&&(path==='/'||path==='/index'))return 'moving';
 if(path==='/stehovani')return 'moving';
 if(path==='/jak-to-funguje')return 'process';
 if(path==='/privacy')return 'privacy';
 if(path==='/odvoz')return 'removal';
 if(path==='/lokality')return 'localities';
 return 'clearance';
}
function init(){
 const en=document.documentElement.lang==='en',t=(cs,english)=>en?english:cs;
 const dialog=document.createElement('dialog');dialog.className='privacy-dialog';dialog.id='privacy-preferences';dialog.setAttribute('aria-labelledby','privacy-choice-title');
 const heading=document.createElement('h2');heading.id='privacy-choice-title';heading.textContent=t('Nastavení soukromí','Privacy settings');
 const description=document.createElement('p'),controls=document.createElement('form');controls.method='dialog';
 const essential=document.createElement('p');essential.className='privacy-essential';essential.textContent=t('Nezbytné úložiště – vždy aktivní','Essential storage – always active');
 const option=document.createElement('label');option.className='privacy-option';const box=document.createElement('input');box.type='checkbox';box.name='analytics';
 const caption=document.createElement('span');option.append(box,caption);controls.append(option);
 const marketing=document.createElement('p');marketing.textContent=t('Marketing a reklamní sledování – vypnuto','Marketing and ad tracking – disabled');
 const message=document.createElement('p');message.className='privacy-choice-message';message.setAttribute('role','status');
 const buttons=document.createElement('div');buttons.className='privacy-actions';
 function button(label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.addEventListener('click',fn);buttons.append(b);return b;}
 let prompt=null,pageCounted=false;
 function countPage(){if(!pageCounted&&analyticsConsent().analytics_consent){pageCounted=true;emitEvent('page_view',pageService());}}
 function apply(choice){
  if(!choice.analytics)try{sessionStorage.removeItem('vyresime-source-v2')}catch{}
  if(!persistChoice(choice)){
   // Fail closed on storage errors. Nothing is transmitted without a currently readable grant.
   active=CONFIG;if(prompt)prompt.remove();message.textContent=t('Volbu nelze uložit. Měření zůstává vypnuté.','The choice could not be saved. Measurement remains disabled.');return;
  }
  prompt?.remove();dialog.close();countPage();
 }
 button(t('Pouze nezbytné','Essential only'),()=>apply(denied()));
 const save=button(t('Uložit výběr','Save choices'),()=>apply({analytics:box.checked,marketing:false}));
 button(t('Zavřít','Close'),()=>dialog.close());
 controls.addEventListener('submit',e=>e.preventDefault());
 dialog.append(heading,description,essential,controls,marketing,message,buttons);document.body.append(dialog);
 function refresh(){
  box.disabled=!active.analytics;box.checked=loadChoice()?.analytics===true;save.hidden=!active.analytics;
  caption.textContent=active.analytics?t('Souhlasím s anonymními souhrnnými počty návštěv, kroků poptávky a obecných zdrojů návštěv.','I agree to anonymous aggregated counts of page views, enquiry steps and broad traffic sources.'):t('Analytika – momentálně vypnutá','Analytics – currently disabled');
  description.textContent=active.analytics?t('Nepovinné měření ukládá pouze denní souhrnné počty včetně obecných kategorií zdroje bez kontaktů, identifikátoru návštěvníka nebo adresy zakázky. Nepoužíváme reklamní sledování.','Optional measurement stores daily aggregate counts including broad source categories, without contacts, a visitor identifier or job addresses. We do not use advertising tracking.'):t('Nezbytné úložiště slouží k bezpečnému fungování formuláře a zapamatování této volby. Nepovinné měření nyní není aktivní.','Essential storage supports secure forms and remembers this setting. Optional measurement is not currently active.');
 }
 function open(){refresh();message.textContent='';if(!dialog.open)dialog.showModal();}
 for(const trigger of document.querySelectorAll('[data-privacy-settings]'))trigger.addEventListener('click',open);
 window.addEventListener('storage',e=>{if(e.key===KEY||e.key===null){refresh();if(loadChoice())prompt?.remove();countPage();}});
 refresh();
 fetch('/api/health',{cache:'no-store',signal:AbortSignal.timeout(6000)}).then(r=>r.ok?r.json():null).then(cfg=>{
  if(cfg?.analytics_enabled!==true||cfg.analytics_policy!==POLICY_VERSION)return;
  active={analytics:true,marketing:false};refresh();
  if(loadChoice()){countPage();return;}
  prompt=document.createElement('aside');prompt.className='privacy-prompt';
  const text=document.createElement('p');text.textContent=t('Povolíte nám nepovinné souhrnné měření návštěvnosti?','Allow optional aggregate visitor measurement?');
  const reject=document.createElement('button');reject.type='button';reject.textContent=t('Pouze nezbytné','Essential only');reject.addEventListener('click',()=>{if(persistChoice(denied()))prompt.remove();else open();});
  const settings=document.createElement('button');settings.type='button';settings.textContent=t('Nastavení','Settings');settings.addEventListener('click',open);
  prompt.append(text,reject,settings);document.body.append(prompt);
 }).catch(()=>{});
}
if(typeof document!=='undefined')init();

