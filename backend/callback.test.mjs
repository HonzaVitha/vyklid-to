import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import worker,{normalizeInquiry,PRIVACY_VERSION} from './worker.mjs';
import {deliverNotifications} from './notifications.mjs';
import {portal} from './portal.mjs';
import {BEHAVIOR_POLICY,noTest} from './behavior.mjs';

const origin='https://callback.example';
const post=(path,data)=>new Request(origin+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(data)});
const submit=(env,x)=>worker.fetch(post('/api/inquiries',x),env);
const payload=(changes={})=>({callback:true,service:'clearance',name:'TEST 01',phone:'+420 000 000 001',language:'cs',privacy_ack:true,privacy_version:PRIVACY_VERSION,website:'',request_key:crypto.randomUUID(),...changes});
function setup(t){
 const sql=new DatabaseSync(':memory:');
 t.after(()=>sql.close());
 const root=new URL('./migrations/',import.meta.url);
 for(const file of readdirSync(root).sort())sql.exec(readFileSync(new URL(file,root),'utf8'));
 const DB={sql,prepare(query){
  const stmt=sql.prepare(query);let args=[];
  return {bind(...values){args=values;return this;},first(){return stmt.get(...args)||null;},all(){return {results:stmt.all(...args)};},run(){return {meta:stmt.run(...args)};}};
 },async batch(statements){
  sql.exec('BEGIN');try{const results=statements.map(s=>s.run());sql.exec('COMMIT');return results;}catch(error){sql.exec('ROLLBACK');throw error;}
 }};
 return {DB,INQUIRIES_ENABLED:'true',INTAKE_PROTECTION:'guard',INTAKE_GUARD_SECRET:'test'.repeat(10),PRIVACY_URL:'/privacy.html',
  METRICS_ENABLED:'true',METRICS_DETAIL_ENABLED:'true',MAIL_API_KEY:'test',MAIL_FROM:'TEST <test@example.com>',OPERATOR_EMAIL:'operator@example.com'};
}
async function session(env,age=true){
 const response=await worker.fetch(post('/api/inquiry-session',{}),env);
 assert.equal(response.status,201);
 if(age)env.DB.sql.exec('UPDATE intake_guard_sessions SET issued_ms=issued_ms-3000 WHERE request_key IS NULL');
 return (await response.json()).token;
}
const stats={analytics_consent:true,analytics_policy:BEHAVIOR_POLICY,analytics_mode:'live',analytics_source:'paid',ad_scope:'cost-v1',ad_channel:'google_ads'};

test('TEST callback accepts only the phone request contract and uses real protection',async t=>{
 const env=setup(t);
 const health=async vars=>(await worker.fetch(new Request(origin+'/api/health'),vars)).json();
 assert.equal((await health(env)).callback_enabled,true);
 assert.equal((await health({...env,INQUIRIES_ENABLED:'false'})).callback_enabled,false);
 for(const update of [{privacy_ack:false},{privacy_version:'old'},{service:'flat'},{service:'garden'},{language:'fr'},{phone:'123'},{name:''},{name:'123'},{name:'TEST\nHeader'},
  {locality:'unreviewed'},{email:'test@example.com'},{voucher_code:'TEST'},{price:200},{manual_photo_quote:true},{photos:['TEST']},{marketing_consent:true},{address:'TEST 1'}]){
  assert.throws(()=>normalizeInquiry(payload(update)),JSON.stringify(update));
 }
 assert.equal((await submit(env,payload())).status,400);
 assert.equal((await submit(env,payload({guard_token:crypto.randomUUID()}))).status,403);
 assert.equal((await submit(env,payload({website:'TEST'}))).status,400);
 assert.equal(env.DB.prepare('SELECT count(*) n FROM inquiries').first().n,0);
});

