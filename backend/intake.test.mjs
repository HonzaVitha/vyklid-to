import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import worker,{normalizeInquiry,PRIVACY_VERSION} from './worker.mjs';
import {deliverNotifications,inquirySummary} from './notifications.mjs';
import {PHONE_PATTERN,normalizePhone,postcodeError} from '../validation.js';
import {postalCodes} from '../postal-codes.js';

test('office clearance and optional cleaning stay consistent in both languages',()=>{
 const x=normalizeInquiry(payload({service:'house',size:24,business:true,cleaning:true,combined:true,carry:0}));
 const row={...x,scope_json:JSON.stringify(x.scope),estimate_min_czk:x.quote.min_czk,estimate_max_czk:x.quote.max_czk};
 assert.match(inquirySummary(row),/Vyklízení kanceláří/);
 assert.match(inquirySummary(row),/Následný úklid/);
 assert.doesNotMatch(inquirySummary(row),/vzdálenost k vozidlu|Vyklízení domu/);
 assert.match(inquirySummary(row,'en'),/Office clearance/);
 assert.match(inquirySummary(row,'en'),/Cleaning afterwards/);
});
function database(beforeTenPhotos=false){
 const sql=new DatabaseSync(':memory:');
 for(const name of readdirSync(new URL('./migrations/',import.meta.url)).sort().filter(n=>!beforeTenPhotos||n!=='0105_ten_private_photos.sql'))sql.exec(readFileSync(new URL('./migrations/'+name,import.meta.url),'utf8'));
 const db={sql,prepare(query){let args=[];const stmt={bind(...a){args=a;return stmt;},async first(){return sql.prepare(query).get(...args)||null;},async all(){return {results:sql.prepare(query).all(...args)};},async run(){return {meta:{changes:Number(sql.prepare(query).run(...args).changes)}};},runSync(){return sql.prepare(query).run(...args);}};return stmt;},async batch(statements){sql.exec('BEGIN');try{const results=statements.map(s=>({meta:{changes:Number(s.runSync().changes)}}));sql.exec('COMMIT');return results;}catch(e){sql.exec('ROLLBACK');throw e;}}};
 return db;
}
const payload=(changes={})=>({service:'flat',size:15,fill:1,floor:3,elevator:'small',carry:1,locality:'trebon',address:'TEST ulice 1, Třeboň',postcode:'37901',name:'TEST 01',phone:'+420 000 000 001',email:'test01@example.com',timing:'specific',date:'2099-01-15',note:'TEST – neprovádět zakázku',privacy_ack:true,privacy_version:PRIVACY_VERSION,request_key:crypto.randomUUID(),turnstile_token:'unit-test-token',...changes});
const environment=DB=>({DB,INQUIRIES_ENABLED:'true',TURNSTILE_SECRET:'unit-only',TURNSTILE_SITE_KEY:'unit-only',PRIVACY_URL:'/privacy.html',MAIL_API_KEY:'unit-only',MAIL_FROM:'TEST <test@example.com>',OPERATOR_EMAIL:'operator@example.com'});
const request=(x,changes={})=>new Request('https://preprod.example/api/inquiries',{method:'POST',headers:{Origin:'https://preprod.example','Content-Type':'application/json','CF-Connecting-IP':'192.0.2.1',...changes},body:JSON.stringify(x)});
const proof=()=>Response.json({success:true,hostname:'preprod.example',action:'inquiry'});
const count=(db,table)=>db.sql.prepare('SELECT count(*) AS n FROM '+table).get().n;

test('all migrations apply together without replacing legacy jobs',()=>{const db=database();assert.equal(count(db,'jobs'),0);assert.equal(count(db,'partner_jobs'),0);db.sql.close();});
test('normalization rejects dates, wrong access and unsupported services',()=>{
 assert.throws(()=>normalizeInquiry(payload({date:'2099-02-31'})));
 assert.throws(()=>normalizeInquiry(payload({date:'2000-01-01'})));
 assert.throws(()=>normalizeInquiry(payload({phone:'hello'})));
 assert.throws(()=>normalizeInquiry(payload({privacy_version:'old'})));
 assert.throws(()=>normalizeInquiry(payload({floor:99})));
 assert.throws(()=>normalizeInquiry(payload({service:'clean'})));
 assert.equal(normalizeInquiry(payload()).phone,'+420000000001');
});
test('phone validation works with HTML Unicode sets and rejects short or malformed numbers',()=>{
 const htmlPattern=new RegExp('^(?:'+PHONE_PATTERN+')$','v');
 for(const phone of ['123','+420123456','12345678','1234567890123456','123abc456789','123+456789','()()()()()']){
  assert.throws(()=>normalizePhone(phone),phone);assert.throws(()=>normalizeInquiry(payload({phone})),phone);
 }
 assert.equal(htmlPattern.test('123'),false);
 for(const phone of ['777 123 456','+420 (777) 123-456','+49 151 12345678']){
  assert.equal(htmlPattern.test(phone),true);assert.ok(normalizePhone(phone));
 }
});
test('postal checks use locality data, preserve multiple codes and permit manual locations',()=>{
 assert.match(postcodeError('praha-1','370 01'),/Praha 1/);
 assert.throws(()=>normalizeInquiry(payload({locality:'praha-1',postcode:'37001'})),/PSČ/);
 assert.throws(()=>normalizeInquiry(payload({locality:'trebon',postcode:'11000'})),/PSČ/);
 assert.equal(postcodeError('praha-1','110 00'),'');
 assert.equal(postcodeError('ceske-budejovice','370 01'),'');
 assert.equal(postcodeError('trebon','379 01'),'');
 assert.equal(postcodeError('','37001'),'');
 assert.equal(postcodeError('praha-barrandov','15200'),'');
 assert.match(postcodeError('praha-barrandov','37001'),/PSČ/);
 const locations=JSON.parse(readFileSync(new URL('../locations.json',import.meta.url),'utf8')).locations;
 assert.equal(Object.keys(postalCodes).length,locations.length);
 for(const place of locations)for(const code of postalCodes[place.id].codes)assert.equal(postcodeError(place.id,code),'');
});
test('invalid contact and contradictory locality never persist or invoke spam verification',async t=>{
 const db=database();t.after(()=>db.sql.close());let verifications=0;
 t.mock.method(globalThis,'fetch',async()=>{verifications++;return proof();});
 for(const changes of [{phone:'123'},{locality:'praha-1',postcode:'37001'}])assert.equal((await worker.fetch(request(payload(changes)),environment(db))).status,400);
 assert.equal(verifications,0);assert.equal(count(db,'inquiries'),0);assert.equal(count(db,'notification_outbox'),0);
});
test('real SQL intake commits an inquiry and both outbox rows; retries and new-tab duplicates converge',async t=>{
 const db=database(),env=environment(db);t.after(()=>db.sql.close());let verifications=0;
 t.mock.method(globalThis,'fetch',async()=>{verifications++;return proof();});
 const x=payload();const first=await worker.fetch(request(x),env);assert.equal(first.status,201);const accepted=await first.json();
 assert.equal(count(db,'inquiries'),1);assert.equal(count(db,'notification_outbox'),2);
 const retry=await worker.fetch(request({...x,turnstile_token:''}),env);assert.equal(retry.status,200);assert.equal((await retry.json()).inquiry_id,accepted.inquiry_id);assert.equal(verifications,1);
 const duplicate=await worker.fetch(request({...x,request_key:crypto.randomUUID()}),env);assert.equal(duplicate.status,200);assert.equal((await duplicate.json()).inquiry_id,accepted.inquiry_id);
 assert.equal(count(db,'inquiries'),1);assert.equal(count(db,'notification_outbox'),2);assert.equal(count(db,'intake_requests'),2);
 const changed=await worker.fetch(request({...x,note:'different'}),env);assert.equal(changed.status,409);
});
test('outbox failure rolls back the inquiry',async t=>{
 const db=database();t.after(()=>db.sql.close());db.sql.exec("CREATE TRIGGER reject_outbox BEFORE INSERT ON notification_outbox BEGIN SELECT RAISE(FAIL,'unit failure'); END");t.mock.method(globalThis,'fetch',proof);
 const result=await worker.fetch(request(payload()),environment(db));assert.equal(result.status,503);assert.equal(count(db,'inquiries'),0);assert.equal(count(db,'intake_requests'),0);
});

test('English preference persists, customer mail is English, operator mail stays Czech and language changes deduplicate',async t=>{
 const db=database(),env=environment(db);t.after(()=>db.sql.close());t.mock.method(globalThis,'fetch',proof);
 const x=payload({language:'en',name:'TEST EN 01',locality:'praha-1',postcode:'11000',address:'TEST street, Prague',note:'TEST only – do not arrange work'});
 const response=await worker.fetch(request(x),env);assert.equal(response.status,201);const accepted=await response.json();
 assert.equal(JSON.parse(db.sql.prepare('SELECT scope_json FROM inquiries').get().scope_json).language,'en');
 const retry=await worker.fetch(request({...x,language:'cs',turnstile_token:''}),env);assert.equal((await retry.json()).inquiry_id,accepted.inquiry_id);
 const duplicate=await worker.fetch(request({...x,language:'cs',request_key:crypto.randomUUID()}),env);assert.equal((await duplicate.json()).inquiry_id,accepted.inquiry_id);assert.equal(count(db,'inquiries'),1);
 const messages=[];await deliverNotifications(env,async(_url,options)=>{messages.push(JSON.parse(options.body));return Response.json({id:'test-'+messages.length});});
 assert.equal(messages.length,2);
 const customer=messages.find(x=>x.to[0]===env.OPERATOR_EMAIL?false:true),operator=messages.find(x=>x.to[0]===env.OPERATOR_EMAIL);
 assert.match(customer.subject,/Thank you for your enquiry/);assert.ok(customer.subject.includes(accepted.inquiry_id));
 for(const part of ['Enquiry reference: '+accepted.inquiry_id,'Flat clearance','Prague 1','Postcode: 11000','Preferred timing: Specific date','Job address: TEST street, Prague','Estimated price:','CZK','non-binding'])assert.ok(customer.text.includes(part),part);
 assert.doesNotMatch(customer.text,/Děkujeme|Přízemí|Vyklízení|Kč/);
 assert.match(operator.text,/Jazyk komunikace: angličtina/);assert.match(operator.text,/Číslo poptávky/);assert.ok(operator.subject.includes(accepted.inquiry_id));
});

