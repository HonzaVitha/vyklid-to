import {campaigns,CONSENT_VERSION} from './lead-campaigns.mjs';
import {vouchersReady,makeVoucherCode} from './lead-vouchers.mjs';
import {guardKey,uuid} from './intake-guard.mjs';

export const marketingReady=env=>env.LEAD_CAMPAIGNS_ENABLED==='true'&&vouchersReady(env);
const DAY=86400000;
export const defaultCampaignId=(service,language)=>service+'-'+language;
export const isAutomaticCampaign=(id,service,language)=>['moving','clearance'].includes(service)&&['cs','en'].includes(language)&&id===defaultCampaignId(service,language);
// Require the original request, explicit confirmation, verified mailbox and successfully
// accepted transactional voucher. Quarantined inquiries also stop the sequence.
export const eligibleMarketingSQL=`l.is_test=0 AND l.review_state='clear' AND l.consent_requested=1 AND l.verified_at IS NOT NULL
 AND l.consent_confirmed_at IS NOT NULL AND l.consent_version=? AND l.consent_revoked_at IS NULL
 AND datetime(l.verified_at)<=CURRENT_TIMESTAMP AND datetime(l.consent_confirmed_at)<=CURRENT_TIMESTAMP
 AND l.voucher_issued_at IS NOT NULL AND datetime(l.voucher_issued_at)<=CURRENT_TIMESTAMP AND datetime(l.voucher_issued_at,'+14 days')>CURRENT_TIMESTAMP
 AND l.voucher_redeemed_at IS NULL AND l.voucher_inquiry_id IS NULL
 AND NOT EXISTS(SELECT 1 FROM lead_email_suppressions s WHERE s.email=l.email)
 AND NOT EXISTS(SELECT 1 FROM inquiries i WHERE lower(trim(i.email))=l.email AND i.spam_state IN ('clear','review'))
 AND EXISTS(SELECT 1 FROM lead_voucher_outbox v WHERE v.lead_id=l.id AND v.sent_at IS NOT NULL)`;
