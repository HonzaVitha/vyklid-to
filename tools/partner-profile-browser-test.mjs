// Synthetic identities and intercepted requests only. No live portal changes.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {STAFF_HTML,STAFF_JS} from '../backend/staff-ui.mjs';
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{})});
try{
 for(const width of [320,390,1280]){
  const page=await browser.newPage({viewport:{width,height:800}});
  const error=[];page.on('pageerror',e=>error.push(e));page.on('dialog',d=>d.accept());page.setDefaultTimeout(12000);
  const partner={id:'synthetic-1',email:'test1@example.invalid',company_name:'Fiktivní firma',company_id:'00000000',status:'pending',activated:0,revision:1,profile_json:JSON.stringify({name:'TEST kontakt',phone:'000000000',address:'TEST sídlo',fleet:'Dodávka',regions:['Jihočeský']})};
  const origin='https://test.invalid';
  await page.route('**/*',async r=>{
   const url=new URL(r.request().url());
   if(url.origin!==origin)return r.abort();
   if(url.pathname==='/staff')return r.fulfill({contentType:'text/html; charset=utf-8',body:STAFF_HTML});
   if(url.pathname==='/staff.js')return r.fulfill({contentType:'application/javascript; charset=utf-8',body:STAFF_JS});
   if(url.pathname==='/api/portal/me')return r.fulfill({json:{role:'admin'}});
   if(url.pathname==='/api/portal/partners')return r.fulfill({json:{partners:[partner]}});
   if(url.pathname==='/api/portal/partners/approve'){
    const data=r.request().postDataJSON();assert.equal(data.revision,1);assert.equal(data.contract_date,'2024-02-29');assert.equal(data.evidence,'TEST doklad');
    Object.assign(partner,{contract_accepted_at:data.contract_date,status:'approved',revision:2});
    return r.fulfill({json:{ok:true}});
   }
   if(url.pathname==='/api/portal/partners/save'){
    const data=r.request().postDataJSON();assert.equal(data.revision,2);assert.equal(data.company_id,'00000001');assert.equal(data.email,'test2@example.invalid');
    Object.assign(partner,{email:data.email,company_id:data.company_id,status:'pending',activated:0,contract_accepted_at:null,revision:3});
    return r.fulfill({json:{ok:true,id:partner.id,identityChanged:true}});
   }
   return r.abort();
  });
  const button=n=>page.getByRole('button',{name:n,exact:true});
  await page.goto(origin+'/staff#partners');
  const summary=page.locator('summary').filter({hasText:'Fiktivní firma'});
  await summary.click();
  assert.ok(await button('Schválit partnera').isDisabled());
  partner.activated=1;
  await button('Obnovit seznam partnerů').click();
  await page.locator('summary').filter({hasText:'Čeká na schválení'}).click();
  await page.getByLabel('Datum přijetí smlouvy').fill('2024-02-29');
  await page.getByLabel('Doklad o přijetí smlouvy').fill('TEST doklad');
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth);
  assert.equal(overflow,0);
  await button('Schválit partnera').click();
  await page.locator('summary').filter({hasText:'Schválen'}).click();
  const open=page.locator('details[open]');
  assert.match(await open.innerText(),/29\. 2\. 2024/);
  await open.getByLabel('E-mail',{exact:true}).fill('test2@example.invalid');
  await open.getByLabel('IČO (8 číslic)').fill('00000001');
  await button('Uložit změny').click();
  await page.locator('summary').filter({hasText:'Čeká na nastavení hesla'}).click();
  assert.ok(await button('Poslat pozvánku k nastavení hesla').isVisible());
  assert.deepEqual(error,[]);
  console.log('TEST partner UI PASS',width);
  await page.close();
 }
 }finally{await browser.close();}
