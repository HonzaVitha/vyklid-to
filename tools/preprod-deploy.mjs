// Fixed-scope CI deployment for Vyřešíme.to. No production/domain actions.
// Cloudflare auth values exist only in the environment of the deployment step.
import {randomBytes} from 'node:crypto';
import {mkdtempSync,writeFileSync,rmSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';

export const TARGET='vyresime-to-preprod';
export const SITE='https://vyresime-to-preprod.honzavitha.workers.dev';
const REPO='HonzaVitha/vyklid-to';
const root=fileURLToPath(new URL('../',import.meta.url));
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
const approvedMigrations=new Set(['0099_private_photos_metrics.sql','0100_intake_guard.sql','0101_operations_source.sql']);
const ensure=(condition,message)=>{if(!condition)throw Error(message);};

export function validateContext(env){
 ensure(env.GITHUB_ACTIONS==='true'&&env.GITHUB_REPOSITORY===REPO&&env.GITHUB_REF==='refs/heads/main','Deployment is restricted to this repository main branch in GitHub Actions.');
 ensure(env.VYRESIME_PREPROD_DEPLOY==='true','Deployment is not authorized/enabled.');
 ensure(typeof env.CLOUDFLARE_API_TOKEN==='string'&&env.CLOUDFLARE_API_TOKEN.length>=20&&/^[a-f0-9]{32}$/i.test(env.CLOUDFLARE_ACCOUNT_ID||''),'Missing or invalid deployment credentials in GitHub environment.');
 ensure(/^[a-f0-9]{40}$/i.test(env.GITHUB_SHA||''),'Missing exact Git commit.');
}
export function activeVersion(deployments){
 const versions=deployments?.deployments?.[0]?.versions;
 ensure(Array.isArray(versions)&&versions.length===1&&versions[0].percentage===100&&uuid(versions[0].version_id),'Cannot establish a single existing active Worker version; stop.');
 return versions[0].version_id;
}
export function checkBindings(bindings){
 ensure(Array.isArray(bindings),'Cannot read current Worker bindings.');
 const map=new Map(bindings.map(b=>[b.name,b]));
 ensure(map.size===bindings.length,'Duplicate Worker bindings; stop.');
 const db=map.get('DB');
 ensure(db?.type==='d1'&&uuid(db.database_id??db.id),'Existing D1 binding DB not verified.');
 // Preserve secrets/variables, but do not delete any unexpected resource binding by reconciling config.
 ensure(bindings.every(b=>['plain_text','secret_text'].includes(b.type)||b.name==='DB'&&b.type==='d1'||b.name==='ASSETS'&&b.type==='assets'),'Unexpected resource binding; manual configuration review required.');
 ensure(map.get('MAIL_API_KEY')?.type==='secret_text','Existing mail sending secret not verified.');
 const plain=k=>map.get(k)?.type==='plain_text'?map.get(k).text:undefined;
 ensure(typeof plain('MAIL_FROM')==='string'&&plain('MAIL_FROM').length>0,'Existing sender not verified.');
 ensure(plain('OPERATOR_EMAIL')==='poptavky.nakup@gmail.com','Existing operator recipient does not match approved destination.');
 ensure(plain('PRIVACY_URL')==='/privacy.html'&&plain('INQUIRIES_ENABLED')==='true','Existing intake configuration not ready.');
 for(const k of ['MAPY_ENABLED','PORTALS_ENABLED'])ensure(!map.has(k)||plain(k)==='false','Unexpected enabled optional feature; manual review required.');
 for(const k of ['PHOTOS_ENABLED','METRICS_ENABLED'])ensure(!map.has(k)||['false','true'].includes(plain(k)),'Unexpected optional feature value.');
 ensure(!map.has('INTAKE_GUARD_SECRET')||map.get('INTAKE_GUARD_SECRET').type==='secret_text','Existing guard key is not a secret.');
 ensure(!map.has('INTAKE_PROTECTION')||['guard','turnstile'].includes(plain('INTAKE_PROTECTION')),'Unexpected protection setting.');
 return {dbId:db.database_id??db.id,needsGuardSecret:!map.has('INTAKE_GUARD_SECRET')};
}
export function checkDatabase(db,dbId){
 ensure(db?.name===TARGET&&db.uuid===dbId,'D1 name/ID does not match the existing preproduction binding.');
}
export function pendingMigrations(local,applied){
 ensure(Array.isArray(applied)&&applied.length>0&&applied.every(n=>typeof n==='string'&&local.includes(n)),'Unknown or missing migration history; no database change.');
 const pending=local.filter(n=>!applied.includes(n));
 ensure(pending.every(n=>approvedMigrations.has(n)),'Unapproved migration pending; review compatibility before allowing deployment.');
 return pending;
}
export function makeConfig(dbId){
 ensure(uuid(dbId),'Invalid existing database ID.');
 return {name:TARGET,main:'worker.mjs',compatibility_date:'2026-12-10',workers_dev:true,keep_vars:true,
  assets:{directory:'./public',binding:'ASSETS',run_worker_first:true},
  vars:{INTAKE_PROTECTION:'guard',PHOTOS_ENABLED:'true',PHOTO_ESTIMATE_ENABLED:'false',MAPY_ENABLED:'false',METRICS_ENABLED:'true',PORTALS_ENABLED:'false'},
  d1_databases:[{binding:'DB',database_name:TARGET,database_id:dbId,migrations_dir:'migrations'}],
  triggers:{crons:['* * * * *']}};
}
export function checkHealth(response,body,after){
 ensure(response.ok&&/\bnoindex\b/i.test(response.headers.get('x-robots-tag')||'')&&body?.status==='ok'&&body.inquiries_enabled===true,'Preproduction health/noindex check failed.');
 if(after)ensure(body.release==='preproduction-operations-1'&&body.intake_protection==='guard'&&body.turnstile_site_key===null&&body.privacy_version==='2026-12-26-v4'&&body.photos_enabled===true&&body.route_enabled===false&&body.analytics_enabled===true,'Unexpected new release or feature state.');
}

// Workers Assets canonicalizes .html to extensionless paths. Keep strict redirect rejection.
export async function checkPages(fetcher=fetch){
 for(const path of ['/','/stehovani','/en/','/en/stehovani']){
  let response;
  try{response=await fetcher(SITE+path,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20000),method:'GET'});}
  catch{throw Error('Page smoke request failed: '+path);}
  ensure(response.ok&&/\bnoindex\b/i.test(response.headers.get('x-robots-tag')||''),'Page smoke check failed: '+path);
  await response.body?.cancel();
 }
}

