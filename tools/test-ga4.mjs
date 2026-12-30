import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
export async function verifyGA(local=false){
 const browser=await chromium.launch(local?{executablePath:'/usr/bin/chromium',args:['--no-sandbox']}:{});
 try{
 for(const host of ['zvladnem.to','stehovani.zvladnem.to','vyklizeni.zvladnem.to']){
 const ctx=await browser.newContext({viewport:{width:360,height:720}}),p=await ctx.newPage(),tags=[],hits=[],metrics=[],responses=[];
 p.on('response',r=>{if(r.url().includes('.google-analytics.com/g/collect'))responses.push(r.status())});
 p.setDefaultTimeout(9000);
 const url='https://'+host+'/';
 const cookies=async()=> (await ctx.cookies(url)).filter(c=>c.name.startsWith('_ga'));
 await ctx.route('**/*',async r=>{
  const req=r.request(),u=new URL(req.url());
  if(u.hostname==='www.googletagmanager.com'&&u.pathname==='/gtag/js'){
   tags.push(u.searchParams.get('id'));
   if(local)return r.fulfill({contentType:'text/javascript',body:'document.cookie="_ga=TEST; Secure; Path=/";document.cookie="_ga_17BKD2PP49=TEST; Secure; Path=/";'});
  }
  if(u.hostname.endsWith('.google-analytics.com')||u.hostname.endsWith('.analytics.google.com')){
   if(req.frame().page()!==p)return local?r.abort():r.continue();
   if(u.searchParams.has('en'))hits.push(u);
   for(const line of (req.postData()||'').split(/\r?\n/)){
    const row=new URLSearchParams(line);
    if(!row.has('en'))continue;
    const event=new URL(u);
    for(const [k,v] of row)event.searchParams.set(k,v);
    hits.push(event);
   }
   if(local)return r.abort();
  }
  if(u.pathname==='/api/metrics'){metrics.push(req.postDataJSON());return r.fulfill({status:204});}
  if(local){
   if(u.pathname==='/api/health')return r.fulfill({json:{analytics_enabled:true,analytics_policy:'2026-12-29-first-party-v3'}});
   if(u.pathname==='/consent.js')return r.fulfill({path:'consent.js',contentType:'text/javascript'});
   if(u.pathname==='/consent.css')return r.fulfill({path:'consent.css',contentType:'text/css'});
   const lang=u.pathname.startsWith('/en/')?'en':'cs';
   return r.fulfill({contentType:'text/html',body:`<html lang="${lang}"><head><link rel="stylesheet" href="/consent.css"></head><body>
    <button data-privacy-settings>Settings</button><div class="adr-wrap"><input role="combobox"><div class="adr-list"></div></div>
    <script type=module src="/consent.js"></script></body></html>`});
  }
  return r.continue();
 });
 const prompt=p.locator('.privacy-prompt'),settings=p.locator('[data-privacy-settings]').first();
 // A grant under the former host-only scope must never grant the shared scope.
 await ctx.addInitScript(()=>localStorage.setItem('vyresime-privacy-v1',JSON.stringify({scope:'zvladnem-ga4-v1',
  version:'2026-12-29-first-party-v3',analytics:true,marketing:false,at:Date.now()})));
 await p.goto(url+'?ga_test=1');await prompt.waitFor();assert.equal(tags.length+hits.length+(await cookies()).length+metrics.length,0);
 if(local){
  assert.ok((await prompt.boundingBox()).height<=155);
  await p.locator('[role=combobox]').focus();await prompt.waitFor({state:'hidden'});
  await p.locator('.adr-list').evaluate(el=>{el.textContent='TEST';});
  await settings.focus();assert.ok(await prompt.isHidden());
  await p.locator('.adr-list').evaluate(el=>{el.textContent='';});
  await prompt.waitFor();
 }
 await prompt.getByText('Pouze nezbytné',{exact:true}).click();
 await p.reload();await p.waitForTimeout(700);assert.equal(await prompt.count(),0);
 assert.equal(tags.length+hits.length+(await cookies()).length+metrics.length,0);
 const others=[];
 if(host==='zvladnem.to'){
  for(const name of ['stehovani','vyklizeni']){
   const tab=await ctx.newPage();
   await tab.goto('https://'+name+'.zvladnem.to/?ga_test=1');
   await tab.locator('dialog.privacy-dialog').waitFor({state:'attached'});
   await tab.waitForFunction(()=>window['ga-disable-G-17BKD2PP49']===true,null,{timeout:9000});
   assert.equal(await tab.locator('.privacy-prompt').count(),0);
   assert.equal(await tab.evaluate(()=>window['ga-disable-G-17BKD2PP49']),true);
   others.push(tab);
  }
  assert.equal(tags.length+hits.length+metrics.length,0);
 }
 console.log('TEST '+host+' no measurement before consent or on reject/reload');
 await settings.click();
 await p.locator('dialog.privacy-dialog .privacy-accept').click();
 await p.waitForFunction(()=>document.cookie.includes('_ga='),null,{timeout:12000});
 for(const tab of others){
  await tab.waitForFunction(()=>window['ga-disable-G-17BKD2PP49']===false&&document.cookie.includes('_ga=')&&window.dataLayer?.length,null,{timeout:12000});
 }
 for(let i=0;i<30&&tags.length<1+others.length;i++)await p.waitForTimeout(100);
 assert.equal((await ctx.cookies()).filter(c=>c.name==='__Secure-zv-choice-v2').length,1);
 assert.deepEqual(tags,Array(1+others.length).fill('G-17BKD2PP49'));
 if(!local){
  for(let i=0;i<30&&!hits.some(u=>u.searchParams.get('en')==='page_view');i++)await p.waitForTimeout(300);
  assert.equal(hits.filter(u=>u.searchParams.get('tid')==='G-17BKD2PP49'&&u.searchParams.get('en')==='page_view').length,1);
 }
 if(!local){
   const params=hits.find(u=>u.searchParams.get('en')==='page_view').searchParams;
   for(const key of ['service','source_group','page_kind','quote_mode','site_language'])assert(params.has('ep.'+key),'Missing GA4 dimension '+key);
   assert.equal(params.get('ep.source_group'),'test');
   assert.equal(new URL(params.get('dl')).search,'');
   assert.equal(params.get('dr')||'','');
   await p.waitForTimeout(6000);
   assert.equal(hits.filter(u=>u.searchParams.get('en')==='page_view').length,1,'Duplicate delayed page view');
   console.log('TEST GA dimensions '+host+' '+['service','page_kind','quote_mode','site_language'].map(k=>params.get('ep.'+k)).join(' '));
   for(let i=0;i<20&&!responses.length;i++)await p.waitForTimeout(250);
   console.log('TEST GA response codes '+host+' '+responses.join(','));
   assert(responses.some(code=>code>=200&&code<300),'No successful GA response '+host);
  }
  await settings.click();await p.locator('dialog.privacy-dialog').getByText('Pouze nezbytné',{exact:true}).click();
 for(let i=0;i<10&&(await cookies()).length;i++)await p.waitForTimeout(100);
 const left=await cookies();
 assert.equal(left.length,0,'TEST '+host+' residual names only '+left.map(c=>c.name+' @ '+c.domain+c.path).join(','));
 for(const tab of others){
  await tab.waitForFunction(()=>window['ga-disable-G-17BKD2PP49']===true&&!document.cookie.includes('_ga='),null,{timeout:5000});
  assert.equal(await tab.locator('.privacy-prompt').count(),0);
  await tab.reload();await tab.waitForFunction(()=>window['ga-disable-G-17BKD2PP49']===true,null,{timeout:9000});
  assert.equal(await tab.locator('.privacy-prompt').count(),0);
  assert.equal(await tab.evaluate(()=>window['ga-disable-G-17BKD2PP49']),true);
 }
 const before=hits.length;
 await p.reload();await p.waitForTimeout(650);
 assert.equal(tags.length,1+others.length);assert.equal(hits.length,before);assert.equal((await cookies()).length,0);
 console.log('TEST reject, accept and revoke passed '+host);
 await p.goto(url+'?qa=1');
 await prompt.waitFor({state:'visible'});
 await p.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
 await p.waitForFunction(()=>{const b=document.querySelector('[data-privacy-settings]')?.getBoundingClientRect(),a=document.querySelector('.privacy-prompt')?.getBoundingClientRect();return b&&a&&b.bottom<=a.top;},null,{timeout:7000});
 await settings.click();await p.locator('dialog.privacy-dialog .privacy-accept').click();await prompt.waitFor({state:'detached'});await p.waitForTimeout(500);
 assert.equal(tags.length,1+others.length);assert.equal((await cookies()).length,0);
 {
  await ctx.clearCookies();
  const en=await ctx.newPage();await en.setViewportSize({width:320,height:640});await en.goto(url+(host.startsWith('stehovani.')?'en/stehovani':'en/'));
  assert.equal(await en.getByRole('link',{name:'Details'}).getAttribute('href'),'/en/privacy.html');
  assert.ok(await en.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await en.close();
 }
 console.log('TEST GA4 '+host+' before, reject, reload, consent, revoke, QA OK. Page views: '+hits.filter(u=>u.searchParams.get('en')==='page_view').length);
 await ctx.close();
 }
 }finally{await browser.close();}
}
