import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import worker,{normalizeInquiry,PRIVACY_VERSION} from './worker.mjs';
import {deliverReviews,profile} from './reviews.mjs';

import {noTest,testInquiry,unmarkedSQL} from './inquiry-kind.mjs';

test('TEST D1 GLOB patterns fit 50 bytes and distinguish Czech words from tags',t=>{
 const predicates=noTest+' AND '+unmarkedSQL('p.id','p.company_name','p.email');
 const patterns=[...predicates.matchAll(/GLOB '([^']+)'/g)];
 assert.equal(patterns.length,18);
 for(const [,pattern] of patterns)assert.ok(Buffer.byteLength(pattern,'utf8')<=50);
 const sql=new DatabaseSync(':memory:');
 t.after(()=>sql.close());
 const stmt=sql.prepare("SELECT "+noTest+" AS live FROM (SELECT ? note,'{}' scope_json,'Klient' name,'a@example.invalid' email) i");
 for(const note of ['regál','Přesun regálu','REGÁL','židle','atest','žtest','TESTíček','čreg','stůl']){
  assert.equal(stmt.get(note).live,1,note);assert.equal(testInquiry({note}),false,note);
 }
 for(const note of ['TEST','×TEST','÷REG','reg÷',' TEST×','[TEST]','TEST01','RETEST 01','REG-10']){
  assert.equal(stmt.get(note).live,0,note);assert.equal(testInquiry({note}),true,note);
 }
});

const origin='https://vyklizeni.zvladnem.to';
const counts=(env,base=origin,method='GET')=>worker.fetch(new Request(base+'/api/completed-counts',{method}),env);
function setup(t){
 // Simulate deployment in memory only. Any unexpected network access fails.
 const original=globalThis.SEO_PRODUCTION;
 globalThis.SEO_PRODUCTION=true;
 const sql=new DatabaseSync(':memory:');
 t.after(()=>{sql.close();if(original===undefined)delete globalThis.SEO_PRODUCTION;else globalThis.SEO_PRODUCTION=original;});
 const root=new URL('./migrations/',import.meta.url);
 for(const file of readdirSync(root).sort())sql.exec(readFileSync(new URL(file,root),'utf8'));
 const DB={sql,prepare(query){
  const stmt=sql.prepare(query);let args=[];
  return {bind(...values){args=values;return this;},first(){return stmt.get(...args)||null;},all(){return {results:stmt.all(...args)};},run(){return {meta:stmt.run(...args)};}};
 },async batch(statements){
  sql.exec('BEGIN');try{const results=statements.map(s=>s.run());sql.exec('COMMIT');return results;}catch(error){sql.exec('ROLLBACK');throw error;}
 }};
 return {DB,PORTALS_ENABLED:'true',INQUIRIES_ENABLED:'true',INTAKE_PROTECTION:'guard',INTAKE_GUARD_SECRET:'test'.repeat(10),PRIVACY_URL:'/privacy.html',
  MAIL_API_KEY:'test',MAIL_FROM:'TEST <test@example.com>',OPERATOR_EMAIL:'operator@example.com'};
}
function seed({DB:{sql}},id,changes={}){
 const row={service:'flat',name:'Simulovaná osoba',email:'client'+id+'@ukazka.example',partner:'p'+id,company:'Dodavatel',status:'done',state:'clear',note:null,
  sent:true,scope:{review_request:'v1'},evidence:'Potvrzeno telefonicky',...changes};
 sql.prepare(`INSERT INTO partners(id,company_name,email,status,contract_accepted_at)
  VALUES(?,?,?,'approved',CURRENT_TIMESTAMP)`).run(row.partner,row.company,'company'+id+'@ukazka.example');
 sql.prepare(`INSERT INTO inquiries(id,request_key,service,postcode,scope_json,estimate_min_czk,estimate_max_czk,pricing_version,name,phone,email,timing,note)
  VALUES(?,?,?,'37901',?,10000,11000,'mock',?,'+420000000000',?,'week',?)`).run(id,id,row.service,JSON.stringify(row.scope),row.name,row.email,row.note);
 sql.prepare(`INSERT INTO partner_jobs(id,inquiry_id,status,partner_id,completed_at) VALUES(?,?,?,?,CURRENT_TIMESTAMP)`).run(id,id,row.status,row.partner);
 if(row.evidence)sql.prepare("INSERT INTO job_events(id,job_id,actor_subject,event_type,detail_json) VALUES(?,?,'admin','customer_confirmation_verified',?)").run(id,id,JSON.stringify({evidence:row.evidence}));
 if(row.sent)sql.prepare("INSERT INTO notification_outbox(inquiry_id,kind,sent_at) VALUES(?,'customer',CURRENT_TIMESTAMP)").run(id);
 if(row.state!=='clear')sql.prepare('UPDATE inquiries SET spam_state=? WHERE id=?').run(row.state,id);
}

