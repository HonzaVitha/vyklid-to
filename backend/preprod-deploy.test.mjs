import test from 'node:test';
import assert from 'node:assert/strict';
import {validateContext,activeVersion,checkBindings,checkDatabase,pendingMigrations,makeConfig,checkHealth,checkPages,checkPrivate,TARGET,SITE} from '../tools/preprod-deploy.mjs';
const id='11111111-2222-4333-8444-555555555555',version='22222222-3333-4444-8555-666666666666';
const plain=(name,text)=>({name,text,type:'plain_text'});
const bindings=[
 {name:'ASSETS',type:'assets'},{name:'DB',type:'d1',database_id:id},
 {name:'MAIL_API_KEY',type:'secret_text'},
 plain('MAIL_FROM','TEST sender'),plain('OPERATOR_EMAIL','poptavky.nakup@gmail.com'),
 plain('PRIVACY_URL','/privacy.html'),plain('INQUIRIES_ENABLED','true'),plain('PORTALS_ENABLED','false')
];
const context={GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:'HonzaVitha/vyklid-to',GITHUB_REF:'refs/heads/main',GITHUB_SHA:'a'.repeat(40),VYRESIME_PREPROD_DEPLOY:'true',CLOUDFLARE_API_TOKEN:'unit-secret-only'.repeat(2),CLOUDFLARE_ACCOUNT_ID:'b'.repeat(32)};
test('deploy authorization is explicit and limited to main of exact repository',()=>{
 assert.doesNotThrow(()=>validateContext(context));
 for(const changes of [{GITHUB_REF:'refs/pull/42/merge'},{GITHUB_REPOSITORY:'test/other'},{VYRESIME_PREPROD_DEPLOY:'false'},{CLOUDFLARE_API_TOKEN:''},{GITHUB_SHA:'HEAD'}])assert.throws(()=>validateContext({...context,...changes}));
});
test('existing version and D1 binding must be a single exact verified deployment',()=>{
 assert.equal(activeVersion({deployments:[{versions:[{version_id:version,percentage:100}]}]}),version);
 assert.throws(()=>activeVersion({deployments:[{versions:[{version_id:version,percentage:50},{version_id:id,percentage:50}]}]}));
 assert.deepEqual(checkBindings(bindings),{dbId:id,needsGuardSecret:true});
 assert.deepEqual(checkBindings([...bindings,{name:'INTAKE_GUARD_SECRET',type:'secret_text'}]),{dbId:id,needsGuardSecret:false});
 assert.throws(()=>checkBindings([...bindings,{name:'OTHER_DB',type:'d1',database_id:version}]));
 assert.throws(()=>checkBindings(bindings.filter(b=>b.name!=='MAIL_API_KEY')));
 assert.throws(()=>checkBindings(bindings.map(b=>b.name==='OPERATOR_EMAIL'?plain('OPERATOR_EMAIL','attacker@example.com'):b)));
 assert.doesNotThrow(()=>checkBindings([...bindings,plain('METRICS_ENABLED','true')]));
 checkDatabase({name:TARGET,uuid:id},id);assert.throws(()=>checkDatabase({name:'other-db',uuid:id},id));
});
test('only explicitly approved additive migrations can be deployed automatically',()=>{
 const local=['0001_original.sql','0099_private_photos_metrics.sql','0100_intake_guard.sql','0101_operations_source.sql'];
 assert.deepEqual(pendingMigrations(local,['0001_original.sql']),local.slice(1));
 assert.deepEqual(pendingMigrations(local,local),[]);
 assert.throws(()=>pendingMigrations([...local,'0101_unreviewed.sql'],local));
 assert.throws(()=>pendingMigrations(local,['unknown.sql']));
 assert.throws(()=>pendingMigrations(local,[]));
});
test('private generated config preserves existing vars, secrets and target identity; smoke must match guard and noindex',()=>{
 const config=makeConfig(id);
 assert.equal(config.name,TARGET);assert.equal(config.keep_vars,true);assert.equal(config.d1_databases[0].database_id,id);
 assert.equal(config.vars.INTAKE_PROTECTION,'guard');assert.equal(config.vars.PORTALS_ENABLED,'false');
 assert.equal(config.vars.OPERATOR_EMAIL,undefined);assert.equal(config.vars.MAIL_FROM,undefined);
 assert.equal(config.routes,undefined);assert.equal(config.custom_domains,undefined);
 assert.equal(SITE,'https://vyresime-to-preprod.honzavitha.workers.dev');
 const ok=new Response('{}',{headers:{'X-Robots-Tag':'noindex'}});
 const body={status:'ok',inquiries_enabled:true,release:'preproduction-operations-1',intake_protection:'guard',turnstile_site_key:null,privacy_version:'2026-12-26-v4',photos_enabled:true,route_enabled:false,analytics_enabled:true};
 assert.doesNotThrow(()=>checkHealth(ok,body,true));
 assert.throws(()=>checkHealth(ok,{...body,intake_protection:'turnstile'},true));
 assert.throws(()=>checkHealth(new Response('{}'),body,true));assert.throws(()=>checkHealth(ok,{...body,inquiries_enabled:false},false));
});

test('live page smoke uses verified canonical Workers Assets routes, rejects redirects and missing noindex',async()=>{
 const paths=[];
 await checkPages(async(url,options)=>{
  paths.push(new URL(url).pathname);
  assert.equal(new URL(url).origin,SITE);
  assert.equal(options.redirect,'error');
  return new Response('page',{headers:{'X-Robots-Tag':'noindex'}});
 });
 assert.deepEqual(paths,['/','/stehovani','/en/','/en/stehovani']);
 await assert.rejects(checkPages(async()=>new Response('page')),/Page smoke check failed: \/$/);
 await assert.rejects(checkPages(async()=>{throw new TypeError('fetch failed');}),/Page smoke request failed: \/$/);
});

test('private smoke refuses any anonymous portal exposure',async()=>{
 const paths=[];
 await checkPrivate(async(url)=>{paths.push(new URL(url).pathname);return new Response('{}',{status:401,headers:{'X-Robots-Tag':'noindex'}})});
 assert.deepEqual(paths,['/staff','/staff.js','/api/portal/inquiries','/api/portal/operations']);
 await assert.rejects(checkPrivate(async()=>new Response('private data',{status:200,headers:{'X-Robots-Tag':'noindex'}})),/unexpectedly accessible/);
});
