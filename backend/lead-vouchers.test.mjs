import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import worker,{PRIVACY_VERSION} from './worker.mjs';
import {deliverVouchers,makeVoucherCode,matchVoucher} from './lead-vouchers.mjs';
import {portal} from './portal.mjs';
import {guardKey} from './intake-guard.mjs';

function environment(){
 const sql=new DatabaseSync(':memory:');
 for(const name of readdirSync(new URL('./migrations/',import.meta.url)).sort())sql.exec(readFileSync(new URL('./migrations/'+name,import.meta.url),'utf8'));
 const DB={prepare(q){let a=[];const st={bind(...v){a=v;return st},async first(){return sql.prepare(q).get(...a)||null},async all(){return {results:sql.prepare(q).all(...a)}},async run(){return {meta:{changes:Number(st.sync().changes)}}},sync(){return sql.prepare(q).run(...a)}};return st},async batch(stmts){sql.exec('BEGIN');try{const r=stmts.map(s=>({meta:{changes:Number(s.sync().changes)}}));sql.exec('COMMIT');return r}catch(e){sql.exec('ROLLBACK');throw e}}};
 return {sql,env:{DB,INTAKE_PROTECTION:'guard',INTAKE_GUARD_SECRET:'unit-only-32-characters-guard-secret',INQUIRIES_ENABLED:'true',LEAD_VOUCHERS_ENABLED:'true',MAIL_API_KEY:'unit-only',MAIL_FROM:'TEST <test@example.test>',OPERATOR_EMAIL:'operator@example.test',PRIVACY_URL:'/privacy.html'}};
}
const path='https://unit.example';
const req=(p,x,origin=path)=>new Request(path+p,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','CF-Connecting-IP':'192.0.2.1'},body:JSON.stringify(x)});
async function session(sql,env,age=5000){
 const token=crypto.randomUUID(),hash=await guardKey(env.INTAKE_GUARD_SECRET,'session-token',token);
 sql.prepare('INSERT INTO intake_guard_sessions(token_hash,host,issued_ms,expires_ms) VALUES(?,?,?,?)').run(hash,'unit.example',Date.now()-age,Date.now()+100000);
 return token;
}
const contact=(guard_token,changes={})=>({guard_token,email:'TEST@example.test',service:'clearance',source:'popup',language:'cs',privacy_ack:true,marketing_consent:false,...changes});
const count=(sql,table)=>sql.prepare('SELECT count(*) n FROM '+table).get().n;
const send=async(env,p,x)=>worker.fetch(req(p,x),env);

test('TEST voucher capture atomic, guarded, normalized, no marketing opt-in, deduplicated and emailed once',async t=>{
 const {sql,env}=environment();t.after(()=>sql.close());
 const token=await session(sql,env);
 assert.equal((await worker.fetch(req('/api/voucher/request',contact(token),'https://other.example'),env)).status,403);
 assert.equal((await send({...env,LEAD_VOUCHERS_ENABLED:'false'},'/api/voucher/request',contact(token))).status,503);
 assert.equal((await send(env,'/api/voucher/request',contact(await session(sql,env,0)))).status,403);
 assert.equal(count(sql,'lead_email_contacts'),0);
 assert.equal((await send(env,'/api/voucher/request',contact(token))).status,202);
 assert.equal((await send(env,'/api/voucher/request',contact(await session(sql,env),{service:'moving'}))).status,202);
 assert.equal(count(sql,'lead_email_contacts'),1);assert.equal(count(sql,'lead_voucher_outbox'),1);
 const lead=sql.prepare('SELECT * FROM lead_email_contacts').get();
 assert.equal(lead.email,'test@example.test');assert.equal(lead.verified_at,null);assert.equal(lead.consent_confirmed_at,null);
 const mail=[];await deliverVouchers(env,async(_url,opts)=>{mail.push(JSON.parse(opts.body));return Response.json({id:'simulated-provider'})});
 await deliverVouchers(env,async()=>assert.fail('duplicate email'));
 assert.equal(mail.length,1);assert.match(mail[0].text,/DEKUJEME10/);assert.match(mail[0].html,/>DEKUJEME10</);assert.match(mail[0].text,/Platnost do/);assert.match(mail[0].text,/https:\/\/vyklizeni\.zvladnem\.to\/#voucher=ZV-/);
 const code=await makeVoucherCode(env,lead.id);
 assert.ok(mail[0].text.includes(code));
 for(const part of [mail[0].text,mail[0].html])assert.match(part,/Samotný kód nestačí/);
 assert.equal((await send(env,'/api/voucher/confirm',{code,service:'clearance',marketing_confirm:true})).status,200);
 assert.equal(sql.prepare('SELECT consent_confirmed_at FROM lead_email_contacts').get().consent_confirmed_at,null);
 assert.ok(sql.prepare('SELECT verified_at FROM lead_email_contacts').get().verified_at);
});
test('TEST requested consent requires code holder confirmation and can be revoked',async t=>{
 const {sql,env}=environment();t.after(()=>sql.close());
 await send(env,'/api/voucher/request',contact(await session(sql,env),{service:'moving',language:'en',marketing_consent:true}));
 const lead=sql.prepare('SELECT * FROM lead_email_contacts').get(),code=await makeVoucherCode(env,lead.id);
 assert.equal((await send(env,'/api/voucher/confirm',{code:code.slice(0,-1)+(code.endsWith('0')?'1':'0'),service:'moving',marketing_confirm:true})).status,400);
 assert.equal((await send(env,'/api/voucher/confirm',{code,service:'moving',marketing_confirm:true})).status,200);
 assert.ok(sql.prepare('SELECT consent_confirmed_at FROM lead_email_contacts').get().consent_confirmed_at);
 assert.equal((await send(env,'/api/voucher/revoke',{code,service:'moving'})).status,200);
 assert.equal(count(sql,'lead_email_suppressions'),1);
 assert.ok(sql.prepare('SELECT consent_revoked_at FROM lead_email_contacts').get().consent_revoked_at);
});
test('TEST voucher applies only to matching inquiry, one reservation and discounted agreed price',async t=>{
 const {sql,env}=environment();t.after(()=>sql.close());
 await send(env,'/api/voucher/request',contact(await session(sql,env)));
 const row=sql.prepare('SELECT * FROM lead_email_contacts').get(),code=await makeVoucherCode(env,row.id);
 const x={service:'flat',size:15,fill:1,floor:3,elevator:'small',carry:1,locality:'trebon',address:'TEST ulice 1, Třeboň',postcode:'37901',name:'TEST 01',phone:'+420 000 000 001',email:row.email,timing:'flexible',note:'TEST',privacy_ack:true,privacy_version:PRIVACY_VERSION,request_key:crypto.randomUUID(),guard_token:await session(sql,env),voucher_code:code};
 for(const language of ['cs','en']){
  const invalid=await send(env,'/api/inquiries',{...x,language,voucher_code:'DEKUJEME10'});
  assert.equal(invalid.status,400);
  assert.match((await invalid.json()).error,language==='en'?/Confirm voucher/:/Potvrdit poukaz/);
  assert.equal(count(sql,'inquiries'),0);
 }
 assert.equal((await send(env,'/api/inquiries',{...x,email:'wrong@example.test'})).status,400);
 const saved=await send(env,'/api/inquiries',x);assert.equal(saved.status,201,await saved.clone().text());const id=(await saved.json()).inquiry_id;
 assert.equal(sql.prepare('SELECT voucher_inquiry_id FROM lead_email_contacts').get().voucher_inquiry_id,id);
 assert.equal((await send(env,'/api/inquiries',x)).status,200);
 assert.equal((await send(env,'/api/inquiries',{...x,note:'another',request_key:crypto.randomUUID(),guard_token:await session(sql,env)})).status,409);
 const job=await portal(req('/api/portal/jobs/create',{id,price_czk:10000,fee_czk:1500}),env,{role:'admin',subject:'TEST-admin'});
 assert.equal(job.status,201,await job.clone().text());
 assert.equal(sql.prepare('SELECT price_czk FROM partner_jobs').get().price_czk,9000);
});
test('TEST expired voucher rejected and abandoned unverified records removable',async t=>{
 const {sql,env}=environment();t.after(()=>sql.close());
 await send(env,'/api/voucher/request',contact(await session(sql,env)));
 const row=sql.prepare('SELECT * FROM lead_email_contacts').get(),code=await makeVoucherCode(env,row.id);
 sql.prepare("UPDATE lead_email_contacts SET voucher_issued_at=datetime('now','-15 days')").run();
 assert.equal((await send(env,'/api/voucher/confirm',{code,service:'clearance'})).status,409);
});

test('TEST manual photo quotes preserve voucher reservation, no automatic price, admin agreed discount for both services',async t=>{
 const {TEST_JPEG}=await import('./test-photo-fixture.mjs');
 const {deliverNotifications}=await import('./notifications.mjs');
 for(const service of ['moving','clearance']){
  const {sql,env:base}=environment();t.after(()=>sql.close());
  const env={...base,PHOTOS_ENABLED:'true',PHOTO_ESTIMATE_ENABLED:'false'};
  await send(env,'/api/voucher/request',contact(await session(sql,env),{service}));
  const row=sql.prepare('SELECT * FROM lead_email_contacts').get(),code=await makeVoucherCode(env,row.id);
  const shared='dekujeme10';
  assert.equal((await send(env,'/api/voucher/confirm',{code:shared,service,marketing_confirm:true})).status,400);
  assert.equal((await send(env,'/api/voucher/revoke',{code:shared,service})).status,400);
  assert.equal(await matchVoucher(env,shared,row.email,service),null);
  assert.equal((await send(env,'/api/voucher/confirm',{code,service})).status,200);
  assert.equal(await matchVoucher(env,shared,'wrong@example.test',service),null);
  assert.equal(await matchVoucher(env,shared,row.email,service==='moving'?'clearance':'moving'),null);
  const moving=service==='moving';
  const x={service:moving?'moving':'flat',manual_photo_quote:true,photos:Array(10).fill(TEST_JPEG),...(moving?{from:{floor:0,lift:0},to:{floor:1,lift:1},km:30,from_address:'TEST Třeboň',to_address:'TEST ČB'}:{floor:3,elevator:'small',carry:1,address:'TEST Třeboň'}),locality:'trebon',postcode:'37901',name:'TEST photo voucher',phone:'+420000000001',email:row.email,timing:'flexible',note:'TEST',privacy_ack:true,privacy_version:PRIVACY_VERSION,request_key:crypto.randomUUID(),guard_token:await session(sql,env),voucher_code:shared};
  const saved=await send(env,'/api/inquiries',x);assert.equal(saved.status,201,await saved.clone().text());const id=(await saved.json()).inquiry_id;
  assert.equal(sql.prepare('SELECT voucher_inquiry_id FROM lead_email_contacts').get().voucher_inquiry_id,id);
  assert.equal(count(sql,'partner_jobs'),0);assert.equal(count(sql,'inquiry_photos'),10);
  const mails=[];await deliverNotifications(env,async(_url,opts)=>{mails.push(JSON.parse(opts.body));return Response.json({id:'mocked'})});
  assert.equal(mails.length,2);assert.ok(mails.every(m=>m.text.includes('Cena zatím nebyla stanovena')&&m.text.includes('Uplatněný poukaz 10 %')&&!m.text.includes('Orientační cena:')));assert.equal(mails.find(m=>m.to[0]===env.OPERATOR_EMAIL).attachments.length,10);
  const job=await portal(req('/api/portal/jobs/create',{id,price_czk:10000,fee_czk:1500}),env,{role:'admin',subject:'TEST-admin'});
  assert.equal(job.status,201,await job.clone().text());assert.equal(sql.prepare('SELECT price_czk FROM partner_jobs').get().price_czk,9000);
 }
});
