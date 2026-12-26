// One-time staged copy: old account is read-only; exact new account only.
// No mail, intake, analytics, cron, routes, domain or indexing. No data printed or artifacts.
import {randomBytes} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,readFileSync,statSync,rmSync,chmodSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {TARGET,SITE,validateContext,activeVersion,checkBindings,checkDatabase,makeConfig,checkHealth} from './preprod-deploy.mjs';

export const DESTINATION='140c879f8e7d8171cc5492ddd51aa95c';
export const DESTINATION_SITE='https://vyresime-to-preprod.vithahonza.workers.dev';
const root=fileURLToPath(new URL('../',import.meta.url));
const ensure=(ok,message)=>{if(!ok)throw Error(message);};
const uuid=id=>typeof id==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id);
export function validateMigration(env){
 validateContext(env);
 ensure(env.CLOUDFLARE_ACCOUNT_ID.toLowerCase()!==DESTINATION,'Source and target must differ.');
 ensure(typeof env.CLOUDFLARE_MIGRATION_API_TOKEN==='string'&&env.CLOUDFLARE_MIGRATION_API_TOKEN.length>=20&&env.CLOUDFLARE_MIGRATION_API_TOKEN!==env.CLOUDFLARE_API_TOKEN,'Separate target credential required.');
 ensure(env.VYRESIME_MIGRATION_AUTHORIZED==='staged-copy-261226'&&env.GITHUB_RUN_ATTEMPT==='1','Explicit staged copy only, no automatic retry.');
}
export function makeTargetConfig(id){
 ensure(uuid(id),'Invalid target D1 ID.');
 return {name:TARGET,main:'worker.mjs',compatibility_date:'2026-12-10',workers_dev:true,preview_urls:false,keep_vars:false,
 assets:{directory:'./public',binding:'ASSETS',run_worker_first:true},
 vars:{INQUIRIES_ENABLED:'false',INTAKE_PROTECTION:'guard',PHOTOS_ENABLED:'false',MAPY_ENABLED:'false',METRICS_ENABLED:'false',PORTALS_ENABLED:'false',PRIVACY_URL:'/privacy.html'},
 d1_databases:[{binding:'DB',database_name:TARGET,database_id:id,migrations_dir:'migrations'}]};
}
export function tableNames(rows){
 ensure(Array.isArray(rows),'Missing database inventory.');
 const names=rows.map(r=>r.name).filter(n=>n!=='_cf_KV'&&n!=='sqlite_sequence'&&!String(n).startsWith('sqlite_')).sort();
 ensure(names.length<=100&&names.every(n=>typeof n==='string'&&/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(n))&&new Set(names).size===names.length,'Unexpected SQLite table names.');
 return names;
}
export function checkStagedHealth(response,body){
 ensure(response.ok&&/\bnoindex\b/i.test(response.headers.get('x-robots-tag')||'')&&body?.status==='ok'&&body.release==='preproduction-operations-1'&&body.inquiries_enabled===false&&body.photos_enabled===false&&body.route_enabled===false&&body.analytics_enabled===false,'Stage health or safety flags failed.');
}
async function migrate(){
 validateMigration(process.env);
 const api=(account,token)=>async(path,body)=>{
  const response=await fetch('https://api.cloudflare.com/client/v4/accounts/'+account+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),redirect:'error',signal:AbortSignal.timeout(30000)});
  const result=await response.json().catch(()=>null);
  ensure(response.ok&&result?.success===true,'Cloudflare API failed (HTTP '+response.status+').');
  return result.result;
 };
 const sourceAccount=process.env.CLOUDFLARE_ACCOUNT_ID;
 const source=api(sourceAccount,process.env.CLOUDFLARE_API_TOKEN);
 const target=api(DESTINATION,process.env.CLOUDFLARE_MIGRATION_API_TOKEN);
 const cli=(label,args,account,token)=>{
  const env={...process.env,CLOUDFLARE_ACCOUNT_ID:account,CLOUDFLARE_API_TOKEN:token,WRANGLER_SEND_METRICS:'false'};
  delete env.CLOUDFLARE_MIGRATION_API_TOKEN;
  const r=spawnSync(resolve(root,'node_modules/.bin/wrangler'),args,{cwd:root,env,encoding:'utf8',timeout:240000,maxBuffer:4*1024*1024});
  ensure(r.status===0,label+' failed; private output withheld.');
  console.log(label+' OK');
 };
 const query=async(apiFn,id,sql,params=[])=>{
  const r=await apiFn('/d1/database/'+id+'/query',{sql,params});
  ensure(Array.isArray(r)&&r.length===1&&r[0].success===true&&Array.isArray(r[0].results),'D1 query failed.');
  return r[0].results;
 };
 const health=async(site,staged)=>{
  const r=await fetch(site+'/api/health',{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20000)});
  const body=await r.json().catch(()=>null);
  if(staged)checkStagedHealth(r,body);else checkHealth(r,body,true);
 };
 let phase='preflight',temp,db,sourceConfig,targetConfig,createdSource=false,createdTarget=false;
 try{
  const head=spawnSync('git',['ls-remote','origin','refs/heads/main'],{cwd:root,encoding:'utf8',timeout:20000});
  ensure(head.status===0&&head.stdout.trim().split(/\s+/)[0]===process.env.GITHUB_SHA,'Main advanced or is not verified.');
  await health(SITE,false);
  const old=await source('/workers/workers/'+TARGET);
  ensure(old?.name===TARGET&&typeof old.id==='string','Source worker not verified.');
  const oldVersion=activeVersion(await source('/workers/scripts/'+TARGET+'/deployments'));
  const v=await source('/workers/workers/'+old.id+'/versions/'+oldVersion);
  ensure(v?.id===oldVersion,'Source version not verified.');
  const {dbId}=checkBindings(v.bindings);
  checkDatabase(await source('/d1/database/'+dbId),dbId);
  const subdomain=await target('/workers/subdomain');
  ensure(subdomain?.subdomain==='vithahonza','Wrong target workers.dev subdomain.');
  const workers=await target('/workers/scripts');
  ensure(Array.isArray(workers)&&!workers.some(w=>w.id===TARGET||w.name===TARGET),'Target Worker already exists; no overwrite.');
  const existing=await target('/d1/database?name='+encodeURIComponent(TARGET));
  ensure(Array.isArray(existing)&&existing.length===0,'Target D1 already exists; no overwrite.');
  console.log('Verified exact source worker/database and new target account. Source is read-only.');
  phase='private snapshot';
  temp=mkdtempSync(join(tmpdir(),'vyresime-migration-'));chmodSync(temp,0o700);
  const dump=join(temp,'copy.sql');
  sourceConfig=resolve(root,'backend/wrangler.migration-source.jsonc');
  writeFileSync(sourceConfig,JSON.stringify(makeConfig(dbId)),{mode:0o600,flag:'wx'});createdSource=true;
  cli('Private source export',['d1','export','DB','--remote','--output',dump,'--config',sourceConfig],sourceAccount,process.env.CLOUDFLARE_API_TOKEN);
  ensure(statSync(dump).size>0&&statSync(dump).size<=64*1024*1024,'Unexpected snapshot size.');
  chmodSync(dump,0o600);
  db=new DatabaseSync(':memory:',{enableForeignKeyConstraints:false});
  db.exec(readFileSync(dump,'utf8'));db.exec('PRAGMA foreign_keys=ON');
  ensure(db.prepare('PRAGMA integrity_check').get().integrity_check==='ok','Snapshot integrity failed.');
  ensure(db.prepare('PRAGMA foreign_key_check').all().length===0,'Snapshot foreign key integrity failed.');
  const tables=tableNames(db.prepare("SELECT name FROM sqlite_schema WHERE type='table'").all());
  ensure(['inquiries','d1_migrations','notification_outbox','inquiry_photos'].every(n=>tables.includes(n)),'Wrong snapshot schema.');
  const counts=new Map(tables.map(t=>[t,db.prepare('SELECT count(*) n FROM "'+t+'"').get().n]));
  ensure(counts.get('inquiries')>=10,'Known TEST enquiries not present.');
  const history=db.prepare('SELECT name FROM d1_migrations ORDER BY id').all().map(row=>row.name);
  ensure(history.includes('0101_operations_source.sql'),'Snapshot does not have current migrations.');
  console.log('Private snapshot validated: integrity, foreign keys and current schema. No rows logged.');
  phase='fresh target database';
  ensure(activeVersion(await source('/workers/scripts/'+TARGET+'/deployments'))===oldVersion,'Source changed; stop.');
  const fresh=await target('/d1/database',{name:TARGET});
  ensure(fresh?.name===TARGET&&uuid(fresh.uuid)&&fresh.uuid!==dbId,'Unexpected target database.');
  const destId=fresh.uuid;
  ensure(tableNames(await query(target,destId,"SELECT name FROM sqlite_schema WHERE type='table'")).length===0,'Target database not empty.');
  targetConfig=resolve(root,'backend/wrangler.migration-target.jsonc');
  writeFileSync(targetConfig,JSON.stringify(makeTargetConfig(destId)),{mode:0o600,flag:'wx'});createdTarget=true;
  phase='private target import';
  cli('Private target import',['d1','execute','DB','--remote','--file',dump,'--yes','--config',targetConfig],DESTINATION,process.env.CLOUDFLARE_MIGRATION_API_TOKEN);
  const actual=tableNames(await query(target,destId,"SELECT name FROM sqlite_schema WHERE type='table'"));
  ensure(JSON.stringify(actual)===JSON.stringify(tables),'Target table inventory mismatch.');
  for(const name of tables){
   const rows=await query(target,destId,'SELECT count(*) n FROM "'+name+'"');
   ensure(rows.length===1&&rows[0].n===counts.get(name),'Target row counts differ from snapshot.');
  }
  const remoteHistory=(await query(target,destId,'SELECT name FROM d1_migrations ORDER BY id')).map(row=>row.name);
  ensure(JSON.stringify(remoteHistory)===JSON.stringify(history),'Target migration history mismatch.');
  ensure((await query(target,destId,'PRAGMA foreign_key_check')).length===0,'Target foreign key check failed.');
  console.log('Target import verified: '+tables.length+' tables and all row counts, migration history and foreign keys match private snapshot.');
  phase='isolated site deployment';
  const secretPath=join(temp,'guard.json');
  writeFileSync(secretPath,JSON.stringify({INTAKE_GUARD_SECRET:randomBytes(32).toString('hex')}),{mode:0o600,flag:'wx'});
  cli('Staged Worker deploy',['deploy','--config',targetConfig,'--secrets-file',secretPath],DESTINATION,process.env.CLOUDFLARE_MIGRATION_API_TOKEN);
  phase='staged smoke tests';
  await health(DESTINATION_SITE,true);
  for(const path of ['/','/stehovani','/en/','/en/stehovani','/privacy']){
   const r=await fetch(DESTINATION_SITE+path,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20000)});
   ensure(r.ok&&/\bnoindex\b/i.test(r.headers.get('x-robots-tag')||''),'Staged page smoke failed.');
   await r.body?.cancel();
  }
  for(const path of ['/staff','/staff.js','/api/portal/inquiries','/api/portal/operations']){
   const r=await fetch(DESTINATION_SITE+path,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20000)});
   ensure(r.status===401&&/\bnoindex\b/i.test(r.headers.get('x-robots-tag')||''),'Staged private endpoint unexpectedly accessible.');
   await r.body?.cancel();
  }
  await health(SITE,false);
  console.log('SUCCESS: staged site '+DESTINATION_SITE+'; original intake still healthy. Snapshot only, not cutover. Mail/cron/intake disabled until separate acceptance; no DNS change.');
 }catch{
  console.error('Migration stopped at '+phase+'. No private data logged. Inspect exact target before any retry; do not overwrite or reset.');
  process.exitCode=1;
 }finally{db?.close();if(temp)rmSync(temp,{recursive:true,force:true});if(createdSource)rmSync(sourceConfig,{force:true});if(createdTarget)rmSync(targetConfig,{force:true});}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)migrate().catch(()=>{console.error('Migration authorization/preflight failed.');process.exitCode=1;});