for(const service of ['moving','clearance'])test('TEST '+service+' callback: operator only, no estimated price, admin, deduplication, separate TEST lead',async t=>{
 const env=setup(t),{DB}=env;
 const x=payload({...stats,service,language:'en',name:'TEST01 <b>name</b>',locality:'trebon',guard_token:await session(env)});
 const res=await submit(env,x);
 assert.equal(res.status,201);
 const saved=await res.json();
 assert.equal(saved.review_pending,false);assert.equal(saved.new_inquiry,true);
 const retry=await submit(env,{...x,language:'cs'});
 assert.equal(retry.status,200);assert.equal((await retry.json()).new_inquiry,false);
 assert.equal((await submit(env,{...x,phone:'+420 000 000 002'})).status,409);
 const duplicate=await submit(env,{...x,request_key:crypto.randomUUID(),guard_token:await session(env)});
 assert.equal((await duplicate.json()).inquiry_id,saved.inquiry_id);
 const rows=DB.prepare('SELECT * FROM inquiries').all().results;
 assert.equal(rows.length,1);const [row]=rows;
 assert.equal(row.email,null);assert.equal(row.postcode,'');assert.equal(row.timing,'');assert.equal(row.phone,'+420000000001');
 assert.equal(row.marketing_consent,0);assert.equal(row.pricing_version,'callback-v1');assert.equal(row.attribution_json,'{}');
 assert.equal(DB.prepare('SELECT count(*) n FROM inquiries i WHERE '+noTest).first().n,0);
 assert.deepEqual(JSON.parse(row.scope_json),{quote_mode:'callback',locality:'trebon',locality_name:'Třeboň',language:'en'});
 const metrics=DB.prepare('SELECT * FROM daily_behavior_metrics').all().results;
 assert.equal(metrics.length,1);assert.equal(metrics[0].mode,'qa');assert.equal(metrics[0].total,1);assert.equal(metrics[0].service,service);
 assert.equal(DB.prepare('SELECT count(*) n FROM lead_email_contacts').first().n,0);
 assert.equal(DB.prepare('SELECT count(*) n FROM notification_outbox').first().n,1);
 const messages=[];
 const transport=async(url,options)=>{messages.push(JSON.parse(options.body));return Response.json({id:'mock-id'});};
 await deliverNotifications(env,transport);await deliverNotifications(env,transport);
 assert.equal(messages.length,1);
 const [message]=messages;
 assert.deepEqual(message.to,[env.OPERATOR_EMAIL]);assert.match(message.subject,/TEST – nevolat/);
 for(const body of [message.text,message.html]){
  for(const re of [/Žádost o zavolání/,/Třeboň/,/angličtina/,/\+420000000001/,service==='moving'?/Stěhování/:/Vyklízení/])assert.match(body,re);
  assert.doesNotMatch(body,/Kč|undefined|NaN|PSČ/);
 }
 assert.doesNotMatch(message.html,/<b>name/);
 const admin={role:'admin',subject:'TEST-admin'};
 const list=()=>portal(new Request(origin+'/api/portal/inquiries'),env,admin);
 const [display]=(await (await list()).json()).inquiries;
 assert.equal(display.estimate_min_czk,null);assert.equal(display.estimate_max_czk,null);assert.equal(display.pricing_version,'callback-v1');
 assert.equal((await portal(new Request(origin+'/api/portal/inquiries'),env,{role:'partner',partner_id:'TEST-A'})).status,404);
 const convert=()=>portal(post('/api/portal/jobs/create',{id:saved.inquiry_id,commission:'standard20',price_czk:9000,confirmed_total:9000}),env,admin);
 assert.equal((await convert()).status,201);assert.equal((await convert()).status,409);
 assert.equal(DB.prepare('SELECT fee_czk FROM partner_jobs').first().fee_czk,1800);
 assert.equal((await (await list()).json()).inquiries.length,0);
});

test('TEST callback quarantines a fast request and releases only one operator notification',async t=>{
 const env=setup(t),{DB}=env;
 const x=payload({...stats,guard_token:await session(env,false)});
 assert.equal((await (await submit(env,x)).json()).review_pending,true);
 assert.equal(DB.prepare('SELECT count(*) n FROM notification_outbox').first().n,0);
 assert.equal(DB.prepare('SELECT count(*) n FROM daily_behavior_metrics').first().n,0);
 const admin={role:'admin',subject:'TEST-admin'};
 const [row]=(await (await portal(new Request(origin+'/api/portal/review'),env,admin)).json()).inquiries;
 assert.equal(row.estimate_min_czk,null);assert.equal(row.estimate_max_czk,null);
 assert.equal((await portal(post('/api/portal/review/decide',{id:row.id,decision:'clear',evidence:'TEST – checked'}),env,admin)).status,200);
 assert.deepEqual(DB.prepare('SELECT kind FROM notification_outbox').all().results.map(r=>r.kind),['operator']);
});

test('TEST callback remains unmeasured without consent, outbox failure rolls back the guard and lead',async t=>{
 const env=setup(t),{DB}=env;
 const x=payload({guard_token:await session(env)});
 DB.sql.exec("CREATE TRIGGER reject_outbox BEFORE INSERT ON notification_outbox BEGIN SELECT RAISE(FAIL,'TEST failure'); END");
 assert.equal((await submit(env,x)).status,503);
 assert.equal(DB.prepare('SELECT count(*) n FROM inquiries').first().n,0);
 assert.equal(DB.prepare('SELECT request_key FROM intake_guard_sessions').first().request_key,null);
 DB.sql.exec('DROP TRIGGER reject_outbox');
 assert.equal((await submit(env,x)).status,201);
 assert.equal(DB.prepare('SELECT count(*) n FROM daily_behavior_metrics').first().n,0);
 assert.equal(DB.prepare('SELECT attribution_json FROM inquiries').first().attribution_json,'{}');
});

test('TEST simulated live callback accepts an opt-in channel once and never exposes a price',async t=>{
 const env=setup(t),{DB}=env;
 const x=payload({...stats,name:'Simulovaná osoba',guard_token:await session(env)});
 assert.equal((await submit(env,x)).status,201);
 assert.equal((await submit(env,x)).status,200);
 const row=DB.prepare('SELECT note,attribution_json FROM inquiries').first();
 assert.equal(row.note,null);
 assert.deepEqual(JSON.parse(row.attribution_json),{scope:'cost-v1',channel:'google_ads'});
 assert.equal(DB.prepare("SELECT total FROM daily_behavior_metrics WHERE mode='live'").first().total,1);
 const messages=[];
 await deliverNotifications(env,async(url,options)=>{messages.push(JSON.parse(options.body));return Response.json({id:'simulated'});});
 assert.equal(messages.length,1);assert.match(messages[0].subject,/Žádost o zavolání/);
 assert.doesNotMatch(messages[0].text,/nevolat|Kč|undefined|NaN|PSČ/);
});