const keyEqual=(a,b)=>{if(a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0};
export const unsubscribeToken=async(env,id)=>id.replaceAll('-','')+'-'+(await guardKey(env.INTAKE_GUARD_SECRET,'lead-unsubscribe-v1',id)).slice(0,32);
const date=s=>Date.parse(s.includes('T')?s:s.replace(' ','T')+'Z');
const ageDay=(row,now)=>Math.floor((now-date(row.voucher_issued_at))/DAY);
const dueWindowSQL=`datetime(l.voucher_issued_at,'+'||?||' days')<=CURRENT_TIMESTAMP AND datetime(l.voucher_issued_at,'+'||(?+1)||' days')>CURRENT_TIMESTAMP`;
const eligibleRow=async(env,id,day)=>env.DB.prepare(`SELECT l.* FROM lead_email_contacts l WHERE l.id=? AND ${eligibleMarketingSQL} AND ${dueWindowSQL}`).bind(id,CONSENT_VERSION,day,day).first();
const headerSafe=s=>typeof s==='string'&&s.length>0&&s.length<=160&&!/[\r\n]/.test(s);
function validStep(step){return !!step&&Number.isInteger(step.day)&&step.day>=1&&step.day<=13&&headerSafe(step.subject)&&Array.isArray(step.body)&&step.body.length>0&&step.body.every(s=>typeof s==='string'&&s.length<=1800)&&typeof step.cta==='string'&&step.cta.length>0&&step.cta.length<=100;}
export async function activeCampaign(db,row){
 const id=defaultCampaignId(row.service,row.language),draft=await db.prepare('SELECT * FROM lead_campaign_drafts WHERE id=?').bind(id).first();
 if(draft&&(draft.state!=='ready'||draft.service!==row.service||draft.language!==row.language))return null;
 const steps=draft?JSON.parse(draft.steps_json):campaigns[row.service][row.language].emails;
 const marketing=steps.filter(s=>s.day!==0);if(marketing.length>4||!marketing.every(validStep)||new Set(marketing.map(s=>s.day)).size!==marketing.length)return null;
 return {id,revision:draft?.revision??0,steps:marketing};
}
export async function buildMarketingMail(env,row,step){
 const en=row.language==='en',base='https://'+(row.service==='moving'?'stehovani':'vyklizeni')+'.zvladnem.to'+(en?'/en/':'/'),code=await makeVoucherCode(env,row.id);
 const unsub='https://zvladnem.to/api/marketing/unsubscribe/'+await unsubscribeToken(env,row.id);
 const expires=new Date(date(row.voucher_issued_at)+14*DAY).toLocaleString(en?'en-GB':'cs-CZ',{timeZone:'Europe/Prague'});
 const terms=en?'Your one-time 10% voucher is valid until '+expires+' (Prague time). The discount is off the ordinary agreed price of the first eligible job; submit your enquiry before expiry. Price and availability are confirmed individually.':'Váš jednorázový poukaz na 10 % platí do '+expires+' (čas Praha). Sleva se počítá ze skutečné běžné dohodnuté ceny první způsobilé zakázky; poptávku odešlete před koncem platnosti. Cenu a termín potvrdíme individuálně.';
 return {from:env.MAIL_FROM.replace(/^Vyřešíme\.to(?=\s*<)/,'Zvládnem.to'),to:[row.email],reply_to:env.OPERATOR_EMAIL,subject:step.subject,text:[...step.body,terms+(row.service==='moving'?(en?' The minimum moving charge applies after the discount.':' I po slevě platí minimální cena stěhování podle ceníku.'):''),step.cta+': '+base+'#voucher='+encodeURIComponent(code),en?'You receive this marketing message because you confirmed your consent. Unsubscribe: '+unsub:'Toto obchodní sdělení dostáváte na základě potvrzeného souhlasu. Odhlášení: '+unsub,'Zvládnem.to · Jan Vitha · IČO 88542190 · '+env.OPERATOR_EMAIL].join('\n\n'),headers:{'List-Unsubscribe':'<'+unsub+'>','List-Unsubscribe-Post':'List-Unsubscribe=One-Click'}};
}
// Limit the pilot to 5 attempts/hour and 40/day (including retries). No catch-up bursts,
// no overlapping sequences per contact, no customer-facing logs or open/click pixels.
export async function deliverMarketing(env,fetcher=fetch,{now=Date.now()}={}){
 if(!marketingReady(env))return null;
 const db=env.DB,summary={candidates:0,accepted:0,reviewed:0};
 await db.prepare(`UPDATE lead_marketing_outbox SET cancelled_at=CURRENT_TIMESTAMP WHERE sent_at IS NULL AND cancelled_at IS NULL AND EXISTS(SELECT 1 FROM lead_email_contacts l WHERE l.id=lead_marketing_outbox.lead_id AND (datetime(l.voucher_issued_at,'+'||(lead_marketing_outbox.day+1)||' days')<=CURRENT_TIMESTAMP OR NOT (${eligibleMarketingSQL})))`).bind(CONSENT_VERSION).run();
 // A previously claimed provider request may only retry inside the original day and
 // the provider's 24h idempotency window. Expired attempts are retained for review.
 await db.prepare(`UPDATE lead_marketing_outbox SET needs_review=1 WHERE sent_at IS NULL AND cancelled_at IS NULL AND attempts>0 AND (attempts>=3 OR last_attempt<datetime('now','-23 hours'))`).run();
 const rows=await db.prepare(`SELECT l.* FROM lead_email_contacts l LEFT JOIN lead_campaign_drafts d ON d.id=l.service||'-'||l.language WHERE ${eligibleMarketingSQL} AND (d.id IS NULL AND CAST(julianday('now')-julianday(l.voucher_issued_at) AS INTEGER) IN (2,4,7,13) OR d.state='ready' AND EXISTS(SELECT 1 FROM json_each(d.steps_json) j WHERE json_extract(j.value,'$.day')=CAST(julianday('now')-julianday(l.voucher_issued_at) AS INTEGER) AND json_extract(j.value,'$.day')>0)) AND NOT EXISTS(SELECT 1 FROM lead_marketing_outbox o WHERE o.lead_id=l.id AND o.day=CAST(julianday('now')-julianday(l.voucher_issued_at) AS INTEGER)) AND NOT EXISTS(SELECT 1 FROM lead_email_contacts x WHERE x.email=l.email AND x.id<>l.id AND (x.created_at<l.created_at OR x.created_at=l.created_at AND x.id<l.id)) ORDER BY l.voucher_issued_at,l.id LIMIT 5`).bind(CONSENT_VERSION).all();
 for(const row of rows.results||[]){
  const day=ageDay(row,now);if(day<1||day>13)continue;
  const active=await activeCampaign(db,row),step=active?.steps.find(s=>s.day===day);if(!step)continue;
  const payload=await buildMarketingMail(env,row,step);
  await db.prepare(`INSERT INTO lead_marketing_outbox(lead_id,day,campaign_id,campaign_revision,payload_json) SELECT l.id,?,?,?,? FROM lead_email_contacts l WHERE l.id=? AND ${eligibleMarketingSQL} AND ${dueWindowSQL} AND (SELECT count(*) FROM lead_marketing_outbox o WHERE o.lead_id=l.id AND (o.sent_at IS NOT NULL OR o.attempts>0))<4 ON CONFLICT(lead_id,day) DO NOTHING`).bind(day,active.id,active.revision,JSON.stringify(payload),row.id,CONSENT_VERSION,day,day).run();
 }
 const pending=await db.prepare(`SELECT o.* FROM lead_marketing_outbox o JOIN lead_email_contacts l ON l.id=o.lead_id WHERE o.sent_at IS NULL AND o.cancelled_at IS NULL AND o.needs_review=0 AND (o.last_attempt IS NULL OR o.last_attempt<datetime('now','-55 minutes')) AND ${eligibleMarketingSQL} AND datetime(l.voucher_issued_at,'+'||o.day||' days')<=CURRENT_TIMESTAMP AND datetime(l.voucher_issued_at,'+'||(o.day+1)||' days')>CURRENT_TIMESTAMP ORDER BY o.created_at,o.lead_id LIMIT 5`).bind(CONSENT_VERSION).all();
 summary.candidates=pending.results?.length||0;
 for(const item of pending.results||[]){
  const current=await eligibleRow(env,item.lead_id,item.day);if(!current)continue;
  const active=await activeCampaign(db,current);
  // Pausing, changing or deleting a queued step cancels that day's old snapshot.
  if(!active?.steps.some(s=>s.day===item.day)||active.revision!==item.campaign_revision){await db.prepare('UPDATE lead_marketing_outbox SET cancelled_at=CURRENT_TIMESTAMP WHERE lead_id=? AND day=? AND sent_at IS NULL').bind(item.lead_id,item.day).run();continue;}
  const claim=await db.prepare(`UPDATE lead_marketing_outbox SET attempts=attempts+1,last_attempt=CURRENT_TIMESTAMP WHERE lead_id=? AND day=? AND sent_at IS NULL AND cancelled_at IS NULL AND needs_review=0 AND attempts<3 AND (last_attempt IS NULL OR last_attempt<datetime('now','-55 minutes')) AND (SELECT coalesce(sum(attempts),0) FROM lead_marketing_outbox WHERE last_attempt>=datetime('now','-1 hour'))<5 AND (SELECT coalesce(sum(attempts),0) FROM lead_marketing_outbox WHERE last_attempt>=datetime('now','-24 hours'))<40 AND EXISTS(SELECT 1 FROM lead_email_contacts l WHERE l.id=lead_marketing_outbox.lead_id AND ${eligibleMarketingSQL} AND ${dueWindowSQL})`).bind(item.lead_id,item.day,CONSENT_VERSION,item.day,item.day).run();
  if(claim.meta?.changes!==1)continue;
  // Recheck immediately before the external call, including admin pause.
  const check=await eligibleRow(env,item.lead_id,item.day),latest=check&&await activeCampaign(db,check);
  if(!latest||latest.revision!==item.campaign_revision||!latest.steps.some(s=>s.day===item.day)){await db.prepare('UPDATE lead_marketing_outbox SET cancelled_at=CURRENT_TIMESTAMP WHERE lead_id=? AND day=?').bind(item.lead_id,item.day).run();continue;}
  try{
   const res=await fetcher('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.MAIL_API_KEY,'Content-Type':'application/json','Idempotency-Key':'lead-marketing/'+item.lead_id+'/'+item.day},body:item.payload_json,signal:AbortSignal.timeout(15000)});
   const result=await res.json().catch(()=>null);
   if(res.ok&&typeof result?.id==='string'){await db.prepare('UPDATE lead_marketing_outbox SET sent_at=CURRENT_TIMESTAMP,provider_id=? WHERE lead_id=? AND day=?').bind(result.id,item.lead_id,item.day).run();summary.accepted++;continue;}
   if(res.status>=400&&res.status<500&&res.status!==429){await db.prepare('UPDATE lead_marketing_outbox SET needs_review=1 WHERE lead_id=? AND day=?').bind(item.lead_id,item.day).run();summary.reviewed++;}
  }catch{/* provider idempotency key limits retries; no personal log output */}
 }
 const hour=new Date(now).toISOString().slice(0,13);
 await db.prepare(`INSERT INTO lead_marketing_runs(hour,candidates,accepted,reviewed) VALUES(?,?,?,?) ON CONFLICT(hour) DO UPDATE SET checked_at=CURRENT_TIMESTAMP,candidates=MAX(candidates,excluded.candidates),accepted=accepted+excluded.accepted,reviewed=reviewed+excluded.reviewed`).bind(hour,summary.candidates,summary.accepted,summary.reviewed).run();
 return summary;
}
// Token authorizes withdrawal only, never voucher redemption or disclosure. GET is
// deliberately read-only (mail security scanners); RFC 8058 one-click POST supported.
export async function marketingUnsubscribe(req,env){
 const url=new URL(req.url),m=url.pathname.match(/^\/api\/marketing\/unsubscribe\/([0-9a-f]{32}-[0-9a-f]{32})$/);
 const html=(body,status=200)=>new Response('<!doctype html><html lang="cs"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Zvládnem.to – Odhlášení / Unsubscribe</title><main>'+body+'</main></html>',{status,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"}});
 if(!m||!env.DB||!env.INTAKE_GUARD_SECRET)return html('<p>Neplatný odkaz / Invalid link.</p>',400);
 const id=m[1].slice(0,32).replace(/^(........)(....)(....)(....)(............)$/,'$1-$2-$3-$4-$5');
 if(!uuid(id)||!keyEqual(m[1],await unsubscribeToken(env,id)))return html('<p>Neplatný odkaz / Invalid link.</p>',400);
 if(req.method==='GET')return html('<h1>Odhlášení z obchodních sdělení / Unsubscribe</h1><p>Poukaz zůstane platný. Your voucher stays valid.</p><form method="post"><button name="List-Unsubscribe" value="One-Click">Odhlásit / Unsubscribe</button></form>');
 if(req.method!=='POST')return html('<p>Method not allowed</p>',405);
 if(!/^application\/x-www-form-urlencoded(?:;|$)/i.test(req.headers.get('Content-Type')||''))return html('<p>Invalid request.</p>',400);
 const reader=req.body?.getReader();if(!reader)return html('<p>Invalid request.</p>',400);let size=0,chunks=[];
 while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>512){await reader.cancel();return html('<p>Invalid request.</p>',400)}chunks.push(value)}
 if(new URLSearchParams(await new Blob(chunks).text()).get('List-Unsubscribe')!=='One-Click')return html('<p>Invalid request.</p>',400);
 try{await env.DB.batch([
  env.DB.prepare('UPDATE lead_email_contacts SET consent_revoked_at=COALESCE(consent_revoked_at,CURRENT_TIMESTAMP) WHERE email=(SELECT email FROM lead_email_contacts WHERE id=?)').bind(id),
  env.DB.prepare("INSERT INTO lead_email_suppressions(email,reason,actor_subject) SELECT email,'unsubscribe','one-click' FROM lead_email_contacts WHERE id=? ON CONFLICT(email) DO NOTHING").bind(id)
 ]);return html('<h1>Odhlášeno / Unsubscribed</h1><p>Další obchodní sdělení neposíláme. No further marketing emails will be sent.</p>');}catch{return html('<p>Zkuste to znovu / Please try again.</p>',503)}
}
