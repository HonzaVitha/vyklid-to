// TEST only. Prebuilt pages and local scripts, no external traffic or form submission.
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {resolve,basename} from 'node:path';
import {createRequire} from 'node:module';
import {DEFAULT_PRICE_LIST} from '../pricing.js';
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}: {})});
const checks=[];
try{
 for(const moving of [false,true])for(const mode of ['qa','ga_test','rejected','live']){
  const service=moving?'moving':'clearance',ctx=await browser.newContext({serviceWorkers:'block'}),p=await ctx.newPage();
  const metrics=[],vendors=[],errors=[];
  p.setDefaultTimeout(4500);p.on('pageerror',e=>errors.push(e.name));
  const root=resolve('backend/public'),host=(moving?'stehovani':'vyklizeni')+'.zvladnem.to';
  await ctx.route('**/*',async r=>{
   const req=r.request(),url=new URL(req.url()),path=url.pathname;
   if(url.hostname==='www.googletagmanager.com'){vendors.push('GA');return r.fulfill({contentType:'text/javascript',body:'/* TEST */'});}
   if(url.hostname!==host)return r.abort();
   if(path==='/api/metrics'){metrics.push(req.postDataJSON());return r.fulfill({status:204});}
   if(path==='/api/health')return r.fulfill({json:{analytics_enabled:true,analytics_policy:'2026-12-29-first-party-v3',privacy_version:'2026-12-30-v5',privacy_url:'/privacy.html',inquiries_enabled:true,intake_protection:'guard',services:['flat','moving','house','item','cellar']}});
   if(path==='/api/pricing')return r.fulfill({json:DEFAULT_PRICE_LIST});
   if(path==='/api/inquiry-session')return r.fulfill({json:{token:'TEST',ttl_ms:60000}});
   if(req.method()!=='GET'||path.startsWith('/api/'))return r.abort();
   if(path.includes('/assets/modules-')&&path.endsWith('.js')&&existsSync(basename(path)))return r.fulfill({path:basename(path)});
   const file=resolve(root,'.'+(path==='/'?'/index.html':path==='/stehovani'?'/stehovani.html':path));
   if(file.startsWith(root+'/')&&existsSync(file))return r.fulfill({path:file});
   return r.abort();
  });
  const url='https://'+host+(moving?'/stehovani':'/')+(['qa','ga_test'].includes(mode)?'?'+mode+'=1':'');
  await p.goto(url);
  const prompt=p.locator('.privacy-prompt');
  await prompt.getByText(mode==='rejected'?'Pouze nezbytné':'Přijmout vše',{exact:true}).click();
  const count=event=>metrics.filter(x=>x.event===event).length;
  const afterEdit=[];
  if(!moving){
   await p.locator('.option[data-type=flat]').click();
   await p.waitForTimeout(100);
   afterEdit.push(count('estimate_start'));
  }
  const input=p.locator(moving?'input[name=from]':'#address');
  await input.fill('TEST-A');await input.fill('TEST-B');
  await p.waitForTimeout(120);
  afterEdit.push(count('estimate_start'));
  if(moving){
   await p.locator('input[name=to]').fill('TEST-C');
   const button=p.locator('#moving button.primary-action').first();
   await button.click();await button.click();
  }else{
   await p.locator('#postcode').fill('37901');
   await p.locator('#next').click();
  }
  await p.waitForTimeout(200);
  const steps=Object.fromEntries(['page_view','estimate_start','estimate_completed','inquiry_start','generate_lead'].map(event=>[event,count(event)]));
  const data={service,mode,afterEdit,steps,analyticsModes:[...new Set(metrics.map(x=>x.analytics_mode))],vendors:vendors.length,errors};
  console.log(data);checks.push(data);
  assert.ok(metrics.every(x=>x.service===service&&!JSON.stringify(x).includes('TEST-')));
  assert.equal(errors.length,0);
  await ctx.close();
 }
 for(const {mode,afterEdit,steps,analyticsModes,vendors} of checks){
  const n=mode==='rejected'?0:1;
  assert.equal(vendors,mode==='live'||mode==='ga_test'?1:0);
  assert.deepEqual(analyticsModes,n?[mode==='live'?'live':'qa']:[]);
  assert.ok(afterEdit.every(x=>x===n));
  assert.deepEqual(steps,{page_view:n,estimate_start:n,estimate_completed:n,inquiry_start:n,generate_lead:0});
 }
}finally{await browser.close()}
