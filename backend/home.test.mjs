import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import worker,{serviceSubdomainPath} from './worker.mjs';
import {englishHtml} from '../tools/english.mjs';
import {eventPayload,POLICY_VERSION} from '../consent.js';
const source=readFileSync(new URL('../home.html',import.meta.url),'utf8');
test('apex routes to home, not to a calculator; service and preview hosts retain existing paths',async()=>{
 for(const host of ['zvladnem.to','www.zvladnem.to']){
  for(const [path,expected] of [['/','/home'],['/en/','/en/home'],['/en','/en/home'],['/privacy.html','/privacy.html']]){
   const req=new Request('https://'+host+path+'?utm_source=google');
   const res=await worker.fetch(req,{ASSETS:{fetch:request=>new Response(new URL(request.url).pathname+new URL(request.url).search,{headers:{'Content-Type':'text/html'}})}},{});
   assert.equal(await res.text(),expected+'?utm_source=google');
   assert.equal(res.headers.get('X-Robots-Tag'),'noindex');
  }
 }
 assert.equal(serviceSubdomainPath('vyklizeni.zvladnem.to','/'),'/');
 assert.equal(serviceSubdomainPath('stehovani.zvladnem.to','/'),'/stehovani.html');
 assert.equal(serviceSubdomainPath('preview.workers.dev','/'),'/');
});
test('hub offers exactly two services and contains no customer form',()=>{
 for(const html of [source,englishHtml(source,'home.html')]){
  assert.deepEqual([...html.matchAll(/data-service-link="([^"]+)"/g)].map(x=>x[1]),['clearance','moving']);
  assert.match(html,/data-layout="service-hub"/);
  assert.match(html,/noindex,follow/);
  assert.doesNotMatch(html,/<form\b|<input\b|data-service-link="(?:cleaning|garden|removal)"/);
 }
 const en=englishHtml(source,'home.html');
 assert.match(en,/What can we help you with\?/);
 assert.match(en,/Get a moving estimate/);
 assert.match(en,/href="\.\.\/home.css"/);
 assert.match(en,/href="\.\.\/consent.css"/);
});
test('hub and service navigation retain the correct host, locale and section',()=>{
 const script=readFileSync(new URL('../hosting.js',import.meta.url),'utf8');
 for(const [page,expected] of [
  ['https://zvladnem.to/',['https://vyklizeni.zvladnem.to/#kalkulace','https://stehovani.zvladnem.to/#rozsah','https://zvladnem.to/','https://zvladnem.to/en/']],
  ['https://zvladnem.to/en/',['https://vyklizeni.zvladnem.to/en/#kalkulace','https://stehovani.zvladnem.to/en/#rozsah','https://zvladnem.to/en/','https://zvladnem.to/']],
  ['https://test.workers.dev/home.html',['https://test.workers.dev/#kalkulace','https://test.workers.dev/stehovani.html#rozsah','/home.html','https://test.workers.dev/en/home.html']],
  ['https://test.workers.dev/en/home.html',['https://test.workers.dev/en/#kalkulace','https://test.workers.dev/en/stehovani.html#rozsah','/en/home.html','https://test.workers.dev/home.html']]
 ]){
  const clearance={dataset:{serviceLink:'clearance'},href:new URL('./#kalkulace',page).href};
  const moving={dataset:{serviceLink:'moving'},href:new URL('./stehovani.html#rozsah',page).href};
  const home={href:new URL('./home.html',page).href},language={href:new URL(new URL(page).pathname.startsWith('/en/')?'../home.html':'./en/home.html',page).href};
  vm.runInNewContext(script,{URL,location:new URL(page),document:{body:{dataset:{layout:'service-hub'}},querySelectorAll:s=>({'[data-service-link]':[clearance,moving],'[data-home-link]':[home],'[data-language-switch]':[language]}[s]||[])}});
  assert.deepEqual([clearance.href,moving.href,home.href,language.href],expected);
 }
});
test('hub page view is excluded from legacy v2 and uses distinct v3 category',()=>{
 assert.equal(eventPayload('page_view',null,null,{analytics:true},{analytics:true}),null);
 const consent=readFileSync(new URL('../consent.js',import.meta.url),'utf8');
 assert.match(consent,/layout==='service-hub'\)return detailed\(active\)\?'hub':null/);
 assert.equal(eventPayload('page_view','hub',null,{analytics:true},{analytics:true}),null);
 assert.equal(eventPayload('page_view','hub',null,{analytics:true},{analytics:true,policy:'2026-12-29-first-party-v3'}).service,'hub');
});
test('TEST legacy Pages uses the live hub, canonical service and local URLs',()=>{
 const script=readFileSync(new URL('../hosting.js',import.meta.url),'utf8');
 for(const [suffix,expected] of [
  ['/?utm_source=old','https://zvladnem.to/?utm_source=old'],
  ['/en/home.html','https://zvladnem.to/en/'],
  ['/index.html?size=15#kalkulace','https://vyklizeni.zvladnem.to/?size=15#kalkulace'],
  ['/en/?service=flat','https://vyklizeni.zvladnem.to/en/?service=flat'],
  ['/stehovani.html?rooms=3#rozsah','https://stehovani.zvladnem.to/stehovani?rooms=3#rozsah'],
  ['/en/stehovani.html','https://stehovani.zvladnem.to/en/stehovani'],
  ['/lokalni/vyklizeni/trebon.html','https://vyklizeni.zvladnem.to/lokalni/vyklizeni/trebon'],
  ['//other.example','https://zvladnem.to/'],
  ['/staff','https://zvladnem.to/']
 ]){
  const location=new URL('https://honzavitha.github.io/vyklid-to'+suffix);
  let redirect;location.replace=url=>{redirect=url};
  vm.runInNewContext(script,{URL,location,document:{querySelectorAll:()=>[]}});
  assert.equal(redirect,expected);
 }
});
