import {testClearance,testLocalEntry} from './clearance-check.mjs';
import {testRoad} from './road-check.mjs';
// TEST only: real browser -> actual Worker -> isolated SQLite -> mocked mail; AI disabled.
// Never uses a real provider, domain, customer, supplier, production D1 or secret.
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {createServer} from 'node:http';
import {resolve,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import worker from '../backend/worker.mjs';
import {deliverNotifications} from '../backend/notifications.mjs';
import {TEST_JPEG} from '../backend/test-photo-fixture.mjs';
const root=fileURLToPath(new URL('../backend/public/',import.meta.url));
const sql=new DatabaseSync(':memory:');
for(const f of readdirSync(new URL('../backend/migrations/',import.meta.url)).sort())sql.exec(readFileSync(new URL('../backend/migrations/'+f,import.meta.url),'utf8'));
const DB={prepare(q){let args=[];const s={bind(...a){args=a;return s;},async first(){return sql.prepare(q).get(...args)||null},async all(){return {results:sql.prepare(q).all(...args)}},async run(){return {meta:{changes:Number(sql.prepare(q).run(...args).changes)}}},runSync(){return sql.prepare(q).run(...args)}};return s},async batch(stmts){sql.exec('BEGIN');try{const results=stmts.map(s=>({meta:{changes:Number(s.runSync().changes)}}));sql.exec('COMMIT');return results}catch(e){sql.exec('ROLLBACK');throw e}}};
const MIME={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.json':'application/json','.svg':'image/svg+xml','.woff2':'font/woff2','.png':'image/png','.jpg':'image/jpeg'};
let aiCalls=0;
const env={DB,INTAKE_PROTECTION:'guard',INTAKE_GUARD_SECRET:'isolated-test-key-only-never-use-in-production',PHOTO_ESTIMATE_ENABLED:'false',METRICS_ENABLED:'true',PHOTOS_ENABLED:'true',INQUIRIES_ENABLED:'true',MAIL_API_KEY:'never-sent',MAIL_FROM:'TEST <test@example.invalid>',OPERATOR_EMAIL:'operator@example.invalid',PRIVACY_URL:'/privacy.html',AI:{run:async(_model,input)=>{aiCalls++;throw Error('TEST: no AI calls allowed')}},ASSETS:{fetch:async req=>{
 const path=new URL(req.url).pathname;const name=resolve(root,'.'+path+(path.endsWith('/')?'index.html':extname(path)?'':'.html'));
 if(!name.startsWith(root))return new Response('Not found',{status:404});
 try{return new Response(readFileSync(name),{headers:{'Content-Type':MIME[extname(name)]||'application/octet-stream'}})}catch{return new Response('Not found',{status:404})}
}}};
const server=createServer(async(req,res)=>{
 try{
  const chunks=[];for await(const c of req)chunks.push(c);
  const headers=new Headers();for(const [k,v] of Object.entries(req.headers))if(typeof v==='string')headers.set(k,v);
  // Distinct fictitious test clients exercise real rate limiting, no production exceptions.
  headers.set('CF-Connecting-IP','192.0.2.'+(Number(headers.get('X-Local-Test-Client'))||1));
  const result=await worker.fetch(new Request('http://127.0.0.1:'+server.address().port+req.url,{method:req.method,headers,...(req.method==='POST'?{body:Buffer.concat(chunks)}:{})}),env);
  res.writeHead(result.status,Object.fromEntries(result.headers));res.end(Buffer.from(await result.arrayBuffer()));
 }catch(e){console.error(e.message);res.writeHead(500);res.end('TEST failure');}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const site='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{})});
const results=[];
async function scenario(i){
 const moving=i<5,en=i===4||i===9,mobile=i%2===0,service=moving?'moving':['item','flat','house','cellar','flat'][i-5];
 const count=i===0||i===6?10:1;
 const n=String(i+1).padStart(2,'0'),ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:900},isMobile:mobile,hasTouch:mobile,locale:en?'en-GB':'cs-CZ',timezoneId:'Europe/Prague',extraHTTPHeaders:{'X-Local-Test-Client':String(i+1)}});
 const p=await ctx.newPage();p.setDefaultTimeout(15000);
 let sessions=0;p.on('response',r=>{if(r.url()===site+'/api/inquiry-session'&&r.status()===201)sessions++});
 try{
  await p.goto(site+(en?'/en':'')+(moving?'/stehovani.html':'/'));
  const prompt=p.locator('.privacy-prompt');await prompt.getByRole('button',{name:en?'Essential only':'Pouze nezbytné',exact:true}).click();
  if(!moving)await p.locator('.option[data-type="'+service+'"]').click();
  await p.locator('#manual-photo-mode').waitFor({state:'attached'});
  assert.equal(await p.locator('#photo-estimate').count(),0);
  assert.equal(await p.locator('#photo-estimate-unavailable').count(),0);
  const toggle=p.getByRole('button',{name:en?'Quote from photos':'Kalkulace z fotografií',exact:true});
  const section=p.locator('#photo-picker'),button=p.locator('.photo-quote-toggle');
  assert.equal(await button.getAttribute('aria-expanded'),'false');
  assert.ok(await section.isHidden());
  if(!moving){
   await p.locator('#clearance-plan').waitFor();
   assert.match(await p.locator('#clearance-plan').textContent(),en?/up to 10 m/:/k autu do 10 m/);
  }
  await toggle.press('Enter');
  assert.ok(await section.isVisible());
  assert.equal(await button.getAttribute('aria-expanded'),'true');
  assert.equal(await p.locator('#photo-picker input[type=file]').evaluate(el=>el===document.activeElement),true);
  await button.click();
  assert.ok(await section.isHidden());assert.equal(await button.getAttribute('aria-expanded'),'false');
  await toggle.click();
  assert.ok(await p.locator('#manual-photo-mode').isChecked());if(!moving){assert.ok(await p.locator('#clearance-plan').isHidden());assert.ok(await p.locator('#clearance-breakdown').isHidden());}
  const field=name=>p.locator(moving?'#moving [name="'+name+'"]':'#'+name);
  const picker=p.locator('input[type=file]'),previews=p.locator('.photo-previews img');
  if(count===10){
   // Invalid original MIME, oversized original and valid PNG/WebP exercise actual file picker.
   // Construct the oversized file locally rather than sending a 16 MiB base64 payload over CDP.
   for(const oversize of [false,true]){
    if(oversize)await picker.evaluate(input=>{
     const items=new DataTransfer();
     items.items.add(new File([new Uint8Array(12*1024*1024+1)],'TEST-too-big.jpg',{type:'image/jpeg'}));
     input.files=items.files;input.dispatchEvent(new Event('change',{bubbles:true}));
    });
    else await picker.setInputFiles({name:'TEST.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-TEST')});
    await p.waitForFunction(()=>/12 MB/.test(document.querySelector('.intake-extras [role=status]')?.textContent||''));
    assert.equal(await previews.count(),0);
    await button.click();
    assert.ok(await p.locator('#photo-status').isVisible());
    assert.match(await p.locator('#photo-status').textContent(),/12 MB/);
    await toggle.click();
   }
   const b64=await p.evaluate(()=>Array.from({length:11},(_,i)=>{const c=document.createElement('canvas');c.width=32;c.height=32;const g=c.getContext('2d');g.fillStyle='rgb('+i*23+',100,150)';g.fillRect(0,0,32,32);return c.toDataURL(i===0?'image/png':i===1?'image/webp':'image/jpeg').split(',')[1]}));
   const files=b64.map((data,j)=>({name:'TEST-foto-'+j+(j===0?'.png':j===1?'.webp':'.jpg'),mimeType:j===0?'image/png':j===1?'image/webp':'image/jpeg',buffer:Buffer.from(data,'base64')}));
   await picker.setInputFiles(files.slice(0,5));await p.waitForFunction(()=>document.querySelectorAll('.photo-previews img').length===5);
   await picker.setInputFiles(files.slice(5,10));await p.waitForFunction(()=>document.querySelectorAll('.photo-previews img').length===10);
   await picker.setInputFiles(files.slice(10));await p.waitForFunction(()=>/Limit je 10|The limit is 10/.test(document.querySelector('.intake-extras [role=status]')?.textContent||''));assert.equal(await previews.count(),10);
  }else{
   await picker.setInputFiles({name:'TEST-foto.jpg',mimeType:'image/jpeg',buffer:Buffer.from(TEST_JPEG,'base64')});
   await previews.waitFor();
  }
  await button.click();
  assert.equal(await field('email').evaluate(e=>e.required),false);
  assert.ok(await picker.isVisible());assert.equal(await previews.count(),count);
  if(count===10)assert.match(await p.locator('#photo-status').innerText(),/Limit je 10|The limit is 10/);
  await toggle.click();
  assert.ok(await field('email').evaluate(e=>e.required));
  if(moving){
   assert.ok(await field('rooms').isHidden());
   assert.equal(await field('locality').count(),0);await field('from').fill('TEST nakládka Třeboň');await field('to').fill('TEST vykládka Budějovice');assert.equal(await field('km').isVisible(),false);
   for(const name of ["TEST Tábor 1","TEST Písek 2"]){await p.locator(".route-add").click();await p.locator(".route-stop input").last().fill(name);} 
   await p.locator(".route-add").click();await p.locator(".route-remove").last().click();assert.equal(await p.locator(".route-stop").count(),2);
   await p.getByRole('button',{name:en?'Continue to enquiry':'Pokračovat k poptávce',exact:true}).click();await p.locator('#moving-live').waitFor();
   assert.match(await p.locator('#result').textContent(),/individuální nabídku pošleme e-mailem|individual quote by email/);
   await field('customer').fill('TEST PHOTO '+n);await field('postcode').fill('37901');
  }else{
   assert.ok(await field('volume').isHidden());
   assert.match(await p.locator('#price').textContent(),/E-mailem po posouzení|By email after review/);
   assert.equal(await field('locality').isVisible(),false);await field('postcode').fill('37901');await p.locator('#next').click();
   await field('name').fill('TEST PHOTO '+n);await field('address').fill('TEST Třeboň');
  }
  await field('phone').fill('+420 000 200 '+String(i+1).padStart(3,'0'));await field('email').fill('test'+n+'@example.invalid');await field('note').fill('TEST PHOTO '+n+' – neprovádět zakázku.');
  await (moving?field('privacy'):p.locator('#privacy-ack')).check();
  await p.waitForTimeout(2100);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'horizontal overflow');
  const btn=moving?p.locator('#moving-send'):p.locator('#result button[type=submit]');
  // Simulate an open form crossing the two-hour client TTL on both services.
  // The replacement token goes through the real, unchanged server timing check.
  const renew=i===0||i===6;
  if(renew)await p.clock.setFixedTime(new Date(Date.now()+3*3600000));
  const [response]=await Promise.all([p.waitForResponse(r=>r.url()===site+'/api/inquiries'),btn.click()]);
  if(renew)assert.equal(sessions,2,'expired guard session must have been renewed exactly once');
  const body=await response.json();assert.equal(response.status(),201,JSON.stringify(body));assert.equal(body.review_pending,false);
  await p.locator((moving?'#moving-receipt':'#receipt')+'[data-state=success]').waitFor();
  const row=sql.prepare('SELECT * FROM inquiries WHERE id=?').get(body.inquiry_id);
  if(moving){assert.ok(row.note.includes("TEST Tábor 1")&&row.note.indexOf("TEST Písek 2")>row.note.indexOf("TEST Tábor 1"));}
  const scope=JSON.parse(row.scope_json);assert.equal(scope.photo_count,count);assert.equal(scope.quote_mode,'manual_photos');assert.equal(scope.photo_estimate,undefined);assert.equal(scope.size,undefined);assert.equal(row.pricing_version,'manual-photo-v1');assert.equal(row.estimate_min_czk,0);assert.equal(row.estimate_max_czk,0);
  results.push(n+' '+service+' '+(en?'EN':'CZ')+' '+(mobile?'mobile':'desktop')+' '+'pending manual quote');console.log('PASS TEST',results.at(-1));
 }finally{await ctx.close();}
}
try{
 // Small groups keep the local browser and guard test representative.
 const rp=await browser.newPage({viewport:{width:375,height:812},isMobile:true,hasTouch:true,locale:'cs-CZ'});
 const list=await (await fetch(site+'/api/pricing?v=2')).json();
 list.config.moving.smallKm=25;list.config.moving.largeKm=40;list.revision=7;
 await rp.route('**/api/pricing?v=2',r=>r.fulfill({json:list}));
 rp.on('pageerror',err=>console.log('TEST browser error',err.message));
 await rp.goto(site+'/stehovani.html?qa=1&rooms=2&vehicle=van&km=20&f0=5&l0=0&f1=2&l1=0#rozsah');
 await rp.locator('.privacy-prompt').getByRole('button',{name:'Pouze nezbytné',exact:true}).click();
 await testRoad(rp,list);
 await rp.goto(site+'/?qa=1');
 await testClearance(rp,list);
 await testLocalEntry(rp,site);await rp.close();
 for(let i=0;i<10;i+=2)await Promise.all([scenario(i),scenario(i+1)]);
 assert.equal(aiCalls,0);assert.equal(sql.prepare('SELECT count(*) n FROM inquiries').get().n,10);
 assert.equal(sql.prepare('SELECT count(*) n FROM inquiry_photos').get().n,28);
 assert.equal(sql.prepare('SELECT count(*) n FROM notification_outbox').get().n,20);
 const mails=[];for(let i=0;i<2;i++)await deliverNotifications(env,async(_url,options)=>{mails.push(JSON.parse(options.body));return Response.json({id:'TEST-'+mails.length})});
 assert.equal(mails.length,20);
 assert.equal(mails.filter(m=>m.attachments?.length===1).length,8);
 assert.equal(mails.filter(m=>m.attachments?.length===10).length,2);
 assert.ok(mails.every(m=>/TEST PHOTO/.test(m.text)&&!m.text.includes('0–0')&&!m.text.includes('Orientační cena:')&&!m.text.includes('Estimated price:')));
 assert.equal(sql.prepare('SELECT count(*) n FROM notification_outbox WHERE sent_at IS NOT NULL').get().n,20);
 console.log('PASS: 10/10 UI enquiries (5+5), 28 private photos (two enquiries with ten each), 20/20 mock mail deliveries. No AI calls; mail provider mocked; no production requests.');
 await (await import('./callback-browser.mjs')).testCallback({browser,site,sql,env});
}finally{await browser.close();await new Promise(r=>server.close(r));sql.close()}


// Verify price edits in a separate disposable SQLite database.
await import('./pricing-browser-test.mjs');
