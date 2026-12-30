import {liveInvoiceSQL} from './partner-profiles.mjs';
import {pragueDay} from './metrics.mjs';
import {CONSENT_VERSION} from './lead-campaigns.mjs';
import {eligibleMarketingSQL,marketingReady} from './lead-marketing.mjs';

// The cohort is defined by a lead's acquisition date in Prague, not by the
// date of later events. A calendar day can have 23 or 25 hours.
const shift=(day,n)=>new Date(Date.parse(day+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
function midnightUtc(day){
 const target=Date.parse(day+'T00:00:00Z');
 const fmt=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Prague',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
 let m=target;for(let i=0;i<2;i++)m+=target-Date.parse(fmt.format(new Date(m)).replace(' ','T')+'Z');
 return new Date(m).toISOString();
}
export function leadWindow(days,today=pragueDay()){
 if(![7,30,90].includes(days)||!/^\d{4}-\d{2}-\d{2}$/.test(today))throw Error('Invalid period');
 const start=shift(today,1-days),end=shift(today,1);
 const dates=Array.from({length:days},(_,n)=>{const day=shift(start,n);return {day,start:midnightUtc(day),end:midnightUtc(shift(day,1))}});
 return {start,end,dates};
}
const testText=(alias,field)=>"(' '||upper(replace(replace(replace(replace(replace(replace(coalesce("+alias+'.'+field+",''),'-',' '),'–',' '),':',' '),'.',' '),'/',' '),'_',' '))||' ')";
const realInquiry=alias=>`NOT (${['name','note'].flatMap(field=>['TEST','REG'].map(word=>testText(alias,field)+" LIKE '% "+word+" %'")).join(' OR ')}) AND NOT EXISTS(SELECT 1 FROM lead_email_contacts q WHERE q.is_test=1 AND (q.voucher_inquiry_id=${alias}.id OR q.email=lower(trim(${alias}.email))))`;
const segment=`CASE WHEN i.service='moving' THEN 'moving' ELSE 'clearance' END`;
const cohort=`WITH lead_rows AS (
 SELECT l.id,l.email,l.service,l.source,l.language,l.created_at,l.review_state,
  CASE WHEN v.sent_at IS NOT NULL THEN 1 ELSE 0 END AS voucher_sent,
  CASE WHEN l.verified_at IS NOT NULL THEN 1 ELSE 0 END AS verified,
  CASE WHEN l.consent_requested=1 AND l.verified_at IS NOT NULL AND l.consent_confirmed_at IS NOT NULL AND l.consent_version=? AND l.consent_revoked_at IS NULL AND s.email IS NULL THEN 1 ELSE 0 END AS consent,
  CASE WHEN ${eligibleMarketingSQL} THEN 1 ELSE 0 END AS eligible,
  CASE WHEN s.email IS NOT NULL OR l.consent_revoked_at IS NOT NULL THEN 1 ELSE 0 END AS suppressed,
  CASE WHEN l.voucher_issued_at IS NOT NULL AND datetime(l.voucher_issued_at,'+14 days')<=CURRENT_TIMESTAMP THEN 1 ELSE 0 END AS expired,
  CASE WHEN v.needs_review=1 AND v.sent_at IS NULL THEN 1 ELSE 0 END AS delivery_review,
  CASE WHEN EXISTS(SELECT 1 FROM inquiries i WHERE i.spam_state='clear' AND lower(trim(i.email))=l.email AND ${segment}=l.service AND julianday(i.created_at)>=julianday(l.created_at) AND ${realInquiry('i')}) THEN 1 ELSE 0 END AS inquiry_match,
  CASE WHEN i.id IS NOT NULL AND i.spam_state='clear' THEN 1 ELSE 0 END AS voucher_used,
  CASE WHEN i.id IS NOT NULL AND i.spam_state='review' THEN 1 ELSE 0 END AS voucher_review,
  CASE WHEN i.spam_state='clear' AND j.id IS NOT NULL THEN 1 ELSE 0 END AS job,
  CASE WHEN i.spam_state='clear' AND j.status IN ('done','archive') AND EXISTS(SELECT 1 FROM job_events e WHERE e.job_id=j.id AND e.event_type='customer_confirmation_verified') THEN 1 ELSE 0 END AS completed,
  CASE WHEN i.spam_state='clear' AND c.status!='void' THEN c.fee_czk ELSE 0 END AS commission,
  CASE WHEN i.spam_state='clear' AND c.status='paid' THEN c.fee_czk ELSE 0 END AS paid,
  (SELECT count(*) FROM lead_marketing_outbox m WHERE m.lead_id=l.id AND m.sent_at IS NOT NULL) AS followups,
  (SELECT count(*) FROM lead_marketing_outbox m WHERE m.lead_id=l.id AND m.sent_at IS NULL AND m.cancelled_at IS NULL AND m.needs_review=1) AS followup_review
 FROM lead_email_contacts l LEFT JOIN lead_voucher_outbox v ON v.lead_id=l.id
 LEFT JOIN lead_email_suppressions s ON s.email=l.email
 LEFT JOIN inquiries i ON i.id=l.voucher_inquiry_id AND (${realInquiry('i')})
 LEFT JOIN partner_jobs j ON j.inquiry_id=i.id LEFT JOIN commission_invoices c ON c.job_id=j.id AND ${liveInvoiceSQL}
 WHERE l.is_test=0 AND l.review_state<>'rejected' AND julianday(l.created_at)>=julianday(?) AND julianday(l.created_at)<julianday(?) AND (?='all' OR l.service=?)
 )`;
const metrics=['voucher_sent','verified','consent','eligible','suppressed','expired','delivery_review','inquiry_match','voucher_used','voucher_review','job','completed','commission','paid','followups','followup_review'];
const totals=`count(*) AS leads,count(DISTINCT email) AS unique_emails,${metrics.map(k=>`coalesce(sum(${k}),0) AS ${k}`).join(',')}`;
export async function leadDashboard(env,days=30,service='all',today=pragueDay()){
 if(![7,30,90].includes(days)||!['all','moving','clearance'].includes(service))throw Error('Invalid filters');
 const window=leadWindow(days,today),from=window.dates[0].start,to=window.dates.at(-1).end;
 const args=[CONSENT_VERSION,CONSENT_VERSION,from,to,service,service];
 const result=async sql=>(await env.DB.prepare(cohort+sql).bind(...args).all()).results||[];
 const summary=(await result(' SELECT '+totals+' FROM lead_rows'))[0];
 const services=await result(' SELECT service,'+totals+' FROM lead_rows GROUP BY service ORDER BY service');
 const sources=await result(' SELECT source,'+totals+' FROM lead_rows GROUP BY source ORDER BY source');
 const recent=await result(` SELECT email,service,source,language,created_at,verified,consent,suppressed,expired,voucher_sent,voucher_used,voucher_review,inquiry_match,job,completed,followups,delivery_review,followup_review,review_state FROM lead_rows ORDER BY julianday(created_at) DESC,id DESC LIMIT 20`);
 const daysResult=await env.DB.prepare(cohort+` SELECT json_extract(d.value,'$.day') AS day,count(l.id) AS leads,coalesce(sum(l.service='moving'),0) AS moving,coalesce(sum(l.service='clearance'),0) AS clearance FROM json_each(?) d LEFT JOIN lead_rows l ON julianday(l.created_at)>=julianday(json_extract(d.value,'$.start')) AND julianday(l.created_at)<julianday(json_extract(d.value,'$.end')) GROUP BY day ORDER BY day`).bind(...args,JSON.stringify(window.dates)).all();
 // This is a separate activity-period view of inquiries, not an attributed lead funnel.
 const inquiries=await env.DB.prepare(`SELECT count(*) AS total,coalesce(sum(NOT EXISTS(SELECT 1 FROM lead_email_contacts l WHERE l.voucher_inquiry_id=i.id AND l.is_test=0)),0) AS without_voucher FROM inquiries i WHERE i.spam_state='clear' AND ${realInquiry('i')} AND julianday(i.created_at)>=julianday(?) AND julianday(i.created_at)<julianday(?) AND (?='all' OR ${segment}=?)`).bind(from,to,service,service).first();
 const tests=await env.DB.prepare(`SELECT count(*) AS leads FROM lead_email_contacts WHERE is_test=1 AND julianday(created_at)>=julianday(?) AND julianday(created_at)<julianday(?) AND (?='all' OR service=?)`).bind(from,to,service,service).first();
 return {period:{days,start:window.start,end:window.end,service,timezone:'Europe/Prague'},summary,services,sources,daily:daysResult.results||[],recent,inquiries,tests,marketing_enabled:marketingReady(env),generated_at:new Date().toISOString()};
}
