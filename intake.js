import {offerCallback} from './callback.js';
import {addresses,stopNote} from "./address-book.js";
import {initDiscount} from './lead-discount.js';
import {translate as t,language,numberLocale} from './i18n.js';
import {voucherPrice,driveMinutes,vehiclePlan,estimate,getPriceList,watchPricing,refreshPricing} from './pricing.js';
import {costConsent,confirmedLead,emitEvent as event,emitDetailedEvent,analyticsConsent} from './consent.js';
import {photoPicker,photoEstimateTools,routeTools} from './intake-extras.js';
import {verificationFailure,verificationOptions} from './turnstile-ui.js';
import {PHONE_PATTERN,normalizePhone,postcodeError} from './validation.js';

const completed=document.getElementById('completed-count');
if(completed&&location.protocol==='https:'&&['vyklizeni.zvladnem.to','stehovani.zvladnem.to'].includes(location.hostname)){
 fetch('/api/completed-counts',{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(6000)})
 .then(r=>r.ok?r.json():null).then(stats=>{
  if(!Number.isSafeInteger(stats?.completed)||stats.completed<=0)return;
  completed.textContent=(language==='en'?'Jobs completed via Zvládnem.to · ':'Dokončeno přes Zvládnem.to · ')+stats.completed;
  completed.hidden=false;
 }).catch(()=>{});
}
const moving=!!document.getElementById('moving');
const form=document.getElementById(moving?'moving':'result');
addresses(form,moving);
for(const input of moving?[form.elements.from,form.elements.to]:[document.getElementById('address')]){
 input.addEventListener('invalid',()=>{if(input.validity.valueMissing)input.setCustomValidity(language==='en'?'Enter the full address.':'Doplňte prosím ulici, číslo domu a obec.');});
 input.addEventListener('input',()=>input.setCustomValidity(''));
 input.addEventListener('change',()=>input.setCustomValidity(''));
}
const company=document.getElementById('company-job');
const companyPrefix=()=>company.checked?(language==='en'?'Business enquiry – ':'Firemní zakázka – '):'';
const englishPage=language==='en';
function callForEstimate(){
 const a=document.createElement('a');
 a.href='tel:+420607952811';a.className='estimate-call';
 a.textContent=(englishPage?'Call ':'Zavolat ')+'+420 607 952 811';
 return a;
}
document.querySelector('.estimate .quote-actions')?.append(callForEstimate());
const noteLabel=document.querySelector('textarea[name="note"],textarea#note').closest('label');
function question(anchor,id,cs,en,kind='text'){
 const label=document.createElement('label'),input=document.createElement('input');
 input.type=kind;input.id=input.name=id;
 if(kind==='checkbox')label.append(input,' '+(englishPage?en:cs));
 else{input.maxLength=90;label.append(englishPage?en:cs,input);}
 anchor.before(label);return input;
}
const businessInfo=document.getElementById('business-info');
const firmName=question(businessInfo,'firm-name','Název firmy (nepovinné)','Company name (optional)');
const preferred=question(noteLabel,'time-window','Preferovaný čas (např. dopoledne)','Preferred time (e.g. morning)');
const cleaning=!moving&&question(noteLabel,'clean-up','Následný úklid – cenu potvrdíme zvlášť','Cleaning afterwards – quoted separately','checkbox');
const beforeEstimate=moving&&form.querySelector('.terms');
const heavy=moving&&question(beforeEstimate,'heavy','Těžké břemeno (pianino, trezor) – cenu potvrdíme zvlášť','Heavy item (piano, safe) – quoted separately','checkbox');
const weight=moving&&question(beforeEstimate,'heavy-details','Předmět, hmotnost a rozměry','Item, weight and dimensions');
if(moving){
 weight.parentElement.hidden=true;
 heavy.addEventListener('change',()=>{weight.parentElement.hidden=!heavy.checked;});
}
const comment=noteLabel.querySelector('textarea');
comment.required=false;
comment.rows=2;
comment.placeholder=englishPage?'E.g. narrow stairs, restricted parking or a fragile item':'Např. úzké schody, obtížné parkování nebo křehký nábytek';
noteLabel.replaceChildren(englishPage?'Notes or possible complications (optional)':'Poznámka nebo možné komplikace (nepovinné)',comment);
if(!moving)comment.setAttribute('form',form.id);
(moving?beforeEstimate:document.getElementById('next').closest('.estimate')).before(noteLabel);
function preferences(){
 return [company.checked&&firmName.value.trim(),preferred.value.trim()&&(englishPage?'Preferred time: ':'Preferovaný čas: ')+preferred.value.trim(),cleaning.checked&&(englishPage?'Cleaning requested':'Prosím o následný úklid'),heavy.checked&&(englishPage?'Heavy item: ':'Těžké břemeno: ')+weight.value.trim()].filter(Boolean).map(x=>x+'\n').join('');
}
const originalTitle=document.title;
const examples=[...document.querySelectorAll('.price-example h3')];
const originalExamples=examples.map(x=>x.textContent);
const office=document.querySelector('[data-type="house"]')?.lastChild;
const originalOffice=office?.textContent;
const officeTexts=[];
if(moving){
 const remember=(node,cs,en)=>{if(node?.nodeType===3)officeTexts.push([node,node.textContent,englishPage?en:cs]);};
 remember(document.getElementById('room-time')?.previousSibling,'Každou kancelář počítejte jako jednu místnost. ','Count each office as one room. ');
 remember(document.querySelector('.info-panel ol li')?.firstChild,'Zadejte počet kanceláří, přístup do budovy a trasu. Kontakt zatím nepotřebujete.','Enter the office count, building access and route. No contact details are needed yet.');
 examples.forEach((h,i)=>{
  const desc=h.nextElementSibling;
  if(desc?.matches('p:not(.price-range)')&&i<3)remember(desc.firstChild,['Stůl, židle a krabice s dokumenty.','Pracovní stoly, židle a dvě skříně.','Vybavení tří kanceláří bez balení a montáže.'][i],['Desk, chair and document boxes.','Desks, chairs and two cabinets.','Three offices excluding packing and assembly.'][i]);
 });
}
const syncBusiness=()=>{
 for(const [node,original,officeText] of officeTexts)node.textContent=company.checked?officeText:original;
 firmName.parentElement.hidden=!company.checked;
 document.title=company.checked?(moving?(englishPage?'Office moving':'Stěhování firem'):(englishPage?'Office clearance':'Vyklízení kanceláří'))+' | Zvládnem.to':originalTitle;
 if(office){
  office.textContent=company.checked?(englishPage?'Offices':'Kanceláře'):originalOffice;
  businessInfo.textContent=englishPage?'Select Offices and enter the number of rooms, or choose individual items.':'Vyberte Kanceláře a počet místností, případně jednotlivé kusy nábytku.';
 }
 if(moving)examples.forEach((h,i)=>h.textContent=company.checked?(englishPage?['One office','Two offices','Three offices']:['Jedna kancelář','Dvě kanceláře','Tři kanceláře'])[i]||originalExamples[i]:originalExamples[i]);

 document.getElementById('business-info').hidden=!company.checked;
 const note=document.querySelector('textarea[name="note"],textarea#note');
 note.maxLength=1000-companyPrefix().length;
};
company.checked=new URLSearchParams(location.search).get('firma')==='1';
company.addEventListener('change',syncBusiness);syncBusiness();
const currentService=()=>moving?'moving':document.querySelector('.option.active')?.dataset.type||'clearance';
const send=moving?document.getElementById('moving-send'):form.querySelector('button[type=submit]');
const receipt=document.getElementById(moving?'moving-receipt':'receipt');
if(moving)form.querySelector('button[type=submit]').after(receipt);
const live=document.getElementById(moving?'moving-live':'live-inquiry');
const widgetElement=document.getElementById(moving?'moving-turnstile':'turnstile');
let config=null,widget=null,busy=false,complete=false,proofReady=false,quoteValid=!moving,photoControl=null,photoAnalysis=null,routeControl=false,initializing=false,scriptPromise=null,guardToken=null,guardExpires=0,guardPromise=null,onConfigReady=()=>{},onManualPhotoMode=()=>{},manualPhotoCheck=null,onPricingReady=()=>{};
send.disabled=true;send.classList.add('intake-send');
receipt.classList.add('intake-status');
const status=(message,state='info')=>{receipt.textContent=t(message);receipt.dataset.state=state;};
const recovery=document.createElement('div');recovery.className='intake-recovery';recovery.hidden=true;
const retryVerification=document.createElement('button');retryVerification.type='button';retryVerification.className='extras-button';retryVerification.textContent=t('Znovu ověřit připojení');
const alternative=document.createElement('p');
const contact=document.createElement('a');contact.href='mailto:poptavky.nakup@gmail.com';contact.textContent=t('Napsat na kontaktní e-mail');
alternative.append(contact,document.createTextNode(' – '+t('samostatná zpráva, nikoli odeslaná webová poptávka. Údaje se automaticky nepřenesou.')));
recovery.append(retryVerification,alternative);receipt.after(recovery);
function verificationError(raw){
 const detail=verificationFailure(raw);proofReady=false;updateSend();
 if(!complete&&!busy){status(t(detail.message)+(detail.code?' ('+detail.code+')':''),'error');retryVerification.hidden=!detail.retryable;retryVerification.textContent=t('Zopakovat ověření proti spamu');recovery.hidden=false;}
}
retryVerification.addEventListener('click',()=>{
 if(busy||complete||initializing)return;
 recovery.hidden=true;proofReady=false;updateSend();
 if(!config){initialize();return;}
 if(config.intake_protection==='guard'){ensureGuard();return;}
 status(t('Probíhá automatické ověření proti spamu. Tlačítko odeslání se poté zpřístupní.'));
 if(widget===null){ensureWidget();return;}
 try{window.turnstile.reset(widget);}catch{verificationError('');}
});
const field=(name)=>moving?form.elements[name]:document.getElementById(name);
const value=name=>field(name).value.trim();
const pick=name=>field(name).selectedIndex;

