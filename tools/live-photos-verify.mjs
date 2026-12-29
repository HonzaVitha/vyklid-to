// Read-only aggregate verification, no direct intake or mail sending.
import assert from 'node:assert/strict';
import {DESTINATION} from './preprod-migrate.mjs';
const e=process.env,run=e.GITHUB_RUN_ID,token=e.CLOUDFLARE_MIGRATION_API_TOKEN;
assert.equal(e.GITHUB_ACTIONS,'true');assert.equal(e.GITHUB_REPOSITORY,'HonzaVitha/vyklid-to');assert.equal(e.GITHUB_REF,'refs/heads/main');assert.equal(e.GITHUB_RUN_ATTEMPT,'1');assert.equal(e.LIVE_PHOTOS_AUTH,'live-photos-291226');assert.match(run||'',/^\d{5,20}$/);assert.ok(typeof token==='string'&&token.length>=20);
const DB_ID='571ba8ec-da8a-41e7-af05-44c1a5750e11';
async function query(sql,params){const r=await fetch('https://api.cloudflare.com/client/v4/accounts/'+DESTINATION+'/d1/database/'+DB_ID+'/query',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({sql,params}),redirect:'error',signal:AbortSignal.timeout(20000)});const b=await r.json().catch(()=>null);assert.ok(r.ok&&b?.success===true&&b.result?.length===1&&b.result[0].success===true,'Aggregate D1 check failed');return b.result[0].results;}
const markers=['TEST PHOTO '+run+' 01','TEST PHOTO '+run+' 02'];
let final;
for(let i=0;i<12;i++){
 const rows=await query("SELECT service,spam_state,pricing_version,estimate_min_czk,estimate_max_czk,(SELECT count(*) FROM inquiry_photos p WHERE p.inquiry_id=i.id) AS photos,(SELECT count(*) FROM notification_outbox o WHERE o.inquiry_id=i.id AND o.sent_at IS NOT NULL AND o.provider_id IS NOT NULL) AS provider_accepted,(SELECT count(*) FROM partner_jobs j WHERE j.inquiry_id=i.id) AS jobs FROM inquiries i WHERE name IN (?,?) ORDER BY name",markers);
 final=rows;if(rows.length===2&&rows.every(r=>r.provider_accepted===2))break;
 if(i<11)await new Promise(r=>setTimeout(r,5000));
}
for(const r of final)console.log('TEST '+r.service+': photos='+r.photos+'; review='+r.spam_state+'; provider accepted='+r.provider_accepted+'; jobs='+r.jobs);
assert.equal(final.length,2,'Expected two live TEST inquiries');
assert.deepEqual(final.map(r=>r.service),['moving','flat']);
assert.ok(final.every(r=>r.spam_state==='clear'&&r.pricing_version==='manual-photo-v1'&&r.estimate_min_czk===0&&r.estimate_max_czk===0&&r.photos===10&&r.provider_accepted===2&&r.jobs===0),'TEST photo or mail acceptance not verified');
console.log('Live D1 verification: 2/2 TEST inquiries, 20/20 private attachments, 4/4 mail provider acceptances; no jobs. Inbox receipt separately required.');
