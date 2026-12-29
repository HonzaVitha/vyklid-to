// Explicitly authorized release of PR #53 only. Protect existing live data,
// flags, SEO, schedules and accounts. No test price changes in production.
import {spawnSync} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import {writeFileSync,readFileSync,rmSync,readdirSync,mkdtempSync,statSync,chmodSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {activeVersion,checkDatabase,TARGET} from './preprod-deploy.mjs';
import {DESTINATION} from './preprod-migrate.mjs';
import {DEFAULT_PRICE_LIST,estimate} from '../pricing.js';

const root=fileURLToPath(new URL('../',import.meta.url));
const DB_ID='571ba8ec-da8a-41e7-af05-44c1a5750e11',migration='0106_price_lists.sql';
const hosts=['https://zvladnem.to','https://vyklizeni.zvladnem.to','https://stehovani.zvladnem.to'];
const e=process.env,token=e.CLOUDFLARE_MIGRATION_API_TOKEN;
const check=(condition,message)=>{if(!condition)throw Error(message);};
check(e.GITHUB_ACTIONS==='true'&&e.GITHUB_REPOSITORY==='HonzaVitha/vyklid-to'&&e.GITHUB_REF==='refs/heads/main'&&e.GITHUB_RUN_ATTEMPT==='1'&&['live-pricing-291226','live-pricing-retry-291226'].includes(e.LIVE_PRICING_AUTH)&&/^[a-f0-9]{40}$/.test(e.GITHUB_SHA||'')&&e.VYRESIME_PREPROD_DEPLOY==='true','Authorization or exact Git revision missing.');
check(typeof token==='string'&&token.length>=20,'Scoped Cloudflare credential unavailable.');
const checkMain=()=>{const git=spawnSync('git',['ls-remote','origin','refs/heads/main'],{cwd:root,encoding:'utf8',timeout:20000});check(git.status===0&&git.stdout.trim().split(/\s+/)[0]===e.GITHUB_SHA,'Main advanced or cannot be verified; stop.');};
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
 const map=new Map(bindings.map(b=>[b.name,b]));check(map.size===bindings.length,'Duplicate bindings.');
 check(bindings.every(b=>['plain_text','secret_text'].includes(b.type)||b.name==='DB'&&b.type==='d1'||b.name==='ASSETS'&&b.type==='assets'),'Unexpected resource binding; no deploy.');
 check(map.get('DB')?.type==='d1'&&(map.get('DB').database_id??map.get('DB').id)===DB_ID,'D1 binding differs.');
 for(const k of ['MAIL_API_KEY','INTAKE_GUARD_SECRET'])check(map.get(k)?.type==='secret_text','Expected existing secret absent.');
 for(const [k,v] of Object.entries({INQUIRIES_ENABLED:'true',INTAKE_PROTECTION:'guard',PHOTOS_ENABLED:'true',METRICS_ENABLED:'true',PORTALS_ENABLED:'true',PRIVACY_URL:'/privacy.html',OPERATOR_EMAIL:'poptavky.nakup@gmail.com'}))check(map.get(k)?.type==='plain_text'&&map.get(k).text===v,'Unexpected intake/portal flag: '+k);
 for(const k of ['ACCESS_AUD','ACCESS_TEAM','MAIL_FROM'])check(map.get(k)?.type==='plain_text'&&map.get(k).text,'Existing portal/mail configuration missing.');
 return map;
};
const fingerprint=map=>JSON.stringify([...map].map(([k,b])=>[k,b.type,b.type==='plain_text'?b.text:null]).sort((a,b)=>a[0].localeCompare(b[0])));
const hash=s=>createHash('sha256').update(s).digest('hex');
const get=async(url,init={})=>fetch(url,{redirect:'follow',cache:'no-store',signal:AbortSignal.timeout(20000),...init});
const scopes=[
 {host:hosts[1],x:{service:'flat',size:15,fill:1,floor:0,elevator:'none',carry:0}},
 ...[1,3].map(size=>({host:hosts[2],x:{service:'moving',size,fill:1,km:20,from:{floor:0,lift:0},to:{floor:0,lift:0}}}))
];
async function snapshot(){
 const states=[];
 for(const host of hosts){
  const res=await get(host+'/api/health',{redirect:'error'}),h=await res.json();
  check(res.ok&&h.status==='ok'&&h.inquiries_enabled&&h.photos_enabled&&h.analytics_enabled&&h.intake_protection==='guard'&&h.vouchers_enabled&&h.lead_campaigns_enabled,'Unexpected health state; no change.');
  const page=await get(host+'/');check(page.ok,'Public page unavailable.');
  const robotsTag=page.headers.get('x-robots-tag')||'';check(/^(?:noindex|index, follow)$/i.test(robotsTag),'Unexpected index state.');
  await page.body?.cancel();
  const robots=await get(host+'/robots.txt'),sitemap=await get(host+'/sitemap.xml');
  states.push({h,robotsTag,robots:hash(await robots.text()),sitemapStatus:sitemap.status,sitemap:hash(await sitemap.text())});
 }
 const admin=await get(hosts[0]+'/api/portal/operations',{redirect:'manual'});
 check([302,303,307,401,403].includes(admin.status),'Unauthenticated admin unexpectedly accessible.');await admin.body?.cancel();
 return states;
}
async function quotes(list){
 for(const {host,x} of scopes){
  const res=await get(host+'/api/estimate',{method:'POST',redirect:'error',headers:{Origin:host,'Content-Type':'application/json'},body:JSON.stringify(x)});
  check(res.ok,'Public quote failed.');
  const q=await res.json(),expected=estimate(x,list);
  check(q.min_czk===expected.min_czk&&q.max_czk===expected.max_czk&&q.pricing_version===expected.pricing_version,'Public quote differs from approved model.');
 }
}
async function verifyLists(){
 for(const host of hosts){
  const p=await get(host+'/api/pricing',{redirect:'error'}),list=await p.json().catch(()=>null);
  const cc=p.headers.get('Cache-Control')||'',cache=(p.headers.get('CF-Cache-Status')||'').toUpperCase(),age=p.headers.get('Age');
  const matches=isDeepStrictEqual(list,DEFAULT_PRICE_LIST),noStore=cc.split(',').some(v=>v.trim().toLowerCase()==='no-store'),uncached=!['HIT','STALE','UPDATING','EXPIRED','REVALIDATED'].includes(cache)&&(!age||Number(age)===0);
  check(p.ok&&matches&&noStore&&uncached,'Initial live price list differs at '+host+': status='+p.status+', exact rates='+matches+', no-store='+noStore+', uncached='+uncached+', cache-status='+cache+', age='+age+'.');
 }
}
async function verifyPublic(){
 await verifyLists();
 const privateRes=await get(hosts[0]+'/api/portal/pricing',{redirect:'manual'});
 check([302,303,307,401,403].includes(privateRes.status),'Pricing admin must be protected.');await privateRes.body?.cancel();
 await quotes(DEFAULT_PRICE_LIST);
 console.log('Live API: revision 0 unchanged on all domains; exact clearance, small and large vehicle quotes; anonymous pricing administration denied.');
 // Real customer browser view, no contact, no lead, no consent and no temporary live prices.
 const {chromium}=createRequire(import.meta.url)('playwright');
 const browser=await chromium.launch({headless:true});
 try {
  for(const [host,x] of scopes.map(({host,x})=>[host,x])){
   const page=await browser.newPage({locale:'cs-CZ',timezoneId:'Europe/Prague',viewport:{width:390,height:844},isMobile:true,hasTouch:true});
   const errors=[];page.on('pageerror',err=>errors.push(err.message));
   try{
    const url=x.service==='moving'?host+'/stehovani?qa=1&size='+x.size+'&fill=1&km=20&f0=2&l0=0&f1=2&l1=0#rozsah':host+'/?qa=1';
    await page.goto(url,{waitUntil:'domcontentloaded'});
    await page.locator('.privacy-prompt').getByRole('button',{name:'Pouze nezbytné',exact:true}).click();
    if(x.service!=='moving')await page.locator('.option[data-type=flat]').click();
    const q=estimate(x,DEFAULT_PRICE_LIST),wanted=q.min_czk+'–'+q.max_czk,selector=x.service==='moving'?'#result':'#price';
    await page.waitForFunction(([selector,wanted])=>document.querySelector(selector)?.textContent.replace(/\s/g,'').includes(wanted),[selector,wanted],{timeout:15000});
    check(errors.length===0,'Live calculator script error.');
    console.log('Live TEST browser '+x.service+(x.service==='moving'?' size '+x.size:'')+': '+q.min_czk+'–'+q.max_czk+' Kč; no inquiry submitted.');
   }finally{await page.close();}
  }
 }finally{await browser.close();}
}
const config=resolve(root,'backend/wrangler.live-pricing.jsonc');
let created=false,attempted=false,after=null,before=null,temp=null,prior=null;
try{
 checkMain();prior=await snapshot();await quotes(DEFAULT_PRICE_LIST);
 const seo=prior.every(x=>x.robotsTag.toLowerCase()==='index, follow');
 check(seo||prior.every(x=>x.robotsTag.toLowerCase()==='noindex'),'Mixed index state; preserve manually.');
 const sub=await api('/workers/subdomain');check(sub?.subdomain==='vithahonza','Wrong Cloudflare account.');
 const worker=await api('/workers/workers/'+TARGET);check(worker?.name===TARGET&&typeof worker.id==='string','Wrong Worker.');
 before=await active();const version=await api('/workers/workers/'+worker.id+'/versions/'+before);check(version.id===before,'Wrong previous version.');
 const original=bindingMap(version.bindings);
 checkDatabase(await api('/d1/database/'+DB_ID),DB_ID);
 const cron=await api(schedules);check(Array.isArray(cron.schedules)&&cron.schedules.length===1&&cron.schedules[0].cron==='0 * * * *','Unexpected existing cron.');
 const files=readdirSync(resolve(root,'backend/migrations')).filter(n=>n.endsWith('.sql')).sort(),applied=(await sql('SELECT name FROM d1_migrations ORDER BY id')).map(r=>r.name);
 const pending=files.filter(n=>!applied.includes(n));
 const resume=e.LIVE_PRICING_AUTH==='live-pricing-retry-291226';
 const existing=resume&&pending.length===0&&applied.at(-1)===migration;
 check((existing||(!resume&&pending.join(',')===migration))&&applied.every(n=>files.includes(n)),'Only the approved 0106 pricing migration may be pending, or already applied by the recorded rollback.');
 check(applied.includes('0105_ten_private_photos.sql'),'Prior migration missing.');
 const schema=await sql("SELECT sql FROM sqlite_master WHERE type='table' AND name='price_lists'");
 check(schema.length===(existing?1:0),'Unexpected existing price table; stop for review.');
 const migrationSql=readFileSync(resolve(root,'backend/migrations/'+migration),'utf8');
 const reference=new DatabaseSync(':memory:');let expectedSchema;try{reference.exec(migrationSql);expectedSchema=reference.prepare("SELECT sql FROM sqlite_master WHERE name='price_lists'").get().sql;}finally{reference.close();}
 if(existing){check(schema[0].sql===expectedSchema,'Previously added price table schema differs.');check((await sql('SELECT count(*) n FROM price_lists'))[0].n===0,'A price revision was written after the first deployment; stop.');console.log('Verified exact existing, empty additive 0106 from the first deployment; will not reapply.');}
 writeFileSync(config,JSON.stringify({name:TARGET,main:'worker.mjs',compatibility_date:'2026-12-10',workers_dev:true,preview_urls:false,keep_vars:true,assets:{directory:'./public',binding:'ASSETS',run_worker_first:true},d1_databases:[{binding:'DB',database_name:TARGET,database_id:DB_ID,migrations_dir:'migrations'}],triggers:{crons:['0 * * * *']}}),{flag:'wx',mode:0o600});created=true;
 const env={...e,CLOUDFLARE_ACCOUNT_ID:DESTINATION,CLOUDFLARE_API_TOKEN:token,WRANGLER_SEND_METRICS:'false'};
 delete env.CLOUDFLARE_MIGRATION_API_TOKEN;
 const cli=(label,args)=>{const r=spawnSync(resolve(root,'node_modules/.bin/wrangler'),[...args,'--config',config],{cwd:root,env,encoding:'utf8',timeout:240000,maxBuffer:4*1024*1024});check(r.status===0,label+' failed; private output withheld.');console.log(label+' OK');};
 cli('D1 Time Travel recovery-point verification',['d1','time-travel','info','DB','--json']);
 checkMain();check(await active()===before,'Concurrent Worker change before backup.');
 temp=mkdtempSync(join(tmpdir(),'zvladnem-private-pricing-'));chmodSync(temp,0o700);
 const copy=join(temp,'copy.sql');cli('Private production D1 export',['d1','export','DB','--remote','--output',copy]);
 chmodSync(copy,0o600);check(statSync(copy).size>0&&statSync(copy).size<=64*1024*1024,'Unexpected private export size.');
 const db=new DatabaseSync(':memory:',{enableForeignKeyConstraints:false});
 try{
  db.exec(readFileSync(copy,'utf8'));db.exec('PRAGMA foreign_keys=ON');
  check(db.prepare('PRAGMA integrity_check').get().integrity_check==='ok','Private restore integrity failed.');
  check(db.prepare('PRAGMA foreign_key_check').all().length===0,'Private restore foreign key check failed.');
  const counts=()=>Object.fromEntries(db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name<>'price_lists'").all().map(({name})=>{check(/^[A-Za-z_][A-Za-z0-9_]*$/.test(name),'Unexpected table name');return [name,db.prepare('SELECT count(*) n FROM "'+name+'"').get().n]}));
  const records=counts();if(!existing)db.exec(migrationSql);
  check(db.prepare("SELECT sql FROM sqlite_master WHERE name='price_lists'").get()?.sql===expectedSchema,'Restored additive table schema differs.');
  check(JSON.stringify(records)===JSON.stringify(counts()),'Existing tables changed by migration.');
  check(db.prepare('SELECT count(*) n FROM price_lists').get().n===0,'Restored test migration was not empty.');
  db.exec('BEGIN');db.prepare('INSERT INTO price_lists(revision,config_json,actor_subject) VALUES(?,?,?)').run(1,JSON.stringify(DEFAULT_PRICE_LIST.config),'TEST-recovery-only');db.exec('ROLLBACK');
  check(db.prepare('PRAGMA integrity_check').get().integrity_check==='ok','Migrated recovery integrity failed.');
 }catch{throw Error('Isolated private restore or migration rehearsal failed; details withheld.');}finally{db.close();}
 console.log('Production export restored in isolated SQLite: integrity, referential integrity, existing row counts and additive migration verified. Private copy deleted at step end; existing Time Travel retained.');
 checkMain();check(await active()===before,'Concurrent Worker change before migration.');
 const nowApplied=(await sql('SELECT name FROM d1_migrations ORDER BY id')).map(r=>r.name);
 check(JSON.stringify(nowApplied)===JSON.stringify(applied),'Concurrent database migration; stop.');
 if(!existing)cli('Additive migration 0106',['d1','migrations','apply','DB','--remote']);
 check((await sql('SELECT count(*) n FROM d1_migrations WHERE name=?',[migration]))[0].n===1,'Migration not registered.');
 check((await sql('SELECT count(*) n FROM price_lists'))[0].n===0,'Price list unexpectedly populated; stop.');
 checkMain();check(await active()===before,'Concurrent Worker change before deployment.');
 attempted=true;
 cli('Exact live price-list Worker deployment',['deploy','--keep-vars',...(seo?['--define','SEO_PRODUCTION:true']:[])]);
 after=await active();check(after!==before,'New version not active.');
 const next=await api('/workers/workers/'+worker.id+'/versions/'+after);check(next.id===after,'Wrong new version.');
 check(fingerprint(original)===fingerprint(bindingMap(next.bindings)),'Unexpected Worker binding change.');
 // Account for propagation while comparing all other public settings exactly.
 let verified=false;
 for(let i=0;i<8;i++){try{const current=await snapshot();check(JSON.stringify(current)===JSON.stringify(prior),'Existing health or index configuration changed.');await quotes(DEFAULT_PRICE_LIST);await verifyLists();verified=true;break;}catch(err){if(i===7)throw err;await new Promise(r=>setTimeout(r,5000));}}
 check(verified,'Deployment verification failed.');
 await verifyPublic();
 check(await active()===after,'Concurrent Worker change prior to report.');
 const enabled=await api(schedules);check(enabled.schedules?.length===1&&enabled.schedules[0].cron==='0 * * * *','Existing schedule changed.');
 console.log('Live price-list verified; unchanged existing prices, health, SEO, bindings, cron, and protected admin API. Worker '+after+'. No live rate test writes or customer enquiries.');
}catch(err){
 console.error(err instanceof Error?err.message:'Live deployment stopped.');
 if(attempted&&before)try{
  const cur=await active();
  if(after&&cur===after&&after!==before){
   await api(deployments,'POST',{strategy:'percentage',versions:[{version_id:before,percentage:100}]});
   check(await active()===before,'Rollback not verified.');
   console.error('Restored previous Worker; additive pricing table retained. No production data was restored or overwritten.');
  }else if(cur!==before) console.error('Unexpected concurrent version; manual review required; no overwrite.');
 }catch{console.error('Automatic rollback not verified; inspect active Worker immediately.');}
 process.exitCode=1;
}finally{if(temp)rmSync(temp,{recursive:true,force:true});if(created)rmSync(config,{force:true});}
