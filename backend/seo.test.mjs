import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import worker from './worker.mjs';
import {SEO_HOSTS,seoRoute,sitemapUrls} from './seo.mjs';
import {englishHtml} from '../tools/english.mjs';
import catalog from '../locations.json' with {type:'json'};

const root=new URL('../',import.meta.url);
const read=name=>readFileSync(new URL(name,root),'utf8');
const envOpen={SEO_LAUNCH_APPROVED:'true',SEO_APPROVED_LOCAL_PAGES:JSON.stringify(['stehovani/ceske-budejovice','vyklizeni/praha-1'])};
const pageFor=path=>({
 '/home':'home.html','/en/home':'en/home.html','/':'index.html','/en/':'en/index.html',
 '/stehovani':'stehovani.html','/stehovani.html':'stehovani.html','/en/stehovani':'en/stehovani.html',
 '/jak-to-funguje':'jak-to-funguje.html','/en/jak-to-funguje':'en/jak-to-funguje.html','/lokality':'lokality.html',
 '/privacy.html':'privacy.html','/privacy':'privacy.html'
}[path]||(/^\/lokalni\/(?:stehovani|vyklizeni)\/[a-z0-9-]+(?:\.html)?$/.test(path)?path.slice(1).replace(/(?:\.html)?$/,'.html'):null));
function asset(request){
 const path=new URL(request.url).pathname;
 const page=pageFor(path);
 if(!page)return new Response('Not found',{status:404});
 let html;
 try{html=page.startsWith('en/')?englishHtml(read(page.slice(3)),page.slice(3)):read(page)}
 catch{return new Response('Not found',{status:404})}
 return new Response(request.method==='HEAD'?null:html,{headers:{'Content-Type':'text/html; charset=utf-8','ETag':'"original"','Content-Length':String(Buffer.byteLength(html))}});
}
const request=(url,env={},options={})=>worker.fetch(new Request(url,options),{ASSETS:{fetch:asset},...env},{});
const noindex=res=>assert.match(res.headers.get('X-Robots-Tag')||'',/\bnoindex\b/);
const locs=xml=>[...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(x=>x[1]);

test('default deny on all hosts incl. typo/missing flag, preview even if flag is enabled',async()=>{
 for(const host of [...SEO_HOSTS,'www.zvladnem.to','preview.workers.dev','honzavitha.github.io','evil.zvladnem.to','zvladnem.to.example.org']){
  const env=SEO_HOSTS.includes(host)||host==='www.zvladnem.to'?{SEO_LAUNCH_APPROVED:'TRUE'}:envOpen;
  for(const path of ['/','/en/','/home','/stehovani','/lokalni/stehovani/ceske-budejovice']){
   const res=await request('https://'+host+path,env);noindex(res);
   if(res.ok)assert.doesNotMatch(await res.text(),/<link rel="canonical"/);
  }
  const robots=await request('https://'+host+'/robots.txt',env);
  assert.equal(await robots.text(),'User-agent: *\nDisallow: /\n');noindex(robots);
  assert.equal((await request('https://'+host+'/sitemap.xml',env)).status,404);
 }
 for(const host of SEO_HOSTS)noindex(await request('http://'+host+'/',envOpen));
});

test('each sitemap lists only final canonical same-host URLs; all entries are 200 and genuinely indexable in HTML and header',async()=>{
 const all=new Set();
 for(const host of SEO_HOSTS){
  const res=await request('https://'+host+'/sitemap.xml',envOpen);
  assert.equal(res.status,200);noindex(res);assert.match(res.headers.get('Content-Type'),/application\/xml/);
  const urls=locs(await res.text());
  assert.deepEqual(urls,sitemapUrls(host,envOpen));
  assert.ok(urls.length>=2);
  const robots=await request('https://'+host+'/robots.txt',envOpen);
  const rules=await robots.text();
  assert.ok(rules.split('\n').includes('Allow: /sitemap.xml https://'+host+'/sitemap.xml'));
  for(const url of urls){
   assert.equal(new URL(url).hostname,host);assert.ok(!all.has(url));all.add(url);
   assert.ok(rules.includes('Allow: '+new URL(url).pathname+'$'));
   const page=await request(url,envOpen);
   assert.equal(page.status,200,url);
   assert.equal(page.headers.get('X-Robots-Tag'),'index, follow',url);
   assert.equal(page.headers.get('Cache-Control'),'no-store');
   assert.equal(page.headers.get('ETag'),null);
   const html=await page.text();
   assert.match(html,/<meta name="robots" content="index,follow">/);
   assert.equal([...html.matchAll(/<link rel="canonical" href="([^"]+)">/g)].length,1);
   assert.ok(html.includes('<link rel="canonical" href="'+url+'">'));
   assert.doesNotMatch(html,/<meta name="robots" content="noindex/);
   const head=await request(url,envOpen,{method:'HEAD'});
   assert.equal(head.status,200);assert.equal(head.headers.get('X-Robots-Tag'),'index, follow');assert.equal(await head.text(),'');
  }
 }
 assert.equal(all.size,11);
 assert.equal((await request('https://www.zvladnem.to/sitemap.xml',envOpen)).status,404);
});

test('duplicates redirect once to final canonical route; preview and query-based QA journeys do not redirect',async()=>{
 const primary=[
 ['https://www.zvladnem.to/','https://zvladnem.to/'],
 ['https://stehovani.zvladnem.to/','https://stehovani.zvladnem.to/stehovani'],
 ['https://stehovani.zvladnem.to/en/','https://stehovani.zvladnem.to/en/stehovani'],
 ['https://zvladnem.to/home.html','https://zvladnem.to/'],
 ['https://zvladnem.to/index.html','https://vyklizeni.zvladnem.to/'],
 ['https://vyklizeni.zvladnem.to/stehovani.html','https://stehovani.zvladnem.to/stehovani'],
 ['https://stehovani.zvladnem.to/lokality.html','https://zvladnem.to/lokality'],
 ['https://vyklizeni.zvladnem.to/lokalni/stehovani/ceske-budejovice.html','https://stehovani.zvladnem.to/lokalni/stehovani/ceske-budejovice'],
 ['https://stehovani.zvladnem.to/lokalni/vyklizeni/praha-1','https://vyklizeni.zvladnem.to/lokalni/vyklizeni/praha-1']
 ];
 for(const [from,to] of primary){
  const res=await request(from,envOpen);assert.equal(res.status,301,from);assert.equal(res.headers.get('Location'),to);noindex(res);
  assert.equal((await request(to,envOpen)).status,200);
  assert.notEqual((await request(from)).status,301);
  const qa=await request(from+'?qa=1',envOpen);assert.notEqual(qa.status,301);noindex(qa);
 }
});

test('no wildcard city approval; every one of 290 locality identities resolves to a single host',async()=>{
 const seen=new Set();
 for(const service of ['vyklizeni','stehovani'])for(const {id} of catalog.locations){
  const path='/lokalni/'+service+'/'+id;
  for(const host of SEO_HOSTS){
   const route=seoRoute(new URL('https://'+host+path+'.html'));
   assert.equal(route.host,service+'.zvladnem.to');assert.equal(route.path,path);
  }
  seen.add(path);
 }
 assert.equal(seen.size,290);
 const url='https://stehovani.zvladnem.to/lokalni/stehovani/ceske-budejovice';
 for(const value of [undefined,'[]','"*"', '["stehovani/*"]','["stehovani/ceske-budejovice","bogus"]','broken']){
  const env={SEO_LAUNCH_APPROVED:'true',SEO_APPROVED_LOCAL_PAGES:value};
  const page=await request(url,env);noindex(page);
  assert.ok((await page.text()).includes('<link rel="canonical" href="'+url+'">'));
  assert.ok(!sitemapUrls('stehovani.zvladnem.to',env).includes(url));
 }
 const dir=await request('https://zvladnem.to/lokality',envOpen);
 assert.match(await dir.text(),/href="https:\/\/stehovani\.zvladnem\.to\/lokalni\/stehovani\/ceske-budejovice"/);
});

test('private, QA, non-GET, unknown and error responses are never opened, including upstream noindex',async()=>{
 for(const path of ['/?qa=1','/?utm_source=test','/?locality=trebon','/en/?TEST=1','/staff','/staff.js','/api/health','/api/portal/jobs','/api/unknown','/admin.html','/partner.html','/demo','/TEST','/privacy','/lokalni/stehovani/trebon','/lokalni/stehovani/zcela-nezname-mesto']){
  const res=await request('https://zvladnem.to'+path,envOpen);noindex(res);
 }
 noindex(await request('https://zvladnem.to/',envOpen,{method:'POST'}));
 const url='https://zvladnem.to/';
 for(const [body,status,headers] of [
  ['<head><title>wrong</title></head>',200,{'Content-Type':'text/html'}],
  ['<head><meta name="robots" content="noindex,follow"></head>',404,{'Content-Type':'text/html'}],
  ['<head><meta name="robots" content="noindex,follow"></head>',200,{'Content-Type':'text/html','X-Robots-Tag':'noindex'}],
  ['<head><meta name="robots" content="noindex,follow"></head>',200,{'Content-Type':'application/json'}]
 ]){
  const res=await request(url,{...envOpen,ASSETS:{fetch:()=>new Response(body,{status,headers})}});noindex(res);
 }
});
));
  assert.ok(rules.includes('Sitemap: https://'+host+'/sitemap.xml'));
  for(const url of urls){
   assert.equal(new URL(url).hostname,host);assert.ok(!all.has(url));all.add(url);
   assert.ok(rules.includes('Allow: '+new URL(url).pathname+'$'));
   const page=await request(url,envOpen);
   assert.equal(page.status,200,url);
   assert.equal(page.headers.get('X-Robots-Tag'),'index, follow',url);
   assert.equal(page.headers.get('Cache-Control'),'no-store');
   assert.equal(page.headers.get('ETag'),null);
   const html=await page.text();
   assert.match(html,/<meta name="robots" content="index,follow">/);
   assert.equal([...html.matchAll(/<link rel="canonical" href="([^"]+)">/g)].length,1);
   assert.ok(html.includes('<link rel="canonical" href="'+url+'">'));
   assert.doesNotMatch(html,/<meta name="robots" content="noindex/);
   const head=await request(url,envOpen,{method:'HEAD'});
   assert.equal(head.status,200);assert.equal(head.headers.get('X-Robots-Tag'),'index, follow');assert.equal(await head.text(),'');
  }
 }
 assert.equal(all.size,11);
 assert.equal((await request('https://www.zvladnem.to/sitemap.xml',envOpen)).status,404);
});