test('English moving summaries describe both access points and extras; invalid language is rejected',()=>{
 assert.throws(()=>normalizeInquiry(payload({language:'de'})),/jazyk/);
 const data=normalizeInquiry(payload({language:'en',service:'moving',rooms:2,vehicle:'van',km:150,from:{floor:3,lift:0,carry:1},to:{floor:0,lift:2,carry:0},from_address:'TEST pickup',to_address:'TEST delivery',extras:['Balení věcí']}));
 assert.deepEqual(data.scope.from,{floor:3,lift:0});assert.deepEqual(data.scope.to,{floor:0,lift:2});
 const result=inquirySummary({...data,inquiry_id:'TEST-EN',scope_json:JSON.stringify(data.scope),estimate_min_czk:data.quote.min_czk,estimate_max_czk:data.quote.max_czk,preferred_date:data.date,created_at:'2099-01-01',pricing_version:data.quote.pricing_version},'en');
 for(const part of ['Pickup address: TEST pickup','Delivery address: TEST delivery','floor 3','ground floor','150 km','Number of rooms: 2','Vehicle: Van','Packing belongings','CZK'])assert.ok(result.includes(part),part);
 assert.doesNotMatch(result,/carrying distance/);
});
test('optional email creates only operator notification; moving accepts unknown distance with an estimate',async t=>{
 const db=database();t.after(()=>db.sql.close());t.mock.method(globalThis,'fetch',proof);
 const x=payload({service:'moving',rooms:2,vehicle:'large',km:null,from:{floor:2,lift:0,carry:1},to:{floor:0,lift:2,carry:0},from_address:'TEST Třeboň',to_address:'TEST Praha',email:'',extras:['Balení věcí']});
 const response=await worker.fetch(request(x),environment(db));assert.equal(response.status,201);assert.equal(count(db,'notification_outbox'),1);
 const row=db.sql.prepare('SELECT * FROM inquiries').get();assert.ok(row.estimate_min_czk>0);assert.match(row.scope_json,/from_address/);assert.equal(JSON.parse(row.scope_json).rooms,2);assert.equal(row.pricing_version,'moving-rooms-v4');
});
test('origin, body limits, honeypot and Turnstile host/action reject unwanted submissions',async t=>{
 const db=database();t.after(()=>db.sql.close());const env=environment(db);
 assert.equal((await worker.fetch(request(payload(),{Origin:'https://attacker.example'}),env)).status,403);
 assert.equal((await worker.fetch(request(payload({note:'x'.repeat(17000)})),env)).status,413);
 assert.equal((await worker.fetch(request(payload({website:'spam'})),env)).status,400);
 t.mock.method(globalThis,'fetch',async()=>Response.json({success:true,hostname:'attacker.example',action:'inquiry'}));
 assert.equal((await worker.fetch(request(payload()),env)).status,403);
 assert.equal(count(db,'inquiries'),0);
});
test('atomic hourly IP limit blocks excessive attempts',async t=>{
 const db=database();t.after(()=>db.sql.close());t.mock.method(globalThis,'fetch',async()=>Response.json({success:false}));
 for(let i=0;i<30;i++)assert.equal((await worker.fetch(request(payload()),environment(db))).status,403);
 const result=await worker.fetch(request(payload()),environment(db));assert.equal(result.status,429);assert.equal(count(db,'inquiries'),0);
});
test('provider outage never loses the inquiry; retries deliver both full notifications',async t=>{
 const db=database();t.after(()=>db.sql.close());t.mock.method(globalThis,'fetch',proof);const env=environment(db);
 await worker.fetch(request(payload()),env);
 await deliverNotifications(env,async()=>new Response('{}',{status:429}));
 assert.equal(count(db,'inquiries'),1);assert.equal(db.sql.prepare('SELECT count(*) n FROM notification_outbox WHERE sent_at IS NULL').get().n,2);
 // Definite rejection remains retryable after long outages and more than ten attempts.
 db.sql.exec("UPDATE notification_outbox SET attempts=30,created_at=datetime('now','-30 days'),last_attempt=NULL,next_attempt=NULL");
 const bodies=[];await deliverNotifications(env,async(_url,options)=>{bodies.push(JSON.parse(options.body));assert.match(options.headers['Idempotency-Key'],/^inquiry\//);return Response.json({id:'resend-unit-'+bodies.length});});
 assert.equal(bodies.length,2);assert.equal(db.sql.prepare('SELECT count(*) n FROM notification_outbox WHERE sent_at IS NOT NULL AND provider_id IS NOT NULL').get().n,2);
 const operator=bodies.find(b=>b.to[0]==='operator@example.com');assert.match(operator.text,/TEST ulice 1/);assert.match(operator.text,/Vyklízení bytu/);assert.match(operator.text,/3\. patro/);assert.match(operator.text,/2099-01-15/);assert.match(operator.subject,/TEST 01/);
 assert.ok(bodies.find(b=>b.to[0]==='test01@example.com').text.includes('\n\n'));assert.ok(!bodies[0].text.includes('\\n'));
 await deliverNotifications(env,async()=>{throw Error('must not resend');});
});
test('ambiguous outcome retries under same key, but past provider idempotency window is retained for review',async t=>{
 const db=database();t.after(()=>db.sql.close());t.mock.method(globalThis,'fetch',proof);const env=environment(db);await worker.fetch(request(payload({email:''})),env);
 const keys=[];const unavailable=async(_url,options)=>{keys.push(options.headers['Idempotency-Key']);throw Error('network timeout');};
 await deliverNotifications(env,unavailable);db.sql.exec('UPDATE notification_outbox SET last_attempt=NULL,next_attempt=NULL');await deliverNotifications(env,unavailable);assert.equal(keys[0],keys[1]);
 db.sql.exec("UPDATE notification_outbox SET last_attempt=NULL,next_attempt=NULL,first_attempt=datetime('now','-25 hours')");
 let sends=0;await deliverNotifications(env,async()=>{sends++;return Response.json({id:'unexpected'});});assert.equal(sends,0);assert.equal(db.sql.prepare('SELECT needs_review FROM notification_outbox').get().needs_review,1);assert.equal(count(db,'inquiries'),1);
});
test('staff APIs stay inaccessible without explicit enablement and Access identity',async()=>{const result=await worker.fetch(new Request('https://preprod.example/api/portal/inquiries'),{});assert.equal(result.status,401);});
test('operator summary translates partial furnishing values into understandable labels',async t=>{
 const db=database();t.after(()=>db.sql.close());t.mock.method(globalThis,'fetch',proof);
 await worker.fetch(request(payload({fill:0.65,email:''})),environment(db));
 const row=db.sql.prepare('SELECT id AS inquiry_id,* FROM inquiries').get();
 assert.match(inquirySummary(row),/Zaplněnost: Částečně vybavené/);
 row.scope_json=JSON.stringify({...JSON.parse(row.scope_json),fill:0.35});
 assert.match(inquirySummary(row),/Zaplněnost: Téměř prázdné/);
});
test('one damaged notification is retained for review without blocking another inquiry',async t=>{
 const db=database();t.after(()=>db.sql.close());t.mock.method(globalThis,'fetch',proof);const env=environment(db);
 await worker.fetch(request(payload({email:''})),env);await worker.fetch(request(payload({email:'',name:'TEST 02',phone:'+420000000002'})),env);
 db.sql.prepare("UPDATE inquiries SET scope_json='invalid' WHERE name='TEST 01'").run();
 let sends=0;await deliverNotifications(env,async()=>{sends++;return Response.json({id:'provider-valid'})});
 assert.equal(sends,1);assert.equal(count(db,'inquiries'),2);assert.equal(db.sql.prepare('SELECT count(*) n FROM notification_outbox WHERE needs_review=1').get().n,1);
});


test('private photos join the atomic intake; duplicate retry never creates extra files, and only operator gets attachments',async t=>{
 const {TEST_JPEG}=await import('./test-photo-fixture.mjs'),db=database(),env={...environment(db),PHOTOS_ENABLED:'true'};
 t.after(()=>db.sql.close());t.mock.method(globalThis,'fetch',proof);
 const x=payload({photos:[TEST_JPEG,TEST_JPEG]});
 assert.equal((await worker.fetch(request(x),environment(db))).status,400);
 const first=await worker.fetch(request(x),env);assert.equal(first.status,201);const accepted=await first.json();
 assert.equal(count(db,'inquiry_photos'),2);assert.equal(count(db,'inquiries'),1);assert.equal(count(db,'notification_outbox'),2);
 const retry=await worker.fetch(request({...x,turnstile_token:''}),env);assert.equal((await retry.json()).inquiry_id,accepted.inquiry_id);
 const alias=await worker.fetch(request({...x,request_key:crypto.randomUUID()}),env);assert.equal((await alias.json()).inquiry_id,accepted.inquiry_id);assert.equal(count(db,'inquiry_photos'),2);
 const scope=db.sql.prepare('SELECT scope_json FROM inquiries').get().scope_json;assert.equal(JSON.parse(scope).photo_count,2);assert.ok(!scope.includes(TEST_JPEG));
 const messages=[];await deliverNotifications(env,async(_url,options)=>{messages.push(JSON.parse(options.body));return Response.json({id:'photo-test-'+messages.length});});
 assert.equal(messages.length,2);
 const operator=messages.find(x=>x.to[0]===env.OPERATOR_EMAIL),customer=messages.find(x=>x.to[0]!==env.OPERATOR_EMAIL);
 assert.equal(operator.attachments.length,2);assert.equal(operator.attachments[0].filename,'foto-1.jpg');assert.equal(customer.attachments,undefined);
 assert.ok(!customer.text.includes(TEST_JPEG));assert.ok(!operator.text.includes(TEST_JPEG));
});
test('TEST: widened photo migration preserves existing attachments and supports 10 atomically with operator mail only',async t=>{
 const {TEST_JPEG}=await import('./test-photo-fixture.mjs'),db=database(true),env={...environment(db),PHOTOS_ENABLED:'true'};
 t.after(()=>db.sql.close());t.mock.method(globalThis,'fetch',proof);
 const prior=await worker.fetch(request(payload({photos:[TEST_JPEG,TEST_JPEG]})),env);
 assert.equal(prior.status,201);
 const original=db.sql.prepare('SELECT * FROM inquiry_photos ORDER BY ordinal').all();
 db.sql.exec(readFileSync(new URL('./migrations/0105_ten_private_photos.sql',import.meta.url),'utf8'));
 assert.deepEqual(db.sql.prepare('SELECT * FROM inquiry_photos ORDER BY ordinal').all(),original);
 assert.equal(db.sql.prepare('PRAGMA foreign_key_check').all().length,0);
 const tag='x'.repeat(65000);const binary=atob(TEST_JPEG);
 // Valid structural JPEG with application data: ten copies exceed the previous 600 kB request cap.
 const large=btoa(binary.slice(0,2)+'\xff\xe1'+String.fromCharCode((tag.length+2)>>8,(tag.length+2)&255)+tag+binary.slice(2));
 const data=payload({name:'TEST 10 photos',phone:'+420000000010',photos:Array(10).fill(large)});
 assert.ok(JSON.stringify(data).length>600000);
 const result=await worker.fetch(request(data),env);assert.equal(result.status,201);
 const {inquiry_id}=await result.json();
 assert.equal(db.sql.prepare('SELECT count(*) n FROM inquiry_photos WHERE inquiry_id=?').get(inquiry_id).n,10);
 assert.equal((await worker.fetch(request({...data,photos:Array(11).fill(TEST_JPEG),request_key:crypto.randomUUID()}),env)).status,400);
 assert.throws(()=>db.sql.prepare('INSERT INTO inquiry_photos(inquiry_id,ordinal,content_b64) VALUES (?,?,?)').run(inquiry_id,11,TEST_JPEG));
 const messages=[];await deliverNotifications(env,async(_url,options)=>{messages.push(JSON.parse(options.body));return Response.json({id:'photo-test-'+messages.length})});
 const ten=messages.find(m=>m.attachments?.length===10);assert.ok(ten);assert.equal(ten.attachments.at(-1).filename,'foto-10.jpg');
 assert.ok(messages.filter(m=>m.to[0]!==env.OPERATOR_EMAIL).every(m=>m.attachments===undefined));
});
test('TEST: manual photo-only quotes require email and photos, store pending status, and never send a price or invoke AI',async t=>{
 const {TEST_JPEG}=await import('./test-photo-fixture.mjs'),db=database();t.after(()=>db.sql.close());t.mock.method(globalThis,'fetch',proof);
 let ai=0;const env={...environment(db),PHOTOS_ENABLED:'true',PHOTO_ESTIMATE_ENABLED:'false',AI:{run:async()=>{ai++;throw Error('AI forbidden in this test')}}};
 const flat=payload({manual_photo_quote:true,photos:Array(10).fill(TEST_JPEG),size:undefined,fill:undefined});
 assert.equal((await worker.fetch(request({...flat,email:''}),env)).status,400);
 assert.equal((await worker.fetch(request({...flat,photos:[]}),env)).status,400);
 assert.equal((await worker.fetch(request({...flat,photo_estimate:{}}),env)).status,400);
 assert.equal((await worker.fetch(request(flat),env)).status,201);
 const moving=payload({service:'moving',manual_photo_quote:true,photos:[TEST_JPEG],size:undefined,fill:undefined,from:{floor:0,lift:0},to:{floor:1,lift:1},km:30,from_address:'TEST Třeboň',to_address:'TEST České Budějovice',name:'TEST moving',phone:'+420000000011',email:'moving@example.com',language:'en'});
 assert.equal((await worker.fetch(request(moving),env)).status,201);
 const rows=db.sql.prepare('SELECT * FROM inquiries').all();assert.equal(rows.length,2);
 for(const row of rows){const scope=JSON.parse(row.scope_json);assert.equal(scope.quote_mode,'manual_photos');assert.equal(scope.size,undefined);assert.equal(scope.fill,undefined);assert.equal(row.pricing_version,'manual-photo-v1');assert.equal(row.estimate_min_czk,0);assert.equal(row.estimate_max_czk,0);}
 const mails=[];await deliverNotifications(env,async(_url,options)=>{mails.push(JSON.parse(options.body));return Response.json({id:'manual-test-'+mails.length})});
 assert.equal(mails.length,4);assert.equal(ai,0);
 assert.equal(mails.filter(m=>m.subject.startsWith('Nacenit fotografie')).length,2);
 assert.ok(mails.every(m=>!m.text.includes('0–0')&&!m.text.includes('undefined')&&!m.text.includes('Orientační cena:')&&!m.text.includes('Estimated price:')));
 assert.ok(mails.some(m=>m.to[0]==='moving@example.com'&&m.text.includes('No price has been set')&&m.attachments===undefined));
 assert.equal(mails.filter(m=>m.attachments?.length===10).length,1);
 const {portal}=await import('./portal.mjs');
 const response=await portal(new Request('https://preprod.example/api/portal/inquiries'),env,{role:'admin',subject:'test'});
 assert.equal(response.status,200);assert.ok((await response.json()).inquiries.every(r=>r.pricing_version==='manual-photo-v1'&&r.estimate_min_czk===null&&r.estimate_max_czk===null));
});
test('failure to store a photo rolls the entire inquiry and notification outbox back',async t=>{
 const {TEST_JPEG}=await import('./test-photo-fixture.mjs'),db=database(),env={...environment(db),PHOTOS_ENABLED:'true'};
 t.after(()=>db.sql.close());t.mock.method(globalThis,'fetch',proof);
 db.sql.exec("CREATE TRIGGER reject_photo BEFORE INSERT ON inquiry_photos BEGIN SELECT RAISE(FAIL,'unit'); END");
 assert.equal((await worker.fetch(request(payload({photos:[TEST_JPEG]})),env)).status,503);
 assert.equal(count(db,'inquiries'),0);assert.equal(count(db,'notification_outbox'),0);assert.equal(count(db,'inquiry_photos'),0);
});
test('first-party aggregate conversions are counted once only for a newly accepted consented inquiry',async t=>{
 const {METRICS_POLICY}=await import('./metrics.mjs'),db=database(),env={...environment(db),METRICS_ENABLED:'true'};
 t.after(()=>db.sql.close());t.mock.method(globalThis,'fetch',proof);
 const x=payload({analytics_policy:METRICS_POLICY,analytics_consent:true});
 assert.equal((await worker.fetch(request(x),env)).status,201);
 assert.equal((await worker.fetch(request({...x,turnstile_token:''}),env)).status,200);
 assert.equal((await worker.fetch(request({...x,request_key:crypto.randomUUID()}),env)).status,200);
 assert.equal((await worker.fetch(request(payload({name:'TEST 02',analytics_consent:false})),env)).status,201);
 assert.equal(db.sql.prepare("SELECT total FROM daily_metrics WHERE event='generate_lead'").get().total,1);
 const metric=(event,consent=true)=>new Request('https://preprod.example/api/metrics',{method:'POST',headers:{Origin:'https://preprod.example','Content-Type':'application/json','CF-Connecting-IP':'192.0.2.1'},body:JSON.stringify({event,service:'moving',analytics_consent:consent,analytics_policy:METRICS_POLICY,email:'private-not-saved'})});
 assert.equal((await worker.fetch(metric('page_view'),env)).status,200);
 assert.equal((await worker.fetch(metric('generate_lead'),env)).status,400);
 assert.equal((await worker.fetch(metric('page_view',false),env)).status,400);
 assert.equal(db.sql.prepare("SELECT total FROM daily_metrics WHERE event='page_view'").get().total,1);
 assert.deepEqual(db.sql.prepare('PRAGMA table_info(daily_metrics)').all().map(x=>x.name),['day','event','service','total']);
});

test('ten simulated TEST enquiries (five moving, five clearance) commit and route twenty mocked notifications',async t=>{
 const db=database(),env=environment(db);t.after(()=>db.sql.close());
 let verifications=0;
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  assert.equal(url,'https://challenges.cloudflare.com/turnstile/v0/siteverify');
  assert.equal(options.body.get('response'),'unit-test-token');verifications++;return proof();
 });
 const regions=[['trebon','37901','Třeboň'],['praha-1','11000','Praha 1'],['ceske-budejovice','37001','České Budějovice']];
 const clearance=[['flat',15,1],['item',2.5,1],['house',24,0.65],['cellar',6,1.5],['flat',34,0.35]];
 const accepted=[];
 for(let i=0;i<10;i++){
  const n=String(i+1).padStart(2,'0'), [locality,postcode,city]=regions[i%3];
  const service=i<5?'moving':clearance[i-5][0];
  const scope=i<5?{rooms:i+1,vehicle:i%2?'large':'van',km:15+i*40,from:{floor:i,lift:i%3},to:{floor:0,lift:2},from_address:'TEST nakládka '+city,to_address:'TEST vykládka Třeboň',extras:i%2?['Balení věcí']:[]}:
    {size:clearance[i-5][1],fill:clearance[i-5][2],floor:i-5,elevator:'small',carry:i%4,address:'TEST vyklízení '+city};
  const x=payload({...scope,service,locality,postcode,name:'TEST '+n,phone:'+420 000 000 '+String(i+1).padStart(3,'0'),email:'test-reg'+n+'@example.com',note:'TEST '+n+' – neprovádět zakázku',language:i===4||i===9?'en':'cs'});
  const response=await worker.fetch(request(x),env);
  assert.equal(response.status,201,'TEST '+n);const result=await response.json();assert.equal(result.new_inquiry,true);
  accepted.push({id:result.inquiry_id,email:x.email,service});
 }
 assert.equal(verifications,10);assert.equal(count(db,'inquiries'),10);assert.equal(count(db,'notification_outbox'),20);
 assert.equal(new Set(accepted.map(a=>a.id)).size,10);
 assert.equal(db.sql.prepare("SELECT count(*) n FROM inquiries WHERE service='moving'").get().n,5);
 const messages=[];
 for(let i=0;i<2;i++)await deliverNotifications(env,async(_url,options)=>{
  messages.push(JSON.parse(options.body));return Response.json({id:'sim-'+messages.length});
 });
 assert.equal(messages.length,20);
 for(const a of accepted){
  const row=db.sql.prepare('SELECT service,estimate_min_czk,estimate_max_czk FROM inquiries WHERE id=?').get(a.id);
  assert.equal(row.service,a.service);assert.ok(row.estimate_min_czk>0);assert.ok(row.estimate_max_czk>=row.estimate_min_czk);
  const related=messages.filter(m=>m.subject.includes(a.id));
  assert.equal(related.length,2);
  assert.equal(related.filter(m=>m.to[0]===env.OPERATOR_EMAIL&&m.reply_to===a.email).length,1);
  assert.equal(related.filter(m=>m.to[0]===a.email&&m.reply_to===env.OPERATOR_EMAIL).length,1);
 }
 assert.equal(db.sql.prepare('SELECT count(*) n FROM notification_outbox WHERE sent_at IS NOT NULL AND provider_id IS NOT NULL').get().n,20);
});

test('failed or missing proof on a new request creates no inquiry or notification',async t=>{
 const db=database(),env=environment(db);t.after(()=>db.sql.close());let verifications=0;
 t.mock.method(globalThis,'fetch',async()=>{verifications++;return Response.json({success:false,'error-codes':['invalid-input-response']});});
 assert.equal((await worker.fetch(request(payload({turnstile_token:''})),env)).status,400);
 assert.equal((await worker.fetch(request(payload()),env)).status,403);
 assert.equal(verifications,1);assert.equal(count(db,'inquiries'),0);assert.equal(count(db,'notification_outbox'),0);
});

const guardEnv=db=>({...environment(db),INTAKE_PROTECTION:'guard',INTAKE_GUARD_SECRET:'unit-only-32-byte-secret-no-production',TURNSTILE_SECRET:undefined,TURNSTILE_SITE_KEY:undefined});
const sessionRequest=(origin='https://preprod.example')=>new Request('https://preprod.example/api/inquiry-session',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','CF-Connecting-IP':'192.0.2.1'},body:'{}'});
async function newSession(env){
 const res=await worker.fetch(sessionRequest(),env);assert.equal(res.status,201);const result=await res.json();assert.ok(result.token);return result.token;
}
test('first-party guard accepts five distinct moving and five clearance TEST enquiries without external verification; twenty mocked mail receipts',async t=>{
 const db=database(),env=guardEnv(db);t.after(()=>db.sql.close());
 let clock=Date.now();t.mock.method(Date,'now',()=>clock);
 t.mock.method(globalThis,'fetch',async()=>{throw Error('must not call external verification');});
 const regions=[['trebon','37901','Třeboň'],['praha-1','11000','Praha 1'],['ceske-budejovice','37001','České Budějovice']];
 const clearance=[['flat',15,1],['item',2.5,1],['house',24,0.65],['cellar',6,1.5],['flat',34,0.35]];
 const accepted=[];
 for(let i=0;i<10;i++){
  const n=String(i+1).padStart(2,'0'), [locality,postcode,city]=regions[i%3];
  const service=i<5?'moving':clearance[i-5][0];
  const scope=i<5?{rooms:i+1,vehicle:i%2?'large':'van',km:15+i*40,from:{floor:i,lift:i%3},to:{floor:0,lift:2},from_address:'TEST nakládka '+city,to_address:'TEST vykládka Třeboň',extras:i%2?['Balení věcí']:[]}:
    {size:clearance[i-5][1],fill:clearance[i-5][2],floor:i-5,elevator:'small',carry:i%4,address:'TEST vyklízení '+city};
  const guard_token=await newSession(env);clock+=3000;
  const x=payload({...scope,service,locality,postcode,name:'TEST '+n,phone:'+420 000 000 '+String(i+1).padStart(3,'0'),email:'test-guard'+n+'@example.com',note:'TEST '+n+' – neprovádět zakázku',language:i===4||i===9?'en':'cs',turnstile_token:undefined,guard_token});
  const response=await worker.fetch(request(x),env);
  assert.equal(response.status,201,'TEST '+n);const result=await response.json();assert.equal(result.new_inquiry,true);assert.equal(result.review_pending,false);
  accepted.push({id:result.inquiry_id,email:x.email,service});
 }
 assert.equal(count(db,'inquiries'),10);assert.equal(count(db,'notification_outbox'),20);
 assert.equal(new Set(accepted.map(a=>a.id)).size,10);
 assert.equal(db.sql.prepare("SELECT count(*) n FROM inquiries WHERE service='moving'").get().n,5);
 const messages=[];
 for(let i=0;i<2;i++)await deliverNotifications(env,async(_url,options)=>{
  messages.push(JSON.parse(options.body));return Response.json({id:'sim-guard-'+messages.length});
 });
 assert.equal(messages.length,20);
 for(const a of accepted){
  const row=db.sql.prepare('SELECT service,spam_state,estimate_min_czk,estimate_max_czk FROM inquiries WHERE id=?').get(a.id);
  assert.equal(row.service,a.service);assert.equal(row.spam_state,'clear');assert.ok(row.estimate_min_czk>0);assert.ok(row.estimate_max_czk>=row.estimate_min_czk);
  const related=messages.filter(m=>m.subject.includes(a.id));assert.equal(related.length,2);
  assert.equal(related.filter(m=>m.to[0]===env.OPERATOR_EMAIL&&m.reply_to===a.email).length,1);
  assert.equal(related.filter(m=>m.to[0]===a.email&&m.reply_to===env.OPERATOR_EMAIL).length,1);
 }
 assert.equal(db.sql.prepare('SELECT count(*) n FROM notification_outbox WHERE sent_at IS NOT NULL AND provider_id IS NOT NULL').get().n,20);
});

test('guard fails closed with missing setup, cross-origin, unknown, expired and replayed tokens; legitimate retries deduplicate',async t=>{
 const db=database(),env=guardEnv(db);t.after(()=>db.sql.close());let clock=Date.now();t.mock.method(Date,'now',()=>clock);
 t.mock.method(globalThis,'fetch',async()=>{throw Error('unexpected external verification');});
 const health=async settings=>(await (await worker.fetch(new Request('https://preprod.example/api/health'),settings)).json());
 assert.equal((await health(env)).intake_protection,'guard');assert.equal((await health(env)).inquiries_enabled,true);assert.equal((await health(env)).turnstile_site_key,null);
 assert.equal((await health({...env,INTAKE_GUARD_SECRET:''})).inquiries_enabled,false);
 assert.equal((await health({...env,INTAKE_PROTECTION:'unexpected'})).inquiries_enabled,false);
 assert.equal((await worker.fetch(sessionRequest('https://attacker.example'),env)).status,403);
 assert.equal((await worker.fetch(sessionRequest(),{...env,INTAKE_GUARD_SECRET:''})).status,503);
 assert.equal((await worker.fetch(request(payload({guard_token:undefined})),env)).status,400);
 assert.equal((await worker.fetch(request(payload({guard_token:crypto.randomUUID()})),env)).status,403);
 const expired=await newSession(env);clock+=3*3600000;
 assert.equal((await worker.fetch(request(payload({guard_token:expired})),env)).status,403);
 const token=await newSession(env);clock+=3000;
 assert.equal((await worker.fetch(request(payload({guard_token:token,website:'trap'})),env)).status,400);
 assert.equal(count(db,'inquiries'),0);assert.equal(count(db,'notification_outbox'),0);
 const x=payload({guard_token:token});const first=await worker.fetch(request(x),env);assert.equal(first.status,201);
 const accepted=await first.json();
 const retry=await worker.fetch(request({...x,guard_token:undefined}),env);assert.equal(retry.status,200);assert.equal((await retry.json()).inquiry_id,accepted.inquiry_id);
 assert.equal((await worker.fetch(request({...x,request_key:crypto.randomUUID(),name:'TEST 02'}),env)).status,403);
 assert.equal(count(db,'inquiries'),1);assert.equal(count(db,'notification_outbox'),2);
});

test('suspicious guard submissions are quarantined without mail or supplier job; deliberate review atomically releases exactly two emails',async t=>{
 const db=database(),env=guardEnv(db);t.after(()=>db.sql.close());let clock=Date.now();t.mock.method(Date,'now',()=>clock);
 const guard_token=await newSession(env);
 const x=payload({guard_token,note:'TEST https://example.com/a https://example.com/b https://example.com/c'});
 const response=await worker.fetch(request(x),env);
 assert.equal(response.status,201);const accepted=await response.json();assert.equal(accepted.review_pending,true);
 const row=db.sql.prepare('SELECT spam_state,spam_reasons FROM inquiries WHERE id=?').get(accepted.inquiry_id);assert.equal(row.spam_state,'review');assert.deepEqual(JSON.parse(row.spam_reasons),['quick_submission','many_links']);
 assert.equal(count(db,'notification_outbox'),0);assert.equal(count(db,'partner_jobs'),0);
 assert.throws(()=>db.sql.prepare("INSERT INTO notification_outbox(inquiry_id,kind) VALUES(?,'operator')").run(accepted.inquiry_id),/awaiting review/);
 const {portal}=await import('./portal.mjs');
 const staff={role:'admin',subject:'test-admin'};
 const list=await portal(new Request('https://preprod.example/api/portal/inquiries'),env,staff);assert.equal((await list.json()).inquiries.length,0);
 const create=new Request('https://preprod.example/api/portal/jobs/create',{method:'POST',headers:{Origin:'https://preprod.example','Content-Type':'application/json'},body:JSON.stringify({id:accepted.inquiry_id,price_czk:10000,fee_czk:1000})});
 assert.equal((await portal(create,env,staff)).status,409);
 const retry=await worker.fetch(request({...x,guard_token:undefined}),env);assert.equal((await retry.json()).review_pending,true);assert.equal(count(db,'notification_outbox'),0);
 await db.prepare("UPDATE inquiries SET spam_state='clear' WHERE id=? AND spam_state='review'").bind(accepted.inquiry_id).run();
 assert.equal(count(db,'notification_outbox'),2);
 await db.prepare("UPDATE inquiries SET spam_state='clear' WHERE id=? AND spam_state='review'").bind(accepted.inquiry_id).run();
 assert.equal(count(db,'notification_outbox'),2);
 const messages=[];await deliverNotifications(env,async(_url,options)=>{messages.push(JSON.parse(options.body));return Response.json({id:'release-'+messages.length});});
 assert.equal(messages.length,2);
});

test('guard global notification budget quarantines otherwise ordinary valid data and retains it without emails',async t=>{
 const db=database(),env=guardEnv(db);t.after(()=>db.sql.close());let clock=Date.now();t.mock.method(Date,'now',()=>clock);
 const guard_token=await newSession(env);clock+=3000;
 db.sql.prepare("INSERT INTO intake_rate_limits(bucket,count,expires_at) VALUES (?,30,datetime('now','+1 hour'))").run('guard:notification:global:'+Math.floor(clock/3600000));
 const response=await worker.fetch(request(payload({guard_token})),env);assert.equal(response.status,201);assert.equal((await response.json()).review_pending,true);
 assert.equal(count(db,'inquiries'),1);assert.equal(count(db,'notification_outbox'),0);
 assert.deepEqual(JSON.parse(db.sql.prepare('SELECT spam_reasons FROM inquiries').get().spam_reasons),['notification_budget']);
});

test('concurrent reuse of the same first-party session cannot create a second distinct inquiry',async t=>{
 const db=database(),env=guardEnv(db);t.after(()=>db.sql.close());let clock=Date.now();t.mock.method(Date,'now',()=>clock);
 const guard_token=await newSession(env);clock+=3000;
 const a=payload({guard_token,name:'TEST A'}),b=payload({guard_token,name:'TEST B',phone:'+420000000002',email:'testb@example.com'});
 const results=await Promise.all([worker.fetch(request(a),env),worker.fetch(request(b),env)]);
 assert.equal(results.filter(x=>x.status===201).length,1);assert.equal(count(db,'inquiries'),1);assert.equal(count(db,'notification_outbox'),2);
});

test('first-party guard fails closed on transaction failure and preserves unspent session and zero notifications',async t=>{
 const db=database(),env=guardEnv(db);t.after(()=>db.sql.close());let clock=Date.now();t.mock.method(Date,'now',()=>clock);
 const guard_token=await newSession(env);clock+=3000;
 db.sql.exec("CREATE TRIGGER reject_guard_outbox BEFORE INSERT ON notification_outbox BEGIN SELECT RAISE(FAIL,'unit'); END");
 assert.equal((await worker.fetch(request(payload({guard_token})),env)).status,503);
 assert.equal(count(db,'inquiries'),0);assert.equal(count(db,'notification_outbox'),0);
 assert.equal(db.sql.prepare('SELECT request_key FROM intake_guard_sessions').get().request_key,null);
});

test('full TEST chain: 5+5 guard intake, private photos, 20 mocked notifications, partner offers and simulated commissions without drafts',async t=>{
 const {portal}=await import('./portal.mjs');
 const {TEST_JPEG}=await import('./test-photo-fixture.mjs');
 const {METRICS_POLICY}=await import('./metrics.mjs');
 const db=database(),env={...environment(db),INTAKE_PROTECTION:'guard',INTAKE_GUARD_SECRET:'unit-only-guard-key-32-characters-long',PHOTOS_ENABLED:'true',METRICS_ENABLED:'true'};
 t.after(()=>db.sql.close());
 let clock=Date.now();t.mock.method(Date,'now',()=>clock);
 const admin={subject:'TEST-admin',role:'admin',partner_id:null};
 const pa={subject:'TEST-partner-A',role:'partner',partner_id:'TEST-A'};
 const pb={subject:'TEST-partner-B',role:'partner',partner_id:'TEST-B'};
 for(const p of [pa,pb]){
  db.sql.prepare("INSERT INTO partners(id,company_name,email,status,contract_accepted_at) VALUES (?,?,?,'approved',CURRENT_TIMESTAMP)").run(p.partner_id,p.partner_id,p.partner_id+'@example.com');
 }
 const call=(actor,path,data)=>portal(new Request('https://preprod.example/api/portal/'+path,{method:data?'POST':'GET',headers:{Origin:'https://preprod.example','Content-Type':'application/json'},...(data?{body:JSON.stringify(data)}:{})}),env,actor);
 assert.equal((await worker.fetch(new Request('https://preprod.example/staff'),env)).status,401);
 assert.equal((await worker.fetch(new Request('https://preprod.example/staff.js'),env)).status,401);
 const ids=[];
 for(let i=0;i<10;i++){
  const n=String(i+1).padStart(2,'0'),moving=i<5;
  const guard_token=await newSession(env);clock+=3000;
  const x=payload({name:'TEST chain '+n,phone:'+420 000 100 '+String(i+1).padStart(3,'0'),email:'test-chain-'+n+'@example.com',note:'TEST '+n+' – neprovádět zakázku',guard_token,turnstile_token:undefined,photos:i===0||i===5?[TEST_JPEG]:[],analytics_consent:i%2===0,analytics_policy:METRICS_POLICY,analytics_source:i<5?'magazine':'google',...(moving?{service:'moving',rooms:i+1,vehicle:i%2?'large':'van',km:10*i,from:{floor:i,lift:i%3},to:{floor:0,lift:2},from_address:'TEST Třeboň',to_address:'TEST Praha'}:{})});
  const response=await worker.fetch(request(x),env);assert.equal(response.status,201,n);const accepted=await response.json();assert.equal(accepted.review_pending,false);ids.push(accepted.inquiry_id);
 }
 const mails=[];for(let i=0;i<2;i++)await deliverNotifications(env,async(_url,options)=>{mails.push(JSON.parse(options.body));return Response.json({id:'sim-'+mails.length});});
 assert.equal(mails.length,20);assert.equal(mails.filter(m=>m.attachments?.length).length,2);
 assert.equal(count(db,'inquiry_photos'),2);
 assert.equal(db.sql.prepare("SELECT sum(total) n FROM daily_source_metrics WHERE event='generate_lead'").get().n,5);
 assert.equal((await (await call(admin,'inquiries')).json()).inquiries.length,10);
 assert.equal((await call(pa,'inquiries')).status,404);
 for(const [i,id] of ids.entries()){
  const price=9000+i*500,fee=1500;
  const create=await call(admin,'jobs/create',{id,price_czk:price,fee_czk:fee});assert.equal(create.status,201);const job=(await create.json()).id;
  assert.equal((await call(admin,'jobs/create',{id,price_czk:price,fee_czk:fee})).status,409);
  assert.equal((await call(pa,'jobs/offer',{id:job,partner_id:pa.partner_id,revision:0})).status,403);
  assert.equal((await call(admin,'jobs/offer',{id:job,partner_id:pa.partner_id,revision:0})).status,200);
  assert.equal((await call(admin,'jobs/offer',{id:job,partner_id:pb.partner_id,revision:1})).status,200);
  const offered=(await (await call(pa,'jobs')).json()).jobs.find(x=>x.id===job);
  for(const key of ['name','email','phone','scope_json','note'])assert.equal(offered[key],null,key);
  assert.equal((await call(admin,'jobs/confirm',{id:job,customer_confirmation_verified:true,evidence:'TEST before acceptance'})).status,409);
  assert.equal((await call(pa,'jobs/accept',{id:job})).status,200);
  assert.equal((await call(pb,'jobs/accept',{id:job})).status,409);
  const mine=(await (await call(pa,'jobs')).json()).jobs.find(x=>x.id===job);
  assert.match(mine.name,/TEST chain/);assert.match(mine.note,/neprovádět/);
  assert.equal((await (await call(pb,'jobs')).json()).jobs.some(x=>x.id===job),false);
  assert.equal((await call(pb,'jobs/complete',{id:job})).status,409);
  assert.equal((await call(pa,'jobs/complete',{id:job})).status,200);
  assert.equal((await call(admin,'jobs/confirm',{id:job,customer_confirmation_verified:false,evidence:'TEST'})).status,400);
  assert.equal((await call(admin,'jobs/confirm',{id:job,customer_confirmation_verified:true,evidence:'TEST customer confirmed'})).status,200);
  assert.equal((await call(admin,'jobs/confirm',{id:job,customer_confirmation_verified:true,evidence:'TEST repeated'})).status,409);
 }
 assert.equal(count(db,'partner_jobs'),10);
 assert.equal(count(db,'commission_invoices'),0);
 assert.equal(db.sql.prepare("SELECT sum(fee_czk) total FROM partner_jobs WHERE status='done'").get().total,15000);
 assert.equal(db.sql.prepare("SELECT count(*) n FROM job_offers WHERE status='closed'").get().n,10);
 assert.equal((await (await call(pb,'invoices')).json()).invoices.length,0);
 assert.equal((await (await call(pa,'invoices')).json()).invoices.length,0);
 assert.equal((await call(pa,'operations')).status,404);
 const ops=await (await call(admin,'operations')).json();assert.equal(ops.summary.review_count,0);assert.equal(ops.summary.mail_delayed,0);assert.equal(ops.sources.reduce((a,x)=>a+x.total,0),5);
});

test('operator review requires evidence, records an audit and never releases a rejected enquiry',async t=>{
 const {portal}=await import('./portal.mjs');
 const db=database(),env={...environment(db),INTAKE_PROTECTION:'guard',INTAKE_GUARD_SECRET:'unit-only-guard-key-32-characters-long'};t.after(()=>db.sql.close());
 const admin={subject:'TEST-admin',role:'admin'},partner={role:'partner',partner_id:'TEST-none'};
 const req=(id,decision,evidence)=>new Request('https://preprod.example/api/portal/review/decide',{method:'POST',headers:{Origin:'https://preprod.example','Content-Type':'application/json'},body:JSON.stringify({id,decision,evidence})});
 const tokens=await Promise.all([newSession(env),newSession(env)]);
 const ids=[];for(let i=0;i<2;i++){const res=await worker.fetch(request(payload({name:'TEST review '+i,email:'review'+i+'@example.com',guard_token:tokens[i]})),env);assert.equal(res.status,201);const x=await res.json();assert.equal(x.review_pending,true);ids.push(x.inquiry_id);}
 assert.equal((await portal(req(ids[0],'clear','TEST evidence'),env,partner)).status,403);
 assert.equal((await portal(req(ids[0],'clear',''),env,admin)).status,400);
 assert.equal((await portal(req(ids[0],'clear','TEST verified'),env,admin)).status,200);
 assert.equal((await portal(req(ids[0],'clear','TEST verified'),env,admin)).status,409);
 assert.equal((await portal(req(ids[1],'rejected','TEST spam'),env,admin)).status,200);
 assert.equal((await portal(req(ids[1],'clear','TEST retry'),env,admin)).status,409);
 assert.equal(count(db,'inquiry_review_events'),2);assert.equal(count(db,'notification_outbox'),2);
});

test('actual Access JWT verification gates private staff pages and server roles; forged or wrong audience fails',async t=>{
 const db=database();t.after(()=>db.sql.close());
 const env={...environment(db),PORTALS_ENABLED:'true',ACCESS_TEAM:'test-access-team',ACCESS_AUD:'test-audience'};
 db.sql.prepare("INSERT INTO portal_users(subject,role) VALUES (?,'admin')").run('TEST-subject');
 const keys=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
 const jwk=await crypto.subtle.exportKey('jwk',keys.publicKey);jwk.kid='TEST-key';
 let certStatus=200,certNetworkError=false;
 t.mock.method(globalThis,'fetch',async(url,options)=>{assert.equal(url,'https://test-access-team.cloudflareaccess.com/cdn-cgi/access/certs');assert.equal(options?.redirect,'manual','Compatible with the deployed 2026-12-10 Workers runtime; never follow redirects');if(certNetworkError)throw new TypeError('TEST network failure');if(certStatus!==200)return new Response(null,{status:certStatus,headers:{Location:'https://untrusted.example/certs'}});return Response.json({keys:[jwk]});});
 const encode=obj=>Buffer.from(JSON.stringify(obj)).toString('base64url');
 async function token(patch={}){const now=Math.floor(Date.now()/1000),body=encode({alg:'RS256',kid:jwk.kid})+'.'+encode({sub:'TEST-subject',iss:'https://test-access-team.cloudflareaccess.com',aud:['test-audience'],iat:now,exp:now+60,...patch});return body+'.'+Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',keys.privateKey,new TextEncoder().encode(body))).toString('base64url');}
 const good=await token();
 const req=(path,assertion)=>new Request('https://preprod.example'+path,{headers:{'Cf-Access-Jwt-Assertion':assertion,'X-Role':'admin'}});
 const {identity,isPortalAuthProbe}=await import('./portal.mjs');
 let phase;assert.equal(await identity(new Request('https://preprod.example/staff'),env,x=>{phase=x}),null);assert.equal(phase,'token-missing');
 assert.equal(await identity(req('/staff',await token({aud:['another-audience']})),env,x=>{phase=x}),null);assert.equal(phase,'claim-audience');
 assert.equal(await identity(req('/staff',await token({sub:'unmapped'})),env,x=>{phase=x}),null);assert.equal(phase,'role-missing');
 phase=undefined;assert.equal((await identity(req('/staff',good),env,x=>{phase=x})).role,'admin');assert.equal(phase,undefined);
 for(const status of [204,301,302,307,308,403,503]){certStatus=status;assert.equal(await identity(req('/staff',good),env,x=>{phase=x}),null);assert.equal(phase,'keys-fetch');}
 certStatus=200;certNetworkError=true;assert.equal(await identity(req('/staff',good),env,x=>{phase=x}),null);assert.equal(phase,'keys-fetch');certNetworkError=false;
 phase=undefined;assert.equal((await identity(req('/staff',good),env,x=>{phase=x})).role,'admin');assert.equal(phase,undefined);
 const testMarker='a'.repeat(48),testHash=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(testMarker))).toString('hex'),until=Date.now()+60000;
 const probe=new Request('https://zvladnem.to/staff?auth_probe='+testMarker);
 assert.equal(await isPortalAuthProbe(probe,testHash,until),true);
 assert.equal(await isPortalAuthProbe(probe,testHash,Date.now()-1),false);
 assert.equal(await isPortalAuthProbe(new Request('https://other.example/staff?auth_probe='+testMarker),testHash,until),false);
 assert.equal(await isPortalAuthProbe(new Request('https://zvladnem.to/staff?auth_probe='+testMarker+'&auth_probe='+testMarker),testHash,until),false);
 assert.equal(await isPortalAuthProbe(new Request('https://zvladnem.to/staff?auth_probe='+'b'.repeat(48)),testHash,until),false);
 const anonymous=await worker.fetch(probe,env);assert.equal(anonymous.status,401);assert.deepEqual(await anonymous.json(),{error:'Přihlášení vyžadováno.'});

 const shell=await worker.fetch(req('/staff',good),env);assert.equal(shell.status,200);assert.equal(shell.headers.get('Cache-Control'),'no-store');assert.match(await shell.text(),/Zvládnem.to · Zakázky/);
 const script=await worker.fetch(req('/staff.js',good),env);assert.equal(script.status,200);assert.match(await script.text(),/api\/portal/);
 assert.equal((await (await worker.fetch(req('/api/portal/me',good),env)).json()).role,'admin');
 const bad=[await token({aud:['another-audience']}),await token({sub:'unmapped'}),await token({exp:1}),good.split('.').slice(0,2).join('.')+'.'+Buffer.from('forged').toString('base64url')];
 for(const x of bad){assert.equal((await worker.fetch(req('/staff',x),env)).status,401);assert.equal((await worker.fetch(req('/api/portal/inquiries',x),env)).status,401);}
 const cookie=(path,value,extra={})=>new Request('https://preprod.example'+path,{headers:{Cookie:'unrelated=ok; CF_Authorization='+value,...extra}});
 assert.equal((await worker.fetch(cookie('/staff',good),env)).status,200);
 assert.equal((await (await worker.fetch(cookie('/api/portal/me',good),env)).json()).role,'admin');
 for(const x of bad)assert.equal((await worker.fetch(cookie('/staff',x),env)).status,401);
 assert.equal((await worker.fetch(cookie('/staff',good+'; CF_Authorization='+good),env)).status,401);
 assert.equal((await worker.fetch(cookie('/staff',good,{'Cf-Access-Jwt-Assertion':'invalid'}),env)).status,401);
 assert.equal((await worker.fetch(new Request('https://preprod.example/staff',{headers:{'X-Role':'admin',Cookie:'not_CF_Authorization='+good}}),env)).status,401);
 db.sql.exec("UPDATE portal_users SET enabled=0 WHERE subject='TEST-subject'");assert.equal((await worker.fetch(req('/staff',good),env)).status,401);
 assert.equal((await worker.fetch(cookie('/staff',good),env)).status,401);
});


test('synthetic SQLite recovery retains intake, mail outbox, attachment, consent counts and commission draft',async t=>{
 const db=database(),dir=mkdtempSync(join(tmpdir(),'vyresime-restore-TEST-')),backupFile=join(dir,'backup.sqlite');
 t.after(()=>{db.sql.close();rmSync(dir,{recursive:true,force:true});});
 const {TEST_JPEG}=await import('./test-photo-fixture.mjs');
 const {METRICS_POLICY}=await import('./metrics.mjs');
 const env={...environment(db),PHOTOS_ENABLED:'true',METRICS_ENABLED:'true'};t.mock.method(globalThis,'fetch',proof);
 const x=payload({name:'TEST restore',photos:[TEST_JPEG],analytics_consent:true,analytics_policy:METRICS_POLICY,analytics_source:'magazine'});
 const response=await worker.fetch(request(x),env);assert.equal(response.status,201);const accepted=await response.json();
 await deliverNotifications(env,async()=>Response.json({id:'sim-restore'}));
 db.sql.prepare("INSERT INTO partners(id,company_name,email,status,contract_accepted_at) VALUES ('TEST-P','TEST supplier','test@example.com','approved',CURRENT_TIMESTAMP)").run();
 db.sql.prepare("INSERT INTO partner_jobs(id,inquiry_id,status,price_czk,fee_czk,partner_id) VALUES ('TEST-J',?,'done',10000,1500,'TEST-P')").run(accepted.inquiry_id);
 db.sql.exec("INSERT INTO commission_invoices(id,job_id,partner_id,fee_czk) VALUES ('TEST-I','TEST-J','TEST-P',1500)");
 db.sql.prepare("VACUUM INTO ?").run(backupFile);
 const restored=new DatabaseSync(backupFile,{readOnly:true});
 try {
  assert.equal(restored.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
  assert.equal(restored.prepare('PRAGMA foreign_key_check').all().length,0);
  assert.equal(restored.prepare("SELECT name FROM inquiries WHERE id=?").get(accepted.inquiry_id).name,'TEST restore');
  assert.equal(restored.prepare("SELECT count(*) n FROM notification_outbox WHERE sent_at IS NOT NULL").get().n,2);
  assert.equal(restored.prepare("SELECT count(*) n FROM inquiry_photos").get().n,1);
  assert.equal(restored.prepare("SELECT total FROM daily_source_metrics WHERE event='generate_lead' AND source='magazine'").get().total,1);
  assert.equal(restored.prepare("SELECT fee_czk FROM commission_invoices WHERE status='draft'").get().fee_czk,1500);
 }finally{restored.close();}
});

test('v3 Worker accepts consented aggregate QA events, rejects spoofed conversion and keeps real intake separate',async t=>{
 const {BEHAVIOR_POLICY}=await import('./behavior.mjs'),{portal}=await import('./portal.mjs');
 const db=database(),env={...environment(db),METRICS_ENABLED:'true',METRICS_DETAIL_ENABLED:'true'};
 t.after(()=>db.sql.close());t.mock.method(globalThis,'fetch',proof);
 const health=await worker.fetch(new Request('https://preprod.example/api/health'),env);
 assert.equal((await health.json()).analytics_policy,BEHAVIOR_POLICY);
 const metric=(event,consent=true,mode='qa')=>new Request('https://preprod.example/api/metrics',{method:'POST',headers:{Origin:'https://preprod.example','Content-Type':'application/json','CF-Connecting-IP':'192.0.2.1'},body:JSON.stringify({event,service:'hub',analytics_consent:consent,analytics_policy:BEHAVIOR_POLICY,analytics_mode:mode,analytics_source:'google',analytics_screen:'narrow',analytics_region:'unknown',email:'not persisted'})});
 assert.equal((await worker.fetch(metric('page_view'),env)).status,200);
 assert.equal((await worker.fetch(metric('scroll_50',false),env)).status,400);
 assert.equal((await worker.fetch(metric('generate_lead'),env)).status,400);
 const x=payload({analytics_policy:BEHAVIOR_POLICY,analytics_consent:true,analytics_mode:'live',analytics_source:'google'});
 assert.equal((await worker.fetch(request(x),env)).status,201);
 assert.equal((await worker.fetch(request({...x,turnstile_token:''}),env)).status,200);
 assert.equal(db.sql.prepare("SELECT total FROM daily_behavior_metrics WHERE event='generate_lead' AND mode='qa'").get().total,1);
 assert.equal(db.sql.prepare("SELECT count(*) n FROM daily_behavior_metrics WHERE mode='live'").get().n,0);
 assert.equal(db.sql.prepare("SELECT count(*) n FROM daily_metrics").get().n,0);
 const req=new Request('https://preprod.example/api/portal/operations');
 assert.equal((await portal(req,env)).status,401);
 const partner=await portal(req,env,{role:'partner',partner_id:'test'});assert.equal(partner.status,404);
 const admin=await portal(req,env,{role:'admin'});assert.equal(admin.status,200);assert.equal((await admin.json()).behavior_enabled,true);
 const reportReq=()=>new Request('https://preprod.example/api/portal/behavior/report',{method:'POST',headers:{Origin:'https://preprod.example','Content-Type':'application/json'},body:'{}'});
 assert.equal((await portal(reportReq(),env)).status,401);
 assert.notEqual((await portal(reportReq(),env,{role:'partner',partner_id:'test'})).status,200);
 const generated=await (await portal(reportReq(),env,{role:'admin'})).json();assert.ok(generated.saved);assert.equal(generated.created,true);
 assert.equal((await (await portal(reportReq(),env,{role:'admin'})).json()).created,false);
 let scheduled;await worker.scheduled({cron:'0 * * * *'},env,{waitUntil(p){scheduled=p;}});await scheduled;
 assert.equal(db.sql.prepare('SELECT count(*) n FROM weekly_behavior_reports').get().n,1);
 
});


test('TEST compact staff workflow persists inquiry stages and audited admin job transitions without bypassing roles',async t=>{
 const {portal}=await import('./portal.mjs');
 const db=database(),env=environment(db);t.after(()=>db.sql.close());
 const admin={subject:'TEST-admin',role:'admin',partner_id:null};
 const pa={subject:'TEST-A-user',role:'partner',partner_id:'TEST-A'};
 const pb={subject:'TEST-B-user',role:'partner',partner_id:'TEST-B'};
 const call=(actor,path,data)=>portal(new Request('https://preprod.example/api/portal/'+path,{method:data?'POST':'GET',headers:{Origin:'https://preprod.example','Content-Type':'application/json'},...(data?{body:JSON.stringify(data)}:{})}),env,actor);
 for(const p of [pa,pb])db.sql.prepare("INSERT INTO partners(id,company_name,email,status,contract_accepted_at) VALUES (?,?,?,'approved',CURRENT_TIMESTAMP)").run(p.partner_id,'TEST Dodavatel '+p.partner_id,p.partner_id+'@example.invalid');
 const id='TEST-workflow';
 db.sql.prepare("INSERT INTO inquiries(id,request_key,service,postcode,scope_json,estimate_min_czk,estimate_max_czk,pricing_version,name,phone,timing,spam_state) VALUES (?,?, 'flat','37901','{}',3000,5000,'TEST','TEST zákazník','+420000000000','specific','clear')").run(id,id);
 const change=(previous_status,status,actor=admin)=>call(actor,'inquiries/status',{id,previous_status,status});
 assert.equal((await change('new','contacted',pa)).status,403);
 assert.equal((await change('new','invented')).status,400);
 assert.equal((await change('new','contacted')).status,200);
 assert.equal((await change('new','quoted')).status,409);
 assert.equal((await change('contacted','quoted')).status,200);
 assert.equal((await change('quoted','awaiting')).status,200);
 assert.equal((await change('awaiting','cancelled')).status,200);
 const create=(previous_status)=>call(admin,'jobs/create',{id,previous_status,price_czk:5000,fee_czk:1000});
 assert.equal((await create('cancelled')).status,409);
 assert.equal((await change('cancelled','quoted')).status,200);
 assert.equal((await (await call(admin,'inquiries')).json()).inquiries[0].status,'quoted');
 assert.equal((await create('new')).status,409);
 const created=await create('quoted');assert.equal(created.status,201);const job=(await created.json()).id;
 assert.equal((await change('quoted','lost')).status,409);
 assert.equal((await create('quoted')).status,409);
 assert.equal((await (await call(admin,'inquiries')).json()).inquiries.length,0);
 const progress=(action,revision,extra={},actor=admin)=>call(actor,'jobs/progress',{id:job,action,revision,evidence:'TEST doložené potvrzení',...extra});
 assert.equal((await progress('accept',0,{partner_id:pa.partner_id})).status,409);
 assert.equal((await call(admin,'jobs/offer',{id:job,revision:0,partner_id:pa.partner_id})).status,200);
 assert.equal((await call(admin,'jobs/offer',{id:job,revision:1,partner_id:pb.partner_id})).status,200);
 let row=(await (await call(admin,'jobs')).json()).jobs[0];
 assert.equal(row.partner_name,null);assert.equal(JSON.parse(row.open_offers_json).length,2);
 const offered=(await (await call(pa,'jobs')).json()).jobs[0];assert.equal(offered.name,null);assert.equal(offered.open_offers_json,undefined);
 assert.equal((await progress('accept',2,{partner_id:pa.partner_id},pa)).status,403);
 assert.equal((await progress('accept',1,{partner_id:pa.partner_id})).status,409);
 assert.equal((await progress('accept',2,{partner_id:'TEST-NOT-OFFERED'})).status,409);
 assert.equal((await progress('accept',2,{partner_id:pa.partner_id,evidence:''})).status,400);
 assert.equal((await progress('accept',2,{partner_id:pa.partner_id})).status,200);
 assert.equal((await progress('accept',2,{partner_id:pb.partner_id})).status,409);
 row=(await (await call(admin,'jobs')).json()).jobs[0];assert.equal(row.status,'assigned');assert.equal(row.partner_name,'TEST Dodavatel TEST-A');
 assert.deepEqual(JSON.parse(row.open_offers_json),[]);assert.equal((await (await call(pb,'jobs')).json()).jobs.length,0);
 assert.equal((await progress('archive',3)).status,409);
 assert.equal((await progress('complete',3,{},pb)).status,403);
 assert.equal((await progress('complete',3)).status,200);
 assert.equal(count(db,'commission_invoices'),0);
 assert.equal((await call(admin,'jobs/confirm',{id:job,customer_confirmation_verified:false,evidence:'TEST'})).status,400);
 assert.equal((await call(admin,'jobs/confirm',{id:job,customer_confirmation_verified:true,evidence:'TEST potvrzeno zákazníkem'})).status,200);
 assert.equal(count(db,'commission_invoices'),0);
 assert.equal((await progress('archive',5)).status,200);
 assert.equal((await progress('archive',5)).status,409);
 assert.equal(db.sql.prepare("SELECT status FROM partner_jobs WHERE id=?").get(job).status,'archive');
 assert.equal(db.sql.prepare("SELECT fee_czk FROM partner_jobs WHERE id=?").get(job).fee_czk,1000);
 assert.equal(db.sql.prepare("SELECT count(*) n FROM job_events WHERE actor_subject=?").get(admin.subject).n,4);
 assert.equal(count(db,'notification_outbox'),0);
 db.sql.prepare("INSERT INTO inquiries(id,request_key,service,postcode,scope_json,estimate_min_czk,estimate_max_czk,pricing_version,name,phone,timing,spam_state) VALUES ('TEST-review','TEST-review','flat','37901','{}',3000,5000,'TEST','TEST karanténa','+420000000000','specific','review')").run();
 assert.equal((await call(admin,'inquiries/status',{id:'TEST-review',previous_status:'new',status:'contacted'})).status,409);
});

test('TEST zero-fee workflow never creates commission, and TEST jobs cannot be offered to real partners',async t=>{
 const {portal}=await import('./portal.mjs');
 const db=database(),env=environment(db);t.after(()=>db.sql.close());
 const admin={role:'admin',subject:'TEST-admin'},partner={role:'partner',subject:'TEST-partner',partner_id:'TEST-supplier'};
 const call=(actor,path,data)=>portal(new Request('https://preprod.example/api/portal/'+path,{method:data?'POST':'GET',headers:{Origin:'https://preprod.example','Content-Type':'application/json'},...(data?{body:JSON.stringify(data)}:{})}),env,actor);
 db.sql.prepare("INSERT INTO inquiries(id,request_key,service,postcode,scope_json,estimate_min_czk,estimate_max_czk,pricing_version,name,phone,timing,spam_state) VALUES ('TEST-zero','TEST-zero','flat','37901','{}',3000,5000,'TEST','TEST zákazník','+420000000000','specific','clear')").run();
 const job=(await (await call(admin,'jobs/create',{id:'TEST-zero',previous_status:'new',price_czk:4400,fee_czk:0})).json()).id;
 for(const [pid,name] of [['TEST-supplier','TEST dodavatel'],['live-supplier','Ukázková firma']])db.sql.prepare("INSERT INTO partners(id,company_name,email,status,contract_accepted_at) VALUES (?,?,?,'approved',CURRENT_TIMESTAMP)").run(pid,name,pid+'@example.invalid');
 assert.equal((await call(admin,'jobs/offer',{id:job,partner_id:'live-supplier',revision:0})).status,409);
 assert.equal((await call(admin,'jobs/offer',{id:job,partner_id:'TEST-supplier',revision:0})).status,200);
 assert.equal((await call(partner,'jobs/accept',{id:job})).status,200);
 assert.equal((await call(partner,'jobs/complete',{id:job})).status,200);
 const result=await call(admin,'jobs/confirm',{id:job,customer_confirmation_verified:true,evidence:'TEST customer verified'});assert.equal(result.status,200);assert.equal((await result.json()).invoice_status,null);
 assert.equal(count(db,'commission_invoices'),0);
 assert.equal(count(db,'notification_outbox'),0);
});


test('TEST: saving a new tariff reprices only new inquiries, not old receipts or idempotent retries',async t=>{
 const db=database(),env=environment(db);t.after(()=>db.sql.close());t.mock.method(globalThis,'fetch',proof);
 const x=payload();const first=await worker.fetch(request(x),env);assert.equal(first.status,201);const accepted=await first.json();
 const before=db.sql.prepare('SELECT estimate_min_czk,estimate_max_czk,pricing_version FROM inquiries WHERE id=?').get(accepted.inquiry_id);
 const {DEFAULT_PRICING}=await import('../pricing.js'),{portal}=await import('./portal.mjs');
 const config=structuredClone(DEFAULT_PRICING);config.clearance.rate*=2;
 const save=await portal(new Request('https://preprod.example/api/portal/pricing',{method:'POST',headers:{Origin:'https://preprod.example','Content-Type':'application/json'},body:JSON.stringify({revision:0,config})}),env,{role:'admin',subject:'TEST-admin'});assert.equal(save.status,201);
 const repeated=await worker.fetch(request({...x,turnstile_token:''}),env);assert.equal(repeated.status,200);assert.equal((await repeated.json()).inquiry_id,accepted.inquiry_id);
 assert.deepEqual(db.sql.prepare('SELECT estimate_min_czk,estimate_max_czk,pricing_version FROM inquiries WHERE id=?').get(accepted.inquiry_id),before);
 const second=await worker.fetch(request(payload({name:'TEST new tariff',email:'new-tariff@example.invalid',phone:'+420 000 000 002'})),env);assert.equal(second.status,201);
 const saved=db.sql.prepare('SELECT estimate_min_czk,pricing_version FROM inquiries WHERE id=?').get((await second.json()).inquiry_id);assert.ok(saved.estimate_min_czk>before.estimate_min_czk);assert.equal(saved.pricing_version,'clearance-v7-r1');
 assert.equal(count(db,'inquiries'),2);
});

test('TEST: both services – 0/1/10/11, invalid image, oversize, consent, no automatic price or AI',async t=>{
 const {TEST_JPEG}=await import('./test-photo-fixture.mjs');
 for(const service of ['moving','flat']){
  const db=database();t.after(()=>db.sql.close());
  let ai=0;const env={...environment(db),PHOTOS_ENABLED:'true',PHOTO_ESTIMATE_ENABLED:'false',AI:{run:async()=>{ai++;throw Error('AI forbidden')}}};
  const base=payload({service,manual_photo_quote:true,size:undefined,fill:undefined,...(service==='moving'?{from:{floor:0,lift:0},to:{floor:1,lift:1},km:30,from_address:'TEST Třeboň',to_address:'TEST ČB'}:{})});
  const submit=(patch,i)=>worker.fetch(request({...base,...patch,request_key:crypto.randomUUID(),phone:'+4200000000'+String(i).padStart(2,'0'),email:'test'+i+'@example.invalid'}, {'CF-Connecting-IP':'192.0.2.'+i}),env);
  for(const [i,patch] of [[1,{photos:[]}],[2,{photos:Array(11).fill(TEST_JPEG)}],[3,{photos:[btoa('%PDF-invalid')]}],[4,{photos:[btoa('x'.repeat(210001))]}],[5,{photos:[TEST_JPEG],privacy_ack:false}]]){
   const result=await submit(patch,i);assert.equal(result.status,400,service+' rejected case '+i);assert.equal(count(db,'inquiries'),0);assert.equal(count(db,'inquiry_photos'),0);assert.equal(count(db,'notification_outbox'),0);
  }
  t.mock.method(globalThis,'fetch',proof);
  for(const [i,n] of [[6,1],[7,10]]){
   const response=await submit({photos:Array(n).fill(TEST_JPEG)},i);assert.equal(response.status,201,await response.clone().text());
   const {inquiry_id}=await response.json();const row=db.sql.prepare('SELECT * FROM inquiries WHERE id=?').get(inquiry_id);
   assert.equal(row.pricing_version,'manual-photo-v1');assert.equal(JSON.parse(row.scope_json).photo_count,n);assert.equal(db.sql.prepare('SELECT count(*) n FROM inquiry_photos WHERE inquiry_id=?').get(inquiry_id).n,n);
  }
  const ordinary=await submit({manual_photo_quote:false,size:service==='moving'?1:15,fill:1,photos:[]},8);assert.equal(ordinary.status,201,await ordinary.clone().text());
  const health=await worker.fetch(new Request('https://preprod.example/api/health'),env);assert.equal((await health.json()).photo_estimate_enabled,false);
  const receipts=[];await deliverNotifications(env,async(_url,options)=>{receipts.push(JSON.parse(options.body));return Response.json({id:'simulated-'+receipts.length})});
  assert.equal(receipts.length,6);assert.deepEqual(receipts.filter(x=>x.attachments).map(x=>x.attachments.length).sort((a,b)=>a-b),[1,10]);
  assert.ok(receipts.filter(x=>x.to[0]!==env.OPERATOR_EMAIL).every(x=>!x.attachments));
  assert.equal(receipts.filter(x=>x.text.includes('Cena zatím nebyla stanovena')).length,4);
  assert.equal(count(db,'partner_jobs'),0);assert.equal(ai,0);
  t.mock.restoreAll();
 }
});
test('TEST moving voucher minimum, confirmed amount and commission, separate clearance',async t=>{
 const {portal}=await import('./portal.mjs');
 const db=database(),env=environment(db);t.after(()=>db.sql.close());
 for(const [service,price,total] of [['moving',2500,2500],['moving',2700,2500],['moving',2778,2500],['moving',2779,2501],['moving',5000,4500],['flat',2500,2250]]){
  const id='TEST-floor-'+service+price;
  db.sql.prepare("INSERT INTO inquiries(id,request_key,service,postcode,scope_json,estimate_min_czk,estimate_max_czk,pricing_version,name,phone,timing,spam_state) VALUES (?,?,?,'37901',?,2500,5000,'TEST','TEST zákazník','+420000000000','specific','clear')").run(id,id,service,JSON.stringify({voucher:{percent:10}}));
  const call=(value,confirmed)=>portal(new Request('https://preprod.example/api/portal/jobs/create',{method:'POST',headers:{Origin:'https://preprod.example','Content-Type':'application/json'},body:JSON.stringify({id,price_czk:value,commission:'standard20',confirmed_total:confirmed})}),env,{role:'admin',subject:'TEST-admin'});
  if(service==='moving'&&price===2500){
   assert.equal((await call(2499,2500)).status,400);
   assert.equal((await call(2500,2250)).status,409);
  }
  assert.equal((await call(price,total)).status,201);
  const job=db.sql.prepare('SELECT price_czk,fee_czk FROM partner_jobs WHERE inquiry_id=?').get(id);
  assert.deepEqual([job.price_czk,job.fee_czk],[total,Math.round(total/5)]);
 }
 assert.equal(db.sql.prepare('SELECT count(*) n FROM commission_invoices').get().n,0);
});
test('TEST standard commission uses agreed total after a single voucher, without creating any invoice',async t=>{
 const {portal}=await import('./portal.mjs');
 const db=database(),env=environment(db);t.after(()=>db.sql.close());
 for(const discounted of [false,true]){
  const id='TEST-standard-'+discounted,total=discounted?10485:11650;
  db.sql.prepare("INSERT INTO inquiries(id,request_key,service,postcode,scope_json,estimate_min_czk,estimate_max_czk,pricing_version,name,phone,timing,spam_state) VALUES (?,?,'flat','37901',?,3000,5000,'TEST','TEST zákazník','+420000000000','specific','clear')").run(id,id,JSON.stringify(discounted?{voucher:{percent:10}}:{}));
  const call=extra=>portal(new Request('https://preprod.example/api/portal/jobs/create',{method:'POST',headers:{Origin:'https://preprod.example','Content-Type':'application/json'},body:JSON.stringify({id,price_czk:11650,commission:'standard20',confirmed_total:total,...extra})}),env,{role:'admin',subject:'TEST-admin'});
  assert.equal((await call({confirmed_total:1})).status,409);
  assert.equal((await call({fee_czk:0})).status,400);
  assert.equal((await call({})).status,201);
  const job=db.sql.prepare('SELECT price_czk,fee_czk FROM partner_jobs WHERE inquiry_id=?').get(id);
  assert.equal(job.price_czk,total);assert.equal(job.fee_czk,discounted?2097:2330);
 }
 assert.equal(db.sql.prepare('SELECT count(*) n FROM commission_invoices').get().n,0);
});

test('TEST partner profiles, scoped offer email, partner acceptance, completion, commission preview only',async t=>{
 const {portal}=await import('./portal.mjs');
 const db=database(),env={...environment(db),PORTALS_ENABLED:'true',INTAKE_PROTECTION:'guard',INTAKE_GUARD_SECRET:'only-for-this-test-1234567890123456789'};
 t.after(()=>db.sql.close());
 const admin={role:'admin',subject:'TEST-admin'},partner={role:'partner',subject:'TEST-partner',partner_id:'TEST-mail-partner'};
 const post=(path,data)=>new Request('https://zvladnem.to/api/'+path,{method:'POST',headers:{Origin:'https://zvladnem.to','Content-Type':'application/json'},body:JSON.stringify(data)});
 const call=(path,data,user=admin)=>portal(post('portal/'+path,data),env,user);
 const p={name:'TEST contact',company_name:'Firma',company_id:'00000000',address:'Třeboň',phone:'000000000',email:'p@example.invalid',fleet:'Dodávka 16 m3',regions:['Jihočeský']};
 assert.notEqual((await call('partners/save',p,partner)).status,200);
 const saved=await call('partners/save',p);assert.equal(saved.status,200);
 const pid=(await saved.json()).id;
 assert.equal((await call('partners/save',{...p,id:pid,revision:1,mode:'radius',radius:65})).status,200);
 assert.equal(JSON.parse(db.sql.prepare('SELECT profile_json FROM partner_profiles WHERE partner_id=?').get(pid).profile_json).radius,65);
 assert.equal((await call('partners/save',{test:true})).status,200);
 db.sql.prepare("INSERT INTO inquiries(id,request_key,service,postcode,scope_json,estimate_min_czk,estimate_max_czk,pricing_version,name,phone,timing,spam_state,email) VALUES ('TEST-p','TEST-p','flat','37901',?,3000,5000,'TEST','TEST zákazník','+420000000000','specific','clear','operator+test-voucher-a@example.com')").run(JSON.stringify({voucher:{percent:10}}));
 const job=(await (await call('jobs/create',{id:'TEST-p',price_czk:10000,commission:'standard20',confirmed_total:9000})).json()).id;
 assert.ok(job);
 let email;const original=globalThis.fetch;
 try{
 globalThis.fetch=async(_,opts)=>{email=JSON.parse(opts.body);return Response.json({id:'simulated'})};
 const r=await call('jobs/offer',{id:job,partner_id:partner.partner_id,revision:0,notify:true});
 assert.equal(r.status,200);assert.equal((await r.json()).sent,true);
 }finally{globalThis.fetch=original}
 assert.deepEqual(email.to,[env.OPERATOR_EMAIL]);assert.ok(!email.text.includes('operator+'));
 assert.ok(email.text.includes('https://zvladnem.to/partner'));
 Object.assign(env,{MAIL_FROM:'TEST <test@example.com>'});
 const mail=[],pending=[];
 const ctx={waitUntil(task){pending.push(task)}};
 const auth=(op,data,session='')=>worker.fetch(new Request('https://zvladnem.to/api/partner/auth/'+op,{method:'POST',headers:{Origin:'https://zvladnem.to','Content-Type':'application/json',Cookie:session},body:JSON.stringify(data)}),env,ctx);
 const go=(op,session,data)=>worker.fetch(new Request('https://zvladnem.to/api/partner/jobs/'+op,{method:data?'POST':'GET',headers:{Origin:'https://zvladnem.to','Content-Type':'application/json',Cookie:session},body:data?JSON.stringify(data):undefined}),env,ctx);
 const address=env.OPERATOR_EMAIL,credentials={email:address,proof:'a'.repeat(64)};
 const send=async f=>{try{globalThis.fetch=async(_,opts)=>{mail.push(JSON.parse(opts.body));return Response.json({id:'sim'})};await f();await Promise.all(pending)}finally{globalThis.fetch=original}};
 await send(async()=>{assert.equal((await call('partners/invite',{id:partner.partner_id})).status,200)});
 assert.equal(mail[0].to[0],address);
 const token=mail[0].text.match(/pozvanka=([a-f0-9]{64})/)[1];
 assert.equal((await auth('set',{...credentials,token,email:'other@example.invalid'})).status,401);
 assert.equal((await auth('set',{...credentials,token})).status,200);
 assert.equal((await auth('set',{...credentials,token})).status,401);
 assert.equal((await auth('login',{...credentials,proof:'b'.repeat(64)})).status,401);
 const login=await auth('login',credentials);assert.equal(login.status,200);
 const cookie=login.headers.get('Set-Cookie').split(';')[0];
 assert.equal((await go('jobs','')).status,401);
 assert.equal((await go('partners',cookie)).status,403);
 assert.equal((await go('jobs',cookie)).status,200);
 const act=op=>go('jobs/'+op,cookie,{id:job});
 assert.equal((await act('complete')).status,409);
 assert.equal((await act('accept')).status,200);
 assert.equal((await act('accept')).status,409);
 assert.equal((await act('complete')).status,200);
 await send(async()=>{assert.equal((await auth('forgot',{email:address})).status,202)});
 const reset=mail[1].text.match(/obnova=([a-f0-9]{64})/)[1],next={email:address,proof:'c'.repeat(64)};
 assert.equal((await auth('set',{...next,token:reset})).status,200);
 assert.equal((await go('jobs',cookie)).status,401);
 assert.equal((await auth('login',credentials)).status,401);
 const second=(await auth('login',next)).headers.get('Set-Cookie').split(';')[0];
 assert.equal((await auth('logout',{},second)).status,200);
 assert.equal((await go('jobs',second)).status,401);
 await send(async()=>{assert.equal((await call('partners/invite',{id:pid})).status,200)});
 const otherKey=mail[2].text.match(/pozvanka=([a-f0-9]{64})/)[1];
 const other={email:p.email,proof:'d'.repeat(64)};
 assert.equal((await auth('set',{...other,token:otherKey})).status,200);
 const otherCookie=(await auth('login',other)).headers.get('Set-Cookie').split(';')[0];
 assert.equal((await go('jobs',otherCookie)).status,401);
 assert.equal((await call('partners/approve',{id:pid,revision:2,contract_date:'2025-01-02',evidence:'TEST acceptance'})).status,200);
 assert.equal((await (await go('jobs',otherCookie)).json()).jobs.length,0);
 assert.equal((await go('jobs/complete',otherCookie,{id:job})).status,409);
 db.sql.prepare("UPDATE partners SET status='suspended' WHERE id=?").run(pid);
 assert.equal((await go('jobs',otherCookie)).status,401);
 const confirm=()=>call('jobs/confirm',{id:job,customer_confirmation_verified:true,evidence:'TEST customer verified'});
 assert.equal((await confirm()).status,200);assert.equal((await confirm()).status,409);
 assert.equal(db.sql.prepare('SELECT fee_czk FROM partner_jobs WHERE id=?').get(job).fee_czk,1800);
 assert.equal(count(db,'commission_invoices'),0);
});

async function hourly(env){
 const pending=[];
 await worker.scheduled({cron:'0 * * * *',scheduledTime:Date.now()},env,{waitUntil(p){pending.push(p)}});
 await Promise.all(pending);
}

test('TEST hourly trigger retries a failed outbox without another inquiry, respects backoff and claims each mail once',async t=>{
 const db=database(),env=guardEnv(db);t.after(()=>db.sql.close());
 const token=await newSession(env);db.sql.exec('UPDATE intake_guard_sessions SET issued_ms=issued_ms-3000');
 const sent=[],tasks=[];
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  assert.equal(url,'https://api.resend.com/emails');sent.push(options.headers['Idempotency-Key']);
  return sent.length<=2?new Response('{}',{status:429}):Response.json({id:'sim-'+sent.length});
 });
 const res=await worker.fetch(request(payload({guard_token:token})),env,{waitUntil(p){tasks.push(p)}});
 assert.equal(res.status,201);await Promise.all(tasks);assert.equal(sent.length,2);
 const {portal}=await import('./portal.mjs');
 const queue=async()=>(await (await portal(new Request('https://preprod.example/api/portal/operations'),env,{role:'admin'})).json()).summary;
 const before=await queue();assert.equal(before.mail_pending_test+before.mail_pending_live,2);
 await hourly(env);assert.equal(sent.length,2);
 db.sql.exec("UPDATE notification_outbox SET last_attempt=datetime('now','-65 minutes'),next_attempt=datetime('now','-5 minutes')");
 await hourly({...env,INQUIRIES_ENABLED:'false'});assert.equal(sent.length,2);
 await Promise.all([hourly(env),hourly(env)]);await hourly(env);
 assert.equal(sent.length,4);assert.deepEqual(sent.slice(2).sort(),sent.slice(0,2).sort());
 const after=await queue();assert.equal(after.mail_pending_test+after.mail_pending_live,0);
 assert.equal(db.sql.prepare('SELECT count(*) n FROM notification_outbox WHERE sent_at IS NOT NULL AND attempts=2').get().n,2);
});