export async function checkPrivate(fetcher=fetch){
 for(const path of ['/staff','/staff.js','/api/portal/inquiries','/api/portal/operations']){
  const r=await fetcher(SITE+path,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20000)});
  ensure(r.status===401&&/\bnoindex\b/i.test(r.headers.get('x-robots-tag')||''),'Private endpoint unexpectedly accessible: '+path);
  await r.body?.cancel();
 }
}

async function deploy(){
 validateContext(process.env);
 const account=process.env.CLOUDFLARE_ACCOUNT_ID,token=process.env.CLOUDFLARE_API_TOKEN;
 const api=async(path,body)=>{
  const response=await fetch('https://api.cloudflare.com/client/v4/accounts/'+account+path,{
   method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),
   redirect:'error',signal:AbortSignal.timeout(20000)
  });
  const result=await response.json().catch(()=>null);
  // Do not echo provider response bodies or configuration into public workflow logs.
  ensure(response.ok&&result?.success===true,'Cloudflare API failed (HTTP '+response.status+'); verify scoped access.');
  return result.result;
 };
 const wrangler=(label,args)=>{
  const result=spawnSync(resolve(root,'node_modules/.bin/wrangler'),args,{cwd:root,encoding:'utf8',timeout:300000,maxBuffer:4*1024*1024,env:process.env});
  ensure(result.status===0,label+' failed; no private command output published.');
  console.log(label+' OK');
  return result.stdout;
 };
 const health=async after=>{
  const response=await fetch(SITE+'/api/health',{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20000)});
  checkHealth(response,await response.json().catch(()=>null),after);
 };

 const head=spawnSync('git',['ls-remote','origin','refs/heads/main'],{cwd:root,encoding:'utf8',timeout:20000});
 ensure(head.status===0&&head.stdout.trim().split(/\s+/)[0]===process.env.GITHUB_SHA,'Main advanced or cannot be verified; refusing stale deployment.');
 await health(false);
 const worker=await api('/workers/workers/'+TARGET);
 ensure(worker?.name===TARGET&&typeof worker.id==='string'&&/^[a-zA-Z0-9-]+$/.test(worker.id),'Existing target Worker not verified.');
 const deploymentPath='/workers/scripts/'+TARGET+'/deployments';
 const before=activeVersion(await api(deploymentPath));
 const version=await api('/workers/workers/'+worker.id+'/versions/'+before);
 ensure(version?.id===before,'Version metadata does not match active deployment.');
 const {dbId,needsGuardSecret}=checkBindings(version.bindings);
 checkDatabase(await api('/d1/database/'+dbId),dbId);
 const local=readdirSync(resolve(root,'backend/migrations')).filter(n=>n.endsWith('.sql')).sort();
 const result=await api('/d1/database/'+dbId+'/query',{sql:'SELECT name FROM d1_migrations ORDER BY id',params:[]});
 ensure(Array.isArray(result)&&result.length===1&&result[0].success===true&&Array.isArray(result[0].results),'Migration history not available.');
 const pending=pendingMigrations(local,result[0].results.map(row=>row.name));
 console.log('Verified exact existing preproduction resources; previous version: '+before);
 const configPath=resolve(root,'backend/wrangler.jsonc');
 const temp=mkdtempSync(join(tmpdir(),'vyresime-preprod-'));
 let deployed=false,configCreated=false;
 try{
  // Fail rather than overwrite any existing private local config.
  writeFileSync(configPath,JSON.stringify(makeConfig(dbId)),{mode:0o600,flag:'wx'});configCreated=true;
  const args=['--config',configPath];
  // Record recovery point without exporting customer data. No automatic restore.
  wrangler('D1 Time Travel verification',['d1','time-travel','info','DB','--json',...args]);
  if(pending.length){
   // Approved additive migrations only; CI has already tested the complete schema.
   console.log('Approved pending migrations: '+pending.join(', '));
   wrangler('D1 migration',['d1','migrations','apply','DB','--remote',...args]);
  }
  // Existing secret remains intact on later deploys; only create the new server key once.
  const secretsArgs=[];
  if(needsGuardSecret){
   const f=join(temp,'guard.json');
   writeFileSync(f,JSON.stringify({INTAKE_GUARD_SECRET:randomBytes(32).toString('hex')}),{mode:0o600,flag:'wx'});
   secretsArgs.push('--secrets-file',f);
  }
  ensure(activeVersion(await api(deploymentPath))===before,'Worker changed during preflight; stop before deploy.');
  wrangler('Worker deployment',['deploy','--keep-vars',...args,...secretsArgs]);deployed=true;
  const after=activeVersion(await api(deploymentPath));
  ensure(after!==before,'New Worker version not verified.');
  await health(true);await checkPages();await checkPrivate();
  console.log('Verified new preproduction version '+after+' for commit '+process.env.GITHUB_SHA+'. Noindex retained. Actual TEST enquiries and inbox delivery still require browser acceptance.');
 }catch(error){
  if(deployed)console.error('Deployment was attempted. Verify current Worker in Dashboard; previous version '+before+'. No automatic database restore.');
  throw error;
 }finally{rmSync(temp,{recursive:true,force:true});if(configCreated)rmSync(configPath,{force:true});}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 deploy().catch(error=>{console.error(error instanceof Error?error.message:'Deployment failed.');process.exitCode=1;});
}
