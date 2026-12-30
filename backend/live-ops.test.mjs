import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {checkCustomerSites,queueCheck} from '../tools/live-ops-check.mjs';

test('TEST monitor checks live CZ/EN URLs, rejects noindex, disabled intake and anonymous access',async()=>{
 const urls=[];
 const simulate=(failure='')=>async(url,options)=>{
  urls.push(url);
  assert.equal(options.redirect,'manual');
  assert.equal(options.headers,undefined);
  if(url.endsWith('/api/health'))return Response.json({status:'ok',inquiries_enabled:failure!=='intake',intake_protection:'guard',photos_enabled:true,vouchers_enabled:true});
  if(/\/staff|\/api\/portal/.test(url))return new Response(null,{status:failure==='staff'?200:401});
  return new Response('<link rel="canonical" href="'+url+'">',{headers:{'X-Robots-Tag':failure==='index'?'noindex':'index, follow'}});
 };
 await checkCustomerSites(simulate());
 assert.deepEqual([...new Set(urls.map(url=>new URL(url).hostname))].sort(),['stehovani.zvladnem.to','vyklizeni.zvladnem.to','zvladnem.to']);
 for(const url of ['https://zvladnem.to/','https://vyklizeni.zvladnem.to/en/','https://stehovani.zvladnem.to/en/stehovani'])assert.ok(urls.includes(url));
 for(const failure of ['staff','index','intake'])await assert.rejects(checkCustomerSites(simulate(failure)));
});
test('TEST monitor uses only aggregate read-only checks against migrated schema',t=>{
 const sql=new DatabaseSync(':memory:');t.after(()=>sql.close());
 for(const file of readdirSync(new URL('./migrations/',import.meta.url)).sort())sql.exec(readFileSync(new URL('./migrations/'+file,import.meta.url),'utf8'));
 sql.exec('PRAGMA query_only=ON');
 assert.deepEqual({...sql.prepare(queueCheck).get()},{review:0,mail:0,retention:0});
});
