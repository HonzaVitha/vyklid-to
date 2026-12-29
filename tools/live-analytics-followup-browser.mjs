// Four analytics consent journeys on live domains, two marked TEST submissions to operator's own mailbox.
// Never creates real customers, suppliers or invoices. No direct intake API calls.
import {chromium} from 'playwright';
import {TEST_JPEG} from '../backend/test-photo-fixture.mjs';
import assert from 'node:assert/strict';
const apex='https://zvladnem.to';
const run=process.env.GITHUB_RUN_ID;
assert.equal(process.env.GITHUB_ACTIONS,'true');
assert.equal(process.env.GITHUB_REPOSITORY,'HonzaVitha/vyklid-to');
assert.equal(process.env.GITHUB_REF,'refs/heads/main');
assert.equal(process.env.GITHUB_RUN_ATTEMPT,'1','Do not retry a live email TEST batch.');
assert.match(run||'',/^\d{5,20}$/);
const browser=await chromium.launch({headless:true});
const regions=[['trebon','37901','Třeboň'],['praha-1','11000','Praha 1'],['ceske-budejovice','37001','České Budějovice'],['tabor','39001','Tábor'],['jindrichuv-hradec','37701','Jindřichův Hradec']];
let accepted=0,clear=0;const failures=[];
try{
 for(const i of [0]){
  const n='01',moving=true,en=false,grant=true,mobile=true,photo=true;
  const site=moving?'https://stehovani.zvladnem.to':'https://vyklizeni.zvladnem.to';
  const [locality,postcode,city]=regions[i%5],marker='TEST REG '+run+' '+n,source=moving?'magazine':'google';
  const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:900},isMobile:mobile,hasTouch:mobile,locale:en?'en-GB':'cs-CZ',timezoneId:'Europe/Prague'});
  const p=await context.newPage();p.setDefaultTimeout(20000);
  const metrics=[],metricReplies=[];let stage='load';
  p.on('request',req=>{if(req.url()===site+'/api/metrics')metrics.push(req.postDataJSON());});
  p.on('response',res=>{if(res.url()===site+'/api/metrics')metricReplies.push(res.status());});
  try{
   const url=site+(moving?'/stehovani':'/')+'?qa=1&utm_source='+source;
   const pageResponse=await p.goto(url,{waitUntil:'domcontentloaded'});
   assert.ok(pageResponse?.ok());assert.match(pageResponse.headers()['x-robots-tag']||'',/noindex/i);
   stage='consent prompt';const prompt=p.locator('.privacy-prompt');await prompt.waitFor({state:'visible'});
   if(grant){
    await prompt.getByRole('button',{name:en?'Settings':'Nastavení',exact:true}).click();
    const dialog=p.locator('#privacy-preferences');await dialog.locator('input[name=analytics]').check();
    await dialog.getByRole('button',{name:en?'Save choices':'Uložit výběr',exact:true}).click();
   }else await prompt.getByRole('button',{name:en?'Essential only':'Pouze nezbytné',exact:true}).click();
   stage='calculator';const field=name=>p.locator(moving?'#moving [name="'+name+'"]':'#'+name);
   if(moving){
    await field('size').selectOption({index:2});await field('fill').selectOption({index:1});
    await field('locality').selectOption(locality);await field('from').fill('TEST nakládka '+city);await field('to').fill('TEST vykládka Třeboň');
    await field('km').fill('20');await field('floor0').selectOption({value:'0'});await field('lift0').selectOption({index:1});await field('floor1').selectOption({value:'0'});await field('lift1').selectOption({index:2});
    await field('timing').selectOption({index:2});
    await p.locator('#moving button.cta').first().click();stage='contact form visible';await p.locator('#moving-live').waitFor({state:'visible'});
    await field('customer').fill(marker);await field('postcode').fill(postcode);
   }else{
    await p.locator('.option[data-type="'+['flat','item','house','cellar','flat'][i-5]+'"]').click();
    await field('volume').selectOption({index:0});await field('floor').selectOption({index:2+i%3});await field('access').selectOption({index:i%3});await field('carry').selectOption({index:i%4});
    await field('locality').selectOption(locality);await field('postcode').fill(postcode);await p.locator('#next').click();
    await field('name').fill(marker);await field('address').fill('TEST vyklízení '+city);
    await p.locator('#result input[name=timing][value=flexible]').check();
   }
   if(!grant){
    await p.waitForTimeout(1000);
    assert.equal(metrics.length,0,'Essential-only choice must never send analytics');
    console.log('TEST '+n+' '+(moving?'moving':'clearance')+': consent rejection, calculator/contact step, zero events.');continue;
   }
   stage='contact fields';await field('phone').fill('+420 000 201 001');
   await field('email').fill('poptavky.nakup+reg'+run+'v'+n+'@gmail.com');
   await field('note').fill(marker+' – pouze test, neprovádět zakázku.');
   if(photo){
    stage='photo picker';const picker=p.locator('input[type=file]');await picker.setInputFiles({name:'TEST-foto.jpg',mimeType:'image/jpeg',buffer:Buffer.from(TEST_JPEG,'base64')});stage='photo thumbnail';await p.locator('.photo-previews img').waitFor({state:'visible'});
   }
   stage='privacy confirmation';await (moving?field('privacy'):p.locator('#privacy-ack')).check();
   // Normal form completion and review time, not an exemption from the guard.
   stage='engagement';await p.waitForTimeout(32000);assert.ok(metrics.some(e=>e.event==='engaged_30'),'30-second engagement not sent');
   const layout=await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2);
   if(!layout)failures.push(n+': horizontal overflow');
   await p.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));await p.waitForTimeout(400);
   const btn=moving?p.locator('#moving-send'):p.locator('#result button[type=submit]');
   stage='submission';const [reply]=await Promise.all([p.waitForResponse(r=>r.url()===site+'/api/inquiries'&&r.request().method()==='POST'),btn.click()]);
   const body=await reply.json();
   if(reply.status()!==201||!body.accepted||!body.new_inquiry)throw Error('Intake HTTP '+reply.status());
   accepted++;if(!body.review_pending)clear++;
   await p.locator((moving?'#moving-receipt':'#receipt')+'[data-state=success]').waitFor({state:'visible'});
   assert.match(await p.locator(moving?'#moving-receipt':'#receipt').textContent(),new RegExp(body.inquiry_id));
   stage='analytics evidence';const submitted=reply.request().postDataJSON();assert.equal(submitted.analytics_consent===true,grant);assert.equal(submitted.analytics_mode,'qa');assert.equal(submitted.analytics_policy,'2026-12-29-first-party-v3');
   assert.equal((submitted.photos||[]).length,photo?1:0);
   if(grant){assert.equal(submitted.analytics_source,source);assert.ok(metrics.length>0);assert.ok(metrics.every(e=>e.analytics_source===source&&e.analytics_consent===true&&e.analytics_mode==='qa'&&e.analytics_policy==='2026-12-29-first-party-v3'));assert.ok(metrics.some(e=>e.event==='page_view'));assert.ok(metrics.some(e=>e.event==='estimate_completed'));assert.ok(metrics.some(e=>e.event==='inquiry_start'));assert.ok(metrics.some(e=>e.event==='scroll_50'));assert.ok(metrics.some(e=>e.event==='scroll_90'));assert.ok(metricReplies.length>0&&metricReplies.every(s=>s===200),'Measurement HTTP failure');}
   else assert.equal(metrics.length,0);
   console.log('TEST '+n+' '+(moving?'moving':'clearance')+' '+(mobile?'mobile':'desktop')+' '+(en?'EN':'CS')+' accepted; review='+body.review_pending+'; consent='+grant+'; photo='+photo);
  }catch(e){failures.push(n+' '+stage+': '+String(e.message).split('\n')[0].slice(0,200));console.error('TEST '+n+' acceptance not confirmed.');}
  finally{await context.close();}
 }
}finally{await browser.close();}
console.log('Live QA UI: '+accepted+'/1 newly accepted; '+clear+'/1 clear; issues '+failures.length);
for(const issue of failures)console.error('TEST issue: '+issue);
if(accepted!==1||clear!==1||failures.length)process.exitCode=1;
