// Privacy choices are scoped to this origin. No vendor may be enabled without
// a verified configuration, a new policy version, and a fresh choice.
export const POLICY_VERSION='2026-12-26-preproduction';
export const KEY='vyresime-privacy-v1';
export const MAX_AGE=180*24*60*60*1000;
export const CONFIG=Object.freeze({analytics:false,marketing:false});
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
 if(!config.analytics||choice?.analytics!==true||!['estimate_completed','inquiry_start','generate_lead'].includes(name)||!['moving','item','flat','house','cellar'].includes(service))return null;
 if(name==='generate_lead'&&!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id||''))return null;
 return {event:name,service,environment:'preproduction',...(name==='generate_lead'?{event_id:id}:{})};
}
let preferred=denied();
const consentSignals=choice=>({analytics_storage:choice.analytics?'granted':'denied',ad_storage:choice.marketing?'granted':'denied',ad_user_data:choice.marketing?'granted':'denied',ad_personalization:choice.marketing?'granted':'denied'});
function signal(choice,kind){window.dataLayer=window.dataLayer||[];window.dataLayer.push(['consent',kind,consentSignals(choice)]);}
export function emitEvent(name,service,id){
 if(typeof window==='undefined')return;
 // Read current persisted preference each time, so removal, expiry or revocation is respected.
 const saved=loadChoice();
 const payload=eventPayload(name,service,id,saved||denied());
 if(payload){window.dataLayer=window.dataLayer||[];window.dataLayer.push(payload);}
}
function loadChoice(){try{return readChoice(localStorage.getItem(KEY));}catch{return null;}}
function persistChoice(choice){try{localStorage.setItem(KEY,serializeChoice(choice));return true;}catch{return false;}}
function init(){
 signal(denied(),'default');
 preferred=loadChoice()||denied();
 signal(preferred,'update');
 let en=document.documentElement.lang==='en';
 const t=(cs,english)=>en?english:cs;
 const dialog=document.createElement('dialog');dialog.className='privacy-dialog';dialog.id='privacy-preferences';dialog.setAttribute('aria-labelledby','privacy-choice-title');
 const heading=document.createElement('h2');heading.id='privacy-choice-title';heading.textContent=t('Nastavení soukromí','Privacy settings');
 const description=document.createElement('p');description.textContent=t('Nezbytné úložiště slouží k bezpečnému fungování formuláře a zapamatování této volby. Na předprodukci nejsou analytické ani reklamní nástroje aktivní.','Essential storage supports secure forms and remembers this setting. Analytics and advertising tools are not active in preproduction.');
 const controls=document.createElement('form');controls.method='dialog';
 const essential=document.createElement('p');essential.className='privacy-essential';essential.textContent=t('Nezbytné úložiště – vždy aktivní','Essential storage – always active');
 const options={};
 for(const [key,caption,note] of [['analytics',t('Analytika','Analytics'),t('Momentálně vypnutá','Currently disabled')],['marketing',t('Marketing','Marketing'),t('Momentálně vypnutý','Currently disabled')]]){
  const label=document.createElement('label');label.className='privacy-option';const box=document.createElement('input');box.type='checkbox';box.disabled=!CONFIG[key];box.name=key;options[key]=box;
  const span=document.createElement('span');span.textContent=caption+(CONFIG[key]?'':' · '+note);label.append(box,span);controls.append(label);
 }
 const message=document.createElement('p');message.className='privacy-choice-message';message.setAttribute('role','status');
 const buttons=document.createElement('div');buttons.className='privacy-actions';
 function button(label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.addEventListener('click',fn);buttons.append(b);return b;}
 function apply(choice){const saved=persistChoice(choice);preferred=saved?loadChoice()||denied():denied();signal(preferred,'update');if(!saved){message.textContent=t('Volbu nelze uložit. Nepovinné měření zůstává vypnuté.','The choice could not be saved. Optional tracking remains disabled.');return;}dialog.close();}
 button(t('Pouze nezbytné','Essential only'),()=>apply(denied()));
 if(CONFIG.analytics||CONFIG.marketing)button(t('Uložit výběr','Save choices'),()=>apply({analytics:options.analytics.checked,marketing:options.marketing.checked}));
 button(t('Zavřít','Close'),()=>dialog.close());
 controls.addEventListener('submit',e=>e.preventDefault());
 dialog.append(heading,description,essential,controls,message,buttons);document.body.append(dialog);
 function open(){
  preferred=loadChoice()||denied();for(const key of Object.keys(options))options[key].checked=preferred[key];message.textContent='';
  if(!dialog.open)dialog.showModal();
 }
 for(const trigger of document.querySelectorAll('[data-privacy-settings]'))trigger.addEventListener('click',open);
 window.addEventListener('storage',e=>{if(e.key===KEY||e.key===null){preferred=loadChoice()||denied();signal(preferred,'update');}});
 // Do not display a consent banner for inactive vendors. If a reviewed future
 // release enables them, invite a new choice without blocking the calculator.
 if((CONFIG.analytics||CONFIG.marketing)&&!loadChoice()){
  const prompt=document.createElement('aside');prompt.className='privacy-prompt';const text=document.createElement('p');text.textContent=t('Nepovinné měření vyžaduje vaši volbu.','Optional tracking requires your choice.');
  const reject=document.createElement('button');reject.type='button';reject.textContent=t('Pouze nezbytné','Essential only');reject.addEventListener('click',()=>{if(persistChoice(denied()))prompt.remove();});
  const settings=document.createElement('button');settings.type='button';settings.textContent=t('Nastavení','Settings');settings.addEventListener('click',open);
  dialog.addEventListener('close',()=>{if(loadChoice())prompt.remove();});prompt.append(text,reject,settings);document.body.append(prompt);
 }
}
if(typeof document!=='undefined')init();
