import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {portal} from './portal.mjs';
import {STAFF_JS} from './staff-ui.mjs';
import {CONSENT_VERSION} from './lead-campaigns.mjs';

const admin={role:'admin',subject:'TEST-admin'},partner={role:'partner',subject:'TEST-partner',partner_id:'TEST-partner'};
function database(){
 const sql=new DatabaseSync(':memory:');
 for(const name of readdirSync(new URL('./migrations/',import.meta.url)).sort())sql.exec(readFileSync(new URL('./migrations/'+name,import.meta.url),'utf8'));
 const DB={prepare(query){let args=[];const stmt={bind(...a){args=a;return stmt;},async first(){return sql.prepare(query).get(...args)||null},async all(){return {results:sql.prepare(query).all(...args)}},async run(){return {meta:{changes:Number(sql.prepare(query).run(...args).changes)}}}};return stmt}};
 return {DB,sql};
}
function inquiry(sql,email,service='moving',spam='clear'){
 const id=crypto.randomUUID();
 sql.prepare("INSERT INTO inquiries(id,request_key,service,postcode,scope_json,estimate_min_czk,estimate_max_czk,pricing_version,name,phone,email,timing,spam_state) VALUES(?,?,?,'37901','{}',100,200,'TEST','TEST','000000000',?,'flexible',?)").run(id,id,service,email,spam);
}
function lead(sql,email,service='moving',language='cs',{verified=true,consented=true,review='clear',issued=true,expired=false,revoked=false}={}){
 sql.prepare("INSERT INTO lead_email_contacts(id,email,service,language,source,review_state,verified_at,consent_confirmed_at,consent_version,voucher_issued_at,consent_revoked_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)").run(
 crypto.randomUUID(),email,service,language,'popup',review,verified?'2020-01-01 00:00:00':null,verified&&consented?'2020-01-01 00:00:00':null,verified&&consented?CONSENT_VERSION:null,issued?(expired?'2020-01-01 00:00:00':new Date(Date.now()-1000).toISOString()):null,revoked?'2020-01-02 00:00:00':null);
}
const call=(DB,path,data,actor=admin,origin='https://unit.example')=>portal(new Request('https://unit.example/api/portal/marketing/'+path,data===undefined?{}:{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(data)}),{DB},actor);
async function json(response,status=200){assert.equal(response.status,status,await response.clone().text());assert.equal(response.headers.get('Cache-Control'),'no-store');return response.json()}
test('TEST directory deduplicates leads and inquiries, does not opt in inquiry contacts, suppresses conversion and honors review',async()=>{
 const {DB,sql}=database();
 inquiry(sql,'FIRST@example.test');inquiry(sql,'first@example.test','flat');
 lead(sql,'first@example.test','moving');
 lead(sql,'eligible@example.test','moving');lead(sql,'eligible@example.test','clearance','en');
 lead(sql,'pending@example.test','moving','cs',{verified:false});
 lead(sql,'noconsent@example.test','moving','cs',{consented:false});
 lead(sql,'expired@example.test','moving','cs',{expired:true});
 lead(sql,'revoked@example.test','moving','cs',{revoked:true});
 inquiry(sql,'review@example.test','moving','review');inquiry(sql,'spam@example.test','moving','rejected');
 const data=await json(await call(DB,'contacts'));
 assert.equal(data.total,7);assert.equal(data.eligible,1);
 const byEmail=Object.fromEntries(data.contacts.map(r=>[r.email,r]));
 assert.equal(byEmail['first@example.test'].status,'converted');assert.equal(byEmail['first@example.test'].inquiry_count,2);
 assert.equal(byEmail['eligible@example.test'].status,'eligible');assert.equal(byEmail['eligible@example.test'].consent,1);
 assert.equal(byEmail['pending@example.test'].status,'unverified');
 assert.equal(byEmail['noconsent@example.test'].consent,0);assert.equal(byEmail['expired@example.test'].status,'no_consent');
 assert.equal(byEmail['revoked@example.test'].revoked,1);assert.equal(byEmail['review@example.test'].status,'review');
 assert.equal(byEmail['spam@example.test'],undefined);
 const filtered=await json(await call(DB,'contacts/search',{service:'clearance',status:'eligible',search:'ELIGIBLE',offset:0}));
 assert.equal(filtered.total,1);assert.equal(filtered.contacts[0].email,'eligible@example.test');
 sql.close();
});
test('TEST contact pages include every record rather than a fixed maximum; suppress is idempotent and stops both services',async()=>{
 const {DB,sql}=database();
 for(let i=0;i<55;i++)inquiry(sql,'contact'+String(i).padStart(2,'0')+'@example.test');
 lead(sql,'suppress@example.test','moving');lead(sql,'suppress@example.test','clearance');
 const p1=await json(await call(DB,'contacts')),p2=await json(await call(DB,'contacts/search',{offset:50}));
 assert.equal(p1.total,56);assert.equal(p1.contacts.length,50);assert.equal(p2.contacts.length,6);
 assert.equal(new Set([...p1.contacts,...p2.contacts].map(x=>x.email)).size,56);
 for(let i=0;i<2;i++)await json(await call(DB,'contacts/suppress',{email:'SUPPRESS@example.test',reason:'manual'}));
 const data=await json(await call(DB,'contacts/search',{search:'suppress'}));
 assert.equal(data.contacts[0].status,'suppressed');assert.equal(data.eligible,0);
 assert.equal(sql.prepare('SELECT count(*) n FROM lead_email_suppressions').get().n,1);
 await json(await call(DB,'contacts/suppress',{email:'unknown@example.test',reason:'manual'}),404);
 sql.close();
});
test('TEST campaign defaults, custom draft, persisted text, revision conflict, pause and planning counts',async()=>{
 const {DB,sql}=database();
 lead(sql,'opted-in@example.test');
 const list=await json(await call(DB,'campaigns'));
 assert.equal(list.campaigns.length,4);assert.equal(list.sending_enabled,false);
 const original=list.campaigns.find(c=>c.id==='moving-cs');assert.equal(original.eligible_contacts,1);assert.equal(original.steps.length,5);
 const change={...original,title:'TEST změna',steps:original.steps.map((m,i)=>i===0?{...m,subject:'TEST náhled'}:m),state:'ready'};
 const saved=await json(await call(DB,'campaigns/save',change));assert.equal(saved.revision,1);assert.equal(saved.sending_enabled,false);
 await json(await call(DB,'campaigns/save',change),409);
 const reread=await json(await call(DB,'campaigns'));const edited=reread.campaigns.find(c=>c.id===original.id);
 assert.equal(edited.title,'TEST změna');assert.equal(edited.steps[0].subject,'TEST náhled');assert.equal(edited.state,'ready');
 await json(await call(DB,'campaigns/save',{...edited,state:'paused'}));
 const created=await json(await call(DB,'campaigns/save',{...original,id:null,title:'TEST vlastní',state:'draft',revision:0}),201);
 assert.match(created.id,/^[0-9a-f-]+$/);assert.notEqual(created.id,original.id);
 const final=await json(await call(DB,'campaigns'));assert.equal(final.campaigns.length,5);assert.equal(final.campaigns.find(c=>c.id===original.id).state,'paused');
 sql.close();
});
test('TEST marketing API requires admin and same-origin writes, forbids unsafe or malformed states and has no send action',async()=>{
 const {DB,sql}=database();
 const anon=await call(DB,'contacts',undefined,null);assert.equal(anon.status,401);
 for(const path of ['contacts','campaigns'])await json(await call(DB,path,undefined,partner),403);
 await json(await call(DB,'contacts/search',{},partner),403);
 await json(await call(DB,'contacts/search',{},admin,'https://evil.example'),403);
 const {campaigns}=await json(await call(DB,'campaigns'));const original=campaigns[0];
 for(const invalid of [{...original,state:'active'},{...original,steps:[{...original.steps[0],day:14}]},{...original,steps:[{...original.steps[0],subject:'Bad\nHeader'}]},{...original,steps:[original.steps[0],original.steps[0]]}])await json(await call(DB,'campaigns/save',invalid),400);
 await json(await call(DB,'campaigns/send',{}),404);
 await json(await call(DB,'contacts/search',{search:42}),400);
 assert.equal(sql.prepare('SELECT count(*) n FROM lead_campaign_drafts').get().n,0);
 assert.match(STAFF_JS,/E-mailové kontakty/);assert.match(STAFF_JS,/E-mailové kampaně/);
 assert.doesNotThrow(()=>new Function(STAFF_JS));
 sql.close();
});
