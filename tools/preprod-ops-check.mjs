// Fixed preproduction read-only checks. No customer fields or secret values are emitted.
import {TARGET,SITE,validateContext,activeVersion,checkDatabase,checkHealth,checkPages,checkPrivate} from './preprod-deploy.mjs';
import assert from 'node:assert/strict';
validateContext(process.env);
const token=process.env.CLOUDFLARE_API_TOKEN,account=process.env.CLOUDFLARE_ACCOUNT_ID;
const api=async(path,body)=>{
 const response=await fetch('https://api.cloudflare.com/client/v4/accounts/'+account+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),redirect:'error',signal:AbortSignal.timeout(20000)});
 const result=await response.json().catch(()=>null);
 if(!response.ok||result?.success!==true)throw Error('Cloudflare read-only verification failed (HTTP '+response.status+').');
 return result.result;
};
try{
 const h=await fetch(SITE+'/api/health',{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20000)});checkHealth(h,await h.json(),true);
 await checkPages();await checkPrivate();
 const worker=await api('/workers/workers/'+TARGET);assert.equal(worker.name,TARGET);
 const version=activeVersion(await api('/workers/scripts/'+TARGET+'/deployments'));
 const v=await api('/workers/workers/'+worker.id+'/versions/'+version);
 assert.equal(v.id,version);const binding=v.bindings.find(b=>b.name==='DB'&&b.type==='d1');const dbId=binding?.database_id??binding?.id;
 if(!/^[a-f0-9-]{36}$/i.test(dbId||''))throw Error('Missing D1 binding.');
 checkDatabase(await api('/d1/database/'+dbId),dbId);
 const query=async(sql,params=[])=>{
  const result=await api('/d1/database/'+dbId+'/query',{sql,params});
  if(!Array.isArray(result)||result.length!==1||result[0].success!==true)throw Error('D1 count check failed.');
  return result[0].results[0];
 };
 if(process.argv.includes('--batch')){
  const run=process.env.GITHUB_RUN_ID;if(!/^\d{5,20}$/.test(run||''))throw Error('Invalid run.');
  let row;
  for(let i=0;i<8;i++){
   row=await query(`SELECT count(*) AS enquiries,
   count(CASE WHEN i.service='moving' THEN 1 END) AS moving,
   count(CASE WHEN i.spam_state='review' THEN 1 END) AS quarantined,
   count(CASE WHEN i.privacy_version='2026-12-26-v3' AND i.marketing_consent=0 THEN 1 END) AS privacy_ok,
   (SELECT count(*) FROM inquiry_photos p JOIN inquiries q ON q.id=p.inquiry_id WHERE q.name LIKE ?) AS photos,
   (SELECT count(*) FROM notification_outbox o JOIN inquiries q ON q.id=o.inquiry_id WHERE q.name LIKE ? AND o.sent_at IS NOT NULL AND o.provider_id IS NOT NULL AND o.kind='operator') AS operator_accepted,
   (SELECT count(*) FROM notification_outbox o JOIN inquiries q ON q.id=o.inquiry_id WHERE q.name LIKE ? AND o.sent_at IS NOT NULL AND o.provider_id IS NOT NULL AND o.kind='customer') AS customer_accepted
   FROM inquiries i WHERE i.name LIKE ?`,Array(4).fill('TEST REG '+run+' %'));
   if(row.operator_accepted===10&&row.customer_accepted===10)break;
   if(i<7)await new Promise(r=>setTimeout(r,15000));
  }
  console.log('TEST batch counts: '+JSON.stringify(row));
  assert.deepEqual(row,{enquiries:10,moving:5,quarantined:0,privacy_ok:10,photos:2,operator_accepted:10,customer_accepted:10},'Expected complete 5+5, two private photos and twenty provider acceptances. Inbox check is separate.');
 }else{
  const row=await query("SELECT (SELECT count(*) FROM inquiries WHERE spam_state='review') AS review_pending,(SELECT count(*) FROM notification_outbox WHERE needs_review=1 AND sent_at IS NULL) AS mail_review,(SELECT count(*) FROM notification_outbox WHERE sent_at IS NULL AND created_at<datetime('now','-10 minutes')) AS mail_delayed");
  console.log('Operation counters: '+JSON.stringify(row));if(Object.values(row).some(n=>n>0))throw Error('Operator action required: review or overdue mail.');
 }
 console.log('Preproduction verification passed. No customer fields accessed.');
}catch(e){console.error(e.message);process.exitCode=1;}
