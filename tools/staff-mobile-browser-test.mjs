// TEST only: isolated browser, mock API and fake records; no production requests.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {STAFF_HTML,STAFF_JS} from '../backend/staff-ui.mjs';
const {chromium}=createRequire(import.meta.url)('playwright');
const origin='https://staff-mobile-test.invalid';
const inquiry={id:'TEST-mobile-1',service:'moving',postcode:'37901',estimate_min_czk:3600,estimate_max_czk:5200,name:'TEST Mobilní záznam',email:'test-mobile-long-address-for-wrapping@example.invalid',phone:'+420000000000',scope_json:JSON.stringify({from_address:'TEST dlouhá adresa pro ověření rozložení',to_address:'TEST druhá adresa',km:20,photo_count:3}),note:'TEST – neprovádět zakázku',timing:'specific',preferred_date:'2099-01-15'};
const other={...inquiry,id:'example-2',service:'flat',postcode:'11000',pricing_version:'manual-photo-v1',estimate_min_czk:null,estimate_max_czk:null,name:'Ukázková osoba',email:'example@example.invalid',scope_json:JSON.stringify({address:'Ukázková ulice',voucher:{percent:10},photo_count:10,quote_mode:'manual_photos'}),note:'Ukázkový záznam, nikdy neprovádět'};
const job={...inquiry,status:'offered',price_czk:5000,fee_czk:500,revision:0,partner_id:'test-partner'};
const partner={id:'test-partner',company_name:'TEST dodavatel',company_id:'00000000',status:'approved',contract_accepted_at:'2026-12-27'};
const contacts={total:1,eligible:0,offset:0,limit:30,contacts:[{email:inquiry.email,services:'moving',sources:'popup',languages:'cs',status:'no_consent',is_test:true,consent:0,last_seen:'2026-12-29 17:00:00'}]};
const operations={summary:{review_count:0,mail_review:0,mail_delayed:0},behavior_enabled:false,sources:[{day:'2026-12-29',source:'unknown',event:'page_view',service:'moving',total:11}]};
const browser=await chromium.launch({headless:true,...(process.env.STAFF_TEST_CHROMIUM?{executablePath:process.env.STAFF_TEST_CHROMIUM}:{}),args:['--no-sandbox']});
async function checkOverflow(page,context){
 const dimensions=await page.evaluate(()=>({body:document.body.scrollWidth,doc:document.documentElement.scrollWidth,viewport:innerWidth}));
 assert.ok(dimensions.body<=dimensions.viewport+1&&dimensions.doc<=dimensions.viewport+1,context+' overflow '+JSON.stringify(dimensions));
}
async function fixture(page,role){
 const requests=[],errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());
  if(u.origin!==origin)return route.abort();
  if(u.pathname==='/staff')return route.fulfill({contentType:'text/html; charset=utf-8',body:STAFF_HTML,headers:{'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}});
  if(u.pathname==='/staff.js')return route.fulfill({contentType:'application/javascript; charset=utf-8',body:STAFF_JS});
  const path=u.pathname.replace('/api/portal/','');requests.push({path,method:req.method(),data:req.method()==='POST'?req.postDataJSON():null});
  const responses={me:{role},partners:{partners:[partner]},inquiries:{inquiries:[inquiry,other]},review:{inquiries:[{...inquiry,spam_reasons:'TEST'}]},jobs:{jobs:[job]},invoices:{invoices:[{job_id:'TEST job',fee_czk:500,status:'draft',invoice_number:null}]},operations,'marketing/contacts/search':contacts,'marketing/campaigns':{campaigns:[],sending_enabled:false},'jobs/create':{id:'TEST-created'}};
  assert.ok(path in responses,'Unexpected path '+path);
  return route.fulfill({contentType:'application/json',body:JSON.stringify(responses[path])});
 });
 await page.goto(origin+'/staff');
 await page.getByText('Aktuální údaje ze systému.').waitFor();
 return {requests,errors};
}
try{
 for(const width of [320,360,390,412,768,1280]){
  const page=await browser.newPage({viewport:{width,height:860},isMobile:width<=700,hasTouch:width<=700});
  const {requests,errors}=await fixture(page,'admin');
  const mobile=width<=700;
  await checkOverflow(page,'initial '+width);
  assert.equal(await page.locator('.record-card').count(),2);
  const manualCard=page.locator('.record-card').nth(1);assert.ok(await manualCard.getByText('Čeká na individuální nacenění z fotografií',{exact:true}).isVisible());assert.equal(await manualCard.locator('.record-estimate strong').count(),0);
  assert.equal(await page.locator('.record-badge.test').count(),1);
  assert.equal(await page.locator('details[open]').count(),0);
  assert.equal(await page.locator('#section-select').isVisible(),mobile);
  assert.equal(await page.locator('#nav').isVisible(),!mobile);
  if(mobile){
   const height=await page.locator('#section-select').evaluate(e=>e.getBoundingClientRect().height);
   assert.ok(height>=44,'Touch target');
   assert.equal(await page.locator('#section-select option').count(),8);
  }
  await page.getByLabel('Hledat v seznamu').fill('11000');
  assert.equal(await page.locator('.record-card:visible').count(),1);
  await page.getByLabel('Hledat v seznamu').fill('');
  await page.getByLabel('Záznamy',{exact:true}).selectOption('test');
  assert.equal(await page.locator('.record-card:visible').count(),1);
  await page.getByLabel('Záznamy',{exact:true}).selectOption('all');
  await page.getByText('Kontakt a podrobnosti',{exact:true}).first().click();
  assert.ok(await page.getByText('Telefon: '+inquiry.phone).first().isVisible());
  await page.getByText('Technické údaje a ID',{exact:true}).first().click();
  await checkOverflow(page,'expanded details '+width);
  await page.getByText('Zadat cenu a provizi',{exact:true}).first().click();
  await page.getByText('Zadat cenu a provizi',{exact:true}).nth(1).click();
  assert.ok(await page.getByText('Platný poukaz:',{exact:false}).isVisible());
  assert.equal(await page.getByRole('button',{name:'Vytvořit zakázku',exact:true}).count(),2);
  await checkOverflow(page,'open forms '+width);
  async function section(id,txt){
   if(mobile)await page.locator('#section-select').selectOption(id);
   else await page.locator('#nav').getByRole('button',{name:txt,exact:true}).click();
   await page.getByText('Aktuální údaje ze systému.').waitFor();
   await checkOverflow(page,txt+' '+width);
  }
  await section('marketing/contacts','E-mailové kontakty');
  assert.ok(await page.getByText(inquiry.email,{exact:true}).isVisible());
  assert.ok(await page.locator('td[data-label="Souhlas a stav"]').isVisible());
  await section('operations','Provoz a měření');
  assert.ok(await page.getByText('Kontrola provozu',{exact:true}).isVisible());
  await section('partners','Dodavatelé');
  await section('invoices','Provize');
  await section('marketing/campaigns','E-mailové kampaně');
  await section('review','Karanténa');
  await section('jobs','Zakázky');
  assert.ok(await page.getByRole('button',{name:'Nabídnout dodavateli',exact:true}).isVisible());
  await section('inquiries','Poptávky');
  await page.getByText('Zadat cenu a provizi',{exact:true}).first().click();
  const first=page.locator('.record-card').first();
  await first.getByLabel('Dohodnutá cena (Kč)',{exact:true}).fill('5000');
  await first.getByLabel('Dohodnutá provize (Kč)').fill('500');
  await first.getByRole('button',{name:'Vytvořit zakázku',exact:true}).click();
  await page.getByText('Operace potvrzena.').waitFor();
  assert.deepEqual(requests.find(x=>x.path==='jobs/create')?.data,{id:inquiry.id,price_czk:5000,fee_czk:500});
  assert.deepEqual(errors,[]);
  console.log('TEST viewport '+width+'px: nav, records, detail, quote, contacts, invoices, operations, campaigns, review, jobs OK');
  await page.close();
 }
 for(const width of [360,1280]){
  const page=await browser.newPage({viewport:{width,height:860}});
  const {requests,errors}=await fixture(page,'partner');
  await checkOverflow(page,'partner '+width);
  assert.equal(await page.locator('#section-select option').count(),2);
  assert.ok(await page.getByRole('button',{name:'Přijmout nabídku',exact:true}).isVisible());
  assert.deepEqual(requests.map(x=>x.path),['me','jobs']);assert.deepEqual(errors,[]);
  await page.close();
 }
}finally{await browser.close();}
