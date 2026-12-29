// One Jan-authorized batch through the two public UI forms. No direct intake API.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const e=process.env,run=e.GITHUB_RUN_ID;
assert.equal(e.GITHUB_ACTIONS,'true');
assert.equal(e.GITHUB_REPOSITORY,'HonzaVitha/vyklid-to');
assert.equal(e.GITHUB_REF,'refs/heads/main');
assert.equal(e.GITHUB_RUN_ATTEMPT,'1','Do not retry real mail TEST submissions.');
assert.equal(e.LIVE_PHOTOS_AUTH,'live-photos-291226');
assert.match(run||'',/^\d{5,20}$/);
const browser=await chromium.launch({headless:true});
let accepted=0,clear=0;const failures=[];
try{
 for(const moving of [true,false]){
  const n=moving?'01':'02',site=moving?'https://stehovani.zvladnem.to':'https://vyklizeni.zvladnem.to',name='TEST PHOTO '+run+' '+n,ctx=await browser.newContext({viewport:moving?{width:390,height:844}:{width:1280,height:900},isMobile:moving,hasTouch:moving,locale:'cs-CZ',timezoneId:'Europe/Prague'});
  const p=await ctx.newPage();p.setDefaultTimeout(20000);let stage='load',metrics=0;
  p.on('request',req=>{if(req.url()===site+'/api/metrics')metrics++;});
  try{
   const url=site+(moving?'/stehovani':'/')+'?qa=1';
   const page=await p.goto(url,{waitUntil:'domcontentloaded'});assert.ok(page?.ok());assert.match(page.headers()['x-robots-tag']||'',/^index, follow$/i);
   stage='privacy';await p.locator('.privacy-prompt').getByRole('button',{name:'Pouze nezbytné',exact:true}).click();
   stage='photo mode';if(!moving)await p.locator('.option[data-type="flat"]').click();
   await p.getByRole('button',{name:'Kalkulace s fotografií',exact:true}).click();
   assert.equal(await p.locator('#photo-estimate-unavailable').count(),0);
   assert.ok(await p.locator('#manual-photo-mode').isChecked());
   const field=x=>p.locator(moving?'#moving [name="'+x+'"]':'#'+x);
   stage='attach ten synthetic TEST images';
   const photos=await p.evaluate(()=>Array.from({length:10},(_,i)=>{const c=document.createElement('canvas');c.width=128;c.height=64;const g=c.getContext('2d');g.fillStyle='rgb('+i*23+',110,160)';g.fillRect(0,0,128,64);g.fillStyle='#fff';g.font='16px sans-serif';g.fillText('TEST '+(i+1),8,30);return c.toDataURL('image/jpeg').split(',')[1]}));
   const picker=p.locator('input[type=file]');await picker.setInputFiles(photos.map((x,i)=>({name:'TEST-foto-'+(i+1)+'.jpg',mimeType:'image/jpeg',buffer:Buffer.from(x,'base64')})));
   await p.waitForFunction(()=>document.querySelectorAll('.photo-previews img').length===10);
   stage='contact form';
   if(moving){
    assert.ok(await field('rooms').isHidden());
    assert.equal(await field('locality').count(),0);await field('from').fill('TEST nakládka Třeboň');await field('to').fill('TEST vykládka České Budějovice');
    await p.getByRole('button',{name:'Pokračovat k poptávce',exact:true}).click();await p.locator('#moving-live').waitFor();
    assert.match(await p.locator('#result').textContent(),/individuální nabídku pošleme e-mailem/);
    await field('customer').fill(name);await field('postcode').fill('37901');
   }else{
    assert.ok(await field('volume').isHidden());
    assert.match(await p.locator('#price').textContent(),/E-mailem po posouzení/);
    await field('locality').selectOption('trebon');await field('postcode').fill('37901');await p.locator('#next').click();
    await field('name').fill(name);await field('address').fill('TEST Třeboň');
   }
   assert.ok(await field('email').evaluate(x=>x.required));
   await field('phone').fill('+420 000 207 '+(moving?'001':'002'));
   // Existing operator-controlled plus-address convention used by the prior live acceptance.
   await field('email').fill('poptavky.nakup+reg'+run+'v'+n+'@gmail.com');
   await field('note').fill(name+' – pouze test, neprovádět zakázku.');
   await (moving?field('privacy'):p.locator('#privacy-ack')).check();
   await p.waitForTimeout(3000);assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'horizontal overflow');
   stage='submit';const btn=moving?p.locator('#moving-send'):p.locator('#result button[type=submit]');
   const [reply]=await Promise.all([p.waitForResponse(r=>r.url()===site+'/api/inquiries'&&r.request().method()==='POST'),btn.click()]);
   const body=await reply.json();
   if(reply.status()!==201||!body.accepted||!body.new_inquiry)throw Error('Intake HTTP '+reply.status());
   accepted++;if(!body.review_pending)clear++;
   await p.locator((moving?'#moving-receipt':'#receipt')+'[data-state=success]').waitFor();
   const payload=reply.request().postDataJSON();assert.equal(payload.photos?.length,10);assert.equal(payload.manual_photo_quote,true);assert.equal(payload.size,undefined);assert.notEqual(payload.analytics_consent,true);assert.equal(metrics,0);
   console.log('TEST '+n+' '+(moving?'moving':'clearance')+' accepted; review='+body.review_pending+'; ten photos; no analytics.');
  }catch{failures.push(n+' '+stage);console.error('TEST '+n+' acceptance not confirmed at '+stage+'. No retry.');}
  finally{await ctx.close();}
 }
}finally{await browser.close();}
console.log('Live photo UI: '+accepted+'/2 newly accepted; '+clear+'/2 clear; issues '+failures.length);
if(accepted!==2||clear!==2||failures.length)process.exitCode=1;