test('duplicates redirect once to final canonical route; preview and query-based QA journeys do not redirect',async()=>{
 const primary=[
 ['https://www.zvladnem.to/','https://zvladnem.to/'],
 ['https://stehovani.zvladnem.to/','https://stehovani.zvladnem.to/stehovani'],
 ['https://stehovani.zvladnem.to/en/','https://stehovani.zvladnem.to/en/stehovani'],
 ['https://zvladnem.to/home.html','https://zvladnem.to/'],
 ['https://zvladnem.to/index.html','https://vyklizeni.zvladnem.to/'],
 ['https://vyklizeni.zvladnem.to/stehovani.html','https://stehovani.zvladnem.to/stehovani'],
 ['https://stehovani.zvladnem.to/lokality.html','https://zvladnem.to/lokality'],
 ['https://vyklizeni.zvladnem.to/lokalni/stehovani/ceske-budejovice.html','https://stehovani.zvladnem.to/lokalni/stehovani/ceske-budejovice'],
 ['https://stehovani.zvladnem.to/lokalni/vyklizeni/praha-1','https://vyklizeni.zvladnem.to/lokalni/vyklizeni/praha-1']
 ];
 for(const [from,to] of primary){
  const res=await request(from,envOpen);assert.equal(res.status,301,from);assert.equal(res.headers.get('Location'),to);noindex(res);
  assert.equal((await request(to,envOpen)).status,200);
  assert.notEqual((await request(from)).status,301);
  const qa=await request(from+'?qa=1',envOpen);assert.notEqual(qa.status,301);noindex(qa);
 }
});

