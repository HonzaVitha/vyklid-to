import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {portal} from './portal.mjs';
import {loginApi,partnerSession} from './partner-login.mjs';
import {TEST_ID} from './partner-profiles.mjs';

const origin='https://zvladnem.to';
const admin={role:'admin',subject:'TEST-admin'};
const contact={company_name:'Fiktivní firma',name:'TEST kontakt',company_id:'00000000',email:'test1@example.invalid',address:'TEST sídlo',phone:'000000000',fleet:'Dodávka',regions:['Jihočeský']};
function fixture(t){
 const sql=new DatabaseSync(':memory:');t.after(()=>sql.close());
 const dir=new URL('./migrations/',import.meta.url);
 for(const file of readdirSync(dir).sort())sql.exec(readFileSync(new URL(file,dir),'utf8'));
 const DB={prepare(q){
  const stmt=sql.prepare(q);let params=[];
  return {bind(...args){params=args;return this;},first:async()=>stmt.get(...params),all:async()=>({results:stmt.all(...params)}),run:()=>({meta:{changes:stmt.run(...params).changes}})};
 },async batch(statements){
  sql.exec('BEGIN');try{const results=statements.map(s=>s.run());sql.exec('COMMIT');return results;}catch(e){sql.exec('ROLLBACK');throw e;}
 }};
 const env={DB,PORTALS_ENABLED:'true',INTAKE_PROTECTION:'guard',INTAKE_GUARD_SECRET:'only-for-this-test-1234567890123456789',MAIL_API_KEY:'TEST',MAIL_FROM:'TEST <test@example.invalid>',OPERATOR_EMAIL:'operator@example.invalid'};
 const mails=[];
 t.mock.method(globalThis,'fetch',async(url,opts)=>{assert.equal(url,'https://api.resend.com/emails');mails.push(JSON.parse(opts.body));return Response.json({id:'TEST'});});
 const post=(path,data)=>new Request(origin+'/api/'+path,data?{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(data)}:{});
 const call=(path,data,actor=admin)=>portal(post('portal/'+path,data),env,actor);
 const auth=(op,data)=>loginApi(post('partner/auth/'+op,data),env,{},op);
 const session=cookie=>partnerSession(new Request(origin+'/partner',{headers:{cookie}}),env);
 async function invite(id,email){
  assert.equal((await call('partners/invite',{id})).status,200);
  assert.deepEqual(mails.at(-1).to,[email]);
  return mails.at(-1).text.match(/pozvanka=([a-f0-9]{64})/)[1];
 }
 async function activate(id,email){
  const token=await invite(id,email),credentials={email,proof:'a'.repeat(64)};
  assert.equal((await auth('set',{...credentials,token})).status,200);
  const login=await auth('login',credentials);assert.equal(login.status,200);
  return login.headers.get('Set-Cookie').split(';')[0];
 }
 const list=async()=> (await (await call('partners')).json()).partners;
 return {sql,call,auth,session,activate,invite,list,mails};
}
test('TEST partner approval requires a verified login, matching revision, a real calendar date and evidence before an offer',async t=>{
 const {call,activate,sql,session,list,mails}=fixture(t);
 const {id}=await (await call('partners/save',contact)).json();
 const approval={id,revision:1,contract_date:'2024-02-29',evidence:'TEST doklad'};
 const approve=(patch={},actor=admin)=>call('partners/approve',{...approval,...patch},actor);
 const partner={role:'partner',partner_id:id,subject:'TEST-partner'};
 assert.equal((await approve()).status,409);
 const cookie=await activate(id,contact.email);
 assert.equal((await session(cookie)).ready,false);
 assert.equal((await approve({},partner)).status,403);
 assert.equal((await approve({id:TEST_ID})).status,400);
 for(const contract_date of [undefined,'2025-02-29','2024-11-31','2024-12','2099-12-31','2024-01-01T00:00:00Z'])assert.equal((await approve({contract_date})).status,400);
 assert.equal((await approve({evidence:' '})).status,400);
 assert.equal((await approve({revision:2})).status,409);
 sql.exec("INSERT INTO inquiries(id,request_key,service,postcode,scope_json,estimate_min_czk,estimate_max_czk,pricing_version,name,phone,timing,spam_state,email) VALUES ('TEST-p','TEST-p','flat','37901','{}',3000,5000,'TEST','Fiktivní zákazník','000000000','specific','clear','test@example.invalid')");
 const job=(await (await call('jobs/create',{id:'TEST-p',price_czk:4000,fee_czk:0})).json()).id;
 const offer=()=>call('jobs/offer',{id:job,partner_id:id,revision:0,notify:true});
 assert.equal((await offer()).status,409);assert.equal(mails.length,1);
 assert.equal((await approve()).status,200);
 assert.equal((await session(cookie)).ready,true);
 assert.equal((await approve()).status,409);
 const [p]=await list();assert.equal(p.contract_accepted_at,approval.contract_date);assert.equal(p.status,'approved');assert.equal(p.revision,2);
 const audit=sql.prepare('SELECT approved_by,approval_note FROM partner_logins WHERE partner_id=?').get(id);
 assert.equal(audit.approved_by,admin.subject);assert.equal(audit.approval_note,approval.evidence);
 // A reserved TEST mailbox still blocks delivery after supplier approval.
 assert.equal((await offer()).status,409);assert.equal(mails.length,1);
 sql.exec("UPDATE inquiries SET email='fixture@example.invalid' WHERE id='TEST-p'");
 assert.equal((await (await offer()).json()).sent,true);assert.deepEqual(mails.at(-1).to,[contact.email]);
 assert.equal((await call('jobs/accept',{id:job},await session(cookie))).status,200);
});
test('TEST profile edits revoke previous credentials, links and approval only on identity change',async t=>{
 const {call,activate,auth,session,invite,list,sql}=fixture(t);
 const {id}=await (await call('partners/save',contact)).json();
 const approve=revision=>call('partners/approve',{id,revision,contract_date:'2024-01-02',evidence:'TEST doklad'});
 const save=(patch,actor)=>call('partners/save',{...contact,id,revision:1,...patch},actor);
 const email='test2@example.invalid',company_id='00000001';
 const old=await invite(id,contact.email);
 assert.equal((await save({email})).status,200);
 assert.equal((await auth('set',{email,token:old,proof:'a'.repeat(64)})).status,401);
 assert.equal((await call('partners/invite',{id,email:contact.email})).status,400);
 const first=await activate(id,email);
 assert.equal((await approve(1)).status,409);assert.equal((await approve(2)).status,200);
 assert.equal((await save({revision:3,email:email.toUpperCase(),phone:'000000001'})).status,200);
 assert.equal((await session(first)).ready,true);
 assert.equal((await save({revision:3,email,company_id})).status,409);
 assert.equal((await save({revision:4,email,company_id},await session(first))).status,403);
 sql.prepare("INSERT INTO portal_users(subject,role,partner_id) VALUES('TEST-access','partner',?)").run(id);
 assert.equal((await save({revision:4,email,company_id})).status,200);
 assert.equal(sql.prepare("SELECT enabled FROM portal_users WHERE subject='TEST-access'").get().enabled,0);
 assert.equal(await session(first),null);
 assert.equal((await auth('login',{email,proof:'a'.repeat(64)})).status,401);
 const [p]=await list();assert.equal(p.status,'pending');assert.equal(p.activated,0);assert.equal(p.contract_accepted_at,null);assert.equal(p.company_id,company_id);
 const second=await activate(id,email);assert.equal((await approve(5)).status,200);
 assert.equal((await session(second)).ready,true);assert.equal(await session(first),null);
 assert.equal((await save({revision:6,company_id})).status,200);
 assert.equal(await session(second),null);assert.equal((await approve(7)).status,409);
 assert.equal((await list())[0].email,contact.email);
 assert.equal((await call('partners/save',{...contact,email,company_id:'00000002'})).status,200);
 assert.equal((await save({revision:7,email,company_id})).status,400);
 assert.equal((await save({revision:7,company_id:'00000002'})).status,400);
 assert.equal((await save({id:TEST_ID,revision:1})).status,400);
 assert.equal((await list()).find(p=>p.id===id).revision,7);
});
