import assert from 'node:assert/strict';
import {deliverNotifications} from '../backend/notifications.mjs';

// Reuse the isolated HTTP server, guard, D1 and fake mail transport of the photo suite.
export async function testCallback({browser,site,sql,env}){
 if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(site))throw Error('Local TEST site only');
 const cases=[false,true].flatMap(moving=>[false,true].map(en=>({moving,en})));
 await Promise.all(cases.map(async({moving,en},i)=>{
  const page=await browser.newPage({viewport:{width:[320,1280,375,760][i],height:790},extraHTTPHeaders:{'X-Local-Test-Client':String(91+i)}});
  page.setDefaultTimeout(11000);
  const errors=[],posts=[];
  page.on('pageerror',err=>errors.push(err.message));
  page.on('request',req=>{if(req.url()===site+'/api/inquiries')posts.push(req.postDataJSON())});
  try{
   const path=(en?'/en':'')+(moving?'/stehovani':'/');
   await page.goto(site+path+'?qa=1&locality=trebon&'+(moving?'rooms=2':'service=flat&size=15'));
   await page.locator('.privacy-prompt').getByRole('button',{name:en?'Essential only':'Pouze nezbytné',exact:true}).click();
   await page.locator('.area-hint').waitFor();
   assert.match(await page.locator('.area-hint').innerText(),/Třeboň/);
   assert.equal(await page.locator(moving?'[name=rooms]':'#volume').inputValue(),moving?'2':'15');
   assert.equal(await page.locator(moving?'input[name=from]':'#address').inputValue(),'');
   await page.locator('#entry-pictures').click();
   assert.ok(await page.locator('#photo-picker').isVisible());
   await page.locator('.entry-actions .jump').click();
   assert.equal(await page.locator('#manual-photo-mode').isChecked(),false);
   await page.locator('#entry-call').click();
   const d=page.locator('.call-request[open]');
   assert.ok(await d.isVisible());
   assert.equal(await d.locator('[name=privacy]').isChecked(),false);
   assert.equal(await d.locator('[type=email]').count(),0);
   await d.locator('[name=name]').fill('TEST Callback '+i);
   await d.locator('[name=phone]').fill('1234');
   await d.locator('[type=submit]').click();
   assert.equal(posts.length,0);
   await d.locator('[name=phone]').fill('+42000030000'+i);
   await d.locator('[name=privacy]').check();
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2&&document.querySelector('.call-request').scrollWidth<=document.querySelector('.call-request').clientWidth+2));
   const [r]=await Promise.all([page.waitForResponse(r=>r.url()===site+'/api/inquiries'),d.locator('[type=submit]').click()]);
   const result=await r.json();assert.equal(r.status(),201,JSON.stringify(result));assert.equal(result.review_pending,false);
   await d.locator('form').waitFor({state:'hidden'});
   assert.ok((await d.locator('[role=status]').innerText()).includes(result.inquiry_id.slice(0,8)));
   assert.equal(posts.length,1);assert.equal(posts[0].callback,true);
   assert.equal(posts[0].service,moving?'moving':'clearance');
   assert.equal(posts[0].locality,'trebon');
   assert.equal(posts[0].analytics_consent,undefined);
   const row=sql.prepare('SELECT * FROM inquiries WHERE id=?').get(result.inquiry_id);
   assert.equal(row.pricing_version,'callback-v1');assert.equal(row.marketing_consent,0);assert.equal(row.email,null);
   assert.deepEqual(sql.prepare('SELECT kind FROM notification_outbox WHERE inquiry_id=?').all(result.inquiry_id).map(r=>r.kind),['operator']);
   assert.deepEqual(errors,[]);
  }finally{await page.close()}
 }));
 const mails=[];
 await deliverNotifications(env,async(url,params)=>{mails.push(JSON.parse(params.body));return Response.json({id:'TEST-callback-'+mails.length})});
 assert.equal(mails.length,4);assert.ok(mails.every(m=>m.text.includes('TEST')&&m.text.includes('Třeboň')&&!m.text.includes('0–0')));
 console.log('PASS TEST 4/4 callback paths with real forms, local guard, area presets and mock operator mail.');
}
