import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {publicSEO,seoAssetResponse,sitemapUrls,SEO_HOSTS} from '../backend/seo.mjs';
import serviceGuides from '../backend/service-guides.json' with {type:'json'};
import {calculatorHref,linkedModels} from './area-calculator.mjs';
import areas from '../backend/areas.json' with {type:'json'};
assert.equal(areas.filter(x=>x.id.startsWith('praha-')).length,138);
assert.equal(new Set(areas.map(x=>x.tip)).size,238);
globalThis.SEO_PRODUCTION=true;
const env=publicSEO({INQUIRIES_ENABLED:'true',PORTALS_ENABLED:'true'});
const seen=new Set(),hub=readFileSync('backend/public/lokality.html','utf8');
for(const host of SEO_HOSTS)for(const addr of sitemapUrls(host,env)){
 const url=new URL(addr);
 const path=url.pathname.replace(/\/$/,host==='zvladnem.to'?'/home':'/index');
 const html=readFileSync('backend/public'+path+'.html','utf8');
 assert.ok(html.includes('class="call-link" href="tel:+420607952811"'),addr);
 assert.ok(html.includes('href="mailto:info@zvladnem.to">info@zvladnem.to</a>')&&!html.includes('mailto:poptavky.nakup@gmail.com'),addr);
 assert.ok(html.includes(path.startsWith('/en/')?'We accept enquiries from across the Czech Republic.':'Poptávky přijímáme z celé ČR.'),addr);
 if(path.includes('/lokalni/')||path.includes('/sluzby/')||path==='/lokality'){
  assert.match(html,/src="\/assets\/modules-[a-f0-9]{20}\/consent\.js"/);
  assert.ok(html.includes('data-privacy-settings'),addr);
 }
 const raw=new Response(html,{headers:{'Content-Type':'text/html'}});
 const res=await seoAssetResponse(raw,new Headers(raw.headers),new Request(url),url,env);
 assert.equal(res.headers.get('x-robots-tag'),'index, follow',addr);
 assert.ok((await res.text()).includes('rel="canonical" href="'+addr+'"'),addr);
 if(path.includes('/lokalni/')){
  assert.ok(hub.includes('href="'+addr+'"'));
  const [, ,service,area]=url.pathname.split('/');
  assert.ok(html.includes('href="'+calculatorHref(service,area)+'"'),addr);
  for(const [href] of linkedModels(service,area).matchAll(/href="[^"]+"/g))assert.ok(html.includes(href),addr);
  assert.ok(html.includes('src="/assets/local-qa.js"'),addr);
  assert.equal(JSON.parse(html.match(/ld\+json">(.*?)<\/script>/)[1]).url,addr);
 }
 seen.add(addr);
}
const pages=Object.values(serviceGuides).flat().length;
assert.equal(pages,24);
assert.equal(seen.size,485+pages);
const guideTitles=new Set(),guideDescriptions=new Set();
for(const [service,slugs] of Object.entries(serviceGuides)){
 const calc=readFileSync('backend/public/'+(service==='vyklizeni'?'index':'stehovani')+'.html','utf8');
 for(const slug of slugs){
  const path='/sluzby/'+service+'/'+slug;
  const addr='https://'+service+'.zvladnem.to'+path;
  assert.ok(seen.has(addr)&&calc.includes('href="'+addr+'"'),addr);
  const html=readFileSync('backend/public'+path+'.html','utf8');
  assert.equal((html.match(/<h1[> ]/g)||[]).length,1,addr);
  assert.ok(html.includes('class="steps-guide"')&&html.includes('Spočítat orientační cenu'),addr);
  const ld=[...html.matchAll(/ld\+json">(.+?)<\/script>/g)].map(m=>JSON.parse(m[1]));
  assert.equal(ld[0].url,addr);
  assert.equal(ld[1].itemListElement.at(-1).item,addr);
  for(const [,link] of html.matchAll(/href="(https:\/\/[^"]+\.zvladnem\.to\/(?:sluzby|lokalni)\/[^"]+)"/g))assert.ok(seen.has(link),link);
  guideTitles.add(html.match(/<title>(.+?)<\/title>/)[1]);
  guideDescriptions.add(html.match(/name="description" content="([^"]+)"/)[1]);
 }
}
assert.equal(guideTitles.size,pages);
assert.equal(guideDescriptions.size,pages);
console.log('Verified '+seen.size+' public canonical URLs, 476 regional calculator handoffs and '+pages+' original service guides');

// The deployment must serve exact generated calculator pages without relying on
// stale canonical-path HTML in the static asset manifest or CDN.
const {default:worker}=await import('../backend/worker.mjs');
for(const [url,marker] of [
 ['https://vyklizeni.zvladnem.to/','id="carry"'],
 ['https://stehovani.zvladnem.to/stehovani','name="rooms"'],
 ['https://stehovani.zvladnem.to/stehovani?qa=1','name="rooms"'],
 ['https://stehovani.zvladnem.to/en/stehovani','name="rooms"']
]){
 const r=await worker.fetch(new Request(url),{...env,ASSETS:{fetch:()=>{throw Error('Calculator fell back to mutable asset path');}}});
 const html=await r.text();
 assert.equal(r.status,200,url);assert.equal(r.headers.get('Cache-Control'),'no-store',url);
 assert.ok(html.includes(marker)&&/assets\/modules-[a-f0-9]{20}\/intake\.js/.test(html),url);
}
console.log('Verified exact bundled calculator HTML and versioned modules.');

const descriptions=new Set(),titles=new Set();
for(const addr of seen){
 const u=new URL(addr);
 if(!u.pathname.includes('/lokalni/'))continue;
 const html=readFileSync('backend/public'+u.pathname+'.html','utf8');
 const title=html.match(/<title>(.+?)<\/title>/)[1],desc=html.match(/name="description" content="([^"]+)"/)[1];
 assert.ok(!titles.has(title)&&!descriptions.has(desc),addr);
 titles.add(title);descriptions.add(desc);
 const ld=[...html.matchAll(/ld\+json">(.+?)<\/script>/g)].map(m=>JSON.parse(m[1]));
 assert.equal(ld[1].itemListElement.at(-1).item,addr);
 assert.ok(html.includes('class="street"')&&html.includes('class="near"'));
 for(const [,link] of html.matchAll(/href="(https:\/\/[^"]+\.zvladnem\.to\/lokalni\/[^"]+)"/g))assert.ok(seen.has(link),link);
}
assert.equal(titles.size,476);
for(const id of ['praha-vinohrady','praha-liben','praha-bubenec',...Array.from({length:22},(_,i)=>'praha-'+(i+1))])assert.ok(areas.some(a=>a.id===id));
console.log('Verified 476 distinct titles, meta descriptions, breadcrumb URLs and cross-links');

const central=areas.filter(a=>a.streets);
assert.equal(central.length,44);
assert.equal(new Set(central.map(a=>a.code)).size,44);
assert.equal(new Set(central.map(a=>a.group)).size,12);
assert.equal(new Set(central.map(a=>a.clearTip)).size,44);
for(const a of central){
 assert.ok(a.population>5000&&a.streets.length===4&&/^\d{5}$/.test(a.zip),a.id);
 for(const service of ['vyklizeni','stehovani']){
  const path='/lokalni/'+service+'/'+a.id;
  assert.ok(seen.has('https://'+service+'.zvladnem.to'+path));
  const html=readFileSync('backend/public'+path+'.html','utf8');
  assert.ok(html.includes(service==='stehovani'?a.tip:a.clearTip));
  assert.ok(a.streets.every(street=>html.includes('>'+street+'</a>')));
 }
}
