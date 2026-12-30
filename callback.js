import {language} from './i18n.js';
import {normalizePhone,PHONE_PATTERN} from './validation.js';
import {costConsent,analyticsConsent,confirmedLead,emitEvent} from './consent.js';
import {verificationOptions} from './turnstile-ui.js';

const tr=(cs,en)=>language==='en'?en:cs;
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));

// Separate form and proof. Opening or dismissing it never modifies a quote or its attachments.
export function offerCallback(config,moving,stableKey){
 const open=document.getElementById('entry-call');
 if(!open||!open.hidden)return;
 const service=moving?'moving':'clearance',guard=config.intake_protection==='guard';
 const dialog=document.createElement('dialog');
 dialog.className='call-request';
 dialog.setAttribute('aria-labelledby','call-title');
 dialog.innerHTML=`
  <button type="button" class="call-dismiss" aria-label="${tr('Zavřít','Close')}">×</button>
  <h2 id="call-title">${tr('Zavoláme vám','We’ll call you back')}</h2>
  <p>${moving?tr('Ozveme se, jakmile bude mít tým volno. Probereme trasu a termín stěhování.','We’ll call as soon as the team is available to discuss your route and dates.'):tr('Ozveme se, jakmile bude mít tým volno. Probereme rozsah a termín vyklízení.','We’ll call as soon as the team is available to discuss the scope and dates.')}</p>
  <form method="post" action="/api/inquiries">
   <label>${tr('Jméno','Name')}<input name="name" autocomplete="name" maxlength="100" required autofocus></label>
   <label>${tr('Telefon','Phone')}<input name="phone" type="tel" autocomplete="tel" maxlength="24" required></label>
   <input type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" class="call-empty">
   <label class="call-terms"><input type="checkbox" required name="privacy"><span>${tr('Beru na vědomí','I acknowledge the')} <a href="${language==='en'?'/en':''}/privacy.html" target="_blank" rel="noopener">${tr('informace o zpracování údajů','privacy information')}</a>.</span></label>
   <div class="call-proof"></div>
   <button class="cta" type="submit">${tr('Požádat o zavolání','Request a callback')}</button>
  </form>
  <p role="status" tabindex="-1"></p>
  <a href="tel:+420607952811">${tr('Zavolat přímo','Call directly')} +420 607 952 811</a>`;
 document.body.append(dialog);
 const form=dialog.querySelector('form'),fields=form.elements,send=form.querySelector('button'),status=dialog.querySelector('[role=status]');
 const errorText=tr('Přijetí se nepodařilo potvrdit. Zkuste to znovu nebo nám zavolejte.','We could not confirm receipt. Try again or call us.');
 let pending=null,widget=null,busy=false;
 const report=msg=>{status.textContent=msg;status.focus()};
 fields.phone.pattern=PHONE_PATTERN;
 for(const f of [fields.phone,fields.namedItem('name')])f.oninput=()=>f.setCustomValidity('');
 dialog.querySelector('.call-dismiss').onclick=()=>dialog.close();
 // Wait for the minimum server guard interval even on autofill. On failure retry only on a user action.
 function prepare(){
  if(!pending)pending=fetch('/api/inquiry-session',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(12000)})
   .then(async r=>{
    if(!r.ok)throw Error();
    const s=await r.json();
    if(!s.token||!Number.isFinite(s.ttl_ms))throw Error();
    return {token:s.token,ready:Date.now()+2100,expires:Date.now()+s.ttl_ms-5000};
   }).catch(()=>null);
  return pending;
 }
 open.hidden=false;
 open.onclick=()=>{
  dialog.showModal();
  if(form.hidden||busy)return;
  emitEvent('inquiry_start',service);
  if(guard){prepare();return}
  if(widget!==null)return;
  const fail=()=>{report(errorText);send.disabled=true};
  send.disabled=true;
  try{
   widget=window.turnstile.render(dialog.querySelector('.call-proof'),verificationOptions({
    sitekey:config.turnstile_site_key,language,
    ready:()=>{send.disabled=false;status.textContent=''},expired:()=>{send.disabled=true},failure:fail,timeout:fail
   }));
  }catch{fail()}
 };
 form.onsubmit=async e=>{
  e.preventDefault();
  if(busy||form.hidden)return;
  const name=fields.namedItem('name').value.trim();
  if(!/\p{L}/u.test(name)){
   fields.namedItem('name').setCustomValidity(tr('Doplňte jméno.','Enter your name.'));form.reportValidity();return;
  }
  let phone;
  try{phone=normalizePhone(fields.phone.value)}
  catch{fields.phone.setCustomValidity(tr('Zkontrolujte telefonní číslo.','Check your phone number.'));form.reportValidity();return}
  if(!form.reportValidity())return;
  busy=true;send.disabled=true;
  status.textContent=tr('Odesíláme žádost…','Sending your request…');
  const payload={callback:true,service,language,name,phone,privacy_ack:true,privacy_version:config.privacy_version,website:fields.website.value};
  try{
   const slug=new URLSearchParams(location.search).get('locality');
   if(slug&&document.querySelector('.area-hint')&&/^[a-z0-9-]{1,80}$/.test(slug)){
    const {areaNames}=await import('./area-names.js');
    if(Object.hasOwn(areaNames,slug))payload.locality=slug;
   }
   payload.request_key=await stableKey(payload);
   if(guard){
    let s=await prepare();
    if(!s||s.expires<=Date.now()){pending=null;s=await prepare()}
    if(!s)throw Error();
    if(s.ready>Date.now())await wait(s.ready-Date.now());
    payload.guard_token=s.token;
   }else payload.turnstile_token=window.turnstile.getResponse(widget);
   Object.assign(payload,analyticsConsent(),costConsent());
   emitEvent('submit_attempt',service);
   const r=await fetch('/api/inquiries',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(25000)});
   const result=await r.json();
   if(!r.ok||result.accepted!==true||!result.inquiry_id)throw Error();
   form.reset();form.hidden=true;
   report((result.review_pending?tr('Žádost čeká na kontrolu.','Request pending review.'):tr('Děkujeme, žádost jsme přijali. Ozveme se telefonicky.','Thank you. We received your request and will call you.'))+' '+tr('Číslo žádosti ','Reference ')+result.inquiry_id.slice(0,8));
   confirmedLead(result,payload);
   if(result.new_inquiry&&!result.review_pending)emitEvent('generate_lead',service,result.inquiry_id);
  }catch{
   if(!form.hidden){report(errorText);emitEvent('submit_error',service)}
  }finally{
   busy=false;pending=null;
   if(guard)send.disabled=false;
   else if(widget!==null&&!form.hidden)window.turnstile.reset(widget);
  }
 };
}