test('TEST hourly trigger cleans expired sessions and old limits, but holds expired queued photos even after uploads stop',async t=>{
 const {TEST_JPEG}=await import('./test-photo-fixture.mjs');
 const db=database(),env={...guardEnv(db),PHOTOS_ENABLED:'true',PORTALS_ENABLED:'true'};t.after(()=>db.sql.close());
 const ids=[];
 for(const days of [40,30,29]){
  const guard_token=await newSession(env);db.sql.exec('UPDATE intake_guard_sessions SET issued_ms=issued_ms-3000');
  const response=await worker.fetch(request(payload({guard_token,name:'TEST retention '+days,photos:[TEST_JPEG]})),env);
  assert.equal(response.status,201);const {inquiry_id}=await response.json();ids.push(inquiry_id);
  db.sql.prepare("UPDATE inquiries SET created_at=datetime('now',?) WHERE id=?").run('-'+days+' days',inquiry_id);
 }
 db.sql.exec(`UPDATE intake_guard_sessions SET expires_ms=0 WHERE request_key=(SELECT request_key FROM inquiries LIMIT 1);
 INSERT INTO intake_rate_limits(bucket,expires_at) VALUES ('TEST-expired',datetime('now','-3 hours')),('TEST-active',datetime('now','+1 hour'));
 INSERT INTO partners(id,company_name,email) VALUES('TEST-partner','TEST','test@example.invalid');
 INSERT INTO partner_logins(partner_id,email) VALUES('TEST-partner','test@example.invalid');
 INSERT INTO partner_sessions(digest,partner_id,generation,expires) VALUES ('TEST-expired','TEST-partner',0,0),('TEST-active','TEST-partner',0,unixepoch()+5000);`);
 const mailed=[];
 t.mock.method(globalThis,'fetch',async(_,options)=>{mailed.push(JSON.parse(options.body));return Response.json({id:'mocked'})});
 env.PHOTOS_ENABLED='false';
 await hourly(env);await hourly(env);
 assert.equal(count(db,'inquiries'),3);assert.equal(count(db,'inquiry_photos'),3);
 assert.deepEqual(db.sql.prepare('SELECT inquiry_id FROM inquiry_photos').all().map(row=>row.inquiry_id).sort(),[...ids].sort());
 assert.equal(count(db,'intake_guard_sessions'),2);assert.equal(count(db,'partner_sessions'),1);
 assert.equal(db.sql.prepare('SELECT digest FROM partner_sessions').get().digest,'TEST-active');
 assert.equal(db.sql.prepare("SELECT bucket FROM intake_rate_limits WHERE bucket LIKE 'TEST-%'").get().bucket,'TEST-active');
 assert.equal(db.sql.prepare("SELECT count(*) n FROM notification_outbox WHERE kind='operator' AND needs_review=1 AND last_error='photo_review_required'").get().n,2);
 assert.equal(mailed.filter(x=>x.attachments).length,1);assert.ok(mailed.find(x=>x.attachments).subject.includes(ids[2]));
});

