// Redeploy only the existing isolated Cloudflare preview. Never create or migrate D1,
// enable intake, add a trigger, rotate credentials, or change DNS/domains.
import {spawnSync} from 'node:child_process';
import {writeFileSync,rmSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {activeVersion,checkDatabase,TARGET} from './preprod-deploy.mjs';
import {DESTINATION,DESTINATION_SITE,makeTargetConfig,checkStagedHealth} from './preprod-migrate.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const DB_ID='571ba8ec-da8a-41e7-af05-44c1a5750e11';
const ensure=(ok,message)=>{if(!ok)throw Error(message);};
export function checkIsolatedBindings(bindings){
 ensure(Array.isArray(bindings),'Missing preview bindings.');
 const map=new Map(bindings.map(b=>[b.name,b]));
 ensure(map.size===bindings.length,'Duplicate preview binding.');
 ensure(bindings.every(b=>['plain_text','secret_text'].includes(b.type)||b.name==='DB'&&b.type==='d1'||b.name==='ASSETS'&&b.type==='assets'),'Unexpected resource binding; stop.');
 const db=map.get('DB');
 ensure(db?.type==='d1'&&(db.database_id??db.id)===DB_ID,'Preview D1 binding differs.');
 for(const k of ['MAIL_API_KEY','INTAKE_GUARD_SECRET'])ensure(map.get(k)?.type==='secret_text','Expected preview credential not found.');
 const expected={INQUIRIES_ENABLED:'false',INTAKE_PROTECTION:'guard',PHOTOS_ENABLED:'false',MAPY_ENABLED:'false',METRICS_ENABLED:'false',PORTALS_ENABLED:'false',PRIVACY_URL:'/privacy.html',OPERATOR_EMAIL:'poptavky.nakup@gmail.com',MAIL_FROM:'Zvládnem.to <poptavky@letenky.calverdeneditorial.com>'};
 for(const [k,value] of Object.entries(expected))ensure(map.get(k)?.type==='plain_text'&&map.get(k).text===value,'Unexpected preview flag or mail binding; stop.');
 return [...map.entries()].map(([name,b])=>[name,b.type,b.type==='plain_text'?b.text:null]).sort((a,b)=>a[0].localeCompare(b[0]));
}
async function run(){
 const e=process.env,token=e.CLOUDFLARE_MIGRATION_API_TOKEN;
 ensure(e.GITHUB_ACTIONS==='true'&&e.GITHUB_REPOSITORY==='HonzaVitha/vyklid-to'&&e.GITHUB_REF==='refs/heads/main'&&/^[a-f0-9]{40}$/i.test(e.GITHUB_SHA||'')&&e.VYRESIME_PREPROD_DEPLOY==='true'&&e.VYRESIME_ISOLATED_UI_AUTHORIZED==='compact-moving-261226','Explicit main preview authorization required.');
 ensure(typeof token==='string'&&token.length>=20,'Missing scoped Cloudflare credential.');
 const git=spawnSync('git',['ls-remote','origin','refs/heads/main'],{cwd:root,encoding:'utf8',timeout:20000});
 ensure(git.status===0&&git.stdout.trim().split(/\s+/)[0]===e.GITHUB_SHA,'Main advanced or cannot be verified.');
 const api=async path=>{
  const r=await fetch('https://api.cloudflare.com/client/v4/accounts/'+DESTINATION+path,{headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(20000)});
  const j=await r.json().catch(()=>null);
  ensure(r.ok&&j?.success===true,'Scoped target lookup failed (HTTP '+r.status+').');
  return j.result;
 };
 const get=path=>fetch(DESTINATION_SITE+path,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
 const health=async()=>{const r=await get('/api/health');checkStagedHealth(r,await r.json().catch(()=>null));};
 const sub=await api('/workers/subdomain');ensure(sub?.subdomain==='vithahonza','Wrong workers.dev subdomain.');
 const worker=await api('/workers/workers/'+TARGET);ensure(worker?.name===TARGET&&typeof worker.id==='string','Existing preview Worker not verified.');
 const path='/workers/scripts/'+TARGET+'/deployments',before=activeVersion(await api(path));
 const version=await api('/workers/workers/'+worker.id+'/versions/'+before);
 ensure(version?.id===before,'Wrong active preview version.');
 const bindings=checkIsolatedBindings(version.bindings);
 checkDatabase(await api('/d1/database/'+DB_ID),DB_ID);await health();
 console.log('Verified existing isolated Worker and prior version '+before+'; D1/config not modified.');
 const config=resolve(root,'backend/wrangler.isolated-ui.jsonc');
 let created=false,attempted=false;
 try{
  writeFileSync(config,JSON.stringify({...makeTargetConfig(DB_ID),keep_vars:true}),{mode:0o600,flag:'wx'});created=true;
  ensure(activeVersion(await api(path))===before,'Preview changed during verification.');
  const env={...e,CLOUDFLARE_ACCOUNT_ID:DESTINATION,CLOUDFLARE_API_TOKEN:token,WRANGLER_SEND_METRICS:'false'};
  delete env.CLOUDFLARE_MIGRATION_API_TOKEN;
  attempted=true;
  const r=spawnSync(resolve(root,'node_modules/.bin/wrangler'),['deploy','--keep-vars','--config',config],{cwd:root,env,encoding:'utf8',timeout:240000,maxBuffer:4*1024*1024});
  ensure(r.status===0,'Preview deployment failed; private output withheld.');
  const after=activeVersion(await api(path));ensure(after!==before,'New version not verified.');
  const next=await api('/workers/workers/'+worker.id+'/versions/'+after);
  ensure(next?.id===after,'Wrong new preview version.');
  ensure(JSON.stringify(checkIsolatedBindings(next.bindings))===JSON.stringify(bindings),'Preview binding metadata changed; inspect before proceeding.');
  let passed=false;
  for(let i=0;i<8;i++){
   try{
    await health();
    for(const url of ['/','/stehovani','/en/','/en/stehovani']){
     const page=await get(url),html=await page.text();
     ensure(page.ok&&/\bnoindex\b/i.test(page.headers.get('x-robots-tag')||''),'Preview page not healthy.');
     const isMoving=url.endsWith('/stehovani');
     ensure(html.includes('data-layout="compact-'+(isMoving?'moving':'clearance')+'"')&&html.includes('service-pages.css')&&!html.includes('hero-photo')&&!html.includes('vehicle-scene'),'Unified service layout not yet visible.');
     ensure(!/Další služby připravujeme|PŘIPRAVUJEME<|Other services are in preparation|IN PREPARATION<|Úklid původního bytu|Cleaning the original flat/.test(html),'Inactive service still displayed.');
     const [head,body]=html.split('</head>');
     ensure(/<title>[^<]*Zvládnem\.to[^<]*<\/title>/u.test(head),'New brand missing from service title.');
     ensure(head.includes('<link rel="describedby" type="application/json" href="'+(url.startsWith('/en/')?'../':'./')+'agent-info.json">'),'AI catalogue metadata missing.');
     ensure(body&&!/Informace pro automatizované asistenty|Information for automated assistants|Strojově čitelný katalog služeb|Machine-readable service catalogue|href="[^"]*agent-info\.json"/i.test(body),'AI catalogue visible to customers.');
    }
    for(const url of ['/home','/en/home']){
     const page=await get(url),html=await page.text();
     ensure(page.ok&&/\bnoindex\b/i.test(page.headers.get('x-robots-tag')||'')&&html.includes('data-layout="service-hub"')&&html.includes('Zvládnem.to'),'New service hub not healthy.');
    }
    const catalogue=await get('/agent-info.json'),catalogueBody=await catalogue.json();
    ensure(catalogue.ok&&JSON.stringify(catalogueBody.services.map(s=>s.id))==='["clearance","moving"]','Unexpected public service catalog.');
    for(const url of ['/staff','/api/portal/inquiries']){
     const res=await get(url);ensure(res.status===401,'Private route is not protected.');await res.body?.cancel();
    }
    passed=true;break;
   }catch{if(i<7)await new Promise(r=>setTimeout(r,5000));}
  }
  ensure(passed,'Preview smoke check failed; inspect before proceeding.');
  console.log('Updated isolated preview version '+after+'; new CZ/EN moving layout visible, noindex and disabled intake/optional features verified. No D1 migrations, cron, mail or DNS actions.');
 }catch(err){
  if(attempted)console.error('Deployment attempted. Inspect current Worker; prior version '+before+' (no database rollback needed).');
  throw err;
 }finally{if(created)rmSync(config,{force:true});}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)run().catch(e=>{console.error(e instanceof Error?e.message:'Isolated preview deployment stopped.');process.exitCode=1;});
