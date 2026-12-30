import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import worker from './worker.mjs';
import {indexNowKeys,SEO_HOSTS,seoRoute,sitemapUrls} from './seo.mjs';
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
  assert.ok(rules.split('\n').includes('Allow: /sitemap.xml$'));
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

test('Seznam Webmaster: one host-specific tag on each public homepage only',async()=>{
 const expected={
  "zvladnem.to": "Sz1mRqTYMYPSmie8lw4dg8rAHk6InzWn",
  "vyklizeni.zvladnem.to": "HOQlZ7uJiywIiwF946eBTNnB2TJpTc7M",
  "stehovani.zvladnem.to": "UHLdXcIBAjq9SmYd7V7J7HyctjrEbh03"
};
 for(const host of SEO_HOSTS){
  const base='https://'+host;
  const home=await request(base+'/',envOpen);
  const path=host==='stehovani.zvladnem.to'?'/stehovani':'/';
  if(path!=='/'){
   assert.equal(home.status,301);
   assert.equal(home.headers.get('Location'),base+path);
  }
  {
   const html=await (await request(base+path,envOpen)).text();
   const head=html.match(/<head\b[^>]*>[\s\S]*?<\/head>/i)?.[0]||'';
   assert.equal(html.split('seznam-wmt').length,2,host+path);
   assert.ok(head.includes('<meta name="seznam-wmt" content="'+expected[host]+'" />'),host+path);
  }
  for(const [path,env] of [['/',{}],['/?qa=1',envOpen],['/en/',envOpen]]){
   assert.doesNotMatch(await (await request(base+path,env)).text(),/seznam-wmt/);
  }
 }
});

test('IndexNow proofs are host specific and unavailable in preview',async()=>{
 for(const host of SEO_HOSTS){
  const key=indexNowKeys[host],base='https://'+host;
  const path='/'+key+'.txt';
  const proof=await request(base+path,envOpen);
  assert.equal(proof.status,200);
  assert.equal(await proof.text(),key);
  assert.ok((await (await request(base+'/robots.txt',envOpen)).text()).includes('Allow: '+path+'$'));
  assert.equal((await request(base+path,{})).status,404);
  assert.equal((await request(base+path+'?qa=1',envOpen)).status,404);
  for(const other of SEO_HOSTS.filter(x=>x!==host))assert.equal((await request('https://'+other+path,envOpen)).status,404);
 }
});

test('TEST: exact pricing reads and host-specific IndexNow files are crawlable, no other API is allowed',async()=>{
 for(const host of SEO_HOSTS){
  const origin='https://'+host;
  const rules=(await (await request(origin+'/robots.txt',envOpen)).text()).split('\n');
  assert.deepEqual(rules.filter(x=>x.startsWith('Allow: /api')),['Allow: /api/pricing$','Allow: /api/pricing?v=2$']);
  assert.ok(rules.indexOf('Allow: /'+indexNowKeys[host]+'.txt$')>0);
  assert.ok(rules.indexOf('Allow: /'+indexNowKeys[host]+'.txt$')<10);
  assert.ok(rules.includes('Disallow: /'));
  assert.ok(!rules.some(x=>/^Allow: \/(?:partner|staff|admin)/.test(x)));
  for(const path of ['/api/pricing','/api/pricing?v=2']){
   const price=await request(origin+path,envOpen);
   assert.equal(price.status,200);noindex(price);
   assert.ok((await price.json()).config.moving);
   const post=await request(origin+path,envOpen,{method:'POST'});
   assert.equal(post.status,405);assert.equal(post.headers.get('Allow'),'GET');
  }
  const proof=await request(origin+'/'+indexNowKeys[host]+'.txt',envOpen,{method:'HEAD'});
  assert.equal(proof.status,200);assert.equal(await proof.text(),'');
  assert.match(proof.headers.get('Content-Type'),/^text\/plain/);
 }
});

test('TEST: reciprocal Czech and English alternates, x-default and an existing public image',async()=>{
 const pairs=[
  ['https://zvladnem.to/','https://zvladnem.to/en/'],
  ['https://zvladnem.to/jak-to-funguje','https://zvladnem.to/en/jak-to-funguje'],
  ['https://stehovani.zvladnem.to/stehovani','https://stehovani.zvladnem.to/en/stehovani'],
  ['https://vyklizeni.zvladnem.to/','https://vyklizeni.zvladnem.to/en/']
 ];
 for(const host of SEO_HOSTS)for(const url of sitemapUrls(host,envOpen)){
  const html=await (await request(url,envOpen)).text();
  const head=html.match(/<head\b[^>]*>[\s\S]*?<\/head>/i)[0];
  const set=pairs.find(pair=>pair.includes(url));
  const links=[...head.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)">/g)].map(x=>x.slice(1));
  assert.deepEqual(links,set?[['cs',set[0]],['en',set[1]],['x-default',set[0]]]:[],url);
  const pictures=[...head.matchAll(/<meta property="og:image" content="([^"]+)">/g)];
  assert.equal(pictures.length,1,url);
  const picture=new URL(pictures[0][1]);
  assert.equal(picture.origin,new URL(url).origin);
  assert.ok(['/assets/hero.webp','/assets/clear.webp'].includes(picture.pathname));
  const bytes=readFileSync(new URL(picture.pathname.slice(1),root));
  assert.equal(bytes.subarray(8,12).toString(),'WEBP');
 }
 for(const url of ['https://zvladnem.to/?qa=1','https://preview.workers.dev/','https://zvladnem.to/staff']){
  const page=await request(url,envOpen);noindex(page);
  assert.doesNotMatch(await page.text(),/<link rel="alternate" hreflang=/);
 }
});

test('TEST: unknown public pages return a real bilingual 404 with working calculator targets',async()=>{
 for(const host of SEO_HOSTS)for(const en of [false,true]){
  const url='https://'+host+(en?'/en/':'/')+'missing.html?private=never-reflect-this';
  const page=await request(url,envOpen);
  assert.equal(page.status,404);noindex(page);
  assert.match(page.headers.get('Content-Type'),/^text\/html/);
  assert.equal(page.headers.get('Cache-Control'),'no-store');
  assert.equal(page.headers.get('Referrer-Policy'),'no-referrer');
  const html=await page.text();
  assert.ok(html.includes('<html lang="'+(en?'en':'cs')+'">'));
  assert.doesNotMatch(html,/never-reflect-this|rel="canonical"|<script|<form/);
  const links=[...html.matchAll(/<a href="([^"]+)"/g)].map(x=>new URL(x[1]));
  assert.deepEqual(links.map(x=>x.hostname),['zvladnem.to','stehovani.zvladnem.to','vyklizeni.zvladnem.to']);
  for(const link of links){
   const dest=await request(link.origin+link.pathname,envOpen);
   assert.equal(dest.status,200,link.href);
   assert.equal(link.pathname.startsWith('/en/'),en);
   if(link.hash)assert.ok((await dest.text()).includes('id="'+link.hash.slice(1)+'"'),link.href);
  }
  assert.deepEqual(links.map(x=>x.hash),['','#rozsah','#kalkulace']);
  const head=await request(url,envOpen,{method:'HEAD'});
  assert.equal(head.status,404);noindex(head);assert.equal(await head.text(),'');
 }
 for(const path of ['/api/missing','/assets/missing.webp','/staff/unknown','/partner/unknown','/private.js']){
  const missing=await request('https://zvladnem.to'+path,envOpen);
  assert.equal(missing.status,404);noindex(missing);
  assert.doesNotMatch(await missing.text(),/<nav>/);
 }
});