test('TEST quarantine sends a bounded, private queue notice and delivers only the released inquiry at once',async t=>{
 const {portal}=await import('./portal.mjs');
 const db=database(),env={...guardEnv(db),METRICS_ENABLED:'true',PORTALS_ENABLED:'true'};t.after(()=>db.sql.close());
 const messages=[],pending=[],ctx={waitUntil(p){pending.push(p)}};
 t.mock.method(globalThis,'fetch',async(_,options)=>{messages.push(JSON.parse(options.body));return Response.json({id:'sim-'+messages.length})});
 const ids=[];
 for(let n=0;n<2;n++){
  const guard_token=await newSession(env);
  const x=payload({guard_token,name:'TEST secret '+n,note:'TEST https://example.invalid/a https://example.invalid/b https://example.invalid/c'});
  const answer=await (await worker.fetch(request(x),env,ctx)).json();
  assert.ok(answer.review_pending);ids.push(answer.inquiry_id);
  assert.equal((await worker.fetch(request(x),env,ctx)).status,200);
 }
 await Promise.all(pending);await hourly(env);
 assert.equal(messages.length,1);assert.equal(count(db,'notification_outbox'),0);assert.equal(count(db,'daily_metrics'),0);
 assert.deepEqual(messages[0].to,[env.OPERATOR_EMAIL]);assert.match(messages[0].subject,/TEST/);
 assert.match(messages[0].text,/staff#review/);assert.doesNotMatch(JSON.stringify(messages[0]),/secret|example.invalid|test01|37901|attachments/);
 const admin={subject:'TEST-admin',role:'admin'};
 const decision=(id,value)=>portal(new Request('https://preprod.example/api/portal/review/decide',{method:'POST',headers:{Origin:'https://preprod.example','Content-Type':'application/json'},body:JSON.stringify({id,decision:value,evidence:'TEST operator'})}),env,admin,ctx);
 assert.equal((await decision(ids[1],'rejected')).status,200);assert.equal(messages.length,1);
 // A separate clear record is already queued. Manual release cannot drain unrelated messages.
 const guard_token=await newSession(env);db.sql.exec('UPDATE intake_guard_sessions SET issued_ms=issued_ms-3000');
 assert.equal((await worker.fetch(request(payload({guard_token,name:'TEST unrelated'})),env)).status,201);
 assert.equal((await decision(ids[0],'clear')).status,200);await Promise.all(pending);
 assert.equal((await decision(ids[0],'clear')).status,409);assert.equal(messages.length,3);
 assert.ok(messages.slice(1).every(m=>m.subject.includes(ids[0])));
 assert.deepEqual(messages.slice(1).map(m=>m.to[0]).sort(),[env.OPERATOR_EMAIL,payload().email].sort());
 assert.equal(db.sql.prepare('SELECT count(*) n FROM notification_outbox WHERE sent_at IS NULL').get().n,2);
});

test('TEST unresolved review alerts recover after provider failure, ignore resolved cases and never expose contacts',async t=>{
 const db=database(),env={...guardEnv(db),PORTALS_ENABLED:'true'};t.after(()=>db.sql.close());
 const guard_token=await newSession(env),keys=[],tasks=[];
 t.mock.method(globalThis,'fetch',async(_,options)=>{keys.push(options.headers['Idempotency-Key']);return keys.length===1?new Response('{}',{status:503}):Response.json({id:'TEST-retry'})});
 await worker.fetch(request(payload({guard_token})),env,{waitUntil(p){tasks.push(p)}});await Promise.all(tasks);
 assert.equal(keys.length,1);
 db.sql.exec("UPDATE intake_rate_limits SET expires_at=datetime('now','+22 hours') WHERE bucket LIKE 'review/%'");
 await hourly(env);await hourly(env);
 assert.equal(keys.length,2);assert.equal(keys[0],keys[1]);assert.equal(count(db,'notification_outbox'),0);
 db.sql.exec("UPDATE inquiries SET spam_state='rejected';DELETE FROM intake_rate_limits WHERE bucket LIKE 'review/%'");
 await hourly(env);assert.equal(keys.length,2);
});

test('TEST isolation: genuine confirmations create a single draft, legacy TEST rows stay out of both invoice views and weekly results',async t=>{
 const {portal}=await import('./portal.mjs');
 const {makeReport}=await import('./behavior.mjs');
 const db=database(),env=environment(db),admin={role:'admin',subject:'TEST-admin'};
 t.after(()=>db.sql.close());
 const supplier={role:'partner',subject:'fixture',partner_id:'vendor'};
 const other={...supplier,partner_id:'other'};
 const call=(actor,path,data)=>portal(new Request('https://preprod.example/api/portal/'+path,{
  method:data?'POST':'GET',headers:{Origin:'https://preprod.example','Content-Type':'application/json'},
  body:data?JSON.stringify(data):undefined}),env,actor);
 const invoices=async actor=>(await (await call(actor,'invoices')).json()).invoices;
 const confirm=id=>call(admin,'jobs/confirm',{id,customer_confirmation_verified:true,evidence:'TEST synthetic confirmation'});
 for(const [id,company] of [['vendor','Fiktivní firma'],['other','Druhá firma'],['TEST-mail-partner','Ukázkový partner'],['TEST-P','Ukázková firma']]){
  db.sql.prepare("INSERT INTO partners(id,company_name,email,status,contract_accepted_at) VALUES (?,?,?,'approved',CURRENT_TIMESTAMP)").run(id,company,id+'@example.invalid');
 }
 const fixture=(id,name,note=null)=>db.sql.prepare(`INSERT INTO inquiries(id,request_key,service,postcode,scope_json,estimate_min_czk,estimate_max_czk,pricing_version,name,phone,timing,spam_state,email,note)
  VALUES (?,?,'flat','37901','{"voucher":{"percent":10}}',3000,5000,'fixture',?,'000000000','specific','clear',?,?)`).run(id,id,name,id+'@example.invalid',note);
 // Synthetic, production-shaped record. The markers must match whole tokens only.
 fixture('regular','Protestová','Registrace v pořádku');
 const created=await call(admin,'jobs/create',{id:'regular',price_czk:10000,commission:'standard20',confirmed_total:9000});
 assert.equal(created.status,201);
 const {id}=await created.json();
 assert.equal((await call(admin,'jobs/offer',{id,partner_id:'vendor',revision:0})).status,200);
 assert.equal((await call(supplier,'jobs/accept',{id})).status,200);
 assert.equal((await call(supplier,'jobs/complete',{id})).status,200);
 const result=await confirm(id);
 assert.equal(result.status,200);assert.equal((await result.json()).invoice_status,'draft');
 assert.equal((await confirm(id)).status,409);
 assert.equal(count(db,'commission_invoices'),1);
 assert.equal(db.sql.prepare("SELECT fee_czk FROM commission_invoices WHERE job_id=? AND status='draft'").get(id).fee_czk,1800);
 for(const [key,name,note,partner] of [
  ['reserved','Kontakt',null,'TEST-mail-partner'],['old','Kontakt',null,'TEST-P']
 ]){
  fixture(key,name,note);
  db.sql.prepare("INSERT INTO partner_jobs(id,inquiry_id,partner_id,status,price_czk,fee_czk) VALUES (?,?,?,'confirm',9000,1800)").run(key,key,partner);
  const r=await confirm(key);
  assert.equal(r.status,200);assert.equal((await r.json()).invoice_status,null);
  assert.equal(db.sql.prepare("SELECT count(*) n FROM commission_invoices WHERE job_id=?").get(key).n,0);
  // Simulate records persisted before the fix. Never delete or rewrite historical invoices.
  db.sql.prepare("INSERT INTO commission_invoices(id,job_id,partner_id,fee_czk,status) VALUES (?,?,?,1800,?)").run(key,key,partner,key==='old'?'paid':'draft');
 }
 assert.equal(count(db,'commission_invoices'),3);
 const visible=await invoices(admin);
 assert.equal(visible.length,1);assert.equal(visible[0].job_id,id);assert.equal(visible[0].standard_fee,1);
 assert.equal(visible[0].customer,'Protestová');
 const own=await invoices(supplier);
 assert.equal(own.length,1);assert.equal(own[0].job_id,id);assert.equal(own[0].customer,undefined);
 assert.equal((await invoices(other)).length,0);
 // An assigned job can contain arbitrary customer text. It cannot waive payment.
 fixture('lift','Klient','test výtahu');
 db.sql.exec("INSERT INTO lead_email_contacts(id,email,service,language,source,is_test) VALUES ('flag','regular@example.invalid','clearance','cs','popup',1)");
 db.sql.exec("INSERT INTO partner_jobs(id,inquiry_id,partner_id,status,price_czk,fee_czk) VALUES ('lift','lift','vendor','confirm',10000,2000)");
 const lift=await confirm('lift');
 assert.equal(lift.status,200);assert.equal((await lift.json()).invoice_status,'draft');
 assert.equal((await confirm('lift')).status,409);
 assert.equal(db.sql.prepare("SELECT count(*) n FROM commission_invoices WHERE job_id='lift' AND fee_czk=2000").get().n,1);
 for(const actor of [admin,supplier])assert.equal((await invoices(actor)).filter(x=>x.job_id==='lift').length,1);
 // Even a legacy paid TEST draft linked to a normal voucher must not count as revenue.
 db.sql.exec("INSERT INTO lead_email_contacts(id,email,service,language,source,voucher_inquiry_id,review_state) VALUES ('coupon','old@example.invalid','clearance','cs','popup','old','clear')");
 const {leadDashboard}=await import('./lead-dashboard.mjs');
 const {summary}=await leadDashboard(env,7,'all');
 assert.equal(summary.voucher_used,1);assert.equal(summary.commission,0);assert.equal(summary.paid,0);
 db.sql.exec("UPDATE inquiries SET created_at='2026-12-22 12:00:00';UPDATE partner_jobs SET created_at='2026-12-22 12:00:00';UPDATE job_events SET created_at='2026-12-22 12:00:00'");
 const {business}=await makeReport(db,'2026-12-28');
 assert.equal(business.jobs_created,2);assert.equal(business.jobs_completed,2);assert.equal(business.commission_recorded,3800);
});

function retentionFixture(t){
 const db=database();
 t.after(()=>db.sql.close());
 const add=(id,days,state='success',quantity=1)=>{
  const spam=['review','rejected'].includes(state)?state:'clear';
  db.sql.prepare(`INSERT INTO inquiries(id,created_at,request_key,service,postcode,scope_json,
   estimate_min_czk,estimate_max_czk,pricing_version,name,phone,timing,spam_state)
   VALUES(?,datetime('now',?),?,'flat','00000','{}',0,0,'TEST','TEST','000','flexible',?)`)
   .run(id,'-'+days+' days',id,spam);
  if(spam==='clear'&&state!=='missing'){
   db.sql.prepare(`INSERT INTO notification_outbox(inquiry_id,kind,sent_at,needs_review,ambiguous)
    VALUES(?,'operator',CASE WHEN ? THEN NULL ELSE CURRENT_TIMESTAMP END,?,?)`)
    .run(id,Number(state==='queued'),Number(state==='manual'),Number(state==='ambiguous'));
  }
  for(let n=1;n<=quantity;n++)db.sql.prepare("INSERT INTO inquiry_photos VALUES(?,?,'TEST')").run(id,n);
 };
 return {db,add};
}

test('TEST: approved hourly expiry covers whole sets, including unresolved mail, without deleting inquiries',async t=>{
 const {db,add}=retentionFixture(t),log=t.mock.method(console,'log',()=>{});
 const env={DB:db,PHOTO_RETENTION_MODE:'expire-30d',PHOTOS_ENABLED:'false'};
 const health=async cfg=>(await (await worker.fetch(new Request('https://zvladnem.to/api/health'),cfg)).json()).photo_retention_days;
 assert.equal(await health(env),30);
 assert.equal(await health({...env,PHOTO_RETENTION_MODE:'audit'}),null);
 add('TEST-29',29);add('TEST-boundary',30,'success',10);add('TEST-40',40);
 for(const state of ['queued','manual','ambiguous','missing','review','rejected'])add('TEST-'+state,31,state);
 for(let i=0;i<11;i++)add('TEST-batch-'+i,32,'success',2);
 db.sql.exec("INSERT INTO notification_outbox(inquiry_id,kind) VALUES('TEST-queued','customer')");
 const pending=[],mail=count(db,'notification_outbox');
 await worker.scheduled({cron:'* * * * *'},env,{waitUntil(p){pending.push(p)}});
 await Promise.all(pending);await hourly({...env,PHOTO_RETENTION_MODE:'audit'});
 assert.equal(count(db,'inquiry_photos'),40);
 await hourly(env);
 assert.deepEqual(log.mock.calls.at(-1).arguments,['photo_retention',{mode:'expire',removed:39,ready:0,held:0}]);
 assert.equal(count(db,'inquiry_photos'),1);
 assert.equal(db.sql.prepare('SELECT inquiry_id FROM inquiry_photos').get().inquiry_id,'TEST-29');
 assert.equal(count(db,'inquiries'),20);
 assert.equal(count(db,'notification_outbox'),mail);
 assert.equal(db.sql.prepare("SELECT spam_state FROM inquiries WHERE id='TEST-review'").get().spam_state,'review');
 assert.equal(db.sql.prepare("SELECT last_error FROM notification_outbox WHERE inquiry_id='TEST-queued' AND kind='operator' AND needs_review=1").get().last_error,'photo_review_required');
 assert.equal(db.sql.prepare("SELECT needs_review FROM notification_outbox WHERE inquiry_id='TEST-queued' AND kind='customer'").get().needs_review,0);
 await hourly(env);
 assert.deepEqual(log.mock.calls.at(-1).arguments,['photo_retention',{mode:'expire',removed:0,ready:0,held:0}]);
});

test('TEST: failed expiry rolls back the queue change, the next hourly run recovers',async t=>{
 const {db,add}=retentionFixture(t),errors=t.mock.method(console,'error',()=>{});
 const env={DB:db,PHOTO_RETENTION_MODE:'expire-30d'};
 add('TEST-rollback',40,'queued');
 db.sql.exec("CREATE TRIGGER stop_delete BEFORE DELETE ON inquiry_photos BEGIN SELECT RAISE(ABORT,'TEST failure'); END");
 await hourly(env);
 assert.deepEqual(errors.mock.calls.map(c=>c.arguments),[['photo_retention_failed']]);
 assert.equal(count(db,'inquiry_photos'),1);
 assert.equal(db.sql.prepare('SELECT needs_review FROM notification_outbox').get().needs_review,0);
 db.sql.exec('DROP TRIGGER stop_delete');
 await hourly(env);
 assert.equal(count(db,'inquiry_photos'),0);
 assert.equal(db.sql.prepare('SELECT needs_review FROM notification_outbox').get().needs_review,1);
});

test('TEST: hourly retention only audits totals, even with a stale delete flag or uploads disabled',async t=>{
 const {db,add}=retentionFixture(t),log=t.mock.method(console,'log',()=>{});
 add('TEST-29',29);add('TEST-30',30,'success',10);add('TEST-31',31);add('TEST-queued',31,'queued');
 for(const options of [{},{PHOTOS_ENABLED:'false'},{PHOTOS_ENABLED:'true',PHOTO_RETENTION_MODE:'delete'}]){
  await hourly({DB:db,...options});
  assert.deepEqual(log.mock.calls.at(-1).arguments,['photo_retention',{mode:'audit',removed:0,ready:11,held:1}]);
  assert.equal(count(db,'inquiry_photos'),13);
 }
 assert.equal(log.mock.calls.length,3);
 db.sql.exec('DROP TABLE inquiry_photos');
 const errors=t.mock.method(console,'error',()=>{});
 await hourly({DB:db});
 assert.deepEqual(errors.mock.calls.map(c=>c.arguments),[['photo_retention_failed']]);
});

test('TEST: explicit isolated retention removes whole eligible sets only, never queued or unresolved attachments',async t=>{
 const {retainPhotos}=await import('./photo-retention.mjs');
 const {db,add}=retentionFixture(t);
 add('TEST-29',29);add('TEST-30',30,'success',10);add('TEST-31',31);
 for(const state of ['queued','manual','ambiguous','missing','review','rejected'])add('TEST-'+state,31,state);
 db.sql.exec("INSERT INTO notification_outbox(inquiry_id,kind,sent_at) VALUES('TEST-queued','customer',CURRENT_TIMESTAMP)");
 assert.equal(await retainPhotos(db,undefined),null);
 assert.equal(await retainPhotos(db,'unknown'),null);
 assert.equal(count(db,'inquiry_photos'),18);
 assert.deepEqual(await retainPhotos(db,'delete'),{mode:'delete',removed:12,ready:0,held:5});
 assert.equal(count(db,'inquiry_photos'),6);
 assert.equal(db.sql.prepare("SELECT COUNT(*) AS n FROM inquiry_photos WHERE inquiry_id='TEST-29'").get().n,1);
 assert.equal(db.sql.prepare("SELECT COUNT(*) AS n FROM inquiry_photos WHERE inquiry_id='TEST-rejected'").get().n,0);
 db.sql.exec("UPDATE inquiries SET spam_state='clear' WHERE spam_state='review'");
 assert.equal((await retainPhotos(db,'delete')).removed,0);
 db.sql.exec("UPDATE notification_outbox SET sent_at=CURRENT_TIMESTAMP WHERE kind='operator' AND sent_at IS NULL");
 assert.deepEqual(await retainPhotos(db,'delete'),{mode:'delete',removed:2,ready:0,held:3});
 assert.equal(count(db,'inquiries'),9);
});

test('TEST: isolated retention bounds the backlog by inquiry',async t=>{
 const {retainPhotos}=await import('./photo-retention.mjs');
 const {db,add}=retentionFixture(t);
 for(let n=0;n<11;n++)add('TEST-'+n,32,'success',2);
 assert.deepEqual(await retainPhotos(db,'delete'),{mode:'delete',removed:20,ready:2,held:0});
 assert.equal(count(db,'inquiry_photos'),2);
});

test('TEST ad spend: new opt-in only, attribution survives retries, commissions and paid amounts stay separate',async t=>{
 const {portal}=await import('./portal.mjs'),{pragueDay}=await import('./metrics.mjs');
 const {BEHAVIOR_POLICY}=await import('./behavior.mjs'),{attribution}=await import('./ad-results.mjs');
 const db=database(),env={...environment(db),METRICS_ENABLED:'true',METRICS_DETAIL_ENABLED:'true'};
 t.after(()=>db.sql.close());t.mock.method(globalThis,'fetch',proof);
 const x=payload({name:'Ukázka',email:'fiction@example.org',note:'',analytics_consent:true,analytics_policy:BEHAVIOR_POLICY,analytics_mode:'live',ad_scope:'cost-v1',ad_channel:'sklik'});
 for(const variant of [{ad_scope:null},{analytics_consent:false},{analytics_policy:'old'},{analytics_mode:'qa'}])assert.equal(attribution(env,{...x,...variant},x),'{}');
 assert.equal(attribution(env,x,{note:'REG01'}),'{}');
 assert(!attribution(env,{...x,ad_channel:'secret@example.com'},x).includes('secret'));
 const first=await worker.fetch(request(x),env);assert.equal(first.status,201);
 const id=(await first.json()).inquiry_id;
 assert.equal((await worker.fetch(request({...x,ad_channel:'google_ads'}),env)).status,200);
 assert.equal(JSON.parse(db.sql.prepare('SELECT attribution_json FROM inquiries WHERE id=?').get(id).attribution_json).channel,'sklik');
 const admin={role:'admin',subject:'admin'},partner={role:'partner',partner_id:'test'};
 const day=pragueDay(),api=(rows,actor=admin,days=1)=>portal(new Request('https://preprod.example/api/portal/ad-results?days='+days,rows?{method:'POST',headers:{Origin:'https://preprod.example','Content-Type':'application/json'},body:JSON.stringify({rows})}:{}),env,actor);
 const row={day,channel:'sklik',service:'clearance',halere:12345};
 for(const body of [undefined,[row]])assert.equal((await api(body,partner)).status,403);
 assert.equal((await api(null,null)).status,401);
 for(const rows of [[row,row],[{...row,day:'2025-02-31'}],[{...row,halere:-2}],[{...row,service:'bad'}]])assert.equal((await api(rows)).status,400);
 const report=async(days=1)=>{const a=await (await api(null,admin,days)).json();assert(!JSON.stringify(a).includes('fiction'));return a.rows.find(r=>r.service==='clearance'&&r.channel==='sklik')};
 assert.equal((await report()).spent,null);
 for(let i=0;i<2;i++)assert.equal((await api([row])).status,200);
 assert.equal(count(db,'ad_spend'),1);assert.equal((await report(7)).cpl,null);
 db.sql.exec("INSERT INTO partners(id,company_name,email) VALUES('p','Example','p@example.org')");
 db.sql.prepare("INSERT INTO partner_jobs(id,inquiry_id,status,price_czk,fee_czk,partner_id) VALUES('j',?,'done',9000,1800,'p')").run(id);
 db.sql.exec("INSERT INTO commission_invoices(id,job_id,partner_id,fee_czk) VALUES('c','j','p',1800)");
 let r=await report();assert.deepEqual([r.leads,r.jobs,r.done,r.fees,r.paid,r.cpl,r.cpa,r.balance],[1,1,1,1800,0,123.45,123.45,1676.55]);
 db.sql.exec("UPDATE commission_invoices SET status='paid'");assert.equal((await report()).cash,1676.55);
 db.sql.exec("UPDATE commission_invoices SET status='void'");assert.equal((await report()).fees,0);
 db.sql.exec("UPDATE inquiries SET note='TEST 42'");assert.equal((await report()).leads,0);
});

test('TEST ordinary prose: new opt-in through real-shaped offer, completion, one invoice and reports',async t=>{
 const {portal}=await import('./portal.mjs'),{BEHAVIOR_POLICY,makeReport}=await import('./behavior.mjs');
 const {adResults}=await import('./ad-results.mjs'),{leadDashboard}=await import('./lead-dashboard.mjs');
 const db=database(),env={...environment(db),METRICS_ENABLED:'true',METRICS_DETAIL_ENABLED:'true'};
 t.after(()=>db.sql.close());t.mock.method(globalThis,'fetch',proof);
 const input=payload({name:'Klient',note:'test výtahu',email:'client@example.invalid',
  analytics_consent:true,analytics_policy:BEHAVIOR_POLICY,analytics_mode:'live',ad_scope:'cost-v1',ad_channel:'sklik'});
 const accepted=await worker.fetch(request(input),env);
 assert.equal(accepted.status,201);
 const {inquiry_id,test_inquiry}=await accepted.json();assert.equal(test_inquiry,false);
 assert.equal((await worker.fetch(request(input),env)).status,200);
 assert.equal(db.sql.prepare("SELECT total FROM daily_behavior_metrics WHERE event='generate_lead' AND mode='live'").get().total,1);
 const admin={role:'admin',subject:'TEST-admin'},supplier={role:'partner',subject:'fixture',partner_id:'vendor'};
 const call=(path,data,actor=admin)=>portal(new Request('https://preprod.example/api/portal/'+path,{
  method:data?'POST':'GET',headers:{Origin:'https://preprod.example','Content-Type':'application/json'},
  body:data?JSON.stringify(data):undefined}),env,actor);
 const {inquiries}=await (await call('inquiries')).json();
 assert.equal(inquiries[0].is_test,0);assert.equal(inquiries[0].note,input.note);
 const {summary}=await (await call('operations')).json();assert.deepEqual([summary.mail_pending_live,summary.mail_pending_test],[2,0]);
 assert.equal((await leadDashboard(env,7,'all')).inquiries.total,1);
 for(const [id,company] of [['vendor','Firma'],['TEST-P','Firma ze simulace']])
  db.sql.prepare("INSERT INTO partners(id,company_name,email,status,contract_accepted_at) VALUES (?,?,?,'approved',CURRENT_TIMESTAMP)").run(id,company,id+'@example.invalid');
 const created=await call('jobs/create',{id:inquiry_id,price_czk:10000,commission:'standard20',confirmed_total:10000});
 assert.equal(created.status,201);const {id}=await created.json();
 assert.equal((await (await call('jobs')).json()).jobs[0].is_test,0);
 assert.equal((await call('jobs/offer',{id,partner_id:'TEST-P',revision:0})).status,409);
 assert.equal((await call('jobs/offer',{id,partner_id:'vendor',revision:0})).status,200);
 for(const step of ['accept','complete'])assert.equal((await call('jobs/'+step,{id},supplier)).status,200);
 const confirm=()=>call('jobs/confirm',{id,customer_confirmation_verified:true,evidence:'TEST synthetic confirmation'});
 assert.equal((await confirm()).status,200);assert.equal((await confirm()).status,409);
 assert.equal(count(db,'commission_invoices'),1);
 for(const actor of [admin,supplier])assert.deepEqual((await (await call('invoices',null,actor)).json()).invoices.map(x=>x.fee_czk),[2000]);
 db.sql.exec("UPDATE inquiries SET created_at='2026-12-22 12:00:00';UPDATE partner_jobs SET created_at='2026-12-22 12:00:00';UPDATE job_events SET created_at='2026-12-22 12:00:00'");
 const {business}=await makeReport(db,'2026-12-28');
 assert.deepEqual([business.inquiries,business.jobs_created,business.jobs_completed,business.commission_recorded],[1,1,1,2000]);
 const ad=await adResults(db,7,'2026-12-27','2026-12-30');
 const row=ad.rows.find(x=>x.service==='clearance'&&x.channel==='sklik');
 assert.deepEqual([ad.excluded,row.leads,row.done,row.fees,row.paid],[0,1,1,2000,0]);
});

test('TEST markers: historical records stay protected and a browser cannot whitelist a TEST or REG offer',async t=>{
 const {classifyInquiry,testInquiry,noTest}=await import('./inquiry-kind.mjs');
 const {portal}=await import('./portal.mjs');
 const db=database(),env=environment(db);t.after(()=>db.sql.close());t.mock.method(globalThis,'fetch',proof);
 const call=(path,data,actor={role:'admin',subject:'TEST-admin'})=>portal(new Request('https://preprod.example/api/portal/'+path,{
  method:'POST',headers:{Origin:'https://preprod.example','Content-Type':'application/json'},body:JSON.stringify(data)}),env,actor);
 db.sql.exec("INSERT INTO partners(id,company_name,email,status,contract_accepted_at) VALUES ('vendor','Firma','vendor@example.invalid','approved',CURRENT_TIMESTAMP)");
 const check=db.sql.prepare('SELECT '+noTest+' AS live FROM inquiries i WHERE id=?');
 const base={name:'Klient',email:'client@example.invalid',note:'test výtahu'};
 const markers=['TEST','TEST 01','TEST REG 52542815734 01','TEST PHOTO 123 02','RETEST 01','REG01','REG-02','TEST01','TEST-mail-partner','reg_02','[test]','Test: simulace','test 123','test nevolat','test only','test výtahu / TEST','test výtahu REG','Test poptávky','test objednávka','test odeslání','Test formuláře','test request','test booking'];
 for(const [index,fields] of [...markers.map(note=>({note})),...markers.map(name=>({name})),
   {email:'operator+test-voucher-a@example.invalid'},{email:'operator+retest-01@example.invalid'},{analytics_mode:'qa'}].entries()){
  const data={...base,...fields,scope:{}};
  classifyInquiry(data,fields.analytics_mode);assert.equal(testInquiry(data),true,JSON.stringify(fields));
  const result=await worker.fetch(request(payload({...base,...fields,phone:'+420000000'+String(index).padStart(3,'0'),
   scope:{test_context:'prose-v1'},test_context:'prose-v1',test_inquiry:false})),env);
  assert.equal(result.status,201,JSON.stringify(fields));
  const {inquiry_id,test_inquiry}=await result.json();assert.equal(test_inquiry,true);
  assert.equal(check.get(inquiry_id).live,0,JSON.stringify(fields));
  const {id}=await (await call('jobs/create',{id:inquiry_id,price_czk:10000,commission:'standard20',confirmed_total:10000})).json();
  assert.ok(id);assert.equal((await call('jobs/offer',{id,partner_id:'vendor',revision:0})).status,409);
  db.sql.exec('DELETE FROM intake_rate_limits');
 }
 assert.equal(count(db,'job_offers'),0);assert.equal(count(db,'commission_invoices'),0);
 // A previously open offer must not let either actor bypass the current filter.
 const {id}=db.sql.prepare("SELECT id FROM partner_jobs LIMIT 1").get();
 db.sql.prepare("UPDATE partner_jobs SET status='offered',revision=1 WHERE id=?").run(id);
 db.sql.prepare("INSERT INTO job_offers(job_id,partner_id) VALUES (?,'vendor')").run(id);
 assert.equal((await call('jobs/accept',{id},{role:'partner',partner_id:'vendor',subject:'fixture'})).status,409);
 assert.equal((await call('jobs/progress',{id,partner_id:'vendor',revision:1,action:'accept',evidence:'TEST fixture'})).status,409);
 assert.equal(db.sql.prepare("SELECT status FROM partner_jobs WHERE id=?").get(id).status,'offered');
 for(const note of ['Převoz regálu','Regály','Naložit REGÁL']){
  const data={...base,note,scope:{}};classifyInquiry(data,'live');assert.equal(testInquiry(data),false,note);
  const result=await worker.fetch(request(payload({...base,note})),env);
  assert.equal(result.status,201);const {inquiry_id}=await result.json();
  assert.equal(check.get(inquiry_id).live,1,note);
 }
 for(const note of ['Test nosnosti předem','Zajistíme test zařízení','test výtahu','Otázka na test před přesunem','test výtahu a převoz regálu']){
  const data={...base,note,scope:{}};classifyInquiry(data,'live');assert.equal(testInquiry(data),false,note);
  const legacy=crypto.randomUUID();
  db.sql.prepare("INSERT INTO inquiries(id,request_key,service,postcode,scope_json,estimate_min_czk,estimate_max_czk,pricing_version,name,phone,timing,spam_state,note) VALUES (?,?,'flat','37901','{}',3000,5000,'fixture','Klient','000000000','specific','clear',?)").run(legacy,legacy,note);
  assert.equal(check.get(legacy).live,0,note);
  db.sql.prepare("UPDATE inquiries SET scope_json=? WHERE id=?").run(JSON.stringify(data.scope),legacy);
  assert.equal(check.get(legacy).live,1,note);
 }
});
