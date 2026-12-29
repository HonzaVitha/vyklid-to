import assert from 'node:assert/strict';
import {DESTINATION} from './preprod-migrate.mjs';
const e=process.env,token=e.CLOUDFLARE_MIGRATION_API_TOKEN;
assert.equal(e.GITHUB_ACTIONS,'true');assert.equal(e.GITHUB_REPOSITORY,'HonzaVitha/vyklid-to');assert.equal(e.GITHUB_REF,'refs/heads/main');assert.equal(e.GITHUB_RUN_ATTEMPT,'1');assert.equal(e.LIVE_VOUCHERS_AUTH,'live-vouchers-291226');assert.match(e.GITHUB_RUN_ID||'',/^\d{5,20}$/);assert.ok(token?.length>=20);
const base='https://api.cloudflare.com/client/v4/accounts/'+DESTINATION+'/d1/database/571ba8ec-da8a-41e7-af05-44c1a5750e11/query';
async function counts(){
 const res=await fetch(base,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({sql:"SELECT l.service,count(*) n,sum(o.sent_at IS NOT NULL AND o.provider_id IS NOT NULL) sent,sum(l.consent_confirmed_at IS NOT NULL) opted FROM lead_email_contacts l LEFT JOIN lead_voucher_outbox o ON o.lead_id=l.id WHERE l.is_test=1 AND l.email IN (?,?) GROUP BY l.service",params:['poptavky.nakup+test-voucher-'+e.GITHUB_RUN_ID+'-moving@gmail.com','poptavky.nakup+test-voucher-'+e.GITHUB_RUN_ID+'-clearance@gmail.com']}),signal:AbortSignal.timeout(20000),redirect:'error'});
 const body=await res.json().catch(()=>null);assert.ok(res.ok&&body?.success===true&&body.result?.[0]?.success===true,'Aggregate QA verification failed');
 return body.result[0].results;
}
for(let i=0;i<12;i++){
 const rows=await counts();
 if(rows.length===2&&rows.every(r=>r.n===1&&r.sent===1&&r.opted===0)){console.log('Live D1 verified: 2/2 marked voucher leads and 2/2 Resend acceptance IDs; no marketing consent. Inbox receipt still requires mailbox check.');process.exit(0);}
 await new Promise(r=>setTimeout(r,5000));
}
console.error('Live test capture or provider acceptance not fully verified. No personal data logged.');process.exitCode=1;
