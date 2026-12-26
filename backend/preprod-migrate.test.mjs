import test from 'node:test';
import assert from 'node:assert/strict';
import {DESTINATION,makeTargetConfig,validateMigration,tableNames,checkStagedHealth} from '../tools/preprod-migrate.mjs';
const env={GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:'HonzaVitha/vyklid-to',GITHUB_REF:'refs/heads/main',GITHUB_SHA:'a'.repeat(40),VYRESIME_PREPROD_DEPLOY:'true',CLOUDFLARE_ACCOUNT_ID:'b'.repeat(32),CLOUDFLARE_API_TOKEN:'x'.repeat(40),CLOUDFLARE_MIGRATION_API_TOKEN:'y'.repeat(40),VYRESIME_MIGRATION_AUTHORIZED:'staged-copy-261226',GITHUB_RUN_ATTEMPT:'1'};
test('migration is exact-account, distinct credential, main and one-attempt only',()=>{
 assert.doesNotThrow(()=>validateMigration(env));
 for(const patch of [{CLOUDFLARE_ACCOUNT_ID:DESTINATION},{CLOUDFLARE_MIGRATION_API_TOKEN:env.CLOUDFLARE_API_TOKEN},{GITHUB_REF:'refs/heads/feature'},{VYRESIME_MIGRATION_AUTHORIZED:''},{GITHUB_RUN_ATTEMPT:'2'}])assert.throws(()=>validateMigration({...env,...patch}));
});
test('staged configuration is isolated, no intake, mail, cron, routes or preview versions',()=>{
 const cfg=makeTargetConfig('12345678-1234-1234-1234-123456789abc');
 for(const k of ['INQUIRIES_ENABLED','PHOTOS_ENABLED','MAPY_ENABLED','METRICS_ENABLED','PORTALS_ENABLED'])assert.equal(cfg.vars[k],'false');
 assert.equal(cfg.preview_urls,false);assert.equal(cfg.keep_vars,false);assert.ok(!cfg.routes&&!cfg.triggers&&!cfg.vars.MAIL_API_KEY);
 assert.throws(()=>makeTargetConfig('not-a-db-id'));
});
test('table inventory excludes internal tables and rejects SQL injection identifiers',()=>{
 assert.deepEqual(tableNames([{name:'_cf_KV'},{name:'sqlite_sequence'},{name:'inquiries'}]),['inquiries']);
 assert.throws(()=>tableNames([{name:'evil"; DROP TABLE inquiries;--'}]));
 assert.throws(()=>tableNames([{name:'x'},{name:'x'}]));
});
test('staged health strictly refuses live intake or noindex removal',()=>{
 const response=new Response('',{headers:{'X-Robots-Tag':'noindex'}});
 const body={status:'ok',release:'preproduction-operations-1',inquiries_enabled:false,photos_enabled:false,route_enabled:false,analytics_enabled:false};
 assert.doesNotThrow(()=>checkStagedHealth(response,body));
 assert.throws(()=>checkStagedHealth(response,{...body,inquiries_enabled:true}));
 assert.throws(()=>checkStagedHealth(new Response(''),body));
});