const consent=document.querySelector(moving?'input[name=privacy]':'#privacy-ack');
const privacyLink=document.getElementById(moving?'moving-privacy':'privacy-link');
let reviewEmail='';
function offerReview(){
 const email=field('email');
 if(document.getElementById('review-request'))return;
 const label=document.createElement('label'),check=document.createElement('input');
 label.className='review-choice';check.type='checkbox';check.id='review-request';
 label.append(check,englishPage?'After the job, email me a link to review the operator on Firmy.cz (optional).':'Po dokončení chci e-mailem odkaz na hodnocení provozovatele na Firmy.cz (nepovinné).');
 consent.closest('label').after(label);
 const sync=()=>{
  const ready=email.value.trim()!==''&&email.validity.valid;
  label.hidden=!ready;
  if(!ready||reviewEmail!==email.value.trim())check.checked=false;
  reviewEmail=email.value.trim();
 };
 email.addEventListener('input',sync);email.addEventListener('change',sync);sync();
}
const honeypot=document.createElement('label');honeypot.className='intake-honeypot';honeypot.setAttribute('aria-hidden','true');
honeypot.innerHTML=t('Toto pole nevyplňujte')+'<input name="website" tabindex="-1" autocomplete="off">';
form.append(honeypot);
const date=field('date');date.min=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Prague'});
const phone=field('phone'),postcode=field('postcode');
phone.pattern=PHONE_PATTERN;phone.maxLength=24;
postcode.pattern='[0-9]{3} ?[0-9]{2}';postcode.required=true;postcode.autocomplete='postal-code';
function validationHint(input,id){
 const hint=document.createElement('span');hint.id=id;hint.className='field-error';hint.setAttribute('aria-live','polite');
 const label=input.closest('label');if(label&&!input.hasAttribute('aria-label'))input.setAttribute('aria-label',label.firstChild?.textContent?.trim()||id);
 input.after(hint);input.setAttribute('aria-describedby',id);return hint;
}
const phoneHint=validationHint(phone,'phone-error'),postcodeHint=validationHint(postcode,'postcode-error');
function validatePhone(){
 let message='';if(phone.value.trim())try{normalizePhone(phone.value.trim());}catch(error){message=t(error.message);}
 phone.setCustomValidity(message);phoneHint.textContent=message;phone.setAttribute('aria-invalid',String(!!message));return !message;
}
function validatePostcode(){
 const message=postcode.value.trim()?t(postcodeError(moving?'':value('locality'),postcode.value)):'';
 postcode.setCustomValidity(message);postcodeHint.textContent=message;postcode.setAttribute('aria-invalid',String(!!message));return !message;
}
phone.addEventListener('input',validatePhone);phone.addEventListener('blur',validatePhone);
postcode.addEventListener('input',validatePostcode);if(!moving)field('locality').addEventListener('change',validatePostcode);
validatePhone();validatePostcode();
// Native validation follows the browser's UI language, which may be Czech on an English page.
if(language==='en'){
 form.addEventListener('invalid',e=>{
  const input=e.target;if(input.validity.customError)return;
  input.dataset.languageValidity='true';
  input.setCustomValidity(input.validity.valueMissing?(input.type==='checkbox'?'Please tick this box to continue.':'Please complete this field.'):input.validity.typeMismatch&&input.type==='email'?'Enter a valid email address.':input.type==='date'?'Select a valid date that is not in the past.':'Please check the value in this field.');
 },true);
 const clear=e=>{if(e.target.dataset.languageValidity){e.target.setCustomValidity('');delete e.target.dataset.languageValidity;}};
 form.addEventListener('input',clear);form.addEventListener('change',clear);
}

