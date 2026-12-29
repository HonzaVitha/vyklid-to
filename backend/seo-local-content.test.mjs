import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import coverage from './seo-coverage.json' with {type:'json'};
import locations from '../locations.json' with {type:'json'};
import {SEO_HOSTS,sitemapUrls} from './seo.mjs';
import worker from './worker.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const env={SEO_LAUNCH_APPROVED:'true',SEO_APPROVED_LOCAL_PAGES:JSON.stringify(coverage.candidate_keys)};
const services=['stehovani','vyklizeni'];
const source=p=>{try{return new Response(read(p),{headers:{'Content-Type':'text/html; charset=utf-8'}})}catch{return new Response('Not found',{status:404})}};
function get(url,flags=env,method='GET'){
 return worker.fetch(new Request(url,{method}),{ASSETS:{fetch:req=>{const p=new URL(req.url).pathname; return p==='/agent-info.json'?new Response(read('agent-info.json'),{headers:{'Content-Type':'application/json'}}):source(p.slice(1).replace(/(?:\.html)?$/,'.html'))}},...flags},{});
}
test('official city and district inventory complete on both services and directory; legacy pages remain available but noindex',()=>{
 const directory=read('lokality.html');
 const towns=Object.values(coverage.districts).flat(),parts=Object.values(coverage.prague_administrative_districts).flat();
 assert.equal(new Set(towns).size,56);assert.equal(new Set(parts).size,57);assert.equal(Object.keys(coverage.prague_administrative_districts).length,22);
 assert.equal(coverage.candidate_keys.length,24);
 const titles=new Set(),descriptions=new Set();
 for(const service of services){
  for(const [i,townList] of Object.values(coverage.districts).entries()){
   const page=read('lokalni/'+service+'/'+coverage.guide_ids[i]+'.html');
   for(const name of townList){assert.ok(page.includes(name),name);assert.ok(directory.includes(name),name)}
  }
  const prague=read('lokalni/'+service+'/praha.html');
  for(const name of parts){assert.ok(prague.includes(name),name);assert.ok(directory.includes(name),name)}
  assert.equal(readdirSync(new URL('../lokalni/'+service+'/',import.meta.url)).filter(p=>p.endsWith('.html')).length,153);
  for(const {id} of locations.locations)assert.match(read('lokalni/'+service+'/'+id+'.html'),/<meta name="robots" content="noindex,follow">/);
 }
 for(const key of coverage.candidate_keys){
  const [service,id]=key.split('/'),page=read('lokalni/'+key+'.html');
  const title=page.match(/<title>(.*?)<\/title>/)[1],desc=page.match(/<meta name="description" content="([^"]+)"/)[1];
  assert.ok(!titles.has(title),title);assert.ok(!descriptions.has(desc),desc);titles.add(title);descriptions.add(desc);
  assert.match(page,/<meta name="robots" content="noindex,follow">/);
  assert.equal([...page.matchAll(/<h1>/g)].length,1);
  assert.match(page,/lang="en"/);assert.match(page,/Nejde o místní pobočku/);
  assert.match(page,/data-privacy-settings/);
  const schema=JSON.parse(page.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.deepEqual(schema['@graph'].map(x=>x['@type']),['Organization','Service','BreadcrumbList']);
  assert.ok(schema['@graph'][1].areaServed.name);assert.equal(schema['@graph'][1].url,'https://'+service+'.zvladnem.to/lokalni/'+key);
  assert.ok(!JSON.stringify(schema).match(/LocalBusiness|streetAddress|aggregateRating|priceRange/));
  assert.ok(directory.includes('href="./lokalni/'+key+'.html"'),key);
  const other=service==='stehovani'?'vyklizeni':'stehovani';
  assert.ok(page.includes('href="../'+other+'/'+id+'.html"'));
  for(const [,href] of page.matchAll(/href="([^"]+)"/g)){
   if(!href.startsWith('../')||!href.includes('.html'))continue;
   const abs=new URL(href,new URL('../lokalni/'+key+'.html',import.meta.url));
   if(abs.protocol==='file:')readFileSync(new URL(abs.pathname,abs));
  }
 }
});
test('all 24 curated guide URLs need both approvals; all generic pages are refused even with operator error',async()=>{
 const total=SEO_HOSTS.flatMap(host=>sitemapUrls(host,env));assert.equal(total.length,33);
 for(const key of coverage.candidate_keys){
  const host=key.split('/')[0]+'.zvladnem.to',url='https://'+host+'/lokalni/'+key;
  assert.ok(total.includes(url));
  const live=await get(url);assert.equal(live.status,200);assert.equal(live.headers.get('X-Robots-Tag'),'index, follow');assert.match(await live.text(),new RegExp('<link rel="canonical" href="'+url+'">'));
  for(const flags of [{}, {SEO_LAUNCH_APPROVED:'true'}, {...env,SEO_LAUNCH_APPROVED:'false'}]){
   const page=await get(url,flags);assert.equal(page.headers.get('X-Robots-Tag'),'noindex');assert.match(await page.text(),/noindex,follow/);
  }
  assert.equal((await get(url.replace(host,'preview.workers.dev'))).headers.get('X-Robots-Tag'),'noindex');
  assert.equal((await get(url+'?qa=1')).headers.get('X-Robots-Tag'),'noindex');
 }
 for(const service of services)for(const {id} of locations.locations){
  const key=service+'/'+id;if(coverage.candidate_keys.includes(key))continue;
  const unsafe={...env,SEO_APPROVED_LOCAL_PAGES:JSON.stringify([...coverage.candidate_keys,key])};
  assert.equal(sitemapUrls(service+'.zvladnem.to',unsafe).length,2);
  assert.equal((await get('https://'+service+'.zvladnem.to/lokalni/'+key,unsafe)).headers.get('X-Robots-Tag'),'noindex');
 }
});
test('AI catalogue reports approved public guide URLs without lifting JSON noindex or claiming availability',async()=>{
 const url='https://zvladnem.to/agent-info.json';
 const res=await get(url);assert.equal(res.headers.get('X-Robots-Tag'),'noindex');
 const catalog=await res.json();assert.equal(catalog.indexing_enabled,true);assert.equal(catalog.coverage.availability_verified,false);assert.equal(catalog.actions.live_booking,false);assert.equal(catalog.coverage.public_local_guides.length,24);assert.equal(catalog.services.find(s=>s.id==='moving').pages.cs,'https://stehovani.zvladnem.to/stehovani');
 const preview=await (await get('https://preview.workers.dev/agent-info.json')).json();assert.equal(preview.indexing_enabled,false);assert.equal(preview.coverage.public_local_guides,undefined);
 const robots=await (await get('https://zvladnem.to/robots.txt')).text();assert.match(robots,/Allow: \/agent-info\.json\$/);assert.doesNotMatch(robots,/Allow: \/(?:api|staff|TEST|demo)/);
});
