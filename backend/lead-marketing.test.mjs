import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import worker from './worker.mjs';
import {deliverMarketing,unsubscribeToken,marketingReady} from './lead-marketing.mjs';
import {campaigns,CONSENT_VERSION} from './lead-campaigns.mjs';
import {marketingAdmin} from './marketing-admin.mjs';
function fixture(t){
 const sql=new DatabaseSync(':memory:');t.after(()=>sql.close());
 for(const name of readdirSync(new URL('./migrations/',import.meta.url)).sort())sql.exec(readFileSync(new URL('./migrations/'+name,import.meta.url),'utf8'));
 const DB={prepare(q){let a=[];const st={bind(...v){a=v;return st},async first(){return sql.prepare(q).get(...a)||null},async all(){return {results:sql.prepare(q).all(...a)}},async run(){return {meta:{changes:Number(st.sync().changes)}}},sync(){return sql.prepare(q).run(...a)}};return st},async batch(stmts){sql.exec('BEGIN');try{const r=stmts.map(s=>({meta:{changes:Number(s.sync().changes)}}));sql.exec('COMMIT');return r}catch(e){sql.exec('ROLLBACK');throw e}}};
 const env={DB,INTAKE_PROTECTION:'guard',INTAKE_GUARD_SECRET:'unit-only-32-characters-guard-secret',INQUIRIES_ENABLED:'true',LEAD_VOUCHERS_ENABLED:'true',LEAD_CAMPAIGNS_ENABLED:'true',MAIL_API_KEY:'unit-only',MAIL_FROM:'TEST <test@example.test>',OPERATOR_EMAIL:'operator@example.test'};
 const lead=(opts={})=>{
  const id=crypto.randomUUID(),email=opts.email||id+'@example.test',issue=opts.day??2;
  sql.prepare(`INSERT INTO lead_email_contacts(id,email,service,language,source,review_state,verified_at,consent_requested,consent_confirmed_at,consent_version,voucher_issued_at,consent_revoked_at,is_test,voucher_inquiry_id) VALUES(?,?,?,?,'popup',?, CASE WHEN ? THEN datetime('now','-1 hour') END,?,CASE WHEN ? THEN datetime('now','-1 hour') END,?,datetime('now',?),CASE WHEN ? THEN CURRENT_TIMESTAMP END,?,?)`).run(id,email,opts.service||'moving',opts.language||'cs',opts.review||'clear',opts.verified===false?0:1,opts.requested===false?0:1,opts.consented===false?0:1,opts.version||CONSENT_VERSION,'-'+(issue*24+1)+' hours',opts.revoked?1:0,opts.test?1:0,opts.reserved?'TEST-inquiry':null);
  if(opts.sent!==false)sql.prepare('INSERT INTO lead_voucher_outbox(lead_id,sent_at,provider_id) VALUES(?,CURRENT_TIMESTAMP,?)').run(id,'TEST-voucher');
  if(opts.suppressed)sql.prepare("INSERT INTO lead_email_suppressions(email,reason,actor_subject) VALUES(?,'manual','TEST')").run(email);
  if(opts.inquiry)sql.prepare("INSERT INTO inquiries(id,request_key,service,postcode,scope_json,estimate_min_czk,estimate_max_czk,pricing_version,name,phone,email,timing,spam_state) VALUES(?,?, 'moving','37901','{}',100,200,'TEST','TEST','000000000',?,'flexible',?)").run(crypto.randomUUID(),crypto.randomUUID(),email,opts.inquiry);
  return {id,email};
 };
 return {sql,env,lead};
}
const mailer=arr=>async(url,opts)=>{assert.equal(url,'https://api.resend.com/emails');arr.push({payload:JSON.parse(opts.body),key:opts.headers['Idempotency-Key']});return Response.json({id:'simulated-provider-'+arr.length})};
const outbox=sql=>sql.prepare('SELECT * FROM lead_marketing_outbox').all();
test('TEST followup only for confirmed, verified, unexpired, unconverted ordinary leads; flag is independent',async t=>{
 const {sql,env,lead}=fixture(t),good=lead(),bad=[lead({test:true}),lead({consented:false}),lead({verified:false,consented:false}),lead({requested:false}),lead({revoked:true}),lead({review:'review'}),lead({suppressed:true}),lead({inquiry:'review'}),lead({inquiry:'clear'}),lead({reserved:true}),lead({day:14}),lead({day:1}),lead({sent:false}),lead({version:'old'})];
 const emails=[];assert.equal(marketingReady({...env,LEAD_CAMPAIGNS_ENABLED:'false'}),false);await deliverMarketing({...env,LEAD_CAMPAIGNS_ENABLED:'false'},mailer(emails));assert.equal(outbox(sql).length,0);
 const result=await deliverMarketing(env,mailer(emails));assert.equal(result.accepted,1);assert.deepEqual(emails.map(e=>e.payload.to[0]),[good.email]);assert.equal(outbox(sql).length,1);assert.equal(outbox(sql)[0].day,2);
 const message=emails[0].payload;assert.match(message.text,/https:\/\/stehovani\.zvladnem\.to\/#voucher=/);assert.match(message.text,/Odhlášení:/);assert.match(message.headers['List-Unsubscribe'],/https:\/\/zvladnem\.to\/api\/marketing\/unsubscribe\//);assert.equal(message.headers['List-Unsubscribe-Post'],'List-Unsubscribe=One-Click');assert.ok(!bad.some(x=>x.email===message.to[0]));
 await deliverMarketing(env,mailer(emails));assert.equal(emails.length,1);assert.ok(sql.prepare('SELECT checked_at FROM lead_marketing_runs').get());
});
test('TEST 2/4/7/13 steps for both services and languages; never catch up missed days',async t=>{
 const {sql,env,lead}=fixture(t);const emails=[];
 for(const day of [2,4,7,13]){
  const row=lead({day,service:day%2?'clearance':'moving',language:day===4||day===13?'en':'cs'});
  await deliverMarketing(env,mailer(emails));assert.equal(emails.at(-1).payload.to[0],row.email);assert.equal(outbox(sql).find(o=>o.lead_id===row.id).day,day);
 }
 assert.equal(emails.length,4);assert.match(emails[1].payload.text,/stehovani\.zvladnem\.to\/en\//);assert.match(emails[3].payload.text,/vyklizeni\.zvladnem\.to\/en\//);
 lead({day:5});await deliverMarketing(env,mailer(emails));assert.equal(emails.length,4);
});
test('TEST retry idempotency, immutable content, edit/pause and immediate recheck',async t=>{
 const {sql,env,lead}=fixture(t);const row=lead(),emails=[];
 await deliverMarketing(env,async(url,opts)=>{emails.push({key:opts.headers['Idempotency-Key'],body:opts.body});return new Response('{}',{status:503})});
 sql.prepare("UPDATE lead_marketing_outbox SET last_attempt=datetime('now','-60 minutes')").run();
 await deliverMarketing(env,async(url,opts)=>{emails.push({key:opts.headers['Idempotency-Key'],body:opts.body});return Response.json({id:'TEST'})});assert.deepEqual(emails[0],emails[1]);
 const next=lead({service:'clearance'});sql.prepare("INSERT INTO lead_campaign_drafts(id,title,service,language,state,steps_json,updated_by) VALUES('clearance-cs','TEST','clearance','cs','paused',?,'TEST')").run(JSON.stringify(campaigns.clearance.cs.emails));
 await deliverMarketing(env,async()=>assert.fail('paused campaign sent'));
 sql.prepare("UPDATE lead_campaign_drafts SET state='ready',steps_json=?,revision=2 WHERE id='clearance-cs'").run(JSON.stringify(campaigns.clearance.cs.emails.map(s=>s.day===2?{...s,subject:'TEST upravený'}:s)));
 const changed=[];await deliverMarketing(env,mailer(changed));assert.equal(changed[0].payload.subject,'TEST upravený');assert.equal(changed[0].payload.to[0],next.email);
 const duplicate=lead({email:row.email,service:'clearance'});await deliverMarketing(env,async()=>assert.fail('duplicate email'));
});
test('TEST unsubscribe GET safe, invalid token rejected, one-click POST globally stops sending, repeat allowed',async t=>{
 const {sql,env,lead}=fixture(t);const row=lead();const token=await unsubscribeToken(env,row.id),url='https://zvladnem.to/api/marketing/unsubscribe/'+token;
 assert.equal((await worker.fetch(new Request(url),env)).status,200);assert.equal(sql.prepare('SELECT count(*) n FROM lead_email_suppressions').get().n,0);
 const post=(u=url)=>worker.fetch(new Request(u,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'List-Unsubscribe=One-Click'}),env);
 assert.equal((await post(url.slice(0,-1)+(url.endsWith('0')?'1':'0'))).status,400);assert.equal((await post()).status,200);assert.equal((await post()).status,200);
 assert.ok(sql.prepare('SELECT consent_revoked_at FROM lead_email_contacts').get().consent_revoked_at);assert.equal(sql.prepare('SELECT count(*) n FROM lead_email_suppressions').get().n,1);
 await deliverMarketing(env,async()=>assert.fail('sent after unsubscribe'));
});
test('TEST admin sees real active default campaigns, custom drafts not automatic, provider acceptance not delivered',async t=>{
 const {sql,env,lead}=fixture(t);lead();const admin={role:'admin',subject:'TEST'};
 const get=()=>marketingAdmin(new Request('https://unit.example/api/portal/marketing/campaigns'),env,admin).then(r=>r.json());
 const first=await get();assert.equal(first.sending_enabled,true);assert.equal(first.campaigns.filter(c=>c.active).length,4);assert.equal(first.campaigns.find(c=>c.id==='moving-cs').eligible_contacts,1);
 const emails=[];await deliverMarketing(env,mailer(emails));const next=await get();assert.equal(next.delivery.accepted,1);assert.ok(next.last_run);assert.equal(next.delivery.delivered,undefined);
});
