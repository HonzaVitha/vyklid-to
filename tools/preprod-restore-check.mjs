// Authorized one-time recovery check: export existing PREPRODUCTION D1 into an ephemeral private runner directory.
// NO database write, reset, restore into D1, data output, artifact upload, or persistent customer-data copy.
import {TARGET,SITE,validateContext,activeVersion,checkDatabase,makeConfig,checkHealth} from './preprod-deploy.mjs';
import {DatabaseSync} from 'node:sqlite';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,readFileSync,rmSync,statSync,chmodSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
validateContext(process.env);
if(process.env.GITHUB_RUN_ATTEMPT!=='1')throw Error('Explicit one-time restore check only.');
const root=fileURLToPath(new URL('../',import.meta.url));
const token=process.env.CLOUDFLARE_API_TOKEN,account=process.env.CLOUDFLARE_ACCOUNT_ID;
const ensure=(ok,message)=>{if(!ok)throw Error(message);};
const api=async(path,body)=>{
 const response=await fetch('https://api.cloudflare.com/client/v4/accounts/'+account+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),redirect:'error',signal:AbortSignal.timeout(20000)});
 const result=await response.json().catch(()=>null);
 ensure(response.ok&&result?.success===true,'Cloudflare preflight failed.');return result.result;
};
let temp,created=false,db;
const configPath=resolve(root,'backend/wrangler.jsonc');
try{
 const head=spawnSync('git',['ls-remote','origin','refs/heads/main'],{cwd:root,encoding:'utf8',timeout:20000});
 ensure(head.status===0&&head.stdout.trim().split(/\s+/)[0]===process.env.GITHUB_SHA,'Main advanced; no export.');
 const health=await fetch(SITE+'/api/health',{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20000)});checkHealth(health,await health.json(),true);
 const worker=await api('/workers/workers/'+TARGET);ensure(worker?.name===TARGET,'Wrong Worker.');
 const version=activeVersion(await api('/workers/scripts/'+TARGET+'/deployments'));
 const v=await api('/workers/workers/'+worker.id+'/versions/'+version);
 ensure(v?.id===version,'Wrong version.');
 const binding=v.bindings.find(b=>b.name==='DB'&&b.type==='d1'),id=binding?.database_id??binding?.id;
 ensure(/^[a-f0-9-]{36}$/i.test(id||''),'Missing exact D1 binding.');
 checkDatabase(await api('/d1/database/'+id),id);
 temp=mkdtempSync(join(tmpdir(),'vyresime-private-recovery-'));
 chmodSync(temp,0o700);
 const sqlFile=join(temp,'copy.sql');
 writeFileSync(configPath,JSON.stringify(makeConfig(id)),{mode:0o600,flag:'wx'});created=true;
 // D1 export may temporarily block queries; only preproduction, bounded execution, no provider output.
 const exportResult=spawnSync(resolve(root,'node_modules/.bin/wrangler'),['d1','export','DB','--remote','--output',sqlFile,'--config',configPath],{cwd:root,encoding:'utf8',timeout:120000,maxBuffer:2*1024*1024,env:process.env});
 ensure(exportResult.status===0,'Private D1 export failed.');
 ensure(statSync(sqlFile).size>0&&statSync(sqlFile).size<=64*1024*1024,'Unexpected export size; stop.');
 chmodSync(sqlFile,0o600);
 console.log('Private preproduction export received; SQL is never printed.');
 db=new DatabaseSync(':memory:',{enableForeignKeyConstraints:false});
 try{db.exec(readFileSync(sqlFile,'utf8'));db.exec('PRAGMA foreign_keys=ON');}catch{throw Error('Isolated SQLite import failed; SQL/error details withheld.');}
 ensure(db.prepare('PRAGMA integrity_check').get().integrity_check==='ok','Restored integrity check failed.');
 ensure(db.prepare('PRAGMA foreign_key_check').all().length===0,'Restored referential integrity failed.');
 const marker='TEST REG 51994035915 %';
 const count=(query,...parameters)=>db.prepare(query).get(...parameters).n;
 ensure(count('SELECT count(*) n FROM inquiries WHERE name LIKE ?',marker)===10,'Missing known 10 TEST inquiries.');
 ensure(count("SELECT count(*) n FROM inquiries WHERE name LIKE ? AND spam_state='clear' AND privacy_version='2026-12-26-v3' AND marketing_consent=0",marker)===10,'Unexpected TEST review or privacy state.');
 ensure(count('SELECT count(*) n FROM inquiry_photos p JOIN inquiries i ON i.id=p.inquiry_id WHERE i.name LIKE ?',marker)===2,'Missing two private TEST attachments.');
 ensure(count('SELECT count(*) n FROM notification_outbox o JOIN inquiries i ON i.id=o.inquiry_id WHERE i.name LIKE ? AND o.sent_at IS NOT NULL AND o.provider_id IS NOT NULL',marker)===20,'Missing twenty outbox confirmations.');
 const m=count("SELECT coalesce(sum(total),0) n FROM daily_source_metrics WHERE day='2026-12-26' AND event='generate_lead' AND source='magazine' AND service='moving'");
 const g=count("SELECT coalesce(sum(total),0) n FROM daily_source_metrics WHERE day='2026-12-26' AND event='generate_lead' AND source='google' AND service IN ('item','flat','house','cellar')");
 ensure(m>=3&&g>=2,'Expected consented source aggregate counts not present.');
 console.log('Isolated restore: integrity OK; foreign keys OK; 10/10 TEST inquiries, 2/2 private photos, 20/20 mail records. Aggregate source conversions: magazine moving '+m+'; google clearance '+g+' (aggregate, not individual identity).');
} catch(e){
 // Error text from SQL or wrangler can contain private values; never emit it.
 console.error('Preproduction recovery check failed. Private material was not logged; inspect step status.');
 process.exitCode=1;
} finally{
 db?.close();if(temp)rmSync(temp,{recursive:true,force:true});if(created)rmSync(configPath,{force:true});
}
