// TEST: isolated browser, actual staff UI and public Worker, SQLite only, no production requests.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {readdirSync,readFileSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module'; const {chromium}=createRequire(import.meta.url)('playwright');
import {STAFF_HTML,STAFF_JS} from '../backend/staff-ui.mjs';
import {portal} from '../backend/portal.mjs';
import worker from '../backend/worker.mjs';
const root=fileURLToPath(new URL('../backend/public/',import.meta.url));
const sql=new DatabaseSync(':memory:');
for(const file of readdirSync(new URL('../backend/migrations/',import.meta.url)).sort())sql.exec(readFileSync(new URL('../backend/migrations/'+file,import.meta.url),'utf8'));
const DB={prepare(q){let a=[];const st={bind(...v){a=v;return st},async first(){return sql.prepare(q).get(...a)||null},async all(){return {results:sql.prepare(q).all(...a)}},async run(){return {meta:{changes:Number(sql.prepare(q).run(...a).changes)}}}};return st}};
const MIME={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.json':'application/json','.svg':'image/svg+xml','.woff2':'font/woff2'};
const env={DB,ASSETS:{fetch:async req=>{const path=new URL(req.url).pathname;const name=resolve(root,'.'+path+(path.endsWith('/')?'index.html':extname(path)?'':'.html'));if(!name.startsWith(root))return new Response('',{status:404});try{return new Response(readFileSync(name),{headers:{'Content-Type':MIME[extname(name)]||'application/octet-stream'}})}catch{return new Response('',{status:404})}}}};
const server=createServer(async(req,res)=>{try{
 const url=new URL(req.url,'http://127.0.0.1:'+server.address().port);
 let result;const chunks=[];for await(const c of req)chunks.push(c);
 const headers=new Headers(req.headers),request=new Request(url,{method:req.method,headers,...(req.method==='POST'?{body:Buffer.concat(chunks)}:{})});
 if(url.pathname==='/staff')result=new Response(STAFF_HTML,{headers:{'Content-Type':'text/html; charset=utf-8'}});
 else if(url.pathname==='/staff.js')result=new Response(STAFF_JS,{headers:{'Content-Type':'text/javascript; charset=utf-8'}});
 else if(url.pathname.startsWith('/api/portal/'))result=await portal(request,env,{role:'admin',subject:'TEST-admin'});
 else result=await worker.fetch(request,env);
 res.writeHead(result.status,Object.fromEntries(result.headers));res.end(Buffer.from(await result.arrayBuffer()));
 }catch(e){console.error(e.message);res.writeHead(500).end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{})});
const movingUrl=n=>origin+'/stehovani.html?rooms='+n+'&vehicle='+(n===3?'large':'van')+'&km=20&f0=2&l0=0&f1=2&l1=0#rozsah';
try{
 // TEST English fallbacks on both pages when the price list cannot be loaded.
 for(const [url,selector] of [[origin+'/en/index.html','#price'],[movingUrl(2).replace('/stehovani.html','/en/stehovani.html'),'#result']]){
  const page=await browser.newPage({viewport:{width:360,height:800}});
  try{
   await page.route('**/api/pricing*',route=>route.fulfill({status:503,body:'Unavailable'}));
   await page.goto(url);
   await page.waitForFunction(sel=>document.querySelector(sel)?.textContent==='The price list is loading or unavailable.',selector,{timeout:10000});
   assert.equal(await page.locator('[data-model]').first().textContent(),'Price on request');
  }finally{await page.close()}
 }
 // TEST a suggestion must be explicitly selected. Typing, blur and plain Enter
 // leave the address and postcode alone, even when several numbers match.
 const demo=await browser.newPage({viewport:{width:375,height:812}});
 try{
  await demo.goto(origin+'/');
  await demo.locator('.privacy-prompt').getByRole('button',{name:'Pouze nezbytné',exact:true}).click();
  const address=demo.locator('#address'),choices=demo.locator('.adr-choice');
  const typed='Seifertova 10 Praha';
  await address.fill(typed);
  await choices.first().waitFor();
  assert.equal(await choices.first().innerText(),'Seifertova 2871/10, Žižkov, Praha 3, 13000');
  await address.press('Enter');
  assert.equal(await address.inputValue(),typed);
  assert.equal(await demo.locator('#postcode').inputValue(),'');
  await address.press('ArrowDown');await address.blur();
  await choices.first().waitFor({state:'detached'});
  assert.equal(await address.inputValue(),typed);
  assert.equal(await demo.locator('#postcode').inputValue(),'');
  await address.fill('Korunní 5 Praha');await choices.nth(1).waitFor();
  const second=await choices.nth(1).innerText();
  await address.press('ArrowDown');await address.press('ArrowDown');await address.press('Enter');
  assert.equal(await address.inputValue(),second);
  assert.equal(await demo.locator('#postcode').inputValue(),second.slice(-5));
  await demo.goto(movingUrl(2));
  await demo.locator('[name=from]').fill('Vinohradská 12 Praha');
  const first=demo.locator('.adr-choice').first();
  await first.waitFor();
  assert.equal(await first.innerText(),'Vinohradská 1409/12, Vinohrady, Praha 2, 12000');
  await first.click();
  assert.equal(await demo.locator('[name=from]').inputValue(),'Vinohradská 1409/12, Vinohrady, Praha 2, 12000');
 }finally{await demo.close()}
 const admin=await browser.newPage({viewport:{width:375,height:812}}),small=await browser.newPage(),large=await browser.newPage(),clear=await browser.newPage();
 const errors=[];for(const p of [admin,small,large,clear])p.on('pageerror',e=>errors.push(e.message));
 await admin.goto(origin+'/staff#pricing');await admin.getByRole('heading',{name:'Ceník kalkulaček'}).waitFor();
 assert.equal(await admin.getByLabel('Dodávka (Kč/km)',{exact:true}).inputValue(),'17');
 assert.equal(await admin.getByLabel('Velké auto (Kč/km)',{exact:true}).inputValue(),'25');
 assert.ok(await admin.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'mobile admin overflow');
 assert.equal(await admin.getByLabel('Práce dvou pracovníků (Kč/h)',{exact:true}).inputValue(),'1400');
 assert.equal(await admin.getByLabel('Práce dvou pracovníků při vyklízení (Kč/h)',{exact:true}).inputValue(),'1200');
 assert.equal(await admin.getByLabel('Byty a domy · objemový tarif před slevou (Kč/m³)',{exact:true}).inputValue(),'776.6667');
 await small.goto(movingUrl(2));await large.goto(movingUrl(3));await clear.goto(origin+'/');
 await clear.locator('.privacy-prompt').getByRole('button',{name:'Pouze nezbytné',exact:true}).click();
 await clear.locator('.option[data-type=flat]').click();
 for(const input of [clear.locator('#note'),small.locator('[name=note]')]){
  assert.ok(await input.isVisible());assert.ok(await input.isEnabled());
  assert.equal(await input.getAttribute('required'),null);
  await input.fill('TEST úzké schody');assert.equal(await input.inputValue(),'TEST úzké schody');
 }
 for(const [page,selector,wanted] of [[small,'#result','5400–7800'],[large,'#result','6000–8600'],[clear,'#price','10500–14600']]){
  try{await page.waitForFunction(([selector,wanted])=>document.querySelector(selector)?.textContent.replace(/\s/g,'').includes(wanted),[selector,wanted],{timeout:10000});}
  catch(e){console.error('TEST before save',selector,wanted,await page.locator(selector).textContent(),errors);throw e;}
 }
 assert.equal(await small.locator('#moving [name="locality"]').count(),0);
 await small.locator('#company-job').check();
 assert.equal(await small.locator('#business-info').isVisible(),true);
 const lines=(await clear.locator('#clearance-breakdown').textContent()).replace(/\s/g,'');
 for(const item of ['Součetpoložek9100Kč','Odhadpředslevou11650Kč','Sleva10%spoukazem-1165Kč','Splatným10%poukazem10485Kč'])assert.ok(lines.includes(item),item);
 await clear.locator('#company-job').check();
 assert.equal(await clear.locator('#business-info').isVisible(),true);
 await clear.locator('#carry').evaluate(e=>{e.value='3';e.dispatchEvent(new Event('change'))});
 assert.notEqual((await clear.locator('#price').textContent()).replace(/\s/g,''),'10500–14600Kč');
 await clear.locator('#carry').evaluate(e=>{e.value='0';e.dispatchEvent(new Event('change'))});
 assert.equal(await clear.locator('#carry').isVisible(),false);
 assert.equal(await clear.locator('#address').isVisible(),true);
 await clear.locator("#address").fill("Masarykovo náměstí Třeboň");
 await clear.locator(".adr-choice").first().click();
 assert.match(await clear.locator("#address").inputValue(),/Třeboň.*37901/);
 assert.equal(await clear.locator("#postcode").inputValue(),"37901");
 await admin.getByLabel('Dodávka (Kč/km)',{exact:true}).fill('25');
 await admin.getByLabel('Velké auto (Kč/km)',{exact:true}).fill('40');
 assert.equal(await admin.getByLabel('Odvoz jedním směrem (km)',{exact:true}).inputValue(),'10');
 assert.equal(await admin.getByLabel('Čas jedním směrem (min)',{exact:true}).inputValue(),'15');
 await admin.getByLabel('Likvidace odpadu (Kč/m³)',{exact:true}).fill('1000');
 admin.once('dialog',d=>d.accept());await admin.getByRole('button',{name:'Uložit a použít ceník'}).click();
 await admin.getByText('Verze 1 · Změny',{exact:false}).waitFor();
 // Open tabs refresh from the same server after focus, without reload or redeployment.
 for(const p of [small,large,clear])await p.evaluate(()=>window.dispatchEvent(new Event('focus')));
 for(const [page,selector,wanted] of [[small,'#result','6000–8600'],[large,'#result','6500–9400'],[clear,'#price','18600–25800']]){
  try{await page.waitForFunction(([selector,wanted])=>document.querySelector(selector)?.textContent.replace(/\s/g,'').includes(wanted),[selector,wanted],{timeout:20000});}
  catch(e){console.error('TEST after save',selector,wanted,await page.locator(selector).textContent(),errors);throw e;}
 }
 assert.equal(sql.prepare('SELECT count(*) n FROM price_lists').get().n,1);
 // The actual admin editor must expose the new room parameters (no obsolete moving furnishing/volume categories).
 assert.equal(await admin.getByLabel('Čas na jednu místnost (h)',{exact:true}).inputValue(),'1');
 assert.equal(await admin.getByLabel('Odhad objemu na jednu místnost (m³)',{exact:true}).inputValue(),'8');
 assert.equal(await admin.getByRole('heading',{name:'Stěhování · zaplnění',exact:true}).count(),0);
 const access=admin.locator('article').filter({has:admin.getByRole('heading',{name:'Stěhování · příplatky za každé patro a rozpětí',exact:true})});
 assert.equal(await access.getByLabel('Bez výtahu za patro (% navíc)',{exact:true}).inputValue(),'20');
 assert.equal(await access.getByLabel('Osobní výtah za patro (% navíc)',{exact:true}).inputValue(),'10');
 assert.equal(await access.getByLabel('Velký výtah za patro (% navíc)',{exact:true}).inputValue(),'10');
 await admin.getByLabel('Práce dvou pracovníků (Kč/h)',{exact:true}).fill('1000');
 await admin.getByLabel('Čas na jednu místnost (h)',{exact:true}).fill('1.5');
 await admin.getByLabel('Odhad objemu na jednu místnost (m³)',{exact:true}).fill('6');
 await access.getByLabel('Bez výtahu za patro (% navíc)',{exact:true}).fill('30');
 await access.getByLabel('Osobní výtah za patro (% navíc)',{exact:true}).fill('12');
 await access.getByLabel('Velký výtah za patro (% navíc)',{exact:true}).fill('2');
 await small.locator('#moving [name="floor0"]').selectOption('3');
 await large.locator('#moving [name="floor1"]').selectOption('4');
 await large.locator('#moving [name="lift1"]').selectOption({index:1});
 admin.once('dialog',d=>d.accept());await admin.getByRole('button',{name:'Uložit a použít ceník'}).click();
 await admin.getByText('Verze 2 · Změny',{exact:false}).waitFor();
 for(const p of [small,large,clear])await p.evaluate(()=>window.dispatchEvent(new Event('focus')));
 for(const [page,selector,wanted] of [[small,'#result','6100–8800'],[large,'#result','7800–11200'],[clear,'#price','18600–25800']]){
  await page.waitForFunction(([selector,wanted])=>document.querySelector(selector)?.textContent.replace(/\s/g,'').includes(wanted),[selector,wanted],{timeout:20000});
 }
 for(const p of [small,clear]){
  const phone=p.locator('a.estimate-call[href="tel:+420607952811"]');
  assert.equal(await phone.count(),1);
  assert.equal(await phone.textContent(),'Zavolat +420 607 952 811');
 }
 assert.equal(await small.locator('#result a.moving-share-secondary[href^="mailto:"]').textContent({timeout:5000}),'Poslat kalkulaci e-mailem');
 await small.waitForFunction(()=>document.querySelector('#room-time')?.textContent.includes('1,5 h'));
 await large.locator('#moving [name="lift1"]').selectOption({index:2});
 await large.waitForFunction(()=>document.querySelector('#result')?.textContent.replace(/\s/g,'').includes('7000–10000'));
 assert.equal(sql.prepare('SELECT count(*) n FROM price_lists').get().n,2);
 await admin.setViewportSize({width:1280,height:850});await admin.reload();
 await admin.getByLabel('Velké auto (Kč/km)',{exact:true}).waitFor();
 assert.equal(await admin.getByLabel('Velké auto (Kč/km)',{exact:true}).inputValue(),'40');
 assert.ok(await admin.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'desktop admin overflow');assert.deepEqual(errors,[]);
 console.log('PASS TEST pricing: admin mobile/desktop save, both calculators updated on open tabs, room time, crew, volume and all floor/lift rates tested, both revisions persisted.');
}finally{await browser.close();await new Promise(r=>server.close(r));sql.close()}