// Optional measurement is gated by consent.js; no vendor is active in preproduction.

function duration(){return field('km').dataset.minutes?Number(field('km').dataset.minutes):undefined}
function selectedPlan(list){
 return vehiclePlan(Number(value('rooms')),value('km')===''?null:Number(value('km')),list,value('vehicle'),duration());
}
function scope(){
 if(moving){const access=i=>({floor:Number(value('floor'+i)),lift:pick('lift'+i)});return {service:'moving',rooms:Number(value('rooms')),vehicle:selectedPlan(getPriceList()).vehicle,minutes:duration(),km:value('km')===''?null:Number(value('km')),from:access(0),to:access(1),from_address:value('from'),to_address:value('to'),locality:'',extras:[...form.querySelectorAll('input[name=extras]:checked')].map(e=>e.value)};}
 const service=document.querySelector('.option.active').dataset.type;
 return {service,size:Number(value('volume')),fill:['flat','house','cellar'].includes(service)?Number(value('fill')):1,floor:Number(value('floor')),elevator:value('access'),carry:Number(value('carry')),combined:cleaning.checked,locality:value('locality'),address:value('address')};
}
function allowedService(){const id=moving?'moving':document.querySelector('.option.active').dataset.type;return config?.services.includes(id);}
const manualPhotoActive=()=>manualPhotoCheck?.checked===true;
function updateSend(){send.disabled=form.dataset.routing==='pending'||manualPhotoActive()&&!photoControl?.photos.length||busy||photoControl?.busy||photoAnalysis?.busy||complete||!config||!allowedService()||!proofReady||!quoteValid||!getPriceList();if(config&&!allowedService())status(t('Tuto službu zatím připravujeme. Nyní přijímáme stěhování a vyklízení.'),'info');}

