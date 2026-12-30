// Real customer UI, isolated SQLite and mock provider unless --live is explicitly authorized.
import {chromium} from 'playwright';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {createServer} from 'node:http';
import {resolve,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import worker from '../backend/worker.mjs';
import {deliverVouchers,makeVoucherCode} from '../backend/lead-vouchers.mjs';
const live=process.argv.includes('--live'),run=process.env.GITHUB_RUN_ID;
if(live){
 assert.equal(process.env.GITHUB_ACTIONS,'true');assert.equal(process.env.GITHUB_REPOSITORY,'HonzaVitha/vyklid-to');assert.equal(process.env.GITHUB_REF,'refs/heads/main');assert.equal(process.env.GITHUB_RUN_ATTEMPT,'1');assert.match(run||'',/^\d{5,20}$/);
}
let sql,env,server,local;
if(!live){
 const root=fileURLToPath(new URL('../backend/public/',import.meta.url));
 sql=new DatabaseSync(':memory:');
 for(const f of readdirSync(new URL('../backend/migrations/',import.meta.url)).sort())sql.exec(readFileSync(new URL('../backend/migrations/'+f,import.meta.url),'utf8'));
 const DB={prepare(q){let a=[];const st={bind(...v){a=v;return st},async first(){return sql.prepare(q).get(...a)||null},async all(){return {results:sql.prepare(q).all(...a)}},async run(){return {meta:{changes:Number(st.sync().changes)}}},sync(){return sql.prepare(q).run(...a)}};return st},async batch(stmts){sql.exec('BEGIN');try{const r=stmts.map(s=>({meta:{changes:Number(s.sync().changes)}}));sql.exec('COMMIT');return r}catch(e){sql.exec('ROLLBACK');throw e}}};
 const MIME={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.json':'application/json','.svg':'image/svg+xml','.woff2':'font/woff2'};
 env={DB,INTAKE_PROTECTION:'guard',INTAKE_GUARD_SECRET:'isolated-test-key-only-never-use-in-production',METRICS_ENABLED:'true',INQUIRIES_ENABLED:'true',LEAD_VOUCHERS_ENABLED:'true',MAIL_API_KEY:'never-sent',MAIL_FROM:'TEST <test@example.invalid>',OPERATOR_EMAIL:'operator@example.invalid',PRIVACY_URL:'/privacy.html',ASSETS:{async fetch(req){
 const path=new URL(req.url).pathname,name=resolve(root,'.'+path+(path.endsWith('/')?'index.html':extname(path)?'':'.html'));
 if(!name.startsWith(root))return new Response('Not found',{status:404});
 try{return new Response(readFileSync(name),{headers:{'Content-Type':MIME[extname(name)]||'application/octet-stream'}})}catch{return new Response('Not found',{status:404})}
 }}};
 server=createServer(async(req,res)=>{
  try{const chunks=[];for await(const c of req)chunks.push(c);const headers=new Headers();for(const [k,v] of Object.entries(req.headers))if(typeof v==='string')headers.set(k,v);
   headers.set('CF-Connecting-IP','192.0.2.'+(Number(headers.get('X-Local-Test-Client'))||1));
   const r=await worker.fetch(new Request('http://127.0.0.1:'+server.address().port+req.url,{method:req.method,headers,...(req.method==='POST'?{body:Buffer.concat(chunks)}:{})}),env);
   res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));
  }catch{res.writeHead(500);res.end('TEST failure')}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));local='http://127.0.0.1:'+server.address().port;
}
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{})});
async function scenario(i){
 const moving=i<5,en=i===4||i===9,mobile=i%2===0,service=moving?'moving':'clearance',origin=live?'https://'+(moving?'stehovani':'vyklizeni')+'.zvladnem.to':local;
 const url=origin+(en?'/en':'')+(moving?'/stehovani.html':'/')+'?qa=1';
 const email=live?'poptavky.nakup+test-voucher-'+run+'-'+service+'@gmail.com':'test-voucher-'+i+'@example.invalid';
 const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:900},isMobile:mobile,hasTouch:mobile,locale:en?'en-GB':'cs-CZ',timezoneId:'Europe/Prague',...(live?{}:{extraHTTPHeaders:{'X-Local-Test-Client':String(i+1)}})});
 const p=await context.newPage();p.setDefaultTimeout(25000);
 try{
  const result=await p.goto(url);assert.ok(result?.ok());
  const prompt=p.locator('.privacy-prompt');await prompt.getByRole('button',{name:en?'Essential only':'Pouze nezbytné',exact:true}).click();
  await p.locator('.voucher-open').waitFor();
  if(i===1&&!live){
   const note=p.locator('textarea[name=note]');
   await note.fill('TEST complication');
   await p.waitForTimeout(16200);
   assert.equal(await p.locator('.voucher-dialog[open]').count(),0);
   assert.equal(await note.inputValue(),'TEST complication');
  }
  await p.locator('.voucher-open').click();
  const dialog=p.locator('.voucher-dialog[open]');await dialog.waitFor();
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'horizontal overflow');
  if(!live){
   for(const [width,height] of [[320,568],[360,640],[390,844],[1280,720],[375,330]]){
    await p.setViewportSize({width,height});
    await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    const dim=await dialog.evaluate(d=>{const x=d.querySelector('.voucher-dismiss'),r=x.getBoundingClientRect();return [d.scrollWidth-d.clientWidth,d.scrollHeight-d.clientHeight,r.top,r.right,r.height]});
    assert.ok(dim[0]<=2&&dim[2]>=0&&dim[3]<=width&&dim[4]>=44,JSON.stringify({width,height,dim}));
    if(height>=640)assert.ok(dim[1]<=2,JSON.stringify({width,height,dim}));
    await dialog.evaluate(d=>{d.scrollTop=d.scrollHeight});
    assert.ok(await dialog.locator('.voucher-dismiss').evaluate(x=>x.getBoundingClientRect().top>=0));
   }
   await dialog.locator('.voucher-dismiss').click();await dialog.waitFor({state:'hidden'});
   await p.setViewportSize(mobile?{width:390,height:844}:{width:1280,height:900});
   await p.locator('.voucher-open').click();
  }
  if(i===1&&!live){await p.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});await p.locator('.voucher-open').click();}
  await p.locator('#voucher-email').fill(email);
  await dialog.locator('.voucher-check input').first().check();
  assert.equal(await dialog.locator('.voucher-check input').nth(1).isChecked(),false);
  if(!live&&i%2===1)await dialog.locator('.voucher-check input').nth(1).check();
  const [reply]=await Promise.all([p.waitForResponse(r=>r.url()===origin+'/api/voucher/request'),dialog.locator('button[type=submit]').click()]);
  assert.equal(reply.status(),202);assert.equal((await reply.json()).accepted,true);
  await dialog.getByText(en?'If your address is eligible, we will send your voucher.':'Pokud je adresa způsobilá, poukaz odešleme.',{exact:false}).waitFor();
  if(!live){
   const lead=sql.prepare('SELECT * FROM lead_email_contacts WHERE email=?').get(email);
   assert.equal(lead.service,service);assert.equal(lead.consent_confirmed_at,null);
   const code=await makeVoucherCode(env,lead.id);
   await p.goto(url+'#voucher='+encodeURIComponent(code));await p.reload();
   const panel=p.locator('.voucher-confirm');await panel.waitFor();
   assert.equal(await p.locator('#voucher-code').inputValue(),'');
   assert.match(await p.locator('#voucher-hint').textContent(),en?/Confirm voucher/:/Potvrdit poukaz/);
   assert.equal(sql.prepare('SELECT verified_at FROM lead_email_contacts WHERE email=?').get(email).verified_at,null);
   assert.equal(new URL(p.url()).hash,'');
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
   if(i%2===1)await panel.locator('input[type=checkbox]').check();
   const [confirmed]=await Promise.all([p.waitForResponse(r=>r.url()===origin+'/api/voucher/confirm'),panel.locator('button.cta').click()]);
   assert.equal(confirmed.status(),200);
   await panel.getByText(en?'Voucher confirmed.':'Poukaz potvrzen.',{exact:false}).waitFor();
   assert.equal(await p.locator('#voucher-code').inputValue(),'DEKUJEME10');
   assert.ok(sql.prepare('SELECT verified_at FROM lead_email_contacts WHERE email=?').get(email).verified_at);
  }
  console.log('PASS TEST '+service+' '+(mobile?'mobile':'desktop')+' '+(en?'EN':'CZ'));
 }finally{await context.close()}
}
try{
 if(live){await scenario(0);await scenario(5);}
 else{
  // Use fresh QA contexts; no actual mail, customer data or provider keys.
  for(let i=0;i<10;i+=2)await Promise.all([scenario(i),scenario(i+1)]);
  const mails=[];await deliverVouchers(env,async(_url,opts)=>{mails.push(JSON.parse(opts.body));return Response.json({id:'mock-'+mails.length})});
  assert.equal(mails.length,10);assert.equal(sql.prepare('SELECT count(*) n FROM lead_email_contacts WHERE verified_at IS NOT NULL').get().n,10);
  assert.equal(sql.prepare('SELECT count(*) n FROM lead_email_contacts WHERE consent_confirmed_at IS NOT NULL').get().n,5);
  assert.equal(sql.prepare('SELECT count(*) n FROM lead_voucher_outbox WHERE sent_at IS NOT NULL').get().n,10);
  console.log('PASS: 10/10 isolated browser captures, verification and mock vouchers, 5 optional confirmed consents.');
 }
}finally{await browser.close();if(server){await new Promise(r=>server.close(r));sql.close()}}