test('no wildcard city approval; every one of 290 locality identities resolves to a single host',async()=>{
 const seen=new Set();
 for(const service of ['vyklizeni','stehovani'])for(const {id} of catalog.locations){
  const path='/lokalni/'+service+'/'+id;
  for(const host of SEO_HOSTS){
   const route=seoRoute(new URL('https://'+host+path+'.html'));
   assert.equal(route.host,service+'.zvladnem.to');assert.equal(route.path,path);
  }
  seen.add(path);
 }
 assert.equal(seen.size,290);
 const url='https://stehovani.zvladnem.to/lokalni/stehovani/ceske-budejovice';
 for(const value of [undefined,'[]','"*"', '["stehovani/*"]','["stehovani/ceske-budejovice","bogus"]','broken']){
  const env={SEO_LAUNCH_APPROVED:'true',SEO_APPROVED_LOCAL_PAGES:value};
  const page=await request(url,env);noindex(page);
  assert.ok((await page.text()).includes('<link rel="canonical" href="'+url+'">'));
  assert.ok(!sitemapUrls('stehovani.zvladnem.to',env).includes(url));
 }
 const dir=await request('https://zvladnem.to/lokality',envOpen);
 assert.match(await dir.text(),/href="https:\/\/stehovani\.zvladnem\.to\/lokalni\/stehovani\/ceske-budejovice"/);
});

test('private, QA, non-GET, unknown and error responses are never opened, including upstream noindex',async()=>{
 for(const path of ['/?qa=1','/?utm_source=test','/?locality=trebon','/en/?TEST=1','/staff','/staff.js','/api/health','/api/portal/jobs','/api/unknown','/admin.html','/partner.html','/demo','/TEST','/privacy','/lokalni/stehovani/trebon','/lokalni/stehovani/zcela-nezname-mesto']){
  const res=await request('https://zvladnem.to'+path,envOpen);noindex(res);
 }
 noindex(await request('https://zvladnem.to/',envOpen,{method:'POST'}));
 const url='https://zvladnem.to/';
 for(const [body,status,headers] of [
  ['<head><title>wrong</title></head>',200,{'Content-Type':'text/html'}],
  ['<head><meta name="robots" content="noindex,follow"></head>',404,{'Content-Type':'text/html'}],
  ['<head><meta name="robots" content="noindex,follow"></head>',200,{'Content-Type':'text/html','X-Robots-Tag':'noindex'}],
  ['<head><meta name="robots" content="noindex,follow"></head>',200,{'Content-Type':'application/json'}]
 ]){
  const res=await request(url,{...envOpen,ASSETS:{fetch:()=>new Response(body,{status,headers})}});noindex(res);
 }
});
