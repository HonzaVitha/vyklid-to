import {leadDashboard} from './lead-dashboard.mjs';
import {marketingReady,isAutomaticCampaign,eligibleMarketingSQL} from './lead-marketing.mjs';
import {campaigns,CONSENT_VERSION} from './lead-campaigns.mjs';

const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{
 'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex','Referrer-Policy':'no-referrer'
}});
const services=['moving','clearance'],languages=['cs','en'],states=['draft','ready','paused'];
const statuses=['all','eligible','no_consent','unverified','review','converted','suppressed'];
const defaultDrafts=Object.fromEntries(services.flatMap(service=>languages.map(language=>{
 const id=service+'-'+language;
 return [id,{id,title:(service==='moving'?'Stěhování':'Vyklízení')+' · poukaz 10 % · '+language.toUpperCase(),service,language,state:'draft',revision:0,updated_at:null,steps:campaigns[service][language].emails}];
})));
const defaultDraft=id=>Object.hasOwn(defaultDrafts,id)?defaultDrafts[id]:null;
// This audience is a conservative planning count, not a send queue. A clear inquiry
// suppresses reminders across services; the original transactional flow is untouched.
const audienceWhere=`l.is_test=0 AND l.review_state='clear' AND l.verified_at IS NOT NULL
 AND l.consent_confirmed_at IS NOT NULL AND l.consent_version=? AND l.consent_revoked_at IS NULL
 AND datetime(l.verified_at)<=datetime('now') AND datetime(l.consent_confirmed_at)<=datetime('now')
 AND l.voucher_issued_at IS NOT NULL AND datetime(l.voucher_issued_at)<=datetime('now')
 AND datetime(l.voucher_issued_at,'+14 days')>datetime('now') AND l.voucher_redeemed_at IS NULL
 AND NOT EXISTS(SELECT 1 FROM lead_email_suppressions s WHERE s.email=l.email)
 AND NOT EXISTS(SELECT 1 FROM inquiries i WHERE lower(trim(i.email))=l.email AND i.spam_state='clear')`;
// Existing inquiry records are live-read, never copied with invented consent.
// Rejected spam is kept out of this directory; review cases remain visibly flagged.
const directory=`WITH entries AS (
 SELECT l.email, l.service, l.source, l.created_at, 0 AS converted,
  CASE WHEN l.review_state='review' THEN 1 ELSE 0 END AS review,
  CASE WHEN l.verified_at IS NULL THEN 1 ELSE 0 END AS unverified,
  CASE WHEN l.verified_at IS NOT NULL AND l.consent_confirmed_at IS NOT NULL AND l.consent_version=? AND l.consent_revoked_at IS NULL THEN 1 ELSE 0 END AS consent,
  CASE WHEN l.consent_revoked_at IS NOT NULL THEN 1 ELSE 0 END AS revoked,
  l.language, l.is_test,
  CASE WHEN ${audienceWhere} THEN 1 ELSE 0 END AS eligible
 FROM lead_email_contacts l WHERE l.review_state<>'rejected'
 UNION ALL
 SELECT lower(trim(i.email)), CASE WHEN i.service='moving' THEN 'moving' ELSE 'clearance' END,
  'inquiry', i.created_at, CASE WHEN i.spam_state='clear' THEN 1 ELSE 0 END,
  CASE WHEN i.spam_state='review' THEN 1 ELSE 0 END,0,0,0,NULL,0,0
 FROM inquiries i WHERE i.spam_state IN ('clear','review') AND i.email IS NOT NULL AND trim(i.email)<>''
 ), grouped AS (
 SELECT email, group_concat(DISTINCT service) AS services, group_concat(DISTINCT source) AS sources,
 min(created_at) AS first_seen, max(created_at) AS last_seen, sum(converted) AS inquiry_count,
 max(CASE WHEN service='moving' THEN 1 ELSE 0 END) AS moving,
 max(CASE WHEN service='clearance' THEN 1 ELSE 0 END) AS clearance,
 max(review) AS in_review,max(unverified) AS unverified,max(consent) AS consent,max(revoked) AS revoked,group_concat(DISTINCT language) AS languages,max(eligible) AS eligible,max(is_test) AS is_test
 FROM entries GROUP BY email
 ), contacts AS (
 SELECT g.*, s.reason AS suppression_reason,
 CASE WHEN s.email IS NOT NULL THEN 'suppressed' WHEN g.inquiry_count>0 THEN 'converted'
 WHEN g.eligible=1 THEN 'eligible' WHEN g.in_review=1 THEN 'review'
 WHEN g.unverified=1 THEN 'unverified' ELSE 'no_consent' END AS status
 FROM grouped g LEFT JOIN lead_email_suppressions s USING(email)
 )`;
