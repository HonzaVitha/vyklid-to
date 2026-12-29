// Safely verify existing TEST batch, write only the aggregate weekly report, and determine
// whether a single moving QA inquiry still needs to be sent. Never emit customer row data.
import assert from 'node:assert/strict';
import {appendFileSync} from 'node:fs';
import {DESTINATION} from './preprod-migrate.mjs';
import {makeReport,storeWeeklyReport,reportStatus} from '../backend/behavior.mjs';
const e=process.env,token=e.CLOUDFLARE_MIGRATION_API_TOKEN;
assert.equal(e.GITHUB_ACTIONS,'true');assert.equal(e.GITHUB_REPOSITORY,'HonzaVitha/vyklid-to');
assert.equal(e.GITHUB_REF,'refs/heads/main');assert.equal(e.GITHUB_RUN_ATTEMPT,'1');assert.equal(e.LIVE_ANALYTICS_AUTH,'live-analytics-followup-291226');
assert.match(e.GITHUB_RUN_ID||'',/^\d{5,20}$/);assert.ok(token?.length>=20);
const base='https://api.cloudflare.com/client/v4/accounts/'+DESTINATION+'/d1/database/571ba8ec-da8a-41e7-af05-44c1a5750e11/query';
async function query(sql,params=[]){
 const r=await fetch(base,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({sql,params}),redirect:'error',signal:AbortSignal.timeout(25000)});
 const body=await r.json().catch(()=>null);
 if(!r.ok||body?.success!==true||body.result?.length!==1||body.result[0]?.success!==true)throw Error('Aggregate verification query failed. No private response logged.');
 return body.result[0];
}
const db={prepare(sql){let params=[];const st={bind(...values){params=values;return st;},async first(){return (await query(sql,params)).results?.[0]??null;},async all(){return {results:(await query(sql,params)).results||[]};},async run(){return {meta:(await query(sql,params)).meta};}};return st;}};
const old='TEST REG 52542815734 %',next='TEST REG '+e.GITHUB_RUN_ID+' %';
const summaries=async()=>await db.prepare("SELECT CASE WHEN service='moving' THEN 'moving' ELSE 'clearance' END service,count(*) n,sum(CASE WHEN spam_state='clear' THEN 1 ELSE 0 END) clear FROM inquiries WHERE name LIKE ? OR name LIKE ? GROUP BY service").bind(old,next).all();
try{
 const health=await fetch('https://zvladnem.to/api/health',{redirect:'error',cache:'no-store'});assert.equal((await health.json()).analytics_policy,'2026-12-29-first-party-v3');
 const cronRes=await fetch('https://api.cloudflare.com/client/v4/accounts/'+DESTINATION+'/workers/scripts/vyresime-to-preprod/schedules',{headers:{Authorization:'Bearer '+token}});
 const crons=await cronRes.json();assert.ok(cronRes.ok&&crons.success&&crons.result.schedules.some(x=>x.cron==='0 * * * *'));
 const created=await storeWeeklyReport(db);const generated=await makeReport(db);const status=await reportStatus(db);assert.equal(status.saved?.week_end,generated.end);
 const saved=await db.prepare('SELECT report_json FROM weekly_behavior_reports WHERE week_end=?').bind(generated.end).first();const report=JSON.parse(saved.report_json);
 assert.equal(report.end,generated.end);assert.ok(report.suggestions.length>=1&&report.suggestions.length<=3);assert.equal(await storeWeeklyReport(db),false);
 console.log('Production weekly report '+report.start+' to '+report.end+' '+(created?'manually generated':'already stored')+'; recommendations='+report.suggestions.length+'; repeated generation is idempotent. Hourly trigger verified; independently observed cron invocation not yet established.');
 const rows=(await summaries()).results;const clearance=rows.find(x=>x.service==='clearance'),moving=rows.find(x=>x.service==='moving');
 assert.equal(clearance?.n,1);assert.equal(clearance?.clear,1);
 if(process.argv[2]==='precheck'){
  assert.ok(!moving||moving.n===1,'Unexpected duplicate moving test');
  appendFileSync(e.GITHUB_OUTPUT,'missing_moving='+(!moving?'true':'false')+'\n');
  console.log('Previous clearance test persisted; moving '+(moving?'already exists, no repeat':'not persisted, one retry authorized')+'.');
 }else{
  assert.equal(moving?.n,1);assert.equal(moving?.clear,1);
  const photos=await db.prepare('SELECT count(*) n FROM inquiry_photos p JOIN inquiries i ON i.id=p.inquiry_id WHERE i.name LIKE ? OR i.name LIKE ?').bind(old,next).first();assert.equal(photos.n,2);
  const mails=await db.prepare('SELECT count(*) n FROM notification_outbox o JOIN inquiries i ON i.id=o.inquiry_id WHERE (i.name LIKE ? OR i.name LIKE ?) AND o.sent_at IS NOT NULL AND o.provider_id IS NOT NULL').bind(old,next).first();assert.equal(mails.n,4);
  const events=Object.fromEntries(status.qaCurrent.map(x=>[x.event,Number(x.total)]));
  for(const name of ['page_view','estimate_completed','inquiry_start','generate_lead','submit_attempt','service_click','scroll_50','scroll_90','engaged_30'])assert.ok(events[name]>0,'Missing QA event '+name);
  assert.ok(events.generate_lead>=2);
  console.log('Verified actual database: 2/2 marked TEST inquiries, 2/2 photos, 4/4 provider mail confirmations, 9/9 requested QA event classes. Report stored, trigger configured, no personal data output.');
 }
}catch(err){console.error('Follow-up not fully confirmed: '+(err instanceof Error?err.message.split('\n')[0]:'unknown failure'));process.exitCode=1;}
