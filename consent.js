// The only optional integration is first-party aggregated measurement. Ads remain disabled.
// Changes in scope/provider require a new policy version and a new choice.
export const POLICY_VERSION='2026-12-26-first-party-v2';
export const DETAILED_POLICY='2026-12-29-first-party-v3';
const policy=config=>config.policy===DETAILED_POLICY?DETAILED_POLICY:POLICY_VERSION;
const detailed=config=>policy(config)===DETAILED_POLICY;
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
  if(!x||x.version!==policy(config)||!Number.isFinite(x.at)||x.at>now||now-x.at>=MAX_AGE||typeof x.analytics!=='boolean'||typeof x.marketing!=='boolean')return null;
  return {analytics:!!config.analytics&&x.analytics,marketing:!!config.marketing&&x.marketing};
 }catch{return null;}
}
export function serializeChoice(choice,config=CONFIG,now=Date.now()){
 return JSON.stringify({version:policy(config),at:now,analytics:!!config.analytics&&choice.analytics===true,marketing:!!config.marketing&&choice.marketing===true});
}
export function eventPayload(name,service,id,choice,config=CONFIG){
 if(!config.analytics||choice?.analytics!==true)return null;
 const oldServices=['moving','item','flat','house','cellar','clearance','process','privacy','removal','localities'];
 const oldEvents=['page_view','estimate_completed','inquiry_start'];
 if(detailed(config)){
  service=['item','flat','house','cellar','removal'].includes(service)?'clearance':service;
  if(!['hub','moving','clearance','process','privacy','localities'].includes(service)||![...oldEvents,'service_click','estimate_start','submit_attempt','validation_error','submit_error','scroll_50','scroll_90','engaged_30'].includes(name))return null;
 }else if(!oldEvents.includes(name)||!oldServices.includes(service))return null;
 // No URLs, contact details, note, session, event or customer identifiers are transmitted.
 return {event:name,service,analytics_consent:true,analytics_policy:policy(config)};
}
function loadChoice(){try{return readChoice(localStorage.getItem(KEY),active);}catch{return null;}}
function persistChoice(choice){try{localStorage.setItem(KEY,serializeChoice(choice,active));return true;}catch{return false;}}
const south=new Set(['ceske-budejovice','tabor','pisek','strakonice','jindrichuv-hradec','cesky-krumlov','prachatice','trebon','milevsko','tyn-nad-vltavou','kaplice','vodnany','vimperk','sezimovo-usti','dacice','sobeslav','blatna','veseli-nad-luznici','hluboka-nad-vltavou','trhove-sviny']);
export const regionCategory=locality=>locality?(/^praha(?:-|$)/.test(locality)?'prague':south.has(locality)?'south_bohemia':'other'):'unknown';
function analyticsDimensions(){
 const path=location.pathname.replace(/\.html$/,'').split('/'),locality=document.querySelector('select[name=locality],#locality')?.value||(path.includes('lokalni')?path.at(-1):'');
 let qa=new URLSearchParams(location.search).get('qa')==='1';
 try{if(qa)sessionStorage.setItem('zvladnem-analytics-qa','1');qa=qa||sessionStorage.getItem('zvladnem-analytics-qa')==='1';}catch{}
 return {analytics_region:regionCategory(locality),analytics_screen:matchMedia('(max-width: 767px)').matches?'narrow':'wide',analytics_mode:qa?'qa':'live'};
}
export function analyticsConsent(){
 return active.analytics&&loadChoice()?.analytics===true?{analytics_consent:true,analytics_policy:policy(active),analytics_source:currentSource(),...(detailed(active)?analyticsDimensions():{})}:{};
}
const emitted=new Set();
export function emitEvent(name,service,id){
 if(typeof window==='undefined')return;
 const payload=eventPayload(name,service,id,loadChoice(),active);
 if(!payload)return;
 // One milestone per page; explicit attempts/errors remain event counts, not users.
 const key=name+':'+payload.service;
 if(detailed(active)&&!['submit_attempt','validation_error','submit_error'].includes(name)){
  if(emitted.has(key))return;emitted.add(key);
 }
 fetch('/api/metrics',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,...analyticsConsent()}),keepalive:true}).catch(()=>{});
}
export function emitDetailedEvent(name,service){if(detailed(active))emitEvent(name,service);}
function pageService(){
 if(document.body?.dataset?.layout==='service-hub')return detailed(active)?'hub':null;
 const path=location.pathname.replace(/^\/en(?=\/)/,'').replace(/\.html$/,'');
 if(location.hostname==='stehovani.zvladnem.to'&&(path==='/'||path==='/index'))return 'moving';
 if(path==='/stehovani'||path.startsWith('/lokalni/stehovani/'))return 'moving';
 if(path==='/jak-to-funguje')return 'process';
 if(path==='/privacy')return 'privacy';
 if(path==='/odvoz')return 'removal';
 if(path==='/lokality')return 'localities';
 return 'clearance';
}
function observeBehavior(){
 // Static semantic targets only. Never record text, coordinates, form values or raw URLs.
 document.addEventListener('click',e=>{
  if(!detailed(active)||!loadChoice()?.analytics)return;
  const link=e.target.closest?.('[data-service-link]');
  if(link&&['moving','clearance'].includes(link.dataset.serviceLink)){
   if(analyticsDimensions().analytics_mode==='qa'){const to=new URL(link.href,location.href);to.searchParams.set('qa','1');link.href=to.href;}
   emitEvent('service_click',link.dataset.serviceLink);
  }
 });
 let reached=0,elapsed=0,last=performance.now();
 window.addEventListener('scroll',()=>{
  if(!detailed(active)||!loadChoice()?.analytics)return;
  const height=document.documentElement.scrollHeight-window.innerHeight;
  if(height<=0)return;const ratio=window.scrollY/height;
  if(ratio>=0.5&&reached<50){reached=50;emitEvent('scroll_50',pageService());}
  if(ratio>=0.9&&reached<90){reached=90;emitEvent('scroll_90',pageService());}
 },{passive:true});
 setInterval(()=>{const now=performance.now();
  if(detailed(active)&&loadChoice()?.analytics&&document.visibilityState==='visible'){
   elapsed+=Math.min(now-last,1000);if(elapsed>=30000)emitEvent('engaged_30',pageService());
  }else if(!loadChoice()?.analytics){elapsed=0;reached=0;}
  last=now;
 },1000);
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
  if(!choice.analytics)try{sessionStorage.removeItem('vyresime-source-v2');sessionStorage.removeItem('zvladnem-analytics-qa')}catch{}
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
  caption.textContent=active.analytics&&detailed(active)?t('Souhlasím se souhrnným měřením návštěv, kroků kalkulačky, vybraných kliknutí, posunu, chyb a obecných kategorií zdroje, regionu služby a šířky obrazovky.','I agree to aggregate measurement of views, calculator steps, selected clicks, scrolling, errors and broad categories of source, service region and screen width.'):active.analytics?t('Souhlasím s anonymními souhrnnými počty návštěv, kroků poptávky a obecných zdrojů návštěv.','I agree to anonymous aggregated counts of page views, enquiry steps and broad traffic sources.'):t('Analytika – momentálně vypnutá','Analytics – currently disabled');
  description.textContent=active.analytics&&detailed(active)?t('Měření ukládá jen denní souhrnné počty. Bez záznamu obrazovky, přesných adres, kontaktů, obsahu formuláře či identifikátoru návštěvníka. Reklamní sledování je vypnuté.','Measurement stores daily aggregates only. No screen recordings, precise addresses, contacts, form contents or visitor IDs. Advertising tracking is disabled.'):active.analytics?t('Nepovinné měření ukládá pouze denní souhrnné počty včetně obecných kategorií zdroje bez kontaktů, identifikátoru návštěvníka nebo adresy zakázky. Nepoužíváme reklamní sledování.','Optional measurement stores daily aggregate counts including broad source categories, without contacts, a visitor identifier or job addresses. We do not use advertising tracking.'):t('Nezbytné úložiště slouží k bezpečnému fungování formuláře a zapamatování této volby. Nepovinné měření nyní není aktivní.','Essential storage supports secure forms and remembers this setting. Optional measurement is not currently active.');
 }
 function open(){refresh();message.textContent='';if(!dialog.open)dialog.showModal();}
 for(const trigger of document.querySelectorAll('[data-privacy-settings]'))trigger.addEventListener('click',open);
 window.addEventListener('storage',e=>{if(e.key===KEY||e.key===null){refresh();if(loadChoice())prompt?.remove();countPage();}});
 refresh();
 fetch('/api/health',{cache:'no-store',signal:AbortSignal.timeout(6000)}).then(r=>r.ok?r.json():null).then(cfg=>{
  if(cfg?.analytics_enabled!==true||![POLICY_VERSION,DETAILED_POLICY].includes(cfg.analytics_policy))return;
  active={analytics:true,marketing:false,policy:cfg.analytics_policy};if(detailed(active))observeBehavior();refresh();
  if(loadChoice()){countPage();return;}
  prompt=document.createElement('aside');prompt.className='privacy-prompt';
  const text=document.createElement('p');text.textContent=t('Povolíte nám nepovinné souhrnné měření návštěvnosti?','Allow optional aggregate visitor measurement?');
  const reject=document.createElement('button');reject.type='button';reject.textContent=t('Pouze nezbytné','Essential only');reject.addEventListener('click',()=>{if(persistChoice(denied()))prompt.remove();else open();});
  const settings=document.createElement('button');settings.type='button';settings.textContent=t('Nastavení','Settings');settings.addEventListener('click',open);
  prompt.append(text,reject,settings);document.body.append(prompt);
 }).catch(()=>{});
}
if(typeof document!=='undefined')init();

