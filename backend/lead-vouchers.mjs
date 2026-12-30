import {voucherHtml} from './mail-view.mjs';
import {guardKey,guardReady,uuid} from './intake-guard.mjs';
import {CONSENT_VERSION} from './lead-campaigns.mjs';

export const vouchersReady=env=>env.LEAD_VOUCHERS_ENABLED==='true'&&guardReady(env)&&!!env.DB&&!!env.MAIL_API_KEY&&!!env.MAIL_FROM&&!!env.OPERATOR_EMAIL;
const DAY=86400000;
const normalizedEmail=x=>typeof x==='string'&&x.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x.trim())?x.trim().toLowerCase():null;
const validService=s=>['moving','clearance'].includes(s);
const response=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex'}});
const generic=()=>response({accepted:true},202);
const serviceFor=s=>s==='moving'?'moving':'clearance';
const rate=async(env,key,value,maximum,hours=1)=>{
 const now=Math.floor(Date.now()/(hours*3600000));
 const bucket='voucher:'+key+':'+await guardKey(env.INTAKE_GUARD_SECRET,key,value+'|'+now);
 const r=await env.DB.prepare("INSERT INTO intake_rate_limits(bucket,count,expires_at) VALUES (?,1,datetime('now',?)) ON CONFLICT(bucket) DO UPDATE SET count=count+1 RETURNING count").bind(bucket,'+'+hours+' hours').first();
 return r.count<=maximum;
};
export async function makeVoucherCode(env,id){
 return 'ZV-'+id.replaceAll('-','')+'-'+(await guardKey(env.INTAKE_GUARD_SECRET,'voucher-code-v1',id)).slice(0,32);
}
async function codeRow(env,code){
 if(!vouchersReady(env)||typeof code!=='string'||!/^ZV-[0-9a-f]{32}-[0-9a-f]{32}$/i.test(code))return null;
 const compact=code.toLowerCase().split('-')[1];
 const id=compact.replace(/^(........)(....)(....)(....)(............)$/,'$1-$2-$3-$4-$5');
 if(!uuid(id))return null;
 const expected=await makeVoucherCode(env,id);let mismatch=0;
 for(let i=0;i<expected.length;i++)mismatch|=expected.toLowerCase().charCodeAt(i)^code.toLowerCase().charCodeAt(i);
 if(mismatch)return null;
 return env.DB.prepare("SELECT * FROM lead_email_contacts WHERE id=? AND review_state='clear' AND voucher_issued_at IS NOT NULL").bind(id).first();
}
export async function matchVoucher(env,code,email,service){
 if(vouchersReady(env)&&typeof code==='string'&&code.trim().toUpperCase()==='DEKUJEME10'){
  const address=normalizedEmail(email);
  if(!address)return null;
  return env.DB.prepare("SELECT * FROM lead_email_contacts WHERE email=? AND service=? AND verified_at IS NOT NULL AND review_state='clear' AND voucher_issued_at IS NOT NULL").bind(address,serviceFor(service)).first();
 }
 const row=await codeRow(env,code);
 return row&&row.email===normalizedEmail(email)&&row.service===serviceFor(service)?row:null;
}
// Used in an atomic inquiry insert, and again for the preliminary user-friendly check.
export const VOUCHER_ELIGIBLE_SQL=`l.review_state='clear' AND l.voucher_inquiry_id IS NULL AND l.voucher_issued_at IS NOT NULL
 AND datetime(l.voucher_issued_at,'+14 days')>CURRENT_TIMESTAMP
 AND NOT EXISTS(SELECT 1 FROM lead_email_contacts other WHERE other.email=l.email AND other.voucher_inquiry_id IS NOT NULL)
 AND NOT EXISTS(SELECT 1 FROM inquiries i JOIN partner_jobs j ON j.inquiry_id=i.id WHERE lower(trim(i.email))=l.email AND j.status='done')`;
