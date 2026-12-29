import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {leadWindow,leadDashboard} from './lead-dashboard.mjs';
import {portal} from './portal.mjs';
import {CONSENT_VERSION} from './lead-campaigns.mjs';
import {STAFF_HTML,STAFF_JS} from './staff-ui.mjs';
import {pragueDay} from './metrics.mjs';
function fixture(t){
 const sql=new DatabaseSync(':memory:');t.after(()=>sql.close());
 for(const name of readdirSync(new URL('./migrations/',import.meta.url)).sort())sql.exec(readFileSync(new URL('./migrations/'+name,import.meta.url),'utf8'));
 const DB={prepare(q){let a=[];const st={bind(...v){a=v;return st},async first(){return sql.prepare(q).get(...a)||null},async all(){return {results:sql.prepare(q).all(...a)}},async run(){return {meta:{changes:Number(sql.prepare(q).run(...a).changes)}}}};return st}};
 const env={DB,INTAKE_PROTECTION:'guard',INTAKE_GUARD_SECRET:'unit-only-32-characters-guard-secret',INQUIRIES_ENABLED:'true',LEAD_VOUCHERS_ENABLED:'true',LEAD_CAMPAIGNS_ENABLED:'true',MAIL_API_KEY:'unit-only',MAIL_FROM:'TEST <test@example.test>',OPERATOR_EMAIL:'operator@example.test'};
 const lead=(opts={})=>{const id=crypto.randomUUID(),email=opts.email||id+'@example.test',service=opts.service||'moving',at=opts.at||new Date(Date.now()-10000).toISOString();sql.prepare(`INSERT INTO lead_email_contacts(id,email,service,language,source,created_at,review_state,voucher_issued_at,verified_at,consent_requested,consent_confirmed_at,consent_version,is_test) VALUES(?,?,?,'cs',?,?,'clear',?,CASE WHEN ?=1 THEN CURRENT_TIMESTAMP END,?,CASE WHEN ?=1 THEN CURRENT_TIMESTAMP END,?,?)`).run(id,email,service,opts.source||'popup',at,at,opts.verified?1:0,opts.consent?1:0,opts.consent?1:0,opts.consent?CONSENT_VERSION:null,opts.test?1:0);if(opts.sent)sql.prepare("INSERT INTO lead_voucher_outbox(lead_id,sent_at,provider_id) VALUES(?,CURRENT_TIMESTAMP,'TEST-provider')").run(id);return {id,email,service};};
 const inquiry=(opts={})=>{const id=crypto.randomUUID();sql.prepare("INSERT INTO inquiries(id,request_key,service,postcode,scope_json,estimate_min_czk,estimate_max_czk,pricing_version,name,phone,email,timing,note,spam_state,created_at) VALUES(?,?,?,'37901','{}',100,200,'TEST',?,'000000000',?,'flexible',?,?,?)").run(id,id,opts.service||'moving',opts.name||'Fiktivní kontakt',opts.email||id+'@example.test',opts.note||'',opts.spam||'clear',opts.at||new Date().toISOString());return id;};
 return {sql,env,lead,inquiry};
}
test('Lead dashboard: Prague calendar uses actual 23/25-hour DST days and includes today',()=>{
 let w=leadWindow(7,'2026-03-29');assert.equal(w.start,'2026-03-23');assert.equal(w.end,'2026-03-30');assert.equal(Date.parse(w.dates.at(-1).end)-Date.parse(w.dates.at(-1).start),23*3600000);
 w=leadWindow(7,'2026-10-25');assert.equal(Date.parse(w.dates.at(-1).end)-Date.parse(w.dates.at(-1).start),25*3600000);
});
test('TEST dashboard: real cohorts, unique addresses, source, service, all inquiries, only explicit voucher job and paid commission; TEST excluded',async t=>{
 const {sql,env,lead,inquiry}=fixture(t);const a=lead({verified:true,consent:true,sent:true}),b=lead({service:'clearance',source:'calculator',sent:true}),dup=lead({service:'clearance',email:a.email,verified:true}),qa=lead({test:true,verified:true,consent:true,sent:true});
 const i=inquiry({email:a.email});sql.prepare('UPDATE lead_email_contacts SET voucher_inquiry_id=?,voucher_redeemed_at=CURRENT_TIMESTAMP WHERE id=?').run(i,a.id);
 const job=crypto.randomUUID(),partner=crypto.randomUUID();sql.prepare("INSERT INTO partners(id,company_name,email) VALUES(?,'Fiktivní dodavatel',?)").run(partner,partner+'@example.test');sql.prepare("INSERT INTO partner_jobs(id,inquiry_id,status,partner_id,price_czk,fee_czk) VALUES(?,?,'done',?,9000,1000)").run(job,i,partner);sql.prepare("INSERT INTO job_events(id,job_id,actor_subject,event_type) VALUES(?,?,'TEST','customer_confirmation_verified')").run(crypto.randomUUID(),job);sql.prepare("INSERT INTO commission_invoices(id,job_id,partner_id,fee_czk,status) VALUES(?,?,?,1000,'paid')").run(crypto.randomUUID(),job,partner);
 inquiry({service:'flat',email:b.email});inquiry({email:qa.email,name:'TEST 1'});inquiry({name:'REG-2'});inquiry({spam:'review'});inquiry({});
 sql.prepare("INSERT INTO lead_marketing_outbox(lead_id,day,campaign_id,campaign_revision,payload_json,sent_at) VALUES(?,2,'moving-cs',0,'{}',CURRENT_TIMESTAMP)").run(a.id);
 const d=await leadDashboard(env,7,'all');assert.equal(d.summary.leads,3);assert.equal(d.summary.unique_emails,2);assert.equal(d.summary.voucher_sent,2);assert.equal(d.summary.verified,2);assert.equal(d.summary.consent,1);assert.equal(d.summary.eligible,0);assert.equal(d.summary.inquiry_match,2);assert.equal(d.summary.voucher_used,1);assert.equal(d.summary.job,1);assert.equal(d.summary.completed,1);assert.equal(d.summary.commission,1000);assert.equal(d.summary.paid,1000);assert.equal(d.summary.followups,1);assert.equal(d.inquiries.total,3);assert.equal(d.inquiries.without_voucher,2);assert.equal(d.tests.leads,1);assert.ok(d.recent.every(x=>x.email!==qa.email));assert.equal(d.daily.reduce((sum,row)=>sum+row.leads,0),3);
 const c=await leadDashboard(env,7,'clearance');assert.equal(c.summary.leads,2);assert.equal(c.summary.voucher_used,0);assert.equal(c.inquiries.total,1);assert.equal(c.sources.find(x=>x.source==='calculator').leads,1);
});
test('TEST dashboard: cohort boundaries, no retroactive or cross-service matching, empty counts, read-only admin API',async t=>{
 const {sql,env,lead,inquiry}=fixture(t);const w=leadWindow(7);const before=new Date(Date.parse(w.dates[0].start)-1).toISOString();lead({at:before});const a=lead({at:w.dates[0].start});inquiry({email:a.email,at:before});inquiry({email:a.email,service:'flat'});const d=await leadDashboard(env,7,'moving');assert.equal(d.summary.leads,1);assert.equal(d.summary.inquiry_match,0);assert.equal(d.daily[0].leads,1);const empty=await leadDashboard(env,7,'clearance');assert.equal(empty.summary.leads,0);assert.equal(empty.summary.commission,0);
 const beforeData=sql.prepare('SELECT count(*) n FROM lead_email_contacts').get().n;
 const url='https://unit.example/api/portal/marketing/dashboard?days=7&service=moving',admin={role:'admin',subject:'TEST-admin'};
 assert.equal((await portal(new Request(url),env,{role:'partner',partner_id:'TEST'})).status,403);assert.equal((await portal(new Request(url),env)).status,401);
 const res=await portal(new Request(url),env,admin);assert.equal(res.status,200,await res.clone().text());assert.equal(res.headers.get('Cache-Control'),'no-store');const json=await res.json();assert.equal(json.summary.leads,1);assert.equal(json.period.timezone,'Europe/Prague');assert.equal(sql.prepare('SELECT count(*) n FROM lead_email_contacts').get().n,beforeData);
 assert.equal((await portal(new Request(url.replace('days=7','days=500')),env,admin)).status,400);
 assert.equal((await portal(new Request(url,{method:'POST',headers:{Origin:'https://unit.example','Content-Type':'application/json'},body:'{}'}),env,admin)).status,404);
 assert.match(STAFF_HTML,/lead-cards/);assert.match(STAFF_JS,/Přehled leadů/);assert.match(STAFF_JS,/#leads/);assert.doesNotThrow(()=>new Function(STAFF_JS));
});