const filter=` WHERE (?='all' OR status=?) AND (?='all' OR (?='moving' AND moving=1) OR (?='clearance' AND clearance=1)) AND instr(email,?)>0`;

async function listContacts(db,x={}){
 const service=x.service??'all',status=x.status??'all',offset=x.offset??0,search=x.search??'';
 if(!['all',...services].includes(service)||!statuses.includes(status)||!Number.isSafeInteger(offset)||offset<0||offset>1000000||typeof search!=='string'||search.length>254)return reply({error:'Invalid filters'},400);
 const args=[CONSENT_VERSION,CONSENT_VERSION,status,status,service,service,service,search.trim().toLowerCase()];
 const count=await db.prepare(directory+' SELECT count(*) AS total,coalesce(sum(status=\'eligible\'),0) AS eligible FROM contacts'+filter).bind(...args).first();
 const rows=await db.prepare(directory+' SELECT email,services,sources,first_seen,last_seen,inquiry_count,status,suppression_reason,consent,revoked,languages,is_test FROM contacts'+filter+' ORDER BY last_seen DESC,email LIMIT 50 OFFSET ?').bind(...args,offset).all();
 const vouchers=await db.prepare("SELECT count(*) requested,coalesce(sum(o.sent_at IS NOT NULL),0) sent,coalesce(sum(l.verified_at IS NOT NULL),0) verified,coalesce(sum(l.voucher_inquiry_id IS NOT NULL),0) redeemed,coalesce(sum(o.needs_review=1),0) delivery_review FROM lead_email_contacts l LEFT JOIN lead_voucher_outbox o ON o.lead_id=l.id WHERE l.is_test=0").first();
 return reply({contacts:rows.results||[],total:count.total,eligible:count.eligible,offset,limit:50,vouchers});
}
const normalizedEmail=x=>typeof x==='string'&&x.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x.trim())?x.trim().toLowerCase():null;
const validText=(s,max,oneLine=false)=>typeof s==='string'&&s.trim().length>0&&s.length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s)&&(!oneLine||!/[\r\n]/.test(s));
function normalizedSteps(steps){
 // The approved pilot permits at most 4 marketing reminders in the 14-day window.
 if(!Array.isArray(steps)||!steps.length||steps.length>5)return null;
 const result=[];
 for(const m of steps){
  if(!m||!Number.isInteger(m.day)||m.day<0||m.day>13||result.some(s=>s.day===m.day)||
    !validText(m.subject,160,true)||!validText(m.preheader,220,true)||!validText(m.cta,100,true)||
    !Array.isArray(m.body)||!m.body.length||m.body.length>12||!m.body.every(p=>validText(p,1800)))return null;
  result.push({day:m.day,subject:m.subject.trim(),preheader:m.preheader.trim(),body:m.body.map(p=>p.trim()),cta:m.cta.trim()});
 }
 const sorted=result.sort((a,b)=>a.day-b.day);
 if(sorted.filter(m=>m.day>0).length>4)return null;
 return sorted;
}
async function listCampaigns(env){
 const db=env.DB,enabled=marketingReady(env);
 const rows=await db.prepare('SELECT id,title,service,language,state,steps_json,revision,updated_at FROM lead_campaign_drafts ORDER BY updated_at DESC,id').all();
 const segments=await db.prepare('SELECT l.service,l.language,count(*) AS total FROM lead_email_contacts l WHERE '+(enabled?eligibleMarketingSQL:audienceWhere)+' GROUP BY l.service,l.language').bind(CONSENT_VERSION).all();
 const counts=new Map((segments.results||[]).map(r=>[r.service+'-'+r.language,r.total]));
 const all=new Map(Object.entries(defaultDrafts));
 for(const {steps_json,...row} of rows.results||[])all.set(row.id,{...row,steps:JSON.parse(steps_json)});
 const delivery=enabled?await db.prepare("SELECT count(*) AS queued,coalesce(sum(sent_at IS NOT NULL),0) AS accepted,coalesce(sum(needs_review=1),0) AS review,coalesce(sum(cancelled_at IS NOT NULL),0) AS cancelled FROM lead_marketing_outbox").first():null;
 const last_run=enabled?await db.prepare('SELECT hour,checked_at,candidates,accepted,reviewed FROM lead_marketing_runs ORDER BY hour DESC LIMIT 1').first():null;
 return reply({sending_enabled:enabled,delivery,last_run,campaigns:[...all.values()].map(row=>{const automatic=isAutomaticCampaign(row.id,row.service,row.language);const state=enabled&&automatic&&row.revision===0?'ready':row.state;return {...row,state,automatic,active:enabled&&automatic&&state==='ready',eligible_contacts:automatic?counts.get(row.service+'-'+row.language)||0:0};})});
}
async function saveCampaign(env,actor,x){
 const db=env.DB;
 const steps=normalizedSteps(x.steps),isNew=x.id==null,id=isNew?crypto.randomUUID():x.id;
 if(typeof id!=='string'||!/^[a-zA-Z0-9-]{1,80}$/.test(id)||!validText(x.title,100,true)||!services.includes(x.service)||!languages.includes(x.language)||!states.includes(x.state)||!Number.isSafeInteger(x.revision)||x.revision<0||!steps)return reply({error:'Invalid campaign'},400);
 if(isNew&&(x.revision!==0||x.state!=='draft'))return reply({error:'New campaigns must be drafts'},400);
 let result;
 if(x.revision===0){
  const original=defaultDraft(id);
  if(!isNew&&(!original||original.service!==x.service||original.language!==x.language))return reply({error:'Invalid campaign'},400);
  result=await db.prepare('INSERT INTO lead_campaign_drafts(id,title,service,language,state,steps_json,updated_by) VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING').bind(id,x.title.trim(),x.service,x.language,x.state,JSON.stringify(steps),actor.subject).run();
 }else{
  result=await db.prepare('UPDATE lead_campaign_drafts SET title=?,state=?,steps_json=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP,updated_by=? WHERE id=? AND revision=? AND service=? AND language=?').bind(x.title.trim(),x.state,JSON.stringify(steps),actor.subject,id,x.revision,x.service,x.language).run();
 }
 return result.meta?.changes===1?reply({id,revision:x.revision+1,state:x.state,sending_enabled:marketingReady(env)},isNew?201:200):reply({error:'Campaign changed'},409);
}
// Only the authenticated portal calls this handler. No sender, public contact capture,
// or consent-grant operation is exposed here. Never allow partner access to these contacts.
export async function marketingAdmin(req,env,actor){
 if(actor?.role!=='admin')return reply({error:'Forbidden'},403);
 const url=new URL(req.url),path=url.pathname;
 try{
  if(req.method==='GET'){
   if(path==='/api/portal/marketing/dashboard'){const days=url.searchParams.get('days')??'30',service=url.searchParams.get('service')??'all';if(!['7','30','90'].includes(days)||!['all','moving','clearance'].includes(service))return reply({error:'Invalid filters'},400);return reply(await leadDashboard(env,Number(days),service));}
   if(path==='/api/portal/marketing/contacts')return await listContacts(env.DB);
   if(path==='/api/portal/marketing/campaigns')return await listCampaigns(env);
   return reply({error:'Not found'},404);
  }
  if(req.method!=='POST')return reply({error:'Method not allowed'},405);
  if(req.headers.get('Origin')!==url.origin||!req.headers.get('Content-Type')?.startsWith('application/json'))return reply({error:'Invalid origin or content type'},403);
  const raw=await req.text();if(raw.length>60000)return reply({error:'Too large'},413);
  let x;try{x=JSON.parse(raw)}catch{return reply({error:'Invalid JSON'},400)}
  if(!x||typeof x!=='object'||Array.isArray(x))return reply({error:'Invalid data'},400);
  if(path==='/api/portal/marketing/contacts/search')return await listContacts(env.DB,x);
  if(path==='/api/portal/marketing/campaigns/save')return await saveCampaign(env,actor,x);
  if(path==='/api/portal/marketing/contacts/suppress'){
   const email=normalizedEmail(x.email);
   if(!email||!['unsubscribe','bounce','complaint','manual'].includes(x.reason))return reply({error:'Invalid suppression'},400);
   const r=await env.DB.prepare(directory+" INSERT INTO lead_email_suppressions(email,reason,actor_subject) SELECT email,?,? FROM contacts WHERE email=? ON CONFLICT(email) DO NOTHING").bind(CONSENT_VERSION,CONSENT_VERSION,x.reason,actor.subject,email).run();
   if(r.meta?.changes===1)return reply({ok:true});
   const exists=await env.DB.prepare('SELECT 1 AS exists_flag FROM lead_email_suppressions WHERE email=?').bind(email).first();
   return exists?reply({ok:true}):reply({error:'Contact not found'},404);
  }
  return reply({error:'Not found'},404);
 }catch{return reply({error:'Marketing administration temporarily unavailable'},503)}
}
