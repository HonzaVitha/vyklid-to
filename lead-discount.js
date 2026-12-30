import {getPriceList,watchPricing} from './pricing.js';
import {language} from './i18n.js';
const en=language==='en',tr=(cs,eng)=>en?eng:cs;
const node=(tag,text,attrs={})=>{const el=document.createElement(tag);if(text)el.textContent=text;for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);return el;};
const post=async(path,data)=>{const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error(String(r.status));return r.json();};
export function initDiscount({moving,form,live,send}){
 if(document.getElementById('voucher-code'))return document.getElementById('voucher-code');
 const service=moving?'moving':'clearance',privacy=en?'/en/privacy.html':'/privacy.html';
 const code=node('input','',{id:'voucher-code',name:'voucher_code',type:'text',maxlength:'70',autocomplete:'off',spellcheck:'false'});
 const label=node('label',tr('Slevový kód (nepovinný)','Voucher code (optional)'));label.append(code);
 const hint=node('small',tr('Nejdřív otevřete odkaz z e-mailu a klikněte na „Potvrdit poukaz“. V poptávce použijte stejný e-mail.','First open the link in your email and click “Confirm voucher”. Use the same email address for your enquiry.'),{id:'voucher-hint'});
 code.setAttribute('aria-describedby',hint.id);
 label.append(hint);
 const emailField=form.querySelector('input[type=email]');
 emailField.closest('label').after(label);
 const button=node('button',tr('Získat 10% slevu e-mailem','Get 10% off by email'),{type:'button',class:'extras-button voucher-open'});
 const anchor=moving?form.querySelector('button[type=button].cta')||send:document.getElementById('next');
 // An inline alternative stays accessible even if the timed invitation is dismissed.
 anchor.after(button);
 const dialog=node('dialog','',{class:'voucher-dialog','aria-labelledby':'voucher-title'});
 const title=node('h2',moving?tr('Sleva 10 % na stěhování','Moving? Save 10%.'):tr('Sleva 10 % na vyklízení','Clearing a property? Save 10%.'),{id:'voucher-title'});
 const top=node('header','',{class:'voucher-top'});
 const dismiss=node('button','×',{type:'button',class:'voucher-dismiss','aria-label':tr('Zavřít','Close'),autofocus:''});
 top.append(title,dismiss);
 dismiss.addEventListener('click',()=>dialog.close());
 const desc=node('p',tr('Poukaz na první způsobilou zakázku platí 14 dní od vystavení.','Get a one-time voucher for your first eligible job. Valid for 14 days from issue, without commitment.'));
 if(moving){
  const original=desc.textContent,originalHint=hint.textContent;
  const refresh=()=>{
   const min=getPriceList()?.config.moving.minimum;
   const text=min==null?'':tr(' I po slevě zaplatíte nejméně '+min.toLocaleString('cs-CZ')+' Kč.',' The minimum after discount is CZK '+min.toLocaleString('en-GB')+'.');
   desc.textContent=original+text;hint.textContent=originalHint+text;
  };
  watchPricing(refresh);refresh();
 }
 const f=node('form','',{class:'voucher-form'}),email=node('input','',{type:'email',required:'',maxlength:'254',autocomplete:'email',id:'voucher-email'}),emailLabel=node('label',tr('E-mail','Email'));emailLabel.append(email);
 const hp=node('input','',{name:'website',type:'text',tabindex:'-1',autocomplete:'off',hidden:'','aria-hidden':'true'});
 const checkbox=(txt,required=false)=>{const l=node('label','',{class:'voucher-check'}),i=node('input','',{type:'checkbox'});i.required=required;l.append(i,document.createTextNode(txt));return [l,i];};
 const [privacyLabel,ack]=checkbox(tr('Seznámil/a jsem se s informacemi o zpracování údajů.','I have read the privacy information.'),true);
 privacyLabel.append(' ',node('a',tr('Informace o soukromí','Privacy information'),{href:privacy,target:'_blank',rel:'noopener'}));
 const [consentLabel,consent]=checkbox(tr('Chci dostávat tipy a obchodní sdělení Zvládnem.to k této službě (nejvýše 4 během 14 dní). Souhlas mohu kdykoli odvolat.','I want up to four marketing emails from Zvládnem.to about this service over 14 days. I can withdraw consent at any time.'));
 const conditions=node('small',tr('10 % ze skutečné běžné dohodnuté ceny; jeden poukaz na e-mail, bez kombinace, poptávku odešlete před koncem platnosti. Realizace může být později. Cena a termín se potvrzují individuálně. Souhlas s marketingem není podmínkou.','10% off the ordinary agreed price; one voucher per email, cannot be combined. Send the enquiry before expiry; the job may take place later. Price and availability are confirmed individually. Marketing consent is optional.'));
 const submit=node('button',tr('Poslat poukaz','Send voucher'),{type:'submit',class:'cta'}),close=node('button',tr('Pokračovat bez slevy','Continue without discount'),{type:'button',class:'extras-button'}),status=node('p','',{role:'status','aria-live':'polite'});
 for(const l of [privacyLabel,consentLabel]){
  const copy=node('span');while(l.childNodes.length>1)copy.append(l.childNodes[1]);l.append(copy);
 }
 const actions=node('div','',{class:'voucher-actions'});actions.append(submit,close);
 f.append(emailLabel,hp,privacyLabel,consentLabel,conditions,actions,status);dialog.append(top,desc,f);document.body.append(dialog);
 let source='calculator',sessionPromise=null,requested=false,busy=false;
 const loadSession=()=>{sessionPromise=post('/api/inquiry-session',{}).then(s=>({token:s.token,at:Date.now()})).catch(()=>null);return sessionPromise;};
 function open(reason){
  if(dialog.open||document.querySelector('.privacy-dialog[open]'))return;
  source=reason;if(emailField.value&&!email.value)email.value=emailField.value;status.textContent='';dialog.showModal();fit();dialog.scrollTop=0;
  loadSession();
 }
 const fit=()=>{if(dialog.open)dialog.style.setProperty('--voucher-height',(window.visualViewport?.height||innerHeight)+'px')};
 window.visualViewport?.addEventListener('resize',fit);
 dialog.addEventListener('close',()=>dialog.style.removeProperty('--voucher-height'));
 close.addEventListener('click',()=>dialog.close());
 button.addEventListener('click',()=>open('calculator'));
 f.addEventListener('submit',async e=>{
  e.preventDefault();if(busy)return;busy=true;submit.disabled=true;
  status.textContent=tr('Odesíláme…','Sending…');
  try{
   let session=await(sessionPromise||loadSession());if(!session)session=await loadSession();
   if(!session)throw Error();
   await new Promise(resolve=>setTimeout(resolve,Math.max(0,2200-(Date.now()-session.at))));
   await post('/api/voucher/request',{email:email.value,service,language,source,privacy_ack:ack.checked,marketing_consent:consent.checked,website:hp.value,guard_token:session.token,qa:new URLSearchParams(location.search).get('qa')==='1'});
   requested=true;status.textContent=tr('Pokud je adresa způsobilá, poukaz odešleme. Zkontrolujte i spam. Otevřete odkaz z e-mailu a klikněte na „Potvrdit poukaz“.','If your address is eligible, we will send your voucher. Check your spam folder too. Open the link in the email and click “Confirm voucher”.');
   close.textContent=tr('Zavřít','Close');
  }catch{status.textContent=tr('Nepodařilo se potvrdit odeslání. Zkuste to později.','We could not confirm submission. Please try again later.');loadSession();}
  finally{busy=false;submit.disabled=requested;}
 });
 // Possession of the emailed code is the proof; do not activate it on a GET or auto-click.
 const fromMail=location.hash.match(/^#voucher=(ZV-[0-9a-f]{32}-[0-9a-f]{32})$/i);
 if(fromMail){
  history.replaceState(null,'',location.pathname+location.search);

  const panel=node('section','',{class:'voucher-confirm',tabindex:'-1','aria-labelledby':'voucher-confirm-title'});
  panel.append(node('h3',tr('Váš poukaz na 10 %','Your 10% voucher'),{id:'voucher-confirm-title'}),
   node('p',tr('Po potvrzení vyplníme kód za vás. Zadejte stejný e-mail jako při žádosti o slevu.','Confirm to fill in the code automatically. Use the email address you requested the voucher with.')));
  const [confirmLabel,confirmMarketing]=checkbox(tr('Potvrzuji, že chci obchodní sdělení, pokud jsem si je vyžádal/a.','I confirm marketing emails if I requested them.'));
  const confirm=node('button',tr('Potvrdit poukaz','Confirm voucher'),{type:'button',class:'cta'}),revoke=node('button',tr('Odvolat marketingový souhlas','Withdraw marketing consent'),{type:'button',class:'extras-button'}),notice=node('p','',{role:'status'});
  const action=async(path)=>{confirm.disabled=revoke.disabled=true;try{const r=await post(path,{code:fromMail[1],service,marketing_confirm:confirmMarketing.checked});if(!r.revoked&&r.expires_at)code.value='DEKUJEME10';notice.textContent=r.revoked?tr('Marketingový souhlas odvolán. Poukaz zůstává platný podle podmínek.','Marketing consent withdrawn. Voucher remains subject to its terms.'):tr('Poukaz potvrzen. Zadejte stejný e-mail v poptávce. Platnost do ','Voucher confirmed. Use the same email for your enquiry. Expires ')+new Date(r.expires_at).toLocaleString(en?'en-GB':'cs-CZ',{timeZone:'Europe/Prague'});}catch{notice.textContent=tr('Poukaz nelze potvrdit. Zkontrolujte platnost nebo kontaktujte nás.','Voucher could not be confirmed. Check expiry or contact us.');}finally{confirm.disabled=revoke.disabled=false;}};
  confirm.addEventListener('click',()=>action('/api/voucher/confirm'));revoke.addEventListener('click',()=>action('/api/voucher/revoke'));
  panel.append(confirmLabel,confirm,notice,revoke);
  // Keep the action visible even before the customer opens the contact step.
  const calculator=document.getElementById(moving?'rozsah':'kalkulace')||form;
  calculator.before(panel);
  panel.scrollIntoView({block:'center'});
  if(!document.querySelector('dialog[open]'))panel.focus({preventScroll:true});
 }
 // Only an explicit click may interrupt the form.
 return code;
}