export async function eligibleVoucher(env,id){
 return !!await env.DB.prepare('SELECT 1 AS ok FROM lead_email_contacts l WHERE l.id=? AND '+VOUCHER_ELIGIBLE_SQL).bind(id).first();
}
export async function voucherApi(req,env,ctx,x){
 if(!vouchersReady(env))return response({error:'Voucher unavailable'},503);
 const url=new URL(req.url),ip=req.headers.get('CF-Connecting-IP')||'unknown';
 try{
  if(url.pathname==='/api/voucher/confirm'||url.pathname==='/api/voucher/revoke'){
   if(!await rate(env,'confirm-ip',ip,20))return response({error:'Too many requests'},429);
   const row=await codeRow(env,x.code);
   if(!row||row.service!==x.service)return response({error:'Invalid voucher'},400);
   if(url.pathname.endsWith('/revoke')){
    await env.DB.batch([
     env.DB.prepare("UPDATE lead_email_contacts SET consent_revoked_at=COALESCE(consent_revoked_at,CURRENT_TIMESTAMP) WHERE email=?").bind(row.email),
     env.DB.prepare("INSERT INTO lead_email_suppressions(email,reason,actor_subject) VALUES (?,'unsubscribe','voucher-holder') ON CONFLICT(email) DO NOTHING").bind(row.email)
    ]);return response({revoked:true});
   }
   if(!await eligibleVoucher(env,row.id))return response({error:'Voucher expired, used or not eligible'},409);
   await env.DB.prepare(`UPDATE lead_email_contacts SET verified_at=COALESCE(verified_at,CURRENT_TIMESTAMP),
    consent_confirmed_at=CASE WHEN consent_requested=1 AND ?=1 AND consent_revoked_at IS NULL AND NOT EXISTS(SELECT 1 FROM lead_email_suppressions s WHERE s.email=lead_email_contacts.email) THEN COALESCE(consent_confirmed_at,CURRENT_TIMESTAMP) ELSE consent_confirmed_at END,
    consent_version=CASE WHEN consent_requested=1 AND ?=1 AND consent_revoked_at IS NULL AND NOT EXISTS(SELECT 1 FROM lead_email_suppressions s WHERE s.email=lead_email_contacts.email) THEN ? ELSE consent_version END WHERE id=?`).bind(x.marketing_confirm===true?1:0,x.marketing_confirm===true?1:0,CONSENT_VERSION,row.id).run();
   return response({confirmed:true,expires_at:new Date(Date.parse(row.voucher_issued_at.replace(' ','T')+'Z')+14*DAY).toISOString()});
  }
  const email=normalizedEmail(x.email);
  if(!email||!validService(x.service)||!['cs','en'].includes(x.language)||!['popup','calculator'].includes(x.source)||x.privacy_ack!==true||x.website||!uuid(x.guard_token))return response({error:'Invalid request'},400);
  const now=Date.now(),tokenHash=await guardKey(env.INTAKE_GUARD_SECRET,'session-token',x.guard_token);
  const session=await env.DB.prepare('SELECT host,issued_ms,expires_ms,request_key FROM intake_guard_sessions WHERE token_hash=?').bind(tokenHash).first();
  if(!session||session.host!==url.hostname||session.expires_ms<now||session.request_key||now-session.issued_ms<2000)return response({error:'Verification expired or too quick'},403);
  if(!await rate(env,'ip',ip,5)||!await rate(env,'global','all',20)||!await rate(env,'day','all',100,24)||!await rate(env,'email',email,2,24))return response({error:'Too many requests'},429);
  const id=crypto.randomUUID();
  const testAddress=env.OPERATOR_EMAIL.toLowerCase().split('@');
  const isTest=x.qa===true&&email.startsWith(testAddress[0]+'+test-voucher-')&&email.endsWith('@'+testAddress[1]);
  // One transaction consumes the guard session and records the requested fulfillment.
  // Existing leads (including other services), completed customers and bounced/complaint
  // addresses get the same generic response, without another message.
  await env.DB.batch([
   env.DB.prepare('UPDATE intake_guard_sessions SET request_key=? WHERE token_hash=? AND host=? AND expires_ms>=? AND request_key IS NULL').bind(id,tokenHash,url.hostname,now),
   env.DB.prepare(`INSERT INTO lead_email_contacts(id,email,service,language,source,review_state,voucher_issued_at,consent_requested,is_test)
    SELECT ?,?,?,?,?,'clear',CURRENT_TIMESTAMP,?,? WHERE EXISTS(SELECT 1 FROM intake_guard_sessions WHERE token_hash=? AND request_key=?)
    AND NOT EXISTS(SELECT 1 FROM lead_email_contacts WHERE email=?)
    AND NOT EXISTS(SELECT 1 FROM lead_email_suppressions WHERE email=? AND reason IN ('bounce','complaint'))
    AND NOT EXISTS(SELECT 1 FROM inquiries i JOIN partner_jobs j ON j.inquiry_id=i.id WHERE lower(trim(i.email))=? AND j.status='done')
    ON CONFLICT(email,service) DO NOTHING`).bind(id,email,x.service,x.language,x.source,x.marketing_consent===true?1:0,isTest?1:0,tokenHash,id,email,email,email),
   env.DB.prepare('INSERT INTO lead_voucher_outbox(lead_id) SELECT id FROM lead_email_contacts WHERE id=? ON CONFLICT(lead_id) DO NOTHING').bind(id)
  ]);
  if(ctx)ctx.waitUntil(deliverVouchers(env).catch(()=>console.error('voucher_delivery_failed')));
  return generic();
 }catch{return response({error:'Voucher temporarily unavailable'},503)}
}

