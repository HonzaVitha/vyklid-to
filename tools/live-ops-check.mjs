// Production-only, read-only checks. Never log response bodies or customer counts.
import {pathToFileURL} from 'node:url';
import {TARGET,activeVersion,checkDatabase,validateContext} from './preprod-deploy.mjs';
import {DESTINATION} from './preprod-migrate.mjs';
import {SEO_HOSTS} from '../backend/seo.mjs';

const check=(condition,message)=>{if(!condition)throw Error(message)};
const getOptions=()=>({redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(15000)});
export async function checkCustomerSites(request=fetch){
 for(const host of SEO_HOSTS){
  const origin='https://'+host;
  const health=await request(origin+'/api/health',getOptions());
  const h=await health.json().catch(()=>null);
  check(health.status===200&&h?.status==='ok'&&h.inquiries_enabled===true&&h.intake_protection==='guard'&&h.photos_enabled===true&&h.vouchers_enabled===true,'Live intake configuration failed on '+host);
  for(const lang of ['','/en']){
   const url=origin+lang+(host==='stehovani.zvladnem.to'?'/stehovani':'/');
   const page=await request(url,getOptions());
   check(page.status===200&&page.headers.get('x-robots-tag')==='index, follow'&&(await page.text()).includes('rel="canonical" href="'+url+'"'),'Canonical page unavailable or not indexable on '+host);
  }
  for(const path of ['/staff','/api/portal/operations','/api/portal/inquiries']){
   const r=await request(origin+path,getOptions());
   await r.body?.cancel();
   const location=r.headers.get('location');
   const redirect=[302,303,307].includes(r.status)&&location&&/^https:\/\/[a-z\d-]+\.cloudflareaccess\.com\//i.test(location);
   check([401,403].includes(r.status)||redirect,'Anonymous portal protection failed on '+host);
  }
 }
}
export const queueCheck=`SELECT
 EXISTS(SELECT 1 FROM inquiries WHERE spam_state='review') AS review,
 EXISTS(SELECT 1 FROM notification_outbox WHERE sent_at IS NULL AND (needs_review=1 OR created_at<datetime('now','-10 minutes'))) AS mail,
 EXISTS(SELECT 1 FROM inquiry_photos p JOIN inquiries i ON i.id=p.inquiry_id WHERE julianday(i.created_at)<julianday('now','-30 days','-1 hour')) AS retention`;
export async function checkOperations(env,request=fetch){
 const token=env.CLOUDFLARE_MIGRATION_API_TOKEN;
 validateContext({...env,CLOUDFLARE_API_TOKEN:token,CLOUDFLARE_ACCOUNT_ID:DESTINATION});
 const api=async(path,body)=>{
  const response=await request('https://api.cloudflare.com/client/v4/accounts/'+DESTINATION+path,{
   ...getOptions(),redirect:'error',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
   ...(body?{method:'POST',body:JSON.stringify(body)}:{})
  });
  const result=await response.json().catch(()=>null);
  check(response.ok&&result?.success===true,'Cloudflare live read failed');
  return result.result;
 };
 const script='/workers/scripts/'+TARGET;
 const worker=await api('/workers/workers/'+TARGET);
 check(worker?.name===TARGET&&worker.id,'Wrong Worker');
 const version=activeVersion(await api(script+'/deployments'));
 const active=await api('/workers/workers/'+worker.id+'/versions/'+version);
 const binding=active?.bindings?.find(b=>b.name==='DB'&&b.type==='d1');
 const db=binding?.database_id??binding?.id;
 check(active?.id===version&&db==='571ba8ec-da8a-41e7-af05-44c1a5750e11','Wrong live database');
 checkDatabase(await api('/d1/database/'+db),db);
 const cron=await api(script+'/schedules');
 check(cron?.schedules?.some(s=>s.cron==='0 * * * *'),'Missing hourly trigger');
 const [r]=await api('/d1/database/'+db+'/query',{sql:queueCheck,params:[]});
 const row=r?.results?.[0];
 check(r?.success===true&&row?.mail===0&&row.review===0&&row.retention===0,'Open /staff#operations to review the queue and check photo retention.');
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const results=await Promise.allSettled([checkCustomerSites(),checkOperations(process.env)]);
 for(const [i,result] of results.entries()){
  if(result.status==='rejected'){
   console.error(i===0?'Live public site or portal check failed.':'Live operations check failed. Check account, hourly schedule, queue and retention.');
   process.exitCode=1;
  }else console.log(i===0?'Live sites and access checks passed.':'Live schedule, queue and retention checks passed.');
 }
}