if(moving){
 const vehicle=field('vehicle'),vanOption=vehicle.options[0],largeOption=vehicle.options[1];
 vehicle.prepend(new Option(language==='en'?'Automatic · lowest cost':'Automaticky · levnější varianta','auto',true,true));
 vehicle.value='auto';
 const summary=document.createElement('p');summary.className='small vehicle-plan';summary.setAttribute('role','status');
 vehicle.closest('label').parentElement.after(summary);
 function showPlan(){
  const list=getPriceList();
  summary.hidden=manualPhotoActive()||!list;
  if(summary.hidden)return;
  const {vehicle:chosen,trips,volume}=selectedPlan(list);
  const en=language==='en',name=chosen==='large'?(en?'Large truck':'Velké auto'):(en?'Van':'Dodávka');
  const unit=en?(trips===1?'trip':'trips'):(trips===1?'jízda':trips<5?'jízdy':'jízd');
  summary.dataset.vehicle=chosen;summary.dataset.trips=String(trips);
  summary.textContent=name+' · '+volume.toLocaleString(numberLocale)+' m³ · '+trips+' '+unit;
  const km=Number(value('km')),m=list.config.moving;
  if(km>0&&km<=1500){
   const mins=driveMinutes(km,duration())*m.roundTrip*trips;
   const rate=chosen==='large'?m.largeKm:m.smallKm;
   summary.textContent+=(en?' · Vehicle with driver ':' · Auto s řidičem ')+rate+' Kč/km'+(en?' · Second worker on the road ':' · Druhý pracovník na cestě ')+Math.floor(mins/60)+' h '+Math.round(mins%60)+' min ('+m.helperHourly+' Kč/h) · '+Math.round(mins*m.helperHourly/60).toLocaleString(numberLocale)+' Kč'+(en?' (all journeys including return)':' (všechny jízdy včetně návratu)');
   if(duration()==null)summary.textContent+=en?' · estimate at 50 km/h':' · odhad při 50 km/h';
  }
 }
 const movingShareFields=['rooms','vehicle','km','floor0','lift0','floor1','lift1'];
 const movingShareParams={rooms:'rooms',vehicle:'vehicle',km:'km',floor0:'f0',lift0:'l0',floor1:'f1',lift1:'l1'};
 function applyMovingShare(){
  const params=new URLSearchParams(location.search),legacy=!params.has('rooms')&&params.has('size');
  if(legacy){
   // Older shared links used ambiguous dwelling categories; restore access/route,
   // but require the visitor to review the newly suggested room count and vehicle.
   const oldSize=params.get('size'),oldRooms=[1,1,2,3,4,5,3];
   if(!/^[0-6]$/.test(oldSize))return false;
   params.set('rooms',String(oldRooms[Number(oldSize)]));
   params.set('vehicle',Number(oldSize)>=4?'large':'van');
  }
  if(!params.has('rooms'))return false;
  const pending=[];
  for(const name of movingShareFields){
   const input=field(name),candidate=params.get(movingShareParams[name]);
   if(name==='km'&&candidate===null)continue;
   if(candidate===null)return false;
   if(name==='rooms'||name==='vehicle'){if(![...input.options].some(o=>o.value===candidate))return false;pending.push([input,candidate]);}
   else if(input.tagName==='SELECT'){
    const optionIndex=Number(candidate);if(!Number.isInteger(optionIndex)||optionIndex<0||optionIndex>=input.options.length)return false;
    pending.push([input,optionIndex]);
   }else{const validation=document.createElement('input');validation.type='number';validation.min=input.min;validation.max=input.max;validation.step=input.step;validation.value=candidate;if(!validation.validity.valid)return false;pending.push([input,candidate]);}
  }
  if(params.get('km'))field('km').closest('details').open=true;
  if(params.has('minutes')&&Number(params.get('km'))>0){
   try{field('km').dataset.minutes=String(driveMinutes(Number(params.get('km')),Number(params.get('minutes'))))}catch{return false}
  }
  for(const [input,candidate] of pending){if(input.tagName==='SELECT'&&typeof candidate==='number')input.selectedIndex=candidate;else input.value=candidate;}
  const allowedExtras=new Set([...form.querySelectorAll('input[name="extras"]')].map(input=>input.value));
  const extras=new Set((params.get('extras')||'').split(',').filter(extra=>allowedExtras.has(extra)));
  form.querySelectorAll('input[name="extras"]').forEach(input=>{input.checked=extras.has(input.value);});

  if(legacy){
   const note=document.createElement('p');note.className='small';note.setAttribute('role','status');
   note.textContent=t('Starší odkaz: zkontrolujte počet místností a vozidlo a spočítejte cenu znovu.');
   field('rooms').closest('label').parentElement.after(note);
  }
  return !legacy;
 }
 function movingShareUrl(){
  const url=new URL(location.href);url.search='';url.hash='rozsah';
  for(const name of movingShareFields){const input=field(name),current=input.tagName==='SELECT'&&!['rooms','vehicle'].includes(name)?String(input.selectedIndex):value(name),param=movingShareParams[name];if(current!=='')url.searchParams.set(param,current);}
  const extras=[...form.querySelectorAll('input[name="extras"]:checked')].map(input=>input.value);
  if(duration()!=null)url.searchParams.set('minutes',String(duration()));
  if(company.checked)url.searchParams.set('firma','1');
  if(extras.length)url.searchParams.set('extras',extras.join(','));

  return url.href;
 }
 const sharedMovingUrl=applyMovingShare();
 const calculateButton=form.querySelector('button[type=submit]');
 calculateButton.type='button';
 const timing=field('timing');
 timing.onchange=()=>{const specific=pick('timing')===2;date.disabled=!specific;date.required=specific;document.getElementById('date-label').hidden=!specific;if(!specific)date.value='';};
 const contactNames=['customer','phone','email','postcode','privacy'];
 contactNames.forEach(name=>field(name).disabled=true);
 const result=document.getElementById('result');
 const renderQuote=()=>{
  result.replaceChildren();
  if(manualPhotoActive()){quoteValid=field('km').validity.valid;result.textContent=language==='en'?'We will review your photos and send an individual quote by email.':'Fotografie projdeme a individuální nabídku pošleme e-mailem.';updateSend();return quoteValid;}
  const list=getPriceList();if(!list){quoteValid=false;result.textContent=t('Ceník se načítá nebo není dostupný.');updateSend();return false;}
  let quote;try{if(!field('km').validity.valid)throw Error();quote=estimate(scope(),list);}catch{
   quoteValid=false;result.textContent=t('Zkontrolujte rozsah a přístup do obou míst. Odhad nyní nelze vypočítat.');updateSend();return false;
  }
  quoteValid=true;result.textContent=t('Orientační cena: ')+quote.min_czk.toLocaleString(numberLocale)+'–'+quote.max_czk.toLocaleString(numberLocale)+t(' Kč')+(quote.transport_excluded?t(' bez dopravy (vzdálenost upřesníme)'):'')+t('. Konečnou nabídku včetně daní a dalších služeb potvrdíme individuálně.');
  if(config?.vouchers_enabled===true&&!quote.transport_excluded){
   const minimum=list.config.moving.minimum;
   const low=voucherPrice(quote.min_czk,minimum),high=voucherPrice(quote.max_czk,minimum);
   const preview=document.createElement('small');preview.id='moving-voucher-estimate';
   preview.style.display='block';
   preview.textContent=(language==='en'?'With a valid 10% voucher, approx. ':'S platným 10% poukazem orientačně ')+low.toLocaleString(numberLocale)+(low===high?'':'–'+high.toLocaleString(numberLocale))+t(' Kč')+'. Minimum '+minimum.toLocaleString(numberLocale)+t(' Kč')+'.';
   result.append(preview);
  }
  const extraLabels=[...form.querySelectorAll('input[name="extras"]:checked')].map(e=>e.closest('label').textContent.trim());
  if(heavy.checked)extraLabels.unshift(englishPage?'heavy item handling':'manipulace s těžkým břemenem');
  if(extraLabels.length){
   const warning=document.createElement('strong');warning.style.display='block';
   warning.textContent=(englishPage?'Excluded from the estimate and quoted separately: ':'Mimo odhad, naceníme individuálně: ')+extraLabels.join(', ')+'.';
   result.prepend(warning);
  }
  const actions=document.createElement('div');actions.className='moving-share-actions';
  const copy=document.createElement('button');copy.type='button';copy.className='cta';copy.textContent=t('Zkopírovat odkaz');
  const email=document.createElement('a');email.className='cta moving-share-secondary';email.textContent=t('Poslat kalkulaci e-mailem');email.href='mailto:?subject='+encodeURIComponent(t('Orientační kalkulace – Zvládnem.to'))+'&body='+encodeURIComponent(t('Posílám odkaz na orientační kalkulaci stěhování:')+' '+movingShareUrl()+'\n\n'+t('Odhad je nezávazný. Přesné adresy a kontaktní údaje odkaz neobsahuje.'));
  const shareStatus=document.createElement('p');shareStatus.className='small';shareStatus.setAttribute('role','status');shareStatus.setAttribute('aria-live','polite');
  copy.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(movingShareUrl());shareStatus.textContent=t('Odkaz zkopírován.');}catch{shareStatus.textContent=t('Kopírování se nepodařilo. Odkaz:')+' '+movingShareUrl();}});
  if(!heavy.checked)actions.append(copy,email,shareStatus);actions.append(callForEstimate());result.append(actions);
  if(sharedMovingUrl){const inquiry=document.createElement('button');inquiry.type='button';inquiry.className='cta';inquiry.textContent=t('Pokračovat k nezávazné poptávce');inquiry.addEventListener('click',()=>{if(config)openInquiry();else status(t('Online odesílání je nyní nedostupné. Vyplněné údaje ponechte na stránce a zkuste znovu načíst připojení.'),'error');});result.append(inquiry);}
  updateSend();return true;
 };
 const openingShared=()=>{
  if(!sharedMovingUrl)return;
  result.hidden=false;if(renderQuote())event('estimate_completed','moving');
 };
 const openInquiry=()=>{live.hidden=false;contactNames.forEach(name=>field(name).disabled=false);['customer','phone','postcode','privacy'].forEach(name=>field(name).required=true);ensureWidget();event('inquiry_start','moving');};
 onConfigReady=()=>{if(!result.hidden&&quoteValid&&!sharedMovingUrl&&live.hidden)openInquiry();};
 const scopeNames=new Set(['rooms','vehicle','km','floor0','lift0','floor1','lift1','extras','heavy']);
 const refreshQuote=e=>{
  if(['rooms','vehicle','km'].includes(e.target.name))showPlan();
  if(e.target.name==='km'){
   calculateButton.disabled=form.dataset.routing==='pending';updateSend();
   if(calculateButton.disabled){if(!result.hidden)result.textContent=language==='en'?'Calculating route…':'Počítám trasu…';return;}
  }
  if(!result.hidden&&scopeNames.has(e.target.name)&&!complete){renderQuote();refreshPricing();}};
 form.addEventListener('input',refreshQuote);form.addEventListener('change',refreshQuote);
 const calculate=async e=>{
  e.preventDefault();if(form.dataset.routing==='pending')return;if(!manualPhotoActive())event('estimate_start','moving');
  if(![...form.querySelectorAll('.route-stop input')].every(i=>i.reportValidity())||!['from','to'].every(name=>field(name).reportValidity())||!['km','date'].every(name=>field(name).reportValidity())){event('validation_error','moving');return;}
  await refreshPricing();result.hidden=false;if(!renderQuote()){event('validation_error','moving');return;}
  if(!manualPhotoActive())event('estimate_completed','moving');if(config)openInquiry();
  result.focus({preventScroll:true});result.scrollIntoView({block:'nearest'});
 };
 onManualPhotoMode=()=>{
  showPlan();
  calculateButton.textContent=manualPhotoActive()?(language==='en'?'Continue to enquiry':'Pokračovat k poptávce'):t('Zjistit orientační cenu →');
  if(!result.hidden&&!complete)renderQuote();
 };
 calculateButton.addEventListener('click',calculate);
 onPricingReady=()=>{showPlan();if(!result.hidden&&!complete){renderQuote();onConfigReady();}const rows=document.querySelectorAll('.price-example .price-range strong'),list=getPriceList();
 const help=document.getElementById('room-time');if(help)help.textContent=list?(language==='en'?list.config.moving.roomHours.toLocaleString(numberLocale)+' h of work per room by two workers on the ground floor.':'Počítáme '+list.config.moving.roomHours.toLocaleString(numberLocale)+' h práce dvou pracovníků na místnost v přízemí.') : '';
 if(list){const m=list.config.moving;vanOption.textContent=(language==='en'?'Van':'Dodávka')+' ('+m.smallCapacity+' m³)';largeOption.textContent=(language==='en'?'Large truck':'Velké auto')+' ('+m.largeCapacity+' m³)';}rows.forEach((row,i)=>{if(!list){row.textContent='—';return;}const q=estimate({service:'moving',rooms:i+1,vehicle:'van',km:20,from:{floor:0,lift:0},to:{floor:0,lift:0}},list);row.textContent=q.min_czk.toLocaleString(numberLocale)+'–'+q.max_czk.toLocaleString(numberLocale)+t(' Kč');});};
 openingShared();
 form.onsubmit=e=>{e.preventDefault();if(config&&!live.hidden)submit(e);else calculate(e);};
}else{
 document.getElementById('next').addEventListener('click',()=>{if(!manualPhotoActive())event('estimate_start',currentService());if(form.style.display==='block'){if(!manualPhotoActive())emitDetailedEvent('estimate_completed',currentService());ensureWidget();event('inquiry_start',currentService());}else event('validation_error',currentService());});
 document.querySelectorAll('.option').forEach(button=>button.addEventListener('click',updateSend));
}

