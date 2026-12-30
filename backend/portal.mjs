import {unmarkedSQL} from './inquiry-kind.mjs';
import {adResults,saveSpend} from './ad-results.mjs';
import {invite} from './partner-login.mjs';
import {deliverNotifications} from './notifications.mjs';
import {saveProfile,approveProfile,TEST_ID,testOffer,notifyOffer,livePartnerSQL,liveInvoiceSQL} from './partner-profiles.mjs';
import {voucherPrice} from '../pricing.js';
import {activePricing,pricingAdmin} from './price-admin.mjs';
import {behaviorReady,makeReport,storeWeeklyReport,reportStatus,noTest} from './behavior.mjs';

import {marketingAdmin} from './marketing-admin.mjs';
// Recheck existing offers on acceptance as well. A company label alone cannot
// turn a production ID into a TEST account eligible for simulated work.
const compatiblePartner="(CASE WHEN p.id GLOB 'TEST-*' THEN NOT "+noTest+" ELSE "+noTest+" AND "+unmarkedSQL('p.id','p.company_name')+" END)";
// Server-side portal authorization. Never trust a browser-supplied role.
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex'}});
const decode=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(s.length/4)*4,'=')),c=>c.charCodeAt(0));
// Cloudflare Access normally forwards an assertion header; an authenticated browser
// also carries the signed application token in CF_Authorization. Only use that cookie
// if the header is absent; both transports undergo exactly the same verification.
function accessToken(req){
 const assertion=req.headers.get('Cf-Access-Jwt-Assertion');
 if(assertion!==null)return assertion;
 const matches=(req.headers.get('Cookie')||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith('CF_Authorization='));
 return matches.length===1?matches[0].slice('CF_Authorization='.length):null;
}
// Temporary, non-privileged diagnostic: only the high-level failed check is returned
// on an expiring TEST challenge. Never disclose tokens, claims, keys, or personal data.
// This does not bypass Access or the database role check.
export async function isPortalAuthProbe(req,hash='0f92f4a90383820eca1c99aeb37caf94cf79c2a4f02096fb9496fd2acf26145f',expires=Date.parse('2026-12-29T18:23:21.147Z')){
 if(req.method!=='GET'||Date.now()>=expires)return false;
 const u=new URL(req.url);
 if(u.hostname!=='zvladnem.to'||u.pathname!=='/staff')return false;
 const marker=u.searchParams.get('auth_probe');
 if(!marker||!/^[a-f0-9]{48}$/.test(marker)||u.searchParams.getAll('auth_probe').length!==1)return false;
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(marker));
 return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')===hash;
}
export async function identity(req,env,onDeny){
 const deny=stage=>{console.warn('portal-auth-denied',stage);onDeny?.(stage);return null;};
 if(env.PORTALS_ENABLED!=='true')return deny('config-disabled');
 if(!env.DB)return deny('config-db');
 if(!env.ACCESS_TEAM||!/^[a-z0-9-]+$/.test(env.ACCESS_TEAM))return deny('config-team');
 if(!env.ACCESS_AUD)return deny('config-audience');
 const token=accessToken(req);if(!token)return deny('token-missing');
 if(token.length>12000)return deny('token-length');
 let stage='token-decode';
 try{const [h,p,s,...extra]=token.split('.');if(extra.length||!s)return deny(stage);
 const head=JSON.parse(new TextDecoder().decode(decode(h))),claims=JSON.parse(new TextDecoder().decode(decode(p)));
 const issuer='https://'+env.ACCESS_TEAM+'.cloudflareaccess.com',now=Math.floor(Date.now()/1000);
 if(head.alg!=='RS256'||typeof head.kid!=='string')return deny('claim-algorithm');
 if(claims.iss!==issuer)return deny('claim-issuer');
 if(!Array.isArray(claims.aud)||!claims.aud.includes(env.ACCESS_AUD))return deny('claim-audience');
 if(!Number.isFinite(claims.exp)||claims.exp<=now||!Number.isFinite(claims.iat)||claims.iat>now+60||(claims.nbf!==undefined&&(!Number.isFinite(claims.nbf)||claims.nbf>now)))return deny('claim-time');
 if(typeof claims.sub!=='string')return deny('claim-subject');
 stage='keys-fetch';
 /* Workers with compatibility_date before 2026-12-22 do not support redirect:'error' without a flag.
  * Use manual and reject every non-200 response, so redirects are still never followed. */
 const res=await fetch(issuer+'/cdn-cgi/access/certs',{redirect:'manual'});if(res.status!==200)return deny(stage);
 stage='keys-decode';const keys=await res.json();const jwk=keys.keys?.find(k=>k.kid===head.kid&&k.kty==='RSA');
 if(!jwk)return deny('keys-kid');
 stage='key-import';const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
 stage='signature';if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode(s),new TextEncoder().encode(h+'.'+p)))return deny(stage);
 stage='role-query';
 const actor=await env.DB.prepare("SELECT u.subject,u.role,u.partner_id FROM portal_users u LEFT JOIN partners p ON p.id=u.partner_id WHERE u.subject=? AND u.enabled=1 AND (u.role='admin' OR (u.role='partner' AND p.status='approved' AND p.contract_accepted_at IS NOT NULL))").bind(claims.sub).first();
 return actor||deny('role-missing');
 }catch{return deny(stage)}
}
// Commercial inquiry state uses the existing unconstrained inquiries.status column.
const INQUIRY_STATES=['new','contacted','quoted','awaiting','no_response','lost','cancelled'];
const CONVERTIBLE_STATES=['new','contacted','quoted','awaiting','no_response'];
const convertibleSql="status IN ('new','contacted','quoted','awaiting','no_response')";
export async function portal(req,env,actorOverride,ctx){
 const url=new URL(req.url);const actor=actorOverride||await identity(req,env);if(!actor)return reply({error:'Authentication required'},401);const admin=actor.role==='admin';if(!admin&&actor.role!=='partner')return reply({error:'Forbidden'},403);
 const path=url.pathname;
 if(path==='/api/portal/ad-results'&&!admin)return reply({error:'Forbidden'},403);
 if(path==='/api/portal/pricing')return pricingAdmin(req,env,actor);
 if(path.startsWith('/api/portal/marketing/'))return marketingAdmin(req,env,actor);
 try{
 if(req.method==='GET'){
 if(path==='/api/portal/ad-results'){
  const result=await adResults(env.DB,Number(url.searchParams.get('days')||7),url.searchParams.get('end')||undefined);
  return result?reply(result):reply({error:'Invalid period'},400);
 }
 if(path==='/api/portal/me')return reply({role:actor.role});
 if(path==='/api/portal/jobs'){
 const fields="j.id,j.status,j.price_czk,j.fee_czk,EXISTS(SELECT 1 FROM job_events e WHERE e.job_id=j.id AND e.event_type='commission_standard20') AS standard_fee,j.scheduled_at,j.revision,i.service,i.postcode,CASE WHEN i.pricing_version IN ('manual-photo-v1','callback-v1') THEN NULL ELSE i.estimate_min_czk END AS estimate_min_czk,CASE WHEN i.pricing_version IN ('manual-photo-v1','callback-v1') THEN NULL ELSE i.estimate_max_czk END AS estimate_max_czk,i.pricing_version";
 const rows=admin?await env.DB.prepare("SELECT "+fields+",NOT "+noTest+" AS is_test,j.partner_id,p.company_name AS partner_name,i.name,i.phone,i.email,i.scope_json,i.note,i.timing,i.preferred_date,(SELECT json_group_array(json_object('id',op.id,'company_name',op.company_name)) FROM job_offers o JOIN partners op ON op.id=o.partner_id WHERE o.job_id=j.id AND o.status='open') AS open_offers_json FROM partner_jobs j JOIN inquiries i ON i.id=j.inquiry_id LEFT JOIN partners p ON p.id=j.partner_id ORDER BY j.created_at DESC LIMIT 200").all():await env.DB.prepare("SELECT "+fields+",CASE WHEN j.partner_id=? THEN i.scope_json ELSE NULL END AS scope_json,CASE WHEN j.partner_id=? THEN i.name ELSE NULL END AS name,CASE WHEN j.partner_id=? THEN i.phone ELSE NULL END AS phone,CASE WHEN j.partner_id=? THEN i.email ELSE NULL END AS email,CASE WHEN j.partner_id=? THEN i.note ELSE NULL END AS note FROM partner_jobs j JOIN inquiries i ON i.id=j.inquiry_id WHERE j.partner_id=? OR (j.status='offered' AND EXISTS(SELECT 1 FROM job_offers o WHERE o.job_id=j.id AND o.partner_id=? AND o.status='open')) ORDER BY j.created_at DESC LIMIT 200").bind(actor.partner_id,actor.partner_id,actor.partner_id,actor.partner_id,actor.partner_id,actor.partner_id,actor.partner_id).all();
 return reply({jobs:rows.results||[]});
 }
 if(path==='/api/portal/inquiries'&&admin){const r=await env.DB.prepare("SELECT NOT "+noTest+" AS is_test,i.id,i.service,i.created_at,i.postcode,i.name,i.phone,i.email,i.scope_json,i.note,i.timing,i.preferred_date,CASE WHEN i.pricing_version IN ('manual-photo-v1','callback-v1') THEN NULL ELSE i.estimate_min_czk END AS estimate_min_czk,CASE WHEN i.pricing_version IN ('manual-photo-v1','callback-v1') THEN NULL ELSE i.estimate_max_czk END AS estimate_max_czk,i.pricing_version,i.status FROM inquiries i WHERE i.spam_state='clear' AND NOT EXISTS(SELECT 1 FROM partner_jobs j WHERE j.inquiry_id=i.id) ORDER BY i.created_at DESC LIMIT 200").all();return reply({inquiries:r.results||[],moving_minimum:(await activePricing(env.DB)).config.moving.minimum})}
 if(path==='/api/portal/review'&&admin){const r=await env.DB.prepare("SELECT NOT "+noTest+" AS is_test,id,service,created_at,postcode,name,phone,email,scope_json,note,spam_reasons,CASE WHEN pricing_version IN ('manual-photo-v1','callback-v1') THEN NULL ELSE estimate_min_czk END AS estimate_min_czk,CASE WHEN pricing_version IN ('manual-photo-v1','callback-v1') THEN NULL ELSE estimate_max_czk END AS estimate_max_czk,pricing_version,timing,preferred_date FROM inquiries i WHERE spam_state='review' ORDER BY created_at LIMIT 200").all();return reply({inquiries:r.results||[]})}
 if(path==='/api/portal/operations'&&admin){
  const summary=await env.DB.prepare("SELECT (SELECT COUNT(*) FROM inquiries WHERE spam_state='review') AS review_count,(SELECT COUNT(*) FROM notification_outbox o JOIN inquiries i ON i.id=o.inquiry_id WHERE o.sent_at IS NULL AND "+noTest+") AS mail_pending_live,(SELECT COUNT(*) FROM notification_outbox o JOIN inquiries i ON i.id=o.inquiry_id WHERE o.sent_at IS NULL AND NOT ("+noTest+")) AS mail_pending_test,(SELECT COUNT(*) FROM notification_outbox WHERE sent_at IS NULL AND needs_review=1) AS mail_review,(SELECT COUNT(*) FROM notification_outbox WHERE sent_at IS NULL AND created_at<datetime('now','-10 minutes')) AS mail_delayed").first();
  const metrics=await env.DB.prepare("SELECT day,event,service,total FROM daily_metrics WHERE day>=date('now','-30 days') ORDER BY day DESC,event,service").all();
  const sources=await env.DB.prepare("SELECT day,event,service,source,total FROM daily_source_metrics WHERE day>=date('now','-30 days') ORDER BY day DESC,event,service,source").all();
  let behavior=null,behavior_status=null,behavior_error=false;
  if(behaviorReady(env))try{behavior=await makeReport(env.DB);behavior_status=await reportStatus(env.DB)}catch{behavior_error=true}
  return reply({summary,metrics:metrics.results||[],sources:sources.results||[],behavior,behavior_status,behavior_error,behavior_enabled:behaviorReady(env)})
 }
 if(path==='/api/portal/partners'&&admin){const r=await env.DB.prepare("SELECT p.id,company_name,company_id,email,status,contract_accepted_at,f.profile_json,COALESCE(f.revision,0) AS revision,EXISTS(SELECT 1 FROM partner_logins a WHERE a.partner_id=p.id AND a.verifier IS NOT NULL AND a.email=lower(p.email)) AS activated FROM partners p LEFT JOIN partner_profiles f ON f.partner_id=p.id ORDER BY company_name LIMIT 200").all();return reply({partners:r.results||[]})}
 if(path==='/api/portal/invoices'){
  const query=env.DB.prepare(`SELECT c.id,c.job_id,${admin?'c.partner_id,i.name AS customer,':''}c.fee_czk,
   EXISTS(SELECT 1 FROM job_events e WHERE e.job_id=c.job_id AND e.event_type='commission_standard20') AS standard_fee,
   c.status,c.invoice_number,c.due_at FROM commission_invoices c
   JOIN partner_jobs j ON j.id=c.job_id JOIN inquiries i ON i.id=j.inquiry_id
   WHERE ${liveInvoiceSQL} ${admin?'':'AND c.partner_id=?'} ORDER BY c.id LIMIT 200`);
  const r=await (admin?query:query.bind(actor.partner_id)).all();
  return reply({invoices:r.results||[]});
 }
 return reply({error:'Not found'},404)
 }
 if(req.method!=='POST')return reply({error:'Method not allowed'},405);
 if(req.headers.get('Origin')!==url.origin||!req.headers.get('Content-Type')?.startsWith('application/json'))return reply({error:'Invalid origin or content type'},403);
 const raw=await req.text();if(raw.length>10000)return reply({error:'Too large'},413);let x;try{x=JSON.parse(raw)}catch{return reply({error:'Invalid JSON'},400)}if(!x||typeof x!=='object')return reply({error:'Invalid data'},400);
 if(path==='/api/portal/ad-results')return await saveSpend(env.DB,x.rows)?reply({ok:true}):reply({error:'Neplatné nebo duplicitní řádky nákladů.'},400);
 if(path==='/api/portal/behavior/report'&&admin){if(!behaviorReady(env))return reply({error:'Measurement disabled'},409);const created=await storeWeeklyReport(env.DB);return reply({created,...await reportStatus(env.DB)});}
 if(path==='/api/portal/partners/save'&&admin)return await saveProfile(env,x,actor,reply);
 const id=typeof x.id==='string'&&/^[a-zA-Z0-9-]{1,80}$/.test(x.id)?x.id:null;if(!id)return reply({error:'Invalid ID'},400);
 if(path==='/api/portal/partners/invite'&&admin){
  return await invite(env,id,actor.subject,false,x.email)?reply({ok:true}):reply({error:'Pozvánku nelze odeslat. Ověřte stav účtu nebo zkuste později.'},400);
 }
 if(path==='/api/portal/partners/approve'&&admin)return await approveProfile(env,x,actor,reply);
 if(path==='/api/portal/review/decide'&&admin){
  if(!['clear','rejected'].includes(x.decision)||typeof x.evidence!=='string'||x.evidence.trim().length<5||x.evidence.length>500)return reply({error:'Review evidence required'},400);
  const r=await env.DB.batch([
   env.DB.prepare("UPDATE inquiries SET spam_state=? WHERE id=? AND spam_state='review'").bind(x.decision,id),
   env.DB.prepare("INSERT INTO inquiry_review_events(id,inquiry_id,actor_subject,decision,evidence) SELECT ?,id,?,?,? FROM inquiries WHERE id=? AND spam_state=? AND changes()=1").bind(crypto.randomUUID(),actor.subject,x.decision,x.evidence.trim(),id,x.decision),
   ...(env.LEAD_VOUCHERS_ENABLED==='true'&&x.decision==='rejected'?[env.DB.prepare("UPDATE lead_email_contacts SET voucher_inquiry_id=NULL,voucher_redeemed_at=NULL WHERE voucher_inquiry_id=? AND EXISTS(SELECT 1 FROM inquiries WHERE id=? AND spam_state='rejected')").bind(id,id)]:[])
  ]);
  if(r[0].meta?.changes!==1)return reply({error:'Review conflict'},409);
  // guard_release has atomically queued this inquiry. Never drain unrelated mail here.
  if(ctx&&x.decision==='clear')ctx.waitUntil(deliverNotifications(env,fetch,id).catch(()=>console.error('released_notification_failed')));
  return reply({ok:true});
 }
 if(path==='/api/portal/inquiries/status'&&admin){
  if(!INQUIRY_STATES.includes(x.status)||!INQUIRY_STATES.includes(x.previous_status)||x.status===x.previous_status)return reply({error:'Invalid inquiry status'},400);
  const r=await env.DB.prepare("UPDATE inquiries SET status=? WHERE id=? AND status=? AND spam_state='clear' AND NOT EXISTS(SELECT 1 FROM partner_jobs j WHERE j.inquiry_id=inquiries.id)").bind(x.status,id,x.previous_status).run();
  return r.meta?.changes===1?reply({ok:true,status:x.status}):reply({error:'Inquiry changed or already converted'},409);
 }
 if(path==='/api/portal/jobs/create'&&admin){
 const standard=x.commission==='standard20';
 if(!Number.isSafeInteger(x.price_czk)||x.price_czk<1||x.price_czk>10000000||(standard?x.fee_czk!==undefined:(!Number.isSafeInteger(x.fee_czk)||x.fee_czk<0||x.fee_czk>x.price_czk)))return reply({error:'Invalid price'},400);
 const inquiry=await env.DB.prepare("SELECT service,scope_json,status FROM inquiries WHERE id=? AND spam_state='clear' AND "+convertibleSql).bind(id).first();
 if(!inquiry||!CONVERTIBLE_STATES.includes(inquiry.status)||(x.previous_status!==undefined&&x.previous_status!==inquiry.status))return reply({error:'Inquiry missing or closed'},409);
 const scope=JSON.parse(inquiry.scope_json);
 const minimum=inquiry.service==='moving'?(await activePricing(env.DB)).config.moving.minimum:0;
 if(x.price_czk<minimum)return reply({error:'Dohodnutá cena je pod minimem stěhování.'},400);
 const finalPrice=scope.voucher?.percent===10?voucherPrice(x.price_czk,minimum):x.price_czk;
 // Existing whole-CZK ledger stores the fee excluding VAT, after any voucher.
 const fee=standard?Math.round(finalPrice/5):x.fee_czk;
 if(standard&&x.confirmed_total!==finalPrice)return reply({error:'Cena se změnila. Obnovte detail zakázky.'},409);
 if(finalPrice<1||fee>finalPrice)return reply({error:'Invalid price after voucher'},400);
 const job=crypto.randomUUID();const insert=env.DB.prepare("INSERT INTO partner_jobs(id,inquiry_id,price_czk,fee_czk) SELECT ?,id,?,? FROM inquiries WHERE id=? AND spam_state='clear' AND status=? AND "+convertibleSql+" ON CONFLICT(inquiry_id) DO NOTHING").bind(job,finalPrice,fee,id,inquiry.status);
 const r=standard?(await env.DB.batch([insert,env.DB.prepare("INSERT INTO job_events(id,job_id,actor_subject,event_type,detail_json) SELECT ?,id,?,'commission_standard20',? FROM partner_jobs WHERE id=? AND changes()=1").bind(crypto.randomUUID(),actor.subject,JSON.stringify({price_czk:finalPrice,fee_czk:fee,vat_percent:21}),job)]))[0]:await insert.run();
 return r.meta?.changes===1?reply({id:job},201):reply({error:'Inquiry missing or already converted'},409)
 }
 if(path==='/api/portal/jobs/offer'&&admin){
 if(typeof x.partner_id!=='string'||x.partner_id.length>80||!Number.isSafeInteger(x.revision)||x.revision<0)return reply({error:'Invalid offer'},400);
 const pair=await env.DB.prepare("SELECT i.name,i.note,p.company_name,p.email,i.email customer,i.service,j.price_czk,j.fee_czk FROM partner_jobs j JOIN inquiries i ON i.id=j.inquiry_id JOIN partners p ON p.id=? WHERE j.id=? AND "+compatiblePartner).bind(x.partner_id,id).first();
 if(!pair)return reply({error:'TEST and live jobs must stay separate'},409);
 if(x.partner_id===TEST_ID&&!testOffer(pair,env))return reply({error:'TEST only'},409);
 const results=await env.DB.batch([env.DB.prepare("UPDATE partner_jobs SET status='offered',revision=revision+1 WHERE id=? AND revision=? AND status IN ('new','offered') AND EXISTS(SELECT 1 FROM partners WHERE id=? AND email=? AND status='approved' AND (contract_accepted_at IS NOT NULL OR id='TEST-mail-partner'))").bind(id,x.revision,x.partner_id,pair.email),env.DB.prepare("INSERT INTO job_offers(job_id,partner_id) SELECT id,? FROM partner_jobs WHERE id=? AND status='offered' AND revision=? AND changes()=1 ON CONFLICT(job_id,partner_id) DO UPDATE SET status='open'").bind(x.partner_id,id,x.revision+1),
 env.DB.prepare("INSERT INTO partner_offer_mail(job_id,partner_id,revision) SELECT ?,?,? WHERE changes()=1").bind(id,x.partner_id,x.revision+1)]);
 if(results[0].meta?.changes!==1)return reply({error:'Offer conflict'},409);
 const sent=x.notify===true&&env.MAIL_API_KEY&&env.MAIL_FROM?await notifyOffer(env,id,x.partner_id,x.revision+1,pair):false;
 return reply({ok:true,sent})
 }
 // Admin may record a verified human decision, never pretend a supplier accepted.
 // Every manual step is revision-guarded and has evidence in the existing job audit log.
 if(path==='/api/portal/jobs/progress'&&admin){
  const revision=x.revision,evidence=typeof x.evidence==='string'?x.evidence.trim():'';
  if(!Number.isSafeInteger(revision)||revision<0||evidence.length<5||evidence.length>500||!['accept','complete','archive'].includes(x.action))return reply({error:'Invalid progress or evidence'},400);
  const event=(type,state)=>env.DB.prepare("INSERT INTO job_events(id,job_id,actor_subject,event_type,detail_json) SELECT ?,id,?,?,? FROM partner_jobs WHERE id=? AND revision=? AND status=? AND changes()=1").bind(crypto.randomUUID(),actor.subject,type,JSON.stringify({evidence}),id,revision+1,state);
  let result;
  if(x.action==='accept'){
   if(typeof x.partner_id!=='string'||!x.partner_id||x.partner_id.length>80)return reply({error:'Invalid partner'},400);
   result=await env.DB.batch([
    env.DB.prepare("UPDATE partner_jobs SET status='assigned',partner_id=?,revision=revision+1 WHERE id=? AND revision=? AND status='offered' AND partner_id IS NULL AND EXISTS(SELECT 1 FROM job_offers o JOIN partners p ON p.id=o.partner_id JOIN inquiries i ON i.id=partner_jobs.inquiry_id WHERE o.job_id=? AND o.partner_id=? AND o.status='open' AND "+compatiblePartner+" AND p.status='approved' AND p.contract_accepted_at IS NOT NULL)").bind(x.partner_id,id,revision,id,x.partner_id),
    event('admin_verified_partner_acceptance','assigned'),
    env.DB.prepare("UPDATE job_offers SET status=CASE WHEN partner_id=? THEN 'accepted' ELSE 'closed' END WHERE job_id=? AND status='open' AND EXISTS(SELECT 1 FROM partner_jobs WHERE id=? AND revision=? AND status='assigned' AND partner_id=?) AND changes()=1").bind(x.partner_id,id,id,revision+1,x.partner_id)
   ]);
  }else if(x.action==='complete'){
   result=await env.DB.batch([
    env.DB.prepare("UPDATE partner_jobs SET status='confirm',completed_at=CURRENT_TIMESTAMP,revision=revision+1 WHERE id=? AND revision=? AND status='assigned' AND partner_id IS NOT NULL").bind(id,revision),
    event('admin_verified_partner_completion','confirm')
   ]);
  }else{
   result=await env.DB.batch([
    env.DB.prepare("UPDATE partner_jobs SET status='archive',revision=revision+1 WHERE id=? AND revision=? AND status='done'").bind(id,revision),
    event('admin_archived_completed_job','archive')
   ]);
  }
  return result[0].meta?.changes===1?reply({ok:true}):reply({error:'Job state changed or transition unavailable'},409);
 }
 if(path==='/api/portal/jobs/accept'&&!admin){
 const r=await env.DB.batch([
  env.DB.prepare("UPDATE partner_jobs SET status='assigned',partner_id=?,revision=revision+1 WHERE id=? AND status='offered' AND partner_id IS NULL AND EXISTS(SELECT 1 FROM job_offers o JOIN partners p ON p.id=o.partner_id JOIN inquiries i ON i.id=partner_jobs.inquiry_id WHERE o.job_id=? AND o.partner_id=? AND o.status='open' AND "+compatiblePartner+")").bind(actor.partner_id,id,id,actor.partner_id),
  env.DB.prepare("INSERT INTO job_events(id,job_id,actor_subject,event_type) SELECT ?,id,?,'partner_accepted' FROM partner_jobs WHERE id=? AND status='assigned' AND partner_id=? AND changes()=1").bind(crypto.randomUUID(),actor.subject,id,actor.partner_id),
  env.DB.prepare("UPDATE job_offers SET status=CASE WHEN partner_id=? THEN 'accepted' ELSE 'closed' END WHERE job_id=? AND status='open' AND EXISTS(SELECT 1 FROM partner_jobs WHERE id=? AND status='assigned' AND partner_id=?) AND changes()=1").bind(actor.partner_id,id,id,actor.partner_id)
 ]);return r[0].meta?.changes===1?reply({ok:true}):reply({error:'Unavailable'},409)
 }
 if(path==='/api/portal/jobs/complete'&&!admin){const r=await env.DB.prepare("UPDATE partner_jobs SET status='confirm',completed_at=CURRENT_TIMESTAMP,revision=revision+1 WHERE id=? AND partner_id=? AND status='assigned'").bind(id,actor.partner_id).run();return r.meta?.changes===1?reply({ok:true}):reply({error:'Unavailable'},409)}
 if(path==='/api/portal/jobs/confirm'&&admin){
 if(x.customer_confirmation_verified!==true||typeof x.evidence!=='string'||x.evidence.trim().length<5||x.evidence.length>500)return reply({error:'Customer confirmation evidence required'},400);
 const r=await env.DB.batch([env.DB.prepare("UPDATE partner_jobs SET status='done',revision=revision+1 WHERE id=? AND status='confirm'").bind(id),env.DB.prepare("INSERT INTO job_events(id,job_id,actor_subject,event_type,detail_json) SELECT ?,id,?,'customer_confirmation_verified',? FROM partner_jobs WHERE id=? AND status='done' AND changes()=1").bind(crypto.randomUUID(),actor.subject,JSON.stringify({evidence:x.evidence}),id),env.DB.prepare(`
   INSERT INTO commission_invoices(id,job_id,partner_id,fee_czk)
   SELECT ?,j.id,j.partner_id,j.fee_czk FROM partner_jobs j
   WHERE j.id=? AND j.status='done' AND j.fee_czk>0 AND changes()=1 AND ${livePartnerSQL}
   ON CONFLICT(job_id) DO NOTHING`).bind(crypto.randomUUID(),id)]);
 return r[0].meta?.changes===1?reply({ok:true,invoice_status:r[2].meta?.changes===1?'draft':null}):reply({error:'Unavailable'},409)
 }
 return reply({error:'Forbidden or unknown action'},403);
 }catch{return reply({error:'Portal temporarily unavailable'},503)}
}
