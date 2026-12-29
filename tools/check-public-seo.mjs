import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {publicSEO,seoAssetResponse,sitemapUrls,SEO_HOSTS} from '../backend/seo.mjs';
import areas from '../backend/areas.json' with {type:'json'};
assert.equal(areas.filter(x=>x.id.startsWith('praha-')).length,57);
assert.equal(new Set(areas.map(x=>x.tip)).size,113);
globalThis.SEO_PRODUCTION=true;
const env=publicSEO({INQUIRIES_ENABLED:'true',PORTALS_ENABLED:'true'});
const seen=new Set(),hub=readFileSync('backend/public/lokality.html','utf8');
for(const host of SEO_HOSTS)for(const addr of sitemapUrls(host,env)){
 const url=new URL(addr);
 const path=url.pathname.replace(/\/$/,host==='zvladnem.to'?'/home':'/index');
 const html=readFileSync('backend/public'+path+'.html','utf8');
 const raw=new Response(html,{headers:{'Content-Type':'text/html'}});
 const res=await seoAssetResponse(raw,new Headers(raw.headers),new Request(url),url,env);
 assert.equal(res.headers.get('x-robots-tag'),'index, follow',addr);
 assert.ok((await res.text()).includes('rel="canonical" href="'+addr+'"'),addr);
 if(path.includes('/lokalni/')){
  assert.ok(hub.includes('href="'+addr+'"'));
  assert.ok(html.includes('Máme spolehlivé firmy po celé ČR.'));
  assert.equal(JSON.parse(html.match(/ld\+json">(.*?)<\/script>/)[1]).url,addr);
 }
 seen.add(addr);
}
assert.equal(seen.size,235);
console.log('Verified 235 public canonical URLs and 226 regional service links');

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