function loadVerificationScript(){
 if(typeof window.turnstile?.render==='function')return Promise.resolve();
 if(scriptPromise)return scriptPromise;
 scriptPromise=new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';script.async=true;
  const finish=ok=>{clearTimeout(timer);script.onload=null;script.onerror=null;if(ok&&typeof window.turnstile?.render==='function')resolve();else{script.remove();reject(Error('Verification script unavailable'));}};
  const timer=setTimeout(()=>finish(false),15000);
  script.onload=()=>finish(true);script.onerror=()=>finish(false);document.head.append(script);
 }).catch(error=>{scriptPromise=null;throw error;});
 return scriptPromise;
}
async function initialize(){
 if(initializing||config)return;
 initializing=true;
 try{
  const response=await fetch('/api/health',{cache:'no-store',signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw Error();
  const cfg=await response.json();
  if(cfg.photo_estimate_enabled!==true&&cfg.manual_photo_quote_enabled!==true&&!document.getElementById('photo-estimate-unavailable')){
   const anchor=field(moving?'rooms':'volume').closest('label');
   const section=document.createElement('section');section.className='intake-extras';section.id='photo-estimate-unavailable';
   const button=document.createElement('button');button.type='button';button.className='cta';button.textContent=t('Kalkulace z fotografií','Photo-based estimate');
   const message=document.createElement('p');message.className='small';message.hidden=true;message.setAttribute('role','status');
   button.addEventListener('click',()=>{message.hidden=false;message.textContent=t('Odhad z fotografií teď není dostupný. Můžete pokračovat běžnou kalkulací a fotografii přiložit k poptávce.','Photo-based estimating is not available right now. Continue with the standard calculator and attach a photo to your enquiry.');});
   section.append(button,message);anchor.after(section);
  }
  if(cfg.photo_estimate_enabled===true&&!photoControl){
   document.getElementById('photo-estimate-unavailable')?.remove();
   const anchor=field(moving?'rooms':'volume').closest('label');
   const photoChanged=()=>{photoAnalysis?.sync();updateSend();};
   photoControl=photoPicker(anchor,photoChanged,true,2);
   const selectedService=()=>moving?'moving':document.querySelector('.option.active').dataset.type;
   photoAnalysis=photoEstimateTools(photoControl,selectedService,suggestion=>{
    if(moving){field('rooms').value=String(Math.max(1,Math.min(20,Math.ceil(suggestion.volume_m3/(getPriceList()?.config.moving.roomVolume||8)))));}
    else{field('volume').value=String(suggestion.size);field('fill').value=String(suggestion.fill);}
    field(moving?'rooms':'volume').dispatchEvent(new Event('change',{bubbles:true}));
   },updateSend);
   if(!moving)document.querySelectorAll('.option').forEach(button=>button.addEventListener('click',photoChanged));
  }
  if(!cfg.inquiries_enabled||!cfg.privacy_version)throw Error();
  cfg.intake_protection=cfg.intake_protection||'turnstile';
  if(!['guard','turnstile'].includes(cfg.intake_protection)||cfg.intake_protection==='turnstile'&&!cfg.turnstile_site_key)throw Error();
  const privacy=new URL(cfg.privacy_url,location.origin);
  if(privacy.origin!==location.origin)throw Error();
  if(cfg.intake_protection==='turnstile')await loadVerificationScript();
  config=cfg;if(cfg.vouchers_enabled===true)initDiscount({moving,form,live,send});widgetElement.hidden=cfg.intake_protection==='guard';
  if(cfg.photos_enabled===true&&!photoControl){
   const anchor=field(moving?'rooms':'volume').closest('label');
   photoControl=photoPicker(anchor,updateSend,false,cfg.max_photos===10?10:2);
   if(cfg.manual_photo_quote_enabled===true){
    document.getElementById('photo-estimate-unavailable')?.remove();
    manualPhotoCheck=document.createElement('input');manualPhotoCheck.type='checkbox';manualPhotoCheck.id='manual-photo-mode';manualPhotoCheck.hidden=true;
    const help=document.createElement('p');help.id='manual-photo-help';help.className='small';help.textContent=language==='en'?'Attach at least one photo and enter your email. We review the photos; no automatic price is calculated.':'Přiložte alespoň jednu fotografii a zadejte e-mail. Fotografie osobně projdeme, automatická cena se nevypočítá.';help.hidden=true;
    const photoButton=document.createElement('button');photoButton.type='button';photoButton.className='extras-button photo-quote-toggle';photoButton.textContent=language==='en'?'Quote from photos':'Kalkulace z fotografií';photoButton.setAttribute('aria-pressed','false');
    photoButton.addEventListener('click',()=>{manualPhotoCheck.checked=!manualPhotoCheck.checked;manualPhotoCheck.dispatchEvent(new Event('change',{bubbles:true}));
     if(manualPhotoCheck.checked){
      photoControl.input.focus({preventScroll:true});
      photoControl.section.scrollIntoView({block:'nearest'});
     }
    });
    const legend=photoControl.section.querySelector('legend'),ordinaryLegend=legend.textContent;legend.after(manualPhotoCheck,help);
    help.hidden=true;
    const photoEntry=document.createElement('div');photoEntry.className='photo-entry';
    const explanation=document.createElement('span'),limit=cfg.max_photos===10?10:2;
    const photoIntro=language==='en'?'Up to '+limit+' photos · Quote by email':'Až '+limit+' fotek · Nabídka e-mailem';
    explanation.textContent=photoIntro;
    photoEntry.append(photoButton,explanation);
    anchor.parentElement.before(photoEntry);
    photoControl.section.id='photo-picker';photoControl.section.hidden=true;
    photoButton.setAttribute('aria-expanded','false');
    photoButton.setAttribute('aria-controls','photo-picker');
    const emailLabel=field('email').closest('label'),emailText=emailLabel.firstChild,originalEmail=emailText.textContent;
    manualPhotoCheck.addEventListener('change',()=>{
     const manual=manualPhotoActive();
     // Never conceal pending files, selected attachments or a validation error.
     photoControl.section.hidden=!manual&&photoControl.canCollapse;
     photoButton.setAttribute('aria-expanded',String(!photoControl.section.hidden));
     photoControl.input.setAttribute('aria-describedby',manual?'manual-photo-help photo-guide photo-status':'photo-guide photo-status');
     explanation.textContent=manual?(language==='en'?'Photos stay attached if you switch back.':'Po návratu zůstanou fotky přiložené.'):photoIntro;
     photoButton.setAttribute('aria-pressed',String(manual));photoButton.textContent=manual?(language==='en'?'Back to standard calculator':'Zpět na běžnou kalkulaci'):(language==='en'?'Quote from photos':'Kalkulace z fotografií');help.hidden=!manual;legend.textContent=manual?(language==='en'?'Photos (required)':'Fotografie (povinné)'):ordinaryLegend;anchor.hidden=manual;field(moving?'vehicle':'fill').closest('label').hidden=manual;const roomHint=anchor.parentElement.parentElement.querySelector('#room-time')?.closest('p');if(moving&&roomHint?.matches('p.small'))roomHint.hidden=manual;
     field('email').required=manual;emailText.textContent=manual?(language==='en'?'Email for your quote':'E-mail pro zaslání nabídky'):originalEmail;
     if(!moving){
      const price=document.getElementById('price');price.previousElementSibling.textContent=manual?(language==='en'?'Individual quote':'Individuální nabídka'):(language==='en'?'Estimated price':'Orientační cena');
      for(const id of ['share','copy'])document.getElementById(id).hidden=manual;
      document.dispatchEvent(new Event('manual-photo-mode'));
     }
     onManualPhotoMode();updateSend();
    });
   }
  }
  if(cfg.route_enabled===true&&!routeControl){routeTools(form,moving);routeControl=true;}
  const quickPhotos=document.getElementById('entry-pictures');
  if(quickPhotos&&manualPhotoCheck){
   quickPhotos.hidden=false;
   quickPhotos.onclick=()=>{
    if(!manualPhotoActive())document.querySelector('.photo-quote-toggle')?.click();
    photoControl.input.focus({preventScroll:true});
    photoControl.section.scrollIntoView({block:'center'});
   };
   document.querySelector('.entry-actions .jump')?.addEventListener('click',()=>{
    if(manualPhotoActive())document.querySelector('.photo-quote-toggle')?.click();
   });
  }
  if(cfg.review_requests_enabled)offerReview();
  if(cfg.callback_enabled)offerCallback(cfg,moving,stableKey);
  privacyLink.href=language==='en'?new URL('/en/privacy.html',location.origin).href:privacy.href;consent.required=true;
  if(!moving)live.hidden=false;
  recovery.hidden=true;status(t('Poptávku odešleme bezpečně k individuálnímu potvrzení ceny a termínu.'));updateSend();
  // A visitor can open/calculate the enquiry while health/script loading is still underway.
  if(!moving&&form.style.display==='block')ensureWidget();
  if(moving)onPricingReady();
 }catch{
  config=null;proofReady=false;updateSend();
  status(t('Online odesílání je nyní nedostupné. Vyplněné údaje ponechte na stránce a zkuste znovu načíst připojení.'),'error');
  retryVerification.hidden=false;retryVerification.textContent=t('Znovu ověřit připojení');recovery.hidden=false;
 }finally{initializing=false;}
}
async function ensureGuard(){
 if(!config||config.intake_protection!=='guard')return;
 if(guardToken&&Date.now()<guardExpires)return;
 if(guardPromise)return guardPromise;
 proofReady=false;updateSend();
 if(receipt.dataset.state!=='error')status(t('Připravujeme bezpečné odeslání.'));
 guardPromise=(async()=>{
  try{
   const requestedAt=Date.now();
   const response=await fetch('/api/inquiry-session',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(12000)});
   const session=await response.json();if(!response.ok||typeof session.token!=='string'||!Number.isFinite(session.ttl_ms)||session.ttl_ms<=0)throw Error();
   // A renewal during submission starts a fresh server clock. Observe the same
   // two-second guard window without trusting a client-side age or bypass flag.
   if(guardExpires>0)await new Promise(resolve=>setTimeout(resolve,2100));
   guardToken=session.token;guardExpires=requestedAt+session.ttl_ms-5000;proofReady=true;recovery.hidden=true;
   if(receipt.dataset.state!=='error')status(englishPage?'Connection verified. Please check the required fields.':'Připojení ověřeno. Před odesláním zkontrolujte povinná pole.');
  }catch{guardToken=null;proofReady=false;status(t('Online odesílání je nyní nedostupné. Vyplněné údaje ponechte na stránce a zkuste znovu načíst připojení.'),'error');retryVerification.hidden=false;retryVerification.textContent=t('Znovu ověřit připojení');recovery.hidden=false;}
  finally{guardPromise=null;updateSend();}
 })();
 return guardPromise;
}
function ensureWidget(){
 if(config?.intake_protection==='guard')return ensureGuard();
 if(!config||widget!==null)return;
 status(t('Probíhá automatické ověření proti spamu. Tlačítko odeslání se poté zpřístupní.'));
 try{widget=window.turnstile.render(widgetElement,verificationOptions({
  sitekey:config.turnstile_site_key,language,
  ready:()=>{proofReady=true;recovery.hidden=true;updateSend();if(!busy&&!complete&&(receipt.dataset.state!=='error'||receipt.textContent.startsWith(t('Ověření proti spamu'))))status(t('Ověření dokončeno. Můžete odeslat nezávaznou poptávku.'));},
  failure:verificationError,
  expired:()=>{proofReady=false;updateSend();if(!busy&&!complete)status(t('Ověření proti spamu vypršelo. Obnovuje se.'));},
  timeout:()=>verificationError('110620')
 }));}catch{verificationError('');}
}
async function stableKey(payload){
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(payload)));
 const signature=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
 const storageKey='vyresime.pending.'+(payload.callback?'callback.':'')+(moving?'moving':'clearance');
 let saved;try{saved=JSON.parse(sessionStorage.getItem(storageKey));}catch{}
 if(saved?.signature!==signature)saved={key:crypto.randomUUID(),signature};
 try{sessionStorage.setItem(storageKey,JSON.stringify(saved));}catch{}
 return saved.key;
}
async function submit(e){
 e.preventDefault();
 if(form.dataset.routing==='pending'||busy||photoControl?.busy||photoAnalysis?.busy||complete)return;
 if(!config||!allowedService()||!getPriceList()){updateSend();return;}
 validatePhone();validatePostcode();
 event('submit_attempt',currentService());
 if(!postcode.reportValidity()||!form.reportValidity()){event('validation_error',currentService());return;}
 const firstParty=config.intake_protection==='guard';
 if(firstParty)await ensureGuard();else ensureWidget();
 if(busy||complete||form.dataset.routing==='pending'||!getPriceList())return;
 const token=firstParty?guardToken:widget!==null?window.turnstile.getResponse(widget):'';
 if(!token){event('submit_error',currentService());status(t('Počkejte prosím na dokončení ověření proti spamu.'),'error');return;}
 if(!consent.checked){event('validation_error',currentService());status(t('Potvrďte seznámení s informacemi o zpracování údajů.'),'error');consent.focus();return;}
 const payload={...scope(),business:company.checked,heavy:!!heavy.checked,cleaning:!!cleaning.checked,language,name:value(moving?'customer':'name'),phone:value('phone'),email:value('email'),postcode:value('postcode').replace(/\s/g,''),note:companyPrefix()+preferences()+stopNote()+value('note'),timing:moving?['asap','flexible','specific'][pick('timing')]:form.querySelector('input[name=timing]:checked')?.value||'flexible',privacy_ack:true,privacy_version:config.privacy_version,website:form.querySelector('[name="website"]')?.value||''};
 if(payload.note.length>1000){status(language==='en'?'Shorten notes or stop details to 1,000 characters.':'Zkraťte poznámku včetně zastávek na nejvýše 1 000 znaků.','error');return;}
 const code=document.getElementById('voucher-code')?.value.trim();if(code)payload.voucher_code=code;
 if(config.photos_enabled===true&&photoControl?.photos.length){payload.photos=photoControl.photos;if(photoAnalysis?.applied)payload.photo_estimate=photoAnalysis.applied;}
 if(manualPhotoActive()){if(!payload.photos?.length){status(language==='en'?'Attach at least one photo.':'Přiložte alespoň jednu fotografii.','error');return;}payload.manual_photo_quote=true;delete payload.size;delete payload.fill;delete payload.rooms;delete payload.vehicle;}
 const review=document.getElementById('review-request');
 if(config.review_requests_enabled&&review?.checked&&payload.email&&reviewEmail===payload.email)payload.review_request=true;
 Object.assign(payload,analyticsConsent(),costConsent());
 payload.date=payload.timing==='specific'?value('date'):null;
 const recap=!moving&&!manualPhotoActive()?[document.getElementById('price')?.textContent,document.getElementById('clearance-plan')?.textContent].filter(Boolean).join(' · '):'';
 busy=true;updateSend();status(t('Odesíláme poptávku…'));
 try{
  payload.request_key=await stableKey(payload);if(firstParty)payload.guard_token=token;else payload.turnstile_token=token;
  const response=await fetch('/api/inquiries',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(25000)});
  const result=await response.json();
  if(!response.ok||result.accepted!==true||!result.inquiry_id)throw Error(result.error||t('Přijetí se nepodařilo potvrdit. Zkuste znovu odeslat stejné údaje.'));
  confirmedLead(result,payload);
  complete=true;document.getElementById('entry-pictures')?.remove();photoControl?.clear();document.querySelector('.photo-entry')?.remove();
  if(result.review_pending)status(t('Poptávka byla uložena ke kontrole. Číslo: ')+result.inquiry_id+t('. E-mail zatím nebyl odeslán.'),'success');
  else status(t('Děkujeme, poptávku jsme přijali. Číslo: ')+result.inquiry_id+t('. Ozveme se s upřesněním ceny a termínu.')+(payload.email?t(' Potvrzení Vám pošleme také e-mailem.'):''),'success');
  if(!result.review_pending){
   const next=document.createElement('strong');next.style.display='block';
   next.textContent=(englishPage?'Reference ':'Číslo pro komunikaci ')+result.inquiry_id.slice(0,8)+(englishPage?' · Date pending confirmation. Check spam if needed.':' · Termín ještě není rezervovaný. Zkontrolujte i spam.');
   receipt.prepend(next);
   if(recap){const line=document.createElement('span');line.style.display='block';line.textContent=(englishPage?'Estimate: ':'Orientační cena: ')+recap;receipt.append(line);}
  }
  if(result.new_inquiry&&!result.review_pending)event('generate_lead',payload.service,result.inquiry_id);
  const another=document.createElement('a');another.href=moving?'./stehovani.html#rozsah':'./#kalkulace';another.textContent=t('Zadat další poptávku');another.onclick=()=>location.reload();receipt.after(another);
  receipt.focus({preventScroll:true});receipt.scrollIntoView({block:'nearest'});
 }catch(error){event('submit_error',currentService());status(error.message==='Failed to fetch'||error.name==='TimeoutError'?t('Přijetí se nepodařilo potvrdit kvůli připojení. Zkuste znovu odeslat stejné údaje; případnou duplicitu sloučíme.'):error.message,'error');}
 finally{busy=false;if(firstParty&&!complete){guardToken=null;proofReady=false;ensureGuard();}else if(widget!==null&&!complete){proofReady=false;try{window.turnstile.reset(widget);}catch{verificationError('');}}updateSend();}
}
const calculator=moving?form:document.getElementById('kalkulace');
calculator?.addEventListener('change',e=>{if(!manualPhotoActive()&&e.target.matches('select,input[type=checkbox],input[type=number]')&&!e.target.closest(moving?'#moving-live':'#result'))event('estimate_start',currentService());});
if(moving)send.addEventListener('click',submit);else form.addEventListener('submit',submit);
initialize();
watchPricing(()=>{onPricingReady();updateSend();});
onPricingReady();