test('TEST reviews require a separate affirmative choice, email and a production host',async t=>{
 const env=setup(t);
 const x={service:'flat',size:15,fill:1,floor:0,elevator:'none',carry:0,address:'TEST 1',postcode:'37901',name:'TEST 02',phone:'+420000000002',email:'mock@ukazka.example',timing:'week',privacy_ack:true,privacy_version:PRIVACY_VERSION};
 for(const value of [undefined,false,1,'true'])assert.equal(normalizeInquiry({...x,review_request:value}).scope.review_request,undefined);
 assert.equal(normalizeInquiry({...x,review_request:true}).scope.review_request,'v1');
 assert.equal(normalizeInquiry({...x,review_request:true,manual_photo_quote:true}).scope.review_request,'v1');
 assert.equal(normalizeInquiry({...x,review_request:true,analytics_mode:'qa'}).scope.review_request,undefined);
 for(const email of ['',null,'not-valid','a@b.c;d'])assert.throws(()=>normalizeInquiry({...x,email,review_request:true}));
 assert.throws(()=>normalizeInquiry({...x,callback:true,service:'moving',review_request:true}));
 const health=async base=>(await (await worker.fetch(new Request(base+'/api/health'),env)).json()).review_requests_enabled;
 assert.equal(await health(origin),true);
 assert.equal(await health('https://staging.workers.dev'),false);
 const post=(host,path,data)=>worker.fetch(new Request(host+path,{method:'POST',headers:{Origin:host,'Content-Type':'application/json'},body:JSON.stringify(data)}),env);
 const payload={...x,review_request:true,request_key:crypto.randomUUID()};
 assert.equal((await post('https://staging.workers.dev','/api/inquiries',payload)).status,400);
 const guard=await (await post(origin,'/api/inquiry-session',{})).json();
 env.DB.sql.exec('UPDATE intake_guard_sessions SET issued_ms=issued_ms-3000');
 assert.equal((await post(origin,'/api/inquiries',{...payload,guard_token:guard.token})).status,201);
 const record=env.DB.prepare('SELECT scope_json,marketing_consent FROM inquiries').first();
 assert.equal(JSON.parse(record.scope_json).review_request,'v1');assert.equal(record.marketing_consent,0);
 assert.equal(env.DB.prepare('SELECT count(*) n FROM lead_email_contacts').first().n,0);
});

test('TEST verified completion count is a single cached number, excludes TEST/REG and unconfirmed work',async t=>{
 const env=setup(t);
 assert.deepEqual(await (await counts(env)).json(),{completed:0});
 seed(env,'01',{note:'test nosnosti',scope:{test_context:'prose-v1'}});seed(env,'02',{status:'archive',service:'moving'});
 for(const [index,row] of [{status:'confirm'},{status:'new'},{evidence:null},{status:'archive',evidence:'x'},{state:'review'},{state:'rejected'},
  {company:'REG Partner'},{partner:'TEST-mail-partner'},{name:'TEST01'},{note:'test nosnosti'},{note:'RETEST 01'},{scope:{test_context:'qa-v1'}},{note:'REG - ověření'},{email:'someone+test-02@ukazka.example'},{service:'garden'}].entries())seed(env,'x'+index,row);
 env.DB.sql.exec("INSERT INTO job_events SELECT 'second','02',actor_subject,event_type,created_at,detail_json FROM job_events WHERE id='02'");
 for(const domain of ['https://zvladnem.to','https://stehovani.zvladnem.to',origin]){
  const res=await counts(env,domain);
  assert.equal(res.status,200);assert.deepEqual(await res.json(),{completed:2});
  assert.match(res.headers.get('Cache-Control'),/public, max-age=300/);assert.equal(res.headers.get('X-Robots-Tag'),'noindex');
 }
 for(const domain of ['https://preview.workers.dev','http://zvladnem.to','https://zvladnem.to:8443'])assert.equal((await counts(env,domain)).status,404);
 assert.equal((await counts(env,origin,'POST')).status,405);
 assert.equal((await counts({...env,DB:{}})).status,503);
 globalThis.SEO_PRODUCTION=false;assert.equal((await counts(env)).status,404);
});

