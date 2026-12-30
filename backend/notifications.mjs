import {callbackHtml,receiptHtml} from './mail-view.mjs';
import {noTest} from './behavior.mjs';
import {postalCodes} from '../postal-codes.js';
const services={moving:'Stěhování',clearance:'Vyklízení',item:'Odvoz nábytku',flat:'Vyklízení bytu',house:'Vyklízení domu',cellar:'Vyklízení sklepa / garáže'};
function businessTitle(row,en=false){
 return row.service==='moving'?(en?'Office move':'Stěhování firmy'):(en?'Office clearance':'Vyklízení kanceláří');
}
const timing={asap:'Co nejdříve',week:'Během týdne',flexible:'Nespěchám',specific:'Konkrétní datum'};
const movingSizes=['Jednotlivé kusy nábytku','1+kk / 1+1','2+kk / 2+1','3+kk / 3+1','4+kk a větší','Rodinný dům','Kancelář'];
const clearanceSizes={item:{1:'Jeden menší kus',2.5:'Sedačka / velká skříň',4:'Několik kusů nábytku',8:'Celá místnost'},flat:{7:'1+kk / 1 místnost',10:'1+1 / 2+kk',15:'2+1 / 3+kk',20:'3+1 / 4+kk',26:'4+1 / 5+kk',34:'5+1 a větší'},house:{15:'1–2 místnosti',24:'3–4 místnosti',36:'5–6 místností',48:'7 a více místností'},cellar:{3:'Malý sklep',6:'Větší sklep',12:'Garáž',20:'Velká půda / dvojgaráž'}};
const carry=['Do 10 m','11–30 m','31–60 m','Nad 60 m / nejasné'];
const lift=['Bez výtahu','Osobní výtah','Velký výtah'];
export function inquirySummary(row,language='cs',view){
 const s=JSON.parse(row.scope_json),manual=s.quote_mode==='manual_photos';
 if(s.quote_mode==='callback'){
  const en=language==='en',t=(cz,eng)=>en?eng:cz;
  const title=t('Žádost o zavolání','Callback request');
  const received=new Date(row.created_at+'Z').toLocaleString(en?'en-GB':'cs-CZ',{timeZone:'Europe/Prague'});
  const service=t(services[row.service],row.service==='moving'?'Moving':'Clearance');
  const rows=[
   ...(row.note?[[t('Upozornění','Notice'),t('TEST – nevolat','TEST – do not call')]]:[]),
   [t('Jméno','Name'),row.name],[t('Telefon','Phone'),row.phone],
   ...(s.locality_name?[[t('Vybraná lokalita','Selected area'),s.locality_name]]:[]),
   [t('Jazyk komunikace','Language'),s.language==='en'?t('angličtina','English'):t('čeština','Czech')],
   [t('Domluvit po telefonu','Discuss by phone'),t('Rozsah práce, adresu, termín a cenu','Scope, address, date and price')],
   [t('Číslo poptávky','Reference'),row.inquiry_id],[t('Přijato (Praha)','Received (Prague)'),received],
   [t('Informace o ochraně údajů','Privacy information'),row.privacy_version]
  ];
  if(view)view.html=callbackHtml(title,service,rows,en);
  return [title+' – '+service,...rows.map(([key,value])=>key+': '+value)].join('\n');
 }
 if(language==='en')return englishSummary(row,view);
 const access=(label,a)=>`${label}: ${a.floor===0?'přízemí':a.floor+'. patro'}, ${lift[a.lift]}${Number.isInteger(a.carry)?', vzdálenost k vozidlu '+carry[a.carry]:''}`;
 const scope=row.service==='moving'?[
  ...(manual?[]:Number.isInteger(s.rooms)?['Počet místností: '+s.rooms,'Vozidlo: '+(s.vehicle==='large'?'Velké auto':'Dodávka')]:['Rozsah: '+movingSizes[s.size],'Vybavení: '+['Jen část vybavení','Běžně vybavený prostor','Hodně vybavený prostor'][s.fill]]),
  'Nakládka: '+s.from_address,'Vykládka: '+s.to_address,
  'Vzdálenost: '+(s.km===null?(manual?'neznámá – upřesníme':'neznámá – odhad nezahrnuje dopravu'):s.km+' km'),
  ...(s.minutes?['Odhad jízdy jedním směrem: '+s.minutes+' min']:[]),
  access('Přístup při nakládce',s.from),access('Přístup při vykládce',s.to),
  ...(s.heavy?['Těžké břemeno – manipulace není v odhadu, cenu potvrdíme zvlášť.']:[]),
  ...(s.extras?.length?['Další služby: '+s.extras.join(', ')+' – naceníme samostatně.']:[])
 ]:[
  'Místo realizace: '+s.address,...(manual?[]:['Rozsah: '+clearanceSizes[row.service]?.[s.size],'Zaplněnost: '+({0.35:'Téměř prázdné',0.65:'Částečně vybavené',1:'Běžně vybavené',1.5:'Hodně vybavené',2:'Silně zaplněné'}[s.fill]||s.fill)]),
  ...(!manual&&s.clearancePlan?['Doporučené vozidlo: '+(s.clearancePlan.vehicle==='large'?'Velké auto':'Dodávka')+' · objem '+s.clearancePlan.volume.toLocaleString('cs-CZ')+' m³ · počet jízd: '+s.clearancePlan.trips]:[]),
  access('Přístup',{floor:s.floor,lift:{none:0,small:1,large:2}[s.elevator]}),
  ...(s.cleaning?['Následný úklid – nacenit samostatně']:s.combined?['Další služby viz poznámka']:[])
 ];
 if(view)view.html=receiptHtml(row,false,row.kind==='customer',scope,s.business?businessTitle(row):services[row.service]||row.service,timing[row.timing]);
 return [
  'Číslo poptávky: '+row.inquiry_id,'Přijato: '+row.created_at+' UTC',
  'Služba: '+(s.business?businessTitle(row):services[row.service]||row.service),...(s.language==='en'?['Jazyk komunikace: angličtina']:[]),'Jméno: '+row.name,'Telefon: '+row.phone,
  'E-mail: '+(row.email||'neuveden'),'PSČ: '+row.postcode,...(s.locality?['Lokalita: '+s.locality]:[]),
  'Požadovaný termín: '+timing[row.timing]+(row.preferred_date?' – '+row.preferred_date:''),
  ...scope,...(s.photo_estimate?['Odhad z fotografií: '+s.photo_estimate.low_m3+'–'+s.photo_estimate.high_m3+' m³ (rozsah potvrdil zákazník; ověřit při nacenění)']:[]),...(manual?['NACENĚNÍ Z FOTOGRAFIÍ – čeká na individuální nabídku e-mailem. Cena zatím nebyla stanovena.']:['Orientační cena: '+row.estimate_min_czk.toLocaleString('cs-CZ')+'–'+row.estimate_max_czk.toLocaleString('cs-CZ')+' Kč']),
  ...(s.voucher?.percent===10&&row.service==='moving'?['I po slevě platí minimální cena stěhování podle ceníku.']:[]),
  ...(s.voucher?.percent===10?[manual?'Uplatněný poukaz 10 %: z běžné dohodnuté ceny.':'Uplatněný poukaz 10 %: z běžné dohodnuté ceny. Orientační odhad výše je před slevou.']:[]),
  'Cenu, dopravu, daňový režim a dostupnost termínu je nutné individuálně potvrdit.',
  'Poznámka: '+(row.note||'bez poznámky'),...(s.photo_count?['Počet přiložených fotografií: '+s.photo_count]:[]),...(manual?[]:['Verze kalkulace: '+row.pricing_version]),
  'Informace o ochraně údajů: '+row.privacy_version
 ].join('\n');
}
function englishSummary(row,view){
 const s=JSON.parse(row.scope_json),manual=s.quote_mode==='manual_photos';
 const service={moving:'Moving',item:'Furniture removal',flat:'Flat clearance',house:'House clearance',cellar:'Cellar / garage clearance'};
 const dates={asap:'As soon as possible',week:'Within a week',flexible:'Flexible / no rush',specific:'Specific date'};
 const lifts=['No lift','Passenger lift','Large lift'],distances=['Up to 10 m','11–30 m','31–60 m','Over 60 m / unsure'];
 const access=(label,a)=>`${label}: ${a.floor===0?'ground floor':a.floor<0?Math.abs(a.floor)+' level(s) below ground':'floor '+a.floor}, ${lifts[a.lift]}${Number.isInteger(a.carry)?', carrying distance '+distances[a.carry]:''}`;
 const sizes={item:{1:'One smaller item',2.5:'Sofa / large wardrobe',4:'Several items of furniture',8:'Contents of a whole room'},flat:{7:'Studio / one room',10:'One or two main rooms',15:'Two or three main rooms',20:'Three or four main rooms',26:'Four or five main rooms',34:'Five or more main rooms'},house:{15:'1–2 rooms',24:'3–4 rooms',36:'5–6 rooms',48:'7 or more rooms'},cellar:{3:'Small cellar',6:'Larger cellar',12:'Garage',20:'Large attic / double garage'}};
 const extraNames={'Montáž nábytku':'Furniture assembly','Demontáž nábytku':'Furniture disassembly','Balení věcí':'Packing belongings','Demontáž a montáž nábytku':'Furniture disassembly and reassembly','Vyklízení nepotřebných věcí':'Clearance of unwanted items','Úklid původního bytu':'Cleaning the original flat'};
 const details=row.service==='moving'?[
  ...(manual?[]:Number.isInteger(s.rooms)?['Number of rooms: '+s.rooms,'Vehicle: '+(s.vehicle==='large'?'Large truck':'Van')]:['Scope: '+['Individual items of furniture','Studio / one main room','Two main rooms','Three main rooms','Four or more main rooms','Family house','Office'][s.size],'Amount of furniture: '+['Only some of the furniture','Normally furnished','Heavily furnished'][s.fill]]),
  'Pickup address: '+s.from_address,'Delivery address: '+s.to_address,
  'Distance: '+(s.km===null?(manual?'unknown – to be confirmed':'unknown – estimate excludes transport'):s.km+' km'),
  ...(s.minutes?['Estimated one-way drive: '+s.minutes+' min']:[]),
  access('Pickup access',s.from),access('Delivery access',s.to),
  ...(s.heavy?['Heavy item handling is excluded and quoted separately.']:[]),
  ...(s.extras?.length?['Additional services: '+s.extras.map(x=>extraNames[x]||x).join(', ')+' – quoted separately.']:[])
 ]:[
  'Job address: '+s.address,...(manual?[]:['Scope: '+sizes[row.service]?.[s.size],'Amount of contents: '+({0.35:'Almost empty',0.65:'Partly furnished',1:'Normally furnished',1.5:'Heavily furnished',2:'Very full / cluttered'}[s.fill]||s.fill)]),
  ...(!manual&&s.clearancePlan?['Suggested vehicle: '+(s.clearancePlan.vehicle==='large'?'Large truck':'Van')+' · volume '+s.clearancePlan.volume+' m³ · trips: '+s.clearancePlan.trips]:[]),
  access('Access',{floor:s.floor,lift:{none:0,small:1,large:2}[s.elevator]}),
  ...(s.cleaning?['Cleaning afterwards – quoted separately']:s.combined?['Additional services – see notes']:[])
 ];
 if(view)view.html=receiptHtml(row,true,true,details,s.business?businessTitle(row,true):service[row.service]||row.service,dates[row.timing]);
 return [
  'Enquiry reference: '+row.inquiry_id,'Received: '+row.created_at+' UTC',
  'Service: '+(s.business?businessTitle(row,true):service[row.service]||row.service),'Name: '+row.name,'Phone: '+row.phone,
  'Email: '+(row.email||'not provided'),'Postcode: '+row.postcode,...(s.locality?['Area: '+(postalCodes[s.locality]?.name||s.locality||'other / not specified').replace(/^Praha (\d+)$/,'Prague $1')]:[]),
  'Preferred timing: '+dates[row.timing]+(row.preferred_date?' – '+row.preferred_date:''),...details,...(s.photo_estimate?['Photo-based estimate: '+s.photo_estimate.low_m3+'–'+s.photo_estimate.high_m3+' m³ (customer-confirmed scope; verify individually)']:[]),
  ...(manual?['PHOTO QUOTE – awaiting an individually prepared offer by email. No price has been set.']:['Estimated price: '+row.estimate_min_czk.toLocaleString('en-GB')+'–'+row.estimate_max_czk.toLocaleString('en-GB')+' CZK']),
  ...(s.voucher?.percent===10&&row.service==='moving'?['The minimum moving charge applies after the discount.']:[]),
  ...(s.voucher?.percent===10?[manual?'Voucher applied: 10% off the ordinary agreed price.':'Voucher applied: 10% off the ordinary agreed price. The estimate above is before discount.']:[]),
  'The price, transport, applicable taxes and availability must be confirmed individually.',
  'Notes: '+(row.note||'none'),...(s.photo_count?['Number of attached photos: '+s.photo_count]:[]),...(manual?[]:['Pricing version: '+row.pricing_version]),'Privacy information version: '+row.privacy_version
 ].join('\n');
}
// Operator-only queue alert, never a customer receipt. The unresolved reviews
// themselves form the retry queue. One stable message per arrival hour and mode.
// Bucket count is attempted sends, or zero once accepted. Keep retries inside
// the provider's idempotency window and coalesce an outage into one reminder.
export async function notifyReview(env,inquiryId=null,fetcher=fetch){
 if(env.PORTALS_ENABLED!=='true'||!env.DB||!env.MAIL_API_KEY||!env.MAIL_FROM||!env.OPERATOR_EMAIL)return;
 const {results}=await env.DB.prepare(`SELECT ${noTest} AS live,strftime('%Y%m%d%H',max(i.created_at)) AS hour
  FROM inquiries i WHERE i.spam_state='review' AND i.created_at>=datetime('now','-22 hours')
  AND (? IS NULL OR i.id=?) GROUP BY live`).bind(inquiryId,inquiryId).all();
 for(const {live,hour} of results){
  const key='review/'+(live?'live':'test')+'/'+hour;
  const claim=await env.DB.prepare(`INSERT INTO intake_rate_limits(bucket,count,expires_at) VALUES (?,1,datetime('now','+23 hours'))
   ON CONFLICT(bucket) DO UPDATE SET count=count+1,expires_at=excluded.expires_at
   WHERE ?=1 AND count>0 AND expires_at<datetime('now','+23 hours','-2 minutes')`).bind(key,Number(inquiryId===null)).run();
  if(claim.meta?.changes!==1)continue;
  const body={from:env.MAIL_FROM,to:[env.OPERATOR_EMAIL],subject:(live?'':'TEST – ')+'Zvládnem.to – poptávky ke kontrole',
   text:'V administraci čeká nová poptávka na kontrolu. Otevřete sekci Ke kontrole na https://zvladnem.to/staff#review'};
  const response=await fetcher('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.MAIL_API_KEY,'Content-Type':'application/json','Idempotency-Key':key},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
  if(!response.ok||typeof (await response.json())?.id!=='string')throw Error('review_notice_delivery_failed');
  await env.DB.prepare('UPDATE intake_rate_limits SET count=0 WHERE bucket=?').bind(key).run();
 }
}
export async function deliverNotifications(env,fetcher=fetch,inquiryId=null){
 if(!env.DB||!env.MAIL_API_KEY||!env.MAIL_FROM||!env.OPERATOR_EMAIL)return;
 const rows=await env.DB.prepare("SELECT o.*,julianday(i.created_at)<=julianday('now','-30 days') AS photos_expired,i.email,i.name,i.phone,i.service,i.postcode,i.scope_json,i.timing,i.preferred_date,i.note,i.estimate_min_czk,i.estimate_max_czk,i.created_at,i.pricing_version,i.privacy_version FROM notification_outbox o JOIN inquiries i ON i.id=o.inquiry_id WHERE i.spam_state='clear' AND (? IS NULL OR i.id=?) AND o.sent_at IS NULL AND o.needs_review=0 AND (o.next_attempt IS NULL OR o.next_attempt<=CURRENT_TIMESTAMP) AND (o.last_attempt IS NULL OR o.last_attempt<datetime('now','-2 minutes')) ORDER BY o.created_at,o.kind DESC LIMIT 10").bind(inquiryId,inquiryId).all();
 for(const row of rows.results||[]){
  // Resend's idempotency window is 24h. Unknown outcomes past 23h need reconciliation,
  // not a blind resend. The inquiry and notification remain permanently recorded.
  if(row.ambiguous&&row.first_attempt&&Date.parse(row.first_attempt+'Z')<Date.now()-23*3600000){
   await env.DB.prepare("UPDATE notification_outbox SET needs_review=1,last_error='ambiguous_delivery_review_required' WHERE inquiry_id=? AND kind=? AND sent_at IS NULL").bind(row.inquiry_id,row.kind).run();
   console.error('notification_review_required',row.inquiry_id,row.kind);continue;
  }
  const claim=await env.DB.prepare("UPDATE notification_outbox SET attempts=attempts+1,last_attempt=CURRENT_TIMESTAMP,first_attempt=COALESCE(first_attempt,CURRENT_TIMESTAMP) WHERE inquiry_id=? AND kind=? AND sent_at IS NULL AND needs_review=0 AND EXISTS(SELECT 1 FROM inquiries WHERE id=notification_outbox.inquiry_id AND spam_state='clear') AND (last_attempt IS NULL OR last_attempt<datetime('now','-2 minutes')) AND (next_attempt IS NULL OR next_attempt<=CURRENT_TIMESTAMP)").bind(row.inquiry_id,row.kind).run();
  if(claim.meta?.changes!==1)continue;
  const customer=row.kind==='customer';
  const view={};let summary,englishCustomer=false;
  try{englishCustomer=customer&&JSON.parse(row.scope_json).language==='en';summary=inquirySummary(row,englishCustomer?'en':'cs',view)}catch{
   await env.DB.prepare("UPDATE notification_outbox SET needs_review=1,last_error='invalid_notification_data' WHERE inquiry_id=? AND kind=? AND sent_at IS NULL").bind(row.inquiry_id,row.kind).run();
   console.error('notification_data_review_required',row.inquiry_id,row.kind);continue;
  }
  const mode=JSON.parse(row.scope_json).quote_mode;
  const action=mode==='callback'?(row.note?'TEST – nevolat':'Žádost o zavolání'):mode==='manual_photos'?'Nacenit fotografie':'Nová poptávka';
  const subject=(customer?(englishCustomer?'Thank you for your enquiry – Zvládnem.to':'Děkujeme za poptávku – Zvládnem.to'):`${action} – ${JSON.parse(row.scope_json).business?businessTitle(row):services[row.service]} – ${row.name.replace(/[\r\n]/g,' ')} – Zvládnem.to`)+(customer&&JSON.parse(row.scope_json).business?' – '+businessTitle(row,englishCustomer):'')+' – '+row.inquiry_id;
  const intro=customer?(englishCustomer?'Hello,\n\nThank you for your enquiry. We have received it and will contact you to confirm the price and date. Your enquiry is non-binding and does not confirm a booking.\n\n':'Dobrý den,\n\nděkujeme za Vaši poptávku. V pořádku jsme ji přijali. Ozveme se s upřesněním ceny a termínu. Poptávka je nezávazná a zatím nepotvrzuje rezervaci.\n\n'):'Nová poptávka je trvale uložená v databázi.\n\n';
  const body=intro+summary+(englishCustomer?'\n\nThe Zvládnem.to team\n':'\n\nTým Zvládnem.to\n')+(englishCustomer?'Contact: ':'Kontakt: ')+env.OPERATOR_EMAIL;
  let error='network_unknown',ambiguous=1;
  try{
   // The customer receipt never contains the original images; only the assigned operator receives them.
   let attachments=[];
   if(!customer&&JSON.parse(row.scope_json).photo_count){
    const files=row.photos_expired?null:await env.DB.prepare('SELECT ordinal,content_b64 FROM inquiry_photos WHERE inquiry_id=? ORDER BY ordinal').bind(row.inquiry_id).all();
    if(files?.results?.length!==JSON.parse(row.scope_json).photo_count){
     // Missing/expired photos need an operator, not another blind provider retry.
     await env.DB.prepare("UPDATE notification_outbox SET needs_review=1,last_error='photo_review_required' WHERE inquiry_id=? AND kind=? AND sent_at IS NULL").bind(row.inquiry_id,row.kind).run();
     continue;
    }
    attachments=files.results.map(f=>({filename:'foto-'+f.ordinal+'.jpg',content:f.content_b64,content_type:'image/jpeg'}));
   }
   const response=await fetcher('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.MAIL_API_KEY,'Content-Type':'application/json','Idempotency-Key':'inquiry/'+row.inquiry_id+'/'+row.kind},body:JSON.stringify({from:env.MAIL_FROM.replace(/^Vyřešíme\.to(?=\s*<)/,'Zvládnem.to'),to:[customer?row.email:env.OPERATOR_EMAIL],reply_to:customer?env.OPERATOR_EMAIL:(row.email||env.OPERATOR_EMAIL),subject,text:body,html:view.html,...(attachments.length?{attachments}:{})}),signal:AbortSignal.timeout(15000)});
   const result=await response.json().catch(()=>null);
   if(response.ok&&typeof result?.id==='string'){
    await env.DB.prepare("UPDATE notification_outbox SET sent_at=CURRENT_TIMESTAMP,provider_id=?,last_error=NULL,next_attempt=NULL,ambiguous=0 WHERE inquiry_id=? AND kind=?").bind(result.id,row.inquiry_id,row.kind).run();
    continue;
   }
   error='provider_http_'+response.status;
   // Definite validation / auth / quota rejection can be retried after any outage length.
   // Server errors and missing IDs may mean the provider accepted the message.
   ambiguous=response.status>=400&&response.status<500&&response.status!==409?0:1;
  }catch{/* No contacts or provider response bodies in logs. */}
  const delay=Math.min(60,2**Math.min(row.attempts+1,6));
  await env.DB.prepare("UPDATE notification_outbox SET last_error=?,ambiguous=MAX(ambiguous,?),next_attempt=datetime('now',?),first_attempt=CASE WHEN ambiguous=0 AND ?=0 THEN NULL ELSE first_attempt END WHERE inquiry_id=? AND kind=?").bind(error,ambiguous,'+'+delay+' minutes',ambiguous,row.inquiry_id,row.kind).run();
 }
}
