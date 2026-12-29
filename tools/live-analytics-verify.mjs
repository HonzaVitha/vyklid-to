// Aggregate-only live acceptance. No export or customer row reads. Same report routine as Worker.
import assert from 'node:assert/strict';
import {DESTINATION} from './preprod-migrate.mjs';
import {makeReport,storeWeeklyReport,reportStatus} from '../backend/behavior.mjs';
const e=process.env,token=e.CLOUDFLARE_MIGRATION_API_TOKEN;
assert.equal(e.GITHUB_ACTIONS,'true');assert.equal(e.GITHUB_REPOSITORY,'HonzaVitha/vyklid-to');
assert.equal(e.GITHUB_REF,'refs/heads/main');assert.equal(e.GITHUB_RUN_ATTEMPT,'1');assert.equal(e.LIVE_ANALYTICS_AUTH,'live-analytics-291226');
assert.match(e.GITHUB_RUN_ID||'',/^\d{5,20}$/);assert.ok(token?.length>=20);
const base='https://api.cloudflare.com/client/v4/accounts/'+DESTINATION+'/d1/database/571ba8ec-da8a-41e7-af05-44c1a5750e11/query';
async function query(sql,params=[]){
 const r=await fetch(base,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({sql,params}),redirect:'error',signal:AbortSignal.timeout(25000)});
 const body=await r.json().catch(()=>null);
 if(!r.ok||body?.success!==true||body.result?.length!==1||body.result[0]?.success!==true)throw Error('Aggregate verification query failed. No private response logged.');
 return body.result[0];
}
const db={prepare(sql){let params=[];const st={bind(...values){params=values;return st;},async first(){return (await query(sql,params)).results?.[0]??null;},async all(){return {results:(await query(sql,params)).results||[]};},async run(){return {meta:(await query(sql,params)).meta};}};return st;}};
try{
 const marker='TEST REG '+e.GITHUB_RUN_ID+' %';
 const n=await db.prepare("SELECT count(*) n,count(DISTINCT CASE WHEN service='moving' THEN 'moving' ELSE 'clearance' END) services FROM inquiries WHERE name LIKE ? AND spam_state='clear' AND marketing_consent=0").bind(marker).first();
 assert.equal(n.n,2);assert.equal(n.services,2);
 const photos=await db.prepare('SELECT count(*) n FROM inquiry_photos p JOIN inquiries i ON i.id=p.inquiry_id WHERE i.name LIKE ?').bind(marker).first();assert.equal(photos.n,2);
 const mails=await db.prepare('SELECT count(*) n FROM notification_outbox o JOIN inquiries i ON i.id=o.inquiry_id WHERE i.name LIKE ? AND o.sent_at IS NOT NULL AND o.provider_id IS NOT NULL').bind(marker).first();assert.equal(mails.n,4);
 const before=await reportStatus(db),events=Object.fromEntries(before.qaCurrent.map(x=>[x.event,Number(x.total)]));
 for(const event of ['page_view','estimate_completed','inquiry_start','generate_lead','submit_attempt','service_click','scroll_50','scroll_90'])assert.ok(events[event]>0,'Missing QA event: '+event);
 assert.ok(events.generate_lead>=2);
 const generated=await makeReport(db);
 assert.ok(Array.isArray(generated.suggestions)&&generated.suggestions.length>=1&&generated.suggestions.length<=3);
 const created=await storeWeeklyReport(db);
 const status=await reportStatus(db);assert.equal(status.saved?.week_end,generated.end);
 const saved=await db.prepare('SELECT report_json FROM weekly_behavior_reports WHERE week_end=?').bind(generated.end).first();
 const report=JSON.parse(saved.report_json);
 assert.equal(report.end,generated.end);assert.ok(report.suggestions.length>=1&&report.suggestions.length<=3);
 assert.equal(await storeWeeklyReport(db),false);
 console.log('Verified actual live D1: 2/2 marked TEST enquiries across both services, 2/2 photos, 4/4 mail provider confirmations, 8/8 QA event classes; aggregate report '+report.start+' to '+report.end+' '+(created?'created manually':'already stored')+'; valid suggestions and idempotent storage. No customer data read into logs. Automated first cron invocation separately requires evidence.');
}catch(err){console.error('Live analytics acceptance did not pass: '+(err instanceof Error?err.message.split('\n')[0]:'unknown failure'));process.exitCode=1;}
