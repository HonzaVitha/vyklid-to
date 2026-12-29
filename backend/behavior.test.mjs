import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {BEHAVIOR_POLICY,behaviorEvent,behaviorStatement,behaviorReady,period,summarize,makeReport,storeWeeklyReport} from './behavior.mjs';
import {POLICY_VERSION,DETAILED_POLICY,serializeChoice,readChoice,eventPayload,regionCategory} from '../consent.js';
const live={analytics:true,marketing:false,policy:DETAILED_POLICY},choice={analytics:true,marketing:false};
const base={analytics_consent:true,analytics_policy:BEHAVIOR_POLICY,event:'estimate_completed',service:'flat',analytics_source:'google',analytics_region:'prague',analytics_screen:'narrow'};
function database(){
 const sql=new DatabaseSync(':memory:');
 for(const name of readdirSync(new URL('./migrations/',import.meta.url)).sort())sql.exec(readFileSync(new URL('./migrations/'+name,import.meta.url),'utf8'));
 return {sql,prepare(query){let args=[];const stmt={bind(...a){args=a;return stmt;},async first(){return sql.prepare(query).get(...args)||null;},async all(){return {results:sql.prepare(query).all(...args)};},async run(){return {meta:{changes:Number(sql.prepare(query).run(...args).changes)}};}};return stmt;}};
}
test('v3 requires fresh consent; old grant and public spoofed lead are refused',()=>{
 const old=serializeChoice(choice,{analytics:true,marketing:false},1000);
 assert.equal(JSON.parse(old).version,POLICY_VERSION);
 assert.equal(readChoice(old,live,1100),null);
 assert.deepEqual(readChoice(serializeChoice(choice,live,1000),live,1100),choice);
 assert.equal(eventPayload('scroll_50','hub',null,null,live),null);
 assert.equal(eventPayload('scroll_50','hub',null,choice,{analytics:true}),null);
 assert.equal(eventPayload('generate_lead','moving',null,choice,live),null);
 assert.equal(behaviorEvent({...base,analytics_consent:false}),null);
 assert.equal(behaviorEvent({...base,event:'generate_lead'}),null);
 assert.equal(behaviorEvent({...base,analytics_policy:POLICY_VERSION}),null);
 assert.equal(behaviorReady({DB:{},INTAKE_GUARD_SECRET:'unit-only',METRICS_ENABLED:'true'}),false);
 assert.equal(regionCategory('trebon'),'south_bohemia');
 assert.equal(regionCategory('praha-1'),'prague');
});
test('only allowlisted dimensions persist and QA markers are distinct, no customer details',async()=>{
 const db=database();
 let item=behaviorEvent({...base,name:'Never store',email:'private',analytics_source:'raw URL'});
 assert.deepEqual(item,{event:'estimate_completed',service:'clearance',source:'other',region:'prague',screen:'narrow',mode:'live'});
 await behaviorStatement(db,item,'2026-12-22').run();
 await behaviorStatement(db,item,'2026-12-22').run();
 await behaviorStatement(db,behaviorEvent({...base,analytics_mode:'qa'}),'2026-12-22').run();
 const lead=behaviorEvent(base,{name:'Testing person',note:'TEST 01',service:'flat',scope:{locality:'trebon'}});
 assert.equal(lead.mode,'qa');assert.equal(lead.region,'south_bohemia');
 await behaviorStatement(db,lead,'2026-12-22').run();
 assert.deepEqual(db.sql.prepare('PRAGMA table_info(daily_behavior_metrics)').all().map(r=>r.name),['day','event','service','source','region','screen','mode','total']);
 const report=await makeReport(db,'2026-12-28');
 assert.equal(report.total.estimate_completed,2);assert.equal(report.qa.estimate_completed,1);assert.equal(report.qa.generate_lead,1);assert.equal(report.total.generate_lead,0);
 assert.equal(report.business.inquiries,0);
 assert.equal(await storeWeeklyReport(db,'2026-12-29'),true);
 assert.equal(await storeWeeklyReport(db,'2026-12-28'),false);
 assert.equal(await storeWeeklyReport(db,'2026-12-29'),false);
 assert.equal(db.sql.prepare('SELECT count(*) n FROM weekly_behavior_reports').get().n,1);
 db.sql.close();
});
test('weekly boundaries Prague and small sample recommendation; evidence-based priority',()=>{
 const w=period('2026-12-29');assert.deepEqual(w,{start:'2026-12-21',end:'2026-12-28',previousStart:'2026-12-14'});
 const row=(event,total)=>({day:'2026-12-21',mode:'live',event,service:'moving',region:'unknown',source:'direct',screen:'wide',total});
 const r=summarize([row('page_view',100),row('estimate_start',20),row('submit_attempt',12),row('submit_error',3)],w);
 assert.match(r.suggestions[0].text,/chyby odesílání/i);assert.equal(r.total.page_view,100);
 assert.match(summarize([],w).suggestions[0].text,/nedostatečný vzorek/);
});
test('operational report uses Prague period and excludes QA names/notes independently of consent',async()=>{
 const db=database();
 const insert=db.sql.prepare("INSERT INTO inquiries(id,created_at,request_key,service,postcode,scope_json,estimate_min_czk,estimate_max_czk,pricing_version,name,phone,timing,note,spam_state) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
 for(const [id,date,name,note] of [['fixture-real','2026-12-20 23:30:00','Fiktivní příklad','',],['fixture-qa','2026-12-21 12:00:00','TEST 01','TEST',],['fixture-out','2026-12-20 22:30:00','Fiktivní mimo období','',]]){
  insert.run(id,date,id,'flat','37901','{}',100,200,'fixture',name,'000000000','flexible',note,'clear');
 }
 const r=await makeReport(db,'2026-12-28');
 assert.equal(r.business.inquiries,1);assert.equal(r.total.generate_lead,0);
 assert.ok(!JSON.stringify(r).includes('Fiktivní příklad'));
 db.sql.close();
});
