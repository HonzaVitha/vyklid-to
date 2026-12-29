// Isolated browser QA, only loopback, entirely fictitious contacts and no external mail.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {readdirSync,readFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {STAFF_HTML,STAFF_JS} from '../backend/staff-ui.mjs';
import {portal} from '../backend/portal.mjs';
const sql=new DatabaseSync(':memory:');
for(const f of readdirSync(new URL('../backend/migrations/',import.meta.url)).sort())sql.exec(readFileSync(new URL('../backend/migrations/'+f,import.meta.url),'utf8'));
const DB={prepare(q){let a=[];const st={bind(...v){a=v;return st},async first(){return sql.prepare(q).get(...a)||null},async all(){return {results:sql.prepare(q).all(...a)}},async run(){return {meta:{changes:Number(sql.prepare(q).run(...a).changes)}}}};return st}};
const insert=sql.prepare("INSERT INTO lead_email_contacts(id,email,service,language,source,review_state,voucher_issued_at,is_test) VALUES(?,?,?,'cs',?,'clear',CURRENT_TIMESTAMP,?)");
insert.run(crypto.randomUUID(),'moving@example.test','moving','popup',0);insert.run(crypto.randomUUID(),'clearance@example.test','clearance','calculator',0);insert.run(crypto.randomUUID(),'qa@example.test','moving','popup',1);
const env={DB},admin={role:'admin',subject:'TEST-admin'};
const server=createServer(async(req,res)=>{try{
 const url=new URL(req.url,'http://127.0.0.1:'+server.address().port);
 let result;
 if(url.pathname==='/staff')result=new Response(STAFF_HTML,{headers:{'Content-Type':'text/html; charset=utf-8'}});
 else if(url.pathname==='/staff.js')result=new Response(STAFF_JS,{headers:{'Content-Type':'text/javascript; charset=utf-8'}});
 else if(url.pathname.startsWith('/api/portal/')){const chunks=[];for await(const c of req)chunks.push(c);const headers=new Headers(req.headers);result=await portal(new Request(url,{method:req.method,headers,...(req.method==='POST'?{body:Buffer.concat(chunks)}:{})}),env,admin);}
 else result=new Response('',{status:404});
 res.writeHead(result.status,Object.fromEntries(result.headers));res.end(Buffer.from(await result.arrayBuffer()));
 }catch{res.writeHead(500).end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true});
try{
 for(const viewport of [{width:1280,height:850},{width:375,height:812}]){
  const page=await browser.newPage({viewport});try{
   const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(origin+'/staff#leads');
   await page.getByRole('heading',{name:'Přehled leadů',exact:true}).waitFor();await page.getByText('Žádosti o poukaz: 2',{exact:true}).waitFor();
   assert.equal(await page.getByText('qa@example.test',{exact:true}).count(),0);
   assert.equal(await page.getByText('moving@example.test',{exact:true}).count(),1);
   await page.locator('#lead-service').selectOption('clearance');await page.locator('#lead-period').selectOption('7');await page.getByRole('button',{name:'Zobrazit',exact:true}).click();await page.getByText('Žádosti o poukaz: 1',{exact:true}).waitFor();
   assert.equal(await page.getByText('moving@example.test',{exact:true}).count(),0);assert.equal(await page.getByText('clearance@example.test',{exact:true}).count(),1);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'Document overflows viewport');
   await page.locator('#lead-period').selectOption('90');await page.getByRole('button',{name:'Zobrazit',exact:true}).click();await page.locator('.lead-graph-day').last().waitFor();await page.waitForFunction(()=>document.querySelectorAll('.lead-graph-day').length===90);assert.ok(await page.locator('.lead-graph').evaluate(e=>e.scrollWidth<=e.clientWidth+1),'90-day chart overflows');
   await page.getByRole('button',{name:'Kontakt',exact:true}).click();await page.getByRole('heading',{name:'Adresář kontaktů'}).waitFor();assert.equal(await page.getByLabel('Hledat e-mail').inputValue(),'clearance@example.test');
   assert.deepEqual(errors,[]);console.log('TEST lead dashboard '+viewport.width+'px: filter, actual counts, TEST separation, contact drill-down and viewport OK');
  }finally{await page.close()}
 }
}finally{await browser.close();await new Promise(r=>server.close(r));sql.close()}