export async function deliverVouchers(env,fetcher=fetch){
 if(!vouchersReady(env))return;
 const rows=await env.DB.prepare(`SELECT o.*,l.email,l.service,l.language,l.voucher_issued_at,l.consent_requested,l.is_test
 FROM lead_voucher_outbox o JOIN lead_email_contacts l ON l.id=o.lead_id
 WHERE l.review_state='clear' AND o.sent_at IS NULL AND o.needs_review=0
 AND datetime(l.voucher_issued_at,'+14 days')>CURRENT_TIMESTAMP AND (o.next_attempt IS NULL OR o.next_attempt<=CURRENT_TIMESTAMP)
 AND NOT EXISTS(SELECT 1 FROM lead_email_suppressions s WHERE s.email=l.email AND s.reason IN ('bounce','complaint'))
 AND (o.last_attempt IS NULL OR o.last_attempt<datetime('now','-2 minutes'))
 ORDER BY o.created_at LIMIT 10`).all();
 for(const row of rows.results||[]){
  if(row.attempts>=6||row.attempts>0&&Date.parse(row.created_at.replace(' ','T')+'Z')<Date.now()-23*3600000){
   await env.DB.prepare('UPDATE lead_voucher_outbox SET needs_review=1 WHERE lead_id=? AND sent_at IS NULL').bind(row.lead_id).run();continue;
  }
  const claimed=await env.DB.prepare("UPDATE lead_voucher_outbox SET attempts=attempts+1,last_attempt=CURRENT_TIMESTAMP WHERE lead_id=? AND sent_at IS NULL AND needs_review=0 AND (last_attempt IS NULL OR last_attempt<datetime('now','-2 minutes'))").bind(row.lead_id).run();
  if(claimed.meta?.changes!==1)continue;
  const code=await makeVoucherCode(env,row.lead_id),en=row.language==='en';
  const base='https://'+(row.service==='moving'?'stehovani':'vyklizeni')+'.zvladnem.to'+(en?'/en/':'/');
  const expires=new Date(Date.parse(row.voucher_issued_at.replace(' ','T')+'Z')+14*DAY).toLocaleString(en?'en-GB':'cs-CZ',{timeZone:'Europe/Prague'});
  const subject=(row.is_test?'TEST – ':'')+(en?'Your Zvládnem.to 10% voucher':'Váš poukaz na 10% slevu – Zvládnem.to');
  const minimumNote=row.service==='moving'?(en?' The minimum moving charge applies after the discount.':' I po slevě platí minimální cena stěhování podle ceníku.'):'';
  const body=(en
   ?'Your requested voucher code: '+'DEKUJEME10'+'\nValid until '+expires+' (Prague time).\nOpen the link and click “Confirm voucher”. The code alone will not activate the discount. Use the same email address in your enquiry.\n'+base+'#voucher='+encodeURIComponent(code)+'\n10% off the individually agreed ordinary price of your first eligible job, one voucher per email, cannot be combined. Send the enquiry before expiry; the job may take place later. Availability and final price are confirmed individually. The voucher is independent of marketing consent.'+minimumNote+'\nPrivacy information: https://zvladnem.to/en/privacy.html'
   :'Váš vyžádaný slevový kód: '+'DEKUJEME10'+'\nPlatnost do '+expires+' (čas Praha).\nOtevřete odkaz a klikněte na „Potvrdit poukaz“. Samotný kód nestačí. V poptávce použijte stejný e-mail.\n'+base+'#voucher='+encodeURIComponent(code)+'\nSleva 10 % ze skutečné běžné individuálně dohodnuté ceny první způsobilé zakázky, jeden poukaz na e-mail, nelze kombinovat. Poptávku odešlete před koncem platnosti; realizace může být později. Dostupnost a konečnou cenu potvrdíme individuálně. Poukaz není podmíněn marketingovým souhlasem.'+minimumNote+'\nInformace o soukromí: https://zvladnem.to/privacy.html')+(en?'\n\nThank you. The Zvládnem.to team':'\n\nDěkujeme. Tým Zvládnem.to')+'\nJan Vitha · IČO 88542190\n'+env.OPERATOR_EMAIL;
  try{
   const res=await fetcher('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.MAIL_API_KEY,'Content-Type':'application/json','Idempotency-Key':'voucher/'+row.lead_id},body:JSON.stringify({from:env.MAIL_FROM.replace(/^Vyřešíme\.to(?=\s*<)/,'Zvládnem.to'),to:[row.email],reply_to:env.OPERATOR_EMAIL,subject,text:body,html:voucherHtml(en,row.service==='moving',code,expires,base,minimumNote)}),signal:AbortSignal.timeout(15000)});
   const r=await res.json().catch(()=>null);
   if(res.ok&&typeof r?.id==='string'){
    await env.DB.prepare('UPDATE lead_voucher_outbox SET sent_at=CURRENT_TIMESTAMP,provider_id=?,next_attempt=NULL WHERE lead_id=?').bind(r.id,row.lead_id).run();continue;
   }
  }catch{/* no contact or provider response in logs */}
  await env.DB.prepare("UPDATE lead_voucher_outbox SET next_attempt=datetime('now','+15 minutes') WHERE lead_id=? AND sent_at IS NULL").bind(row.lead_id).run();
 }
}
