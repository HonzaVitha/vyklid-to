import {validatePricing,DEFAULT_PRICE_LIST} from '../pricing.js';
import {isDeepStrictEqual} from 'node:util';
// Public SEO release only. Keep existing runtime configuration.
import {spawnSync} from 'node:child_process';
import {writeFileSync,rmSync,readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {activeVersion,checkDatabase,TARGET} from './preprod-deploy.mjs';
import {DESTINATION} from './preprod-migrate.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const DB_ID='571ba8ec-da8a-41e7-af05-44c1a5750e11';
const hosts=['https://zvladnem.to','https://vyklizeni.zvladnem.to','https://stehovani.zvladnem.to'];
const e=process.env,token=e.CLOUDFLARE_MIGRATION_API_TOKEN;
const check=(condition,message)=>{if(!condition)throw Error(message);};
check(e.GITHUB_ACTIONS==='true'&&e.GITHUB_REPOSITORY==='HonzaVitha/vyklid-to'&&e.GITHUB_REF==='refs/heads/main'&&e.GITHUB_RUN_ATTEMPT==='1'&&e.LIVE_CALCS_AUTH==='live-calcs-291226'&&/^[a-f0-9]{40}$/.test(e.GITHUB_SHA||'')&&e.VYRESIME_PREPROD_DEPLOY==='true','Authorization or exact Git revision missing.');
check(typeof token==='string'&&token.length>=20,'Scoped Cloudflare credential unavailable.');
const git=spawnSync('git',['ls-remote','origin','refs/heads/main'],{cwd:root,encoding:'utf8',timeout:20000});
check(git.status===0&&git.stdout.trim().split(/\s+/)[0]===e.GITHUB_SHA,'Main advanced or cannot be verified.');
const api=async(path,method='GET',body)=>{
 const response=await fetch('https://api.cloudflare.com/client/v4/accounts/'+DESTINATION+path,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(body!==undefined?{body:JSON.stringify(body)}:{}),redirect:'error',signal:AbortSignal.timeout(25000)});
 const result=await response.json().catch(()=>null);
 check(response.ok&&result?.success===true,'Scoped Cloudflare API failed (HTTP '+response.status+').');return result.result;
};
const sql=async(q,params=[])=>{const r=await api('/d1/database/'+DB_ID+'/query','POST',{sql:q,params});check(Array.isArray(r)&&r.length===1&&r[0].success===true&&Array.isArray(r[0].results),'Aggregate SQL verification failed.');return r[0].results;};
const deployments='/workers/scripts/'+TARGET+'/deployments',schedules='/workers/scripts/'+TARGET+'/schedules';
const active=async()=>activeVersion(await api(deployments));
const bindingMap=bindings=>{
 check(Array.isArray(bindings),'Missing version bindings.');
 const map=new Map(bindings.map(b=>[b.name,b]));
 check(map.size===bindings.length,'Duplicate bindings.');
 check(bindings.every(b=>['plain_text','secret_text'].includes(b.type)||b.name==='DB'&&b.type==='d1'||b.name==='ASSETS'&&b.type==='assets'),'Unexpected resource binding; no deploy.');
 check(map.get('DB')?.type==='d1'&&(map.get('DB').database_id??map.get('DB').id)===DB_ID,'D1 binding differs.');
 for(const k of ['MAIL_API_KEY','INTAKE_GUARD_SECRET'])check(map.get(k)?.type==='secret_text','Expected existing secret absent.');
 for(const [k,v] of Object.entries({INQUIRIES_ENABLED:'true',INTAKE_PROTECTION:'guard',PHOTOS_ENABLED:'true',MAPY_ENABLED:'false',METRICS_ENABLED:'true',PORTALS_ENABLED:'true',PRIVACY_URL:'/privacy.html',OPERATOR_EMAIL:'poptavky.nakup@gmail.com'}))check(map.get(k)?.type==='plain_text'&&map.get(k).text===v,'Unexpected intake/portal flag: '+k);
 for(const k of ['ACCESS_AUD','ACCESS_TEAM','MAIL_FROM'])check(map.get(k)?.type==='plain_text'&&map.get(k).text,'Existing portal/mail configuration missing.');
 check(!map.has('PHOTO_ESTIMATE_ENABLED')||map.get('PHOTO_ESTIMATE_ENABLED').text==='false','AI photo feature unexpectedly enabled.');
 return map;
};
const fingerprint=map=>JSON.stringify([...map].map(([k,b])=>[k,b.type,b.type==='plain_text'?b.text:null]).sort((a,b)=>a[0].localeCompare(b[0])));
async function smoke(after,seo=false){
 for(const host of hosts){
  const res=await fetch(host+'/api/health',{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});const h=await res.json().catch(()=>null);
  check(res.ok&&h?.status==='ok'&&h.inquiries_enabled===true&&h.photos_enabled===true&&h.max_photos===10&&h.manual_photo_quote_enabled===true&&h.route_enabled===false&&h.analytics_enabled===true&&h.intake_protection==='guard'&&h.analytics_policy==='2026-12-29-first-party-v3'&&h.photo_estimate_enabled===false&&h.vouchers_enabled===true&&Boolean(h.lead_campaigns_enabled)===after,'Health did not match expected existing feature state.');
  const page=await fetch(host+'/',{redirect:'follow',cache:'no-store',signal:AbortSignal.timeout(15000)});
  check(page.ok&&(seo?/^index, follow$/i:/noindex/i).test(page.headers.get('x-robots-tag')||''),'Public index state incorrect.');
  if(seo){
   const robots=await (await fetch(host+'/robots.txt')).text();
   check(robots.includes('Sitemap: '+host+'/sitemap.xml'),'Missing sitemap');
   const xml=await (await fetch(host+'/sitemap.xml')).text();
   const urls=[...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]);
   check(urls.length===(host===hosts[0]?5:115),'Unexpected sitemap size');
   for(let i=0;i<urls.length;i+=5)await Promise.all(urls.slice(i,i+5).map(async url=>{
    check(url.startsWith(host+'/'),'Unexpected origin');
    const r=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(15000)}),body=await r.text();
    check(r.status===200&&r.headers.get('x-robots-tag')==='index, follow'&&body.includes('rel="canonical" href="'+url+'"')&&body.includes('content="index,follow"'),'SEO check failed '+url);
   }));
   console.log(host+' verified '+urls.length+' canonical pages');
  }
  await page.body?.cancel();
 }
 const privateResponse=await fetch(hosts[0]+'/api/portal/operations',{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(15000)});
 check([302,303,307,401,403].includes(privateResponse.status),'Unauthenticated admin endpoint is unexpectedly accessible.');await privateResponse.body?.cancel();
 const dash=await fetch(hosts[0]+'/api/portal/marketing/dashboard?days=30&service=all',{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(15000)});
 check([302,303,307,401,403].includes(dash.status),'Unauthenticated dashboard endpoint is unexpectedly accessible.');await dash.body?.cancel();
}
const retrySmoke=async (after,seo=false)=>{for(let i=0;i<8;i++){try{await smoke(after,seo);return;}catch(err){if(i===7)throw err;await new Promise(r=>setTimeout(r,5000));}}};
const config=resolve(root,'backend/wrangler.live-calcs.jsonc');
let created=false,attempted=false,after=null,before=null;
try{
 await smoke(true,true);
 const sub=await api('/workers/subdomain');check(sub?.subdomain==='vithahonza','Wrong Cloudflare account.');
 const worker=await api('/workers/workers/'+TARGET);check(worker?.name===TARGET&&typeof worker.id==='string','Wrong Worker.');
 before=await active();
 const version=await api('/workers/workers/'+worker.id+'/versions/'+before);check(version.id===before,'Wrong previous version.');
 const original=bindingMap(version.bindings);check(original.get('METRICS_DETAIL_ENABLED')?.text==='true'&&original.get('LEAD_VOUCHERS_ENABLED')?.text==='true'&&original.get('LEAD_CAMPAIGNS_ENABLED')?.text==='true','Existing metrics, voucher or campaign flag differs.');
 checkDatabase(await api('/d1/database/'+DB_ID),DB_ID);
 const cron=await api(schedules);check(Array.isArray(cron.schedules)&&cron.schedules.length===1&&cron.schedules[0].cron==='0 * * * *','Unexpected existing cron; stop.');
 const files=readdirSync(resolve(root,'backend/migrations')).filter(n=>n.endsWith('.sql')).sort(),applied=(await sql('SELECT name FROM d1_migrations ORDER BY id')).map(r=>r.name);
 check(files.every(n=>applied.includes(n))&&applied.every(n=>files.includes(n)),'Pending or unrecognized migration; no deployment.');
 check(applied.includes('0104_lead_marketing_delivery.sql'),'Required prior deployment not finished.');
 console.log('Verified exact existing live account, three domains, single Worker and D1. Prior Worker '+before+'. Existing protection and secrets retained.');
 writeFileSync(config,JSON.stringify({name:TARGET,main:'worker.mjs',compatibility_date:'2026-12-10',workers_dev:true,preview_urls:false,keep_vars:true,assets:{directory:'./public',binding:'ASSETS',run_worker_first:true},d1_databases:[{binding:'DB',database_name:TARGET,database_id:DB_ID,migrations_dir:'migrations'}],triggers:{crons:['0 * * * *']}}),{flag:'wx',mode:0o600});created=true;
 const env={...e,CLOUDFLARE_ACCOUNT_ID:DESTINATION,CLOUDFLARE_API_TOKEN:token,WRANGLER_SEND_METRICS:'false'};
 delete env.CLOUDFLARE_MIGRATION_API_TOKEN;
 const wrangler=(label,args)=>{const r=spawnSync(resolve(root,'node_modules/.bin/wrangler'),[...args,'--config',config],{cwd:root,env,encoding:'utf8',timeout:240000,maxBuffer:4*1024*1024});check(r.status===0,label+' failed; private output withheld.');console.log(label+' OK');};
 wrangler('D1 Time Travel recovery-point verification',['d1','time-travel','info','DB','--json']);
 check(await active()===before,'Concurrent Worker change before deploy.');
 const latest=spawnSync('git',['ls-remote','origin','refs/heads/main'],{cwd:root,encoding:'utf8',timeout:20000});
 check(latest.status===0&&latest.stdout.trim().split(/\s+/)[0]===e.GITHUB_SHA,'Main advanced before deployment.');
 attempted=true;
 wrangler('Live Worker deployment',['deploy','--keep-vars','--define','SEO_PRODUCTION:true']);
 after=await active();check(after!==before,'New version not active.');
 const next=await api('/workers/workers/'+worker.id+'/versions/'+after);check(next.id===after,'Wrong new version.');
 const nextMap=bindingMap(next.bindings);check(fingerprint(original)===fingerprint(nextMap)&&nextMap.get('LEAD_CAMPAIGNS_ENABLED')?.text==='true','Unexpected binding change after deploy.');
 await retrySmoke(true,true);
 for(const host of hosts){
  const res=await fetch(host+'/api/pricing',{cache:'no-store',redirect:'error'});check(res.ok&&/no-store/i.test(res.headers.get('cache-control')||'')&&!['HIT','STALE','UPDATING','EXPIRED','REVALIDATED'].includes((res.headers.get('cf-cache-status')||'').toUpperCase())&&Number(res.headers.get('age')||0)===0,'Missing live pricing or cache protection '+res.status);
  const list=await res.json();validatePricing(list.config);
  check(Number.isSafeInteger(list.revision)&&list.revision>=0&&(list.revision>0||isDeepStrictEqual(list,DEFAULT_PRICE_LIST)),'Price list differs from expected revision');
 }
 for(const [url,needle] of [[hosts[1]+'/','id="carry"'],[hosts[2]+'/stehovani','name="rooms"'],[hosts[1]+'/lead-discount.js','voucher-dismiss'],[hosts[2]+'/pricing.js','moving-rooms-v2']]){
  for(let n=0;n<10;n++){
  const r=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(10000)}),html=await r.text();
  if(r.ok&&html.includes(needle)&&!html.includes('Lokalita nakládky (nepovinné)'))break;
  console.log('Propagation check',url,n,r.status,r.headers.get('content-type'),html.length);
  if(n<9){await new Promise(resolve=>setTimeout(resolve,5000));continue;}
  check(r.ok&&html.includes(needle)&&!html.includes('Lokalita nakládky (nepovinné)'),'Calculator asset not current '+url);
  }
 }
 check(await active()===after,'Concurrent Worker change prior to completion.');

 const enabled=await api(schedules);check(enabled.schedules?.length===1&&enabled.schedules[0].cron==='0 * * * *','Dedicated weekly-report trigger not verified.');
 console.log('Calculators deployed; anonymous dashboard/admin access denied, original customer features and hourly trigger preserved. Worker '+after+'. ');
}catch(err){
 console.error(err instanceof Error?err.message:'Live deployment stopped.');
 if(attempted && before){
  try{
   const current=await active();
   if(after&&current===after&&after!==before){
    await api(deployments,'POST',{strategy:'percentage',versions:[{version_id:before,percentage:100}]});
    check(await active()===before,'Rollback not verified.');await retrySmoke(true,true);
    console.error('Restored and verified previous Worker. No database migration or restore.');
   }else if(current!==before) console.error('Worker version changed unexpectedly; manual review required; no overwrite.');
  }catch{console.error('Automatic rollback not verified; inspect active Worker immediately.');}
 }
 process.exitCode=1;
}finally{if(created)rmSync(config,{force:true});}