test('TEST review requests select only opted-in confirmed customers, once per job across concurrent runs',async t=>{
 const env=setup(t),{DB}=env;
 seed(env,'a',{service:'moving',scope:{review_request:'v1',language:'en'}});
 seed(env,'b',{status:'archive',note:'test zařízení',scope:{review_request:'v1',test_context:'prose-v1'}});
 for(const [index,x] of [{scope:{}},{scope:{review_request:'old'}},{status:'confirm'},{evidence:null},{name:'TEST 04'},{partner:'REG-Dummy'},
  {note:'REG-123'},{note:'test zařízení'},{note:'RETEST 01'},{state:'review'},{sent:false},{email:null},{email:env.OPERATOR_EMAIL},{scope:{quote_mode:'callback',review_request:'v1'}},
  {email:'blocked@ukazka.example'},{email:'hidden@ukazka.example'}].entries())seed(env,'x'+index,x);
 DB.sql.exec("INSERT INTO lead_email_suppressions(email,reason,actor_subject) VALUES('blocked@ukazka.example','manual','admin')");
 DB.sql.exec("INSERT INTO lead_email_contacts(id,email,service,language,source,is_test) VALUES('1','hidden@ukazka.example','moving','en','popup',1)");
 const sent=[];
 const send=async(url,{headers,body})=>{sent.push({url,headers,...JSON.parse(body)});return Response.json({id:'simulated'});};
 await deliverReviews({...env,PORTALS_ENABLED:'false'},send);assert.equal(sent.length,0);
 await Promise.all([deliverReviews(env,send),deliverReviews(env,send)]);await deliverReviews(env,send);
 assert.deepEqual(sent.map(x=>x.to[0]).sort(),['clienta@ukazka.example','clientb@ukazka.example']);
 assert.equal(new Set(sent.map(x=>x.headers['Idempotency-Key'])).size,2);
 for(const item of sent){
  const en=item.to[0].startsWith('clienta');
  for(const body of [item.html,item.text]){
   assert.ok(body.includes(profile));assert.match(body,en?/praise and criticism/:/pochvalu i připomínky/);
   assert.doesNotMatch(body,/sleva|voucher|utm_|client[a-z]@|Simulovaná/);
  }
  assert.equal(item.url,'https://api.resend.com/emails');
 }
 assert.ok(readFileSync(new URL('../stehovani.html',import.meta.url),'utf8').includes(profile));
 assert.equal(DB.prepare("SELECT count(*) n FROM job_events WHERE event_type='review_request_accepted'").first().n,2);
});

test('TEST review request is hourly only and ambiguous delivery never triggers blind retry',async t=>{
 const env=setup(t),{DB}=env;seed(env,'one');
 let calls=0;
 t.mock.method(globalThis,'fetch',async()=>{calls++;throw Error('TEST provider timeout')});
 const run=async cron=>{const tasks=[];await worker.scheduled({cron},env,{waitUntil:p=>tasks.push(p)});await Promise.all(tasks)};
 await run('* * * * *');assert.equal(calls,0);
 await run('0 * * * *');await run('0 * * * *');assert.equal(calls,1);
 assert.equal(DB.prepare("SELECT count(*) n FROM job_events WHERE event_type='review_request_check_required'").first().n,1);
});
