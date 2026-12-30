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
// Share only the decision. GA identifiers remain scoped to each host.
const GA='G-17BKD2PP49', SHARED='__Secure-zv-choice-v2', QA_KEY='zvladnem-choice-qa-v2';
let started=false,expiry;
function customerSite(){
 return location.protocol==='https:'&&['zvladnem.to','stehovani.zvladnem.to','vyklizeni.zvladnem.to'].includes(location.hostname);
}
function publicPage(){
 return customerSite() && /^\/(?:en\/)?(?:(?:index|home|stehovani|vyklizeni|lokality|jak-to-funguje|odvoz)(?:\.html)?\/?|(?:lokalni|sluzby)\/(?:stehovani|vyklizeni)\/[a-z0-9-]+(?:\.html)?\/?)?$/.test(location.pathname);
}
function sharedPage(){
 return publicPage()||(customerSite()&&/^\/(?:en\/)?privacy(?:\.html)?\/?$/.test(location.pathname));
}
function stopGoogle(){
 if(!sharedPage())return;
 window['ga-disable-'+GA]=true;
 clearTimeout(expiry);
 // Expire host-only and Domain cookies (distinct even for the same host).
 const clear=()=>{
  if(!window['ga-disable-'+GA])return;
  try{
   for(const cookie of document.cookie.split(';')){
    const name=cookie.trim().split('=')[0];
    if(!/^_ga(?:_[A-Za-z0-9_-]+)?$/.test(name))continue;
    for(const scope of new Set(['','; Domain='+location.hostname,'; Domain=zvladnem.to'])){
     document.cookie=name+'=; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Secure; SameSite=Lax'+scope;
    }
   }
  }catch{}
 };
 clear();
 if(started){setTimeout(clear,100);setTimeout(clear,600);}
}
function syncGoogle(){
 if(!sharedPage())return;
 const choice=loadChoice();
 if(!choice?.analytics||analyticsDimensions().analytics_mode!=='live'){stopGoogle();return;}
 if(!publicPage())return;
 const remaining=choice.at+MAX_AGE-Date.now();
 clearTimeout(expiry);expiry=setTimeout(syncGoogle,Math.max(1,Math.min(remaining,86400000)));
 window['ga-disable-'+GA]=false;
}
function tag(){window.dataLayer.push(arguments);}
// GA-only categories. Never forward arbitrary UTM, ad IDs or field contents.
const sourceKey='zvladnem-ga-channel';
export function gaChannel(url,base){
 const params=new URL(url).searchParams;
 const origin=(params.get('utm_source')||'').toLowerCase();
 if(['gclid','gbraid','wbraid'].some(k=>params.has(k)))return 'google_ads';
 if(params.has('sznclid')||origin==='sklik')return 'sklik';
 if(base==='paid'&&['google','googleads','google_ads'].includes(origin))return 'google_ads';
 if(base==='paid'&&['seznam','seznam.cz'].includes(origin))return 'sklik';
 return base;
}
function gaSource(){
 const source=gaChannel(location.href,currentSource());
 try{
  const prior=sessionStorage.getItem(sourceKey);
  if(['google_ads','sklik'].includes(prior)&&['paid','direct'].includes(source)&&classifySource(location.href,document.referrer)==='direct')return prior;
  sessionStorage.setItem(sourceKey,source);
 }catch{}
 return source;
}
function campaign(source){
 const name=new URLSearchParams(location.search).get('utm_campaign');
 const allowed=['stehovani_cb_trebon','vyklizeni_cb_trebon','stehovani_praha','vyklizeni_praha'];
 if(source==='direct')return {};
 const paid=['google_ads','sklik','paid'].includes(source);
 return {campaign_source:source==='google_ads'?'google':source,campaign_medium:paid?'cpc':({google:'organic',seznam:'organic',bing:'organic',social:'social'})[source]||'referral',
  ...(paid&&allowed.includes(name)?{campaign_name:name}:{})};
}
function gaContext(){
 const type=pageService();
 const page_kind=location.pathname.includes('/lokalni/')?'local':type==='hub'?'hub':document.querySelector('#moving,#kalkulace')?'calculator':'information';
 const quote_mode=page_kind!=='calculator'?'none':document.querySelector('.call-request[open]')?'callback':document.querySelector('#manual-photo-mode')?.checked?'photo':'standard';
 return {source_group:new URLSearchParams(location.search).get('ga_test')==='1'?'test':gaSource(),page_kind,quote_mode,site_language:document.documentElement.lang.startsWith('en')?'en':'cs'};
}
function observeSteps(){
 const seen=new Set();
 const record=name=>{
  if(!loadChoice()?.analytics||seen.has(name))return;
  seen.add(name);
  measure(name,pageService());
 };
 // A user may leave after choosing a property type or typing an address.
 // Keep the existing per-page milestone, without reading any field value.
 const startEstimate=e=>{
  if(!e.isTrusted||document.querySelector('#manual-photo-mode')?.checked)return;
  emitDetailedEvent('estimate_start',pageService());
 };
 document.addEventListener('click',e=>{
  if(e.target.closest?.('#kalkulace .option[data-type]'))startEstimate(e);
 },true);
 document.addEventListener('input',e=>{
  if(!e.isTrusted)return;
  if(e.target.matches?.('#moving .adr-wrap input[role=combobox],#kalkulace .adr-wrap input[role=combobox]'))startEstimate(e);
  if(e.target.closest?.('#moving-live,#result,.call-request')&&e.target.matches('input,textarea,select'))record('inquiry_edit_start');
  else if(e.target.closest?.('#moving,#kalkulace')&&e.target.matches('input,select,textarea'))record('calculator_edit_start');
 },true);
 document.addEventListener('change',e=>{
  if(e.target.id==='manual-photo-mode')record(e.target.checked?'photo_quote_selected':'standard_quote_restored');
 },true);
 document.addEventListener('invalid',e=>{
  if(e.target.closest?.('#moving-live,#result,.call-request'))record('inquiry_invalid');
  else if(e.target.closest?.('#moving,#kalkulace'))record('calculator_invalid');
 },true);
}
function measure(name,service){
 try{
  if(!publicPage()||!loadChoice()?.analytics||analyticsDimensions().analytics_mode!=='live')return;
  if(!started){
   syncGoogle();
   if(window['ga-disable-'+GA])return;
   window.dataLayer=window.dataLayer||[];
   tag('consent','default',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
   const canonical=document.querySelector('link[rel=canonical]')?.href;
   const test=new URLSearchParams(location.search).get('ga_test')==='1';
   const page=canonical&&new URL(canonical).origin===location.origin?new URL(canonical).pathname:location.pathname;
   const defaults={send_page_view:false,allow_google_signals:false,allow_ad_personalization_signals:false,
    cookie_domain:location.hostname,cookie_expires:MAX_AGE/1000,cookie_update:false,cookie_flags:'SameSite=Lax;Secure',
    page_location:location.origin+page,page_referrer:'',page_title:(test?'TEST | ':'')+'Zvládnem.to | '+pageService(),ignore_referrer:true,
    ...(test?{debug_mode:true,campaign_source:'TEST',campaign_medium:'test'}:campaign(gaSource()))};
   // The connected Google tag can auto-configure at initialization.
   // Apply URL redaction and disable automatic page views before that point.
   tag('set',defaults);
   tag('js',new Date());
   tag('config',GA,defaults);
   const script=document.createElement('script');script.async=true;script.referrerPolicy='no-referrer';
   script.src='https://www.googletagmanager.com/gtag/js?id='+GA;
   document.head.append(script);started=true;
  }
  if(!window['ga-disable-'+GA])tag('event',name,{send_to:GA,service,...gaContext()});
 }catch{/* Measurement must never disrupt the calculator. */}
}
export function confirmedLead(result,payload){
 if(new URLSearchParams(location.search).get('ga_test')==='1'||result?.new_inquiry!==true||result.review_pending!==false)return;
 // Fall back to the conservative label check when a previous Worker responds.
 const marker=/\b(?:retest|test|reg)\d*\b/i;
 if((result.test_inquiry??marker.test([payload.name,payload.note].join(' ')))||marker.test(payload.email||''))return;
 measure('generate_lead',pageService());
}
function qaMode(){
 const qa=new URLSearchParams(location.search).get('qa')==='1';
 try{
  if(qa)sessionStorage.setItem('zvladnem-analytics-qa','1');
  return qa||sessionStorage.getItem('zvladnem-analytics-qa')==='1';
 }catch{return qa;}
}
function rawChoice(){
 // No positive localStorage fallback on production, even for an old grant.
 if(!sharedPage())return customerSite()?null:localStorage.getItem(KEY);
 if(qaMode())return sessionStorage.getItem(QA_KEY);
 const values=document.cookie.split(';').map(c=>c.trim()).filter(c=>c.startsWith(SHARED+'='));
 if(values.length!==1)return null;
 return decodeURIComponent(values[0].slice(SHARED.length+1));
}
function loadChoice(){
 try{
  const raw=rawChoice(),choice=readChoice(raw,active);
  if(choice?.analytics&&sharedPage()&&JSON.parse(raw).scope!=='cost-v1')return null;
  return choice?{...choice,at:JSON.parse(raw).at}:null;
 }catch{return null;}
}
function persistChoice(choice){
 try{
  const raw=JSON.stringify({...JSON.parse(serializeChoice(choice,active)),scope:'cost-v1'});
  if(!sharedPage()){
   if(customerSite())return false;
   localStorage.setItem(KEY,raw);
  }else if(qaMode())sessionStorage.setItem(QA_KEY,raw);
  else{
   document.cookie=SHARED+'='+encodeURIComponent(raw)+'; Domain=zvladnem.to; Path=/; Max-Age='+MAX_AGE/1000+'; Secure; SameSite=Lax';
  }
  return rawChoice()===raw;
 }catch{return false;}
}
function clearSource(){
 try{sessionStorage.removeItem(sourceKey);sessionStorage.removeItem('vyresime-source-v2');}catch{}
}
const south=new Set(['ceske-budejovice','tabor','pisek','strakonice','jindrichuv-hradec','cesky-krumlov','prachatice','trebon','milevsko','tyn-nad-vltavou','kaplice','vodnany','vimperk','sezimovo-usti','dacice','sobeslav','blatna','veseli-nad-luznici','hluboka-nad-vltavou','trhove-sviny']);
export const regionCategory=locality=>locality?(/^praha(?:-|$)/.test(locality)?'prague':south.has(locality)?'south_bohemia':'other'):'unknown';
function analyticsDimensions(){
 const path=location.pathname.replace(/\.html$/,'').split('/'),locality=document.querySelector('select[name=locality],#locality')?.value||(path.includes('lokalni')?path.at(-1):'');
 const qa=qaMode();
 return {analytics_region:regionCategory(locality),analytics_screen:matchMedia('(max-width: 767px)').matches?'narrow':'wide',analytics_mode:qa?'qa':'live'};
}
export function costConsent(){
 try{
  if(!publicPage()||!detailed(active)||!loadChoice()?.analytics||analyticsDimensions().analytics_mode!=='live'||new URLSearchParams(location.search).has('ga_test'))return {};
  const channel=gaSource();
  return {ad_scope:'cost-v1',ad_channel:['google_ads','sklik'].includes(channel)?channel:'other'};
 }catch{return {}}
}
export function analyticsConsent(){
 if(!active.analytics||!loadChoice()?.analytics)return {};
 const dimensions=detailed(active)?analyticsDimensions():{};
 // Debug traffic stays visible to the GA verifier but out of internal live totals.
 if(new URLSearchParams(location.search).get('ga_test')==='1'){
  if(!detailed(active))return {};
  dimensions.analytics_mode='qa';
 }
 return {analytics_consent:true,analytics_policy:policy(active),analytics_source:currentSource(),...dimensions};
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
 measure(name,payload.service);
 fetch('/api/metrics',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,...analyticsConsent()}),keepalive:true}).catch(()=>{});
}
export function emitDetailedEvent(name,service){if(detailed(active))emitEvent(name,service);}
function pageService(){
 if(document.body?.dataset?.layout==='service-hub')return detailed(active)?'hub':null;
 const path=location.pathname.replace(/^\/en(?=\/)/,'').replace(/\.html$/,'');
 if(location.hostname==='stehovani.zvladnem.to'&&(path==='/'||path==='/index'))return 'moving';
 if(path==='/stehovani'||path.startsWith('/lokalni/stehovani/')||path.startsWith('/sluzby/stehovani/'))return 'moving';
 if(path==='/jak-to-funguje')return 'process';
 if(path==='/privacy')return 'privacy';
 if(path==='/odvoz')return 'removal';
 if(path==='/lokality')return 'localities';
 return 'clearance';
}
function observeBehavior(){
 if(publicPage())observeSteps();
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
 const close=document.createElement('button');close.type='button';close.className='privacy-close';close.setAttribute('aria-label',t('Zavřít','Close'));close.textContent='×';close.addEventListener('click',()=>apply(denied()));
 const description=document.createElement('p'),controls=document.createElement('form');controls.method='dialog';
 const essential=document.createElement('p');essential.className='privacy-essential';essential.textContent=t('Nezbytné úložiště – vždy aktivní','Essential storage – always active');
 const option=document.createElement('label');option.className='privacy-option';const box=document.createElement('input');box.type='checkbox';box.name='analytics';
 const caption=document.createElement('span');option.append(box,caption);controls.append(option);
 const marketing=document.createElement('p');marketing.className='small';marketing.textContent=t('Reklamní sledování je vypnuté.','Advertising tracking is off.');
 const message=document.createElement('p');message.className='privacy-choice-message';message.setAttribute('role','status');
 const buttons=document.createElement('div');buttons.className='privacy-actions';
 function button(label,fn,className=''){const b=document.createElement('button');b.type='button';b.textContent=label;if(className)b.className=className;b.addEventListener('click',fn);buttons.append(b);return b;}
 let prompt=null,pageCounted=false;
 function countPage(){if(!pageCounted&&analyticsConsent().analytics_consent){pageCounted=true;emitEvent('page_view',pageService());}}
 function apply(choice){
  if(!choice.analytics){stopGoogle();clearSource();}
  if(!persistChoice(choice)){
   // Fail closed on storage errors. Nothing is transmitted without a currently readable grant.
   active=CONFIG;stopGoogle();if(prompt)prompt.remove();refresh();if(!dialog.open)dialog.showModal();message.textContent=t('Volbu nelze uložit. Měření zůstává vypnuté.','The choice could not be saved. Measurement remains disabled.');return;
  }
  prompt?.remove();dialog.close();syncGoogle();countPage();
 }
 button(t('Přijmout vše','Accept all'),()=>apply({analytics:active.analytics,marketing:false}), 'privacy-accept');
 button(t('Pouze nezbytné','Essential only'),()=>apply(denied()));
 const save=button(t('Uložit výběr','Save choices'),()=>apply({analytics:box.checked,marketing:false}));
 controls.addEventListener('submit',e=>e.preventDefault());
 dialog.append(close,heading,description,essential,controls,marketing,message,buttons);document.body.append(dialog);
 const gaInfo=t('Můžeme měřit návštěvy a kalkulace interně a v Google Analytics 4? Zdroj návštěvy interně propojíme s poptávkou, zakázkou a provizí pro vyhodnocení reklamy. Volba platí pro Zvládnem.to i obě služby až 180 dní.','May we measure visits and calculator use internally and with Google Analytics 4? For ad reporting we link the traffic source to your inquiry, job and commission internally. Your choice covers Zvládnem.to and both services for up to 180 days.');
 function refresh(){
  box.disabled=!active.analytics;box.checked=loadChoice()?.analytics===true;save.hidden=!active.analytics;
  caption.textContent=active.analytics&&detailed(active)?t('Povolit nepovinné souhrnné měření návštěvnosti.','Allow optional aggregate visitor measurement.'):active.analytics?t('Povolit nepovinné souhrnné měření návštěvnosti.','Allow optional aggregate visitor measurement.'):t('Analytika – momentálně vypnutá','Analytics – currently disabled');
  if(active.analytics&&sharedPage())caption.textContent=t('Povolit analytiku včetně Google Analytics 4','Allow analytics including Google Analytics 4');
  description.textContent=active.analytics&&sharedPage()?gaInfo:active.analytics&&detailed(active)?t('Měříme jen souhrnné návštěvy. Reklamní sledování je vypnuté.','We measure aggregate visits only. Advertising tracking is off.'):active.analytics?t('Měříme jen souhrnné návštěvy. Reklamní sledování je vypnuté.','We measure aggregate visits only. Advertising tracking is off.'):t('Nezbytné úložiště slouží k bezpečnému fungování formuláře a zapamatování této volby. Nepovinné měření nyní není aktivní.','Essential storage supports secure forms and remembers this setting. Optional measurement is not currently active.');
 }
 function open(){refresh();message.textContent='';if(!dialog.open)dialog.showModal();}
 for(const trigger of document.querySelectorAll('[data-privacy-settings]'))trigger.addEventListener('click',open);
 let ready=false;
 function reconcile(){
  if(!ready)return;
  if(!loadChoice()?.analytics)clearSource();
  refresh();syncGoogle();
  if(loadChoice())prompt?.remove();
  countPage();
 }
 if(sharedPage()){
  try{localStorage.removeItem(KEY);}catch{}
  // Cookie changes also reach already open sibling hosts. Recheck on resume
  // and poll where Cookie Store change events are unavailable.
  if(window.cookieStore)window.cookieStore.addEventListener('change',e=>{
   if([...e.changed,...e.deleted].some(c=>c.name===SHARED))reconcile();
  });
  else{
   let last=null;
   setInterval(()=>{const choice=loadChoice(),next=choice?choice.at+':'+choice.analytics:null;
    if(next!==last){last=next;reconcile();}
   },1000);
  }
  window.addEventListener('pageshow',reconcile);
  document.addEventListener('visibilitychange',reconcile);
 }else window.addEventListener('storage',e=>{if(e.key===KEY||e.key===null)reconcile();});
 refresh();
 fetch('/api/health',{cache:'no-store',signal:AbortSignal.timeout(6000)}).then(r=>r.ok?r.json():null).then(cfg=>{
  if(cfg?.analytics_enabled===true&&[POLICY_VERSION,DETAILED_POLICY].includes(cfg.analytics_policy)){active={analytics:true,marketing:false,policy:cfg.analytics_policy};if(detailed(active))observeBehavior();refresh();}
  ready=true;syncGoogle();if(loadChoice()){countPage();return;}
  prompt=document.createElement('aside');prompt.className='privacy-prompt';
  const text=document.createElement('p');text.textContent=active.analytics&&sharedPage()?gaInfo:t('Nezbytné úložiště je vždy aktivní. Povolíte nepovinné souhrnné měření návštěvnosti?','Essential storage is always active. Allow optional aggregate visitor measurement?');
  const accept=document.createElement('button');accept.type='button';accept.className='privacy-accept';accept.textContent=t('Přijmout vše','Accept all');accept.addEventListener('click',()=>apply({analytics:active.analytics,marketing:false}));
  const reject=document.createElement('button');reject.type='button';reject.textContent=t('Pouze nezbytné','Essential only');reject.addEventListener('click',()=>{apply(denied());});
  const settings=document.createElement('button');settings.type='button';settings.textContent=t('Nastavení','Settings');settings.addEventListener('click',open);
  const info=document.createElement("a");info.href=en?"/en/privacy.html":"/privacy.html";info.textContent=t("Podrobnosti","Details");text.append(" ",info);
  prompt.append(text,accept,reject,settings);document.body.append(prompt);
 }).catch(()=>{});
}
if(typeof document!=='undefined')init();

