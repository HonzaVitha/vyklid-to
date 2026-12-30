// TEST only: isolated browser, mock API and fake records; no production requests.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {STAFF_HTML,STAFF_JS} from '../backend/staff-ui.mjs';
const {chromium}=createRequire(import.meta.url)('playwright');
const origin='https://staff-mobile-test.invalid';
const inquiry={id:'TEST-mobile-1',status:'new',service:'moving',postcode:'37901',estimate_min_czk:3600,estimate_max_czk:5200,name:'TEST Mobilní záznam',email:'test-mobile-long-address-for-wrapping@example.invalid',phone:'+420000000000',scope_json:JSON.stringify({from_address:'TEST dlouhá adresa pro ověření rozložení',to_address:'TEST druhá adresa',km:20,photo_count:3}),note:'TEST – neprovádět zakázku',timing:'specific',preferred_date:'2099-01-15'};
const other={...inquiry,id:'example-2',service:'flat',postcode:'11000',pricing_version:'manual-photo-v1',estimate_min_czk:null,estimate_max_czk:null,name:'Ukázková osoba',email:'example@example.invalid',scope_json:JSON.stringify({address:'Ukázková ulice',voucher:{percent:10},photo_count:10,quote_mode:'manual_photos'}),note:'Ukázkový záznam, nikdy neprovádět'};
const job={...inquiry,status:'offered',price_czk:5000,fee_czk:500,revision:0,partner_id:null,open_offers_json:JSON.stringify([{id:'test-partner',company_name:'TEST dodavatel'}])};
const partner={id:'test-partner',company_name:'TEST dodavatel',company_id:'00000000',status:'approved',contract_accepted_at:'2026-12-27'};
const contacts={total:1,eligible:0,offset:0,limit:30,contacts:[{email:inquiry.email,services:'moving',sources:'popup',languages:'cs',status:'no_consent',is_test:true,consent:0,last_seen:'2026-12-29 17:00:00'}]};
const operations={summary:{review_count:0,mail_review:0,mail_delayed:0},behavior_enabled:false,sources:[{day:'2026-12-29',source:'unknown',event:'page_view',service:'moving',total:11}]};
const browser=await chromium.launch({headless:true,...(process.env.STAFF_TEST_CHROMIUM?{executablePath:process.env.STAFF_TEST_CHROMIUM}:{}),args:['--no-sandbox']});
async function checkOverflow(page,context){
 const dimensions=await page.evaluate(()=>({body:document.body.scrollWidth,doc:document.documentElement.scrollWidth,viewport:innerWidth}));
 assert.ok(dimensions.body<=dimensions.viewport+1&&dimensions.doc<=dimensions.viewport+1,context+' overflow '+JSON.stringify(dimensions));
}
async function fixture(page,role,voucher=false){
 const requests=[],errors=[];let currentInquiry={...inquiry},currentJob={...job};
 if(voucher)currentInquiry.scope_json=JSON.stringify({...JSON.parse(inquiry.scope_json),voucher:{percent:10}});
 page.on('dialog',d=>d.accept());
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());
  if(u.origin!==origin)return route.abort();
  if(u.pathname==='/staff')return route.fulfill({contentType:'text/html; charset=utf-8',body:STAFF_HTML,headers:{'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}});
  if(u.pathname==='/staff.js')return route.fulfill({contentType:'application/javascript; charset=utf-8',body:STAFF_JS});
  const path=u.pathname.replace('/api/portal/','');requests.push({path,method:req.method(),data:req.method()==='POST'?req.postDataJSON():null});
  if(path==='inquiries/status')currentInquiry={...currentInquiry,status:req.postDataJSON().status};
  if(path==='jobs/progress'){const action=req.postDataJSON().action;currentJob={...currentJob,revision:currentJob.revision+1,status:action==='accept'?'assigned':action==='complete'?'confirm':'archive',partner_id:'test-partner',partner_name:'TEST dodavatel',open_offers_json:'[]'};}
  if(path==='jobs/confirm')currentJob={...currentJob,status:'done',revision:currentJob.revision+1};
  if(path==='ad-results')return route.fulfill({json:{today:'2026-12-30',start:'2026-12-24',end:'2026-12-30',days:7,excluded:2,costs:[],rows:[{channel:'sklik',service:'moving',covered:0,spent:null,leads:1,jobs:1,done:1,fees:1800,paid:0,turnover:9000}]}});
  const responses={me:{role},partners:{partners:[partner]},inquiries:{moving_minimum:2500,inquiries:[currentInquiry,other]},review:{inquiries:[{...inquiry,spam_reasons:'TEST'}]},jobs:{jobs:[currentJob]},invoices:{invoices:[{job_id:'TEST job',fee_czk:500,status:'draft',invoice_number:null}]},operations,'marketing/contacts/search':contacts,'marketing/campaigns':{campaigns:[],sending_enabled:false},'jobs/create':{id:'TEST-created'},'inquiries/status':{ok:true},'jobs/progress':{ok:true},'jobs/confirm':{ok:true}};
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
  const voucher=width===360||width===1280;
  const {requests,errors}=await fixture(page,'admin',voucher);
  const mobile=width<=700;
  await checkOverflow(page,'initial '+width);
  assert.equal(await page.locator('.record-card').count(),2);
  const manualCard=page.locator('.record-card').nth(1);assert.equal(await manualCard.locator('.record-row-price').textContent(),'Dle fotografií');await manualCard.locator('.record-row-name').click();assert.ok(await manualCard.getByText('Čeká na individuální nacenění z fotografií',{exact:true}).isVisible());await manualCard.locator('.record-row-name').click();
  assert.equal(await page.locator('.record-badge.test').count(),1);
  assert.equal(await page.locator('table.record-table .record-row').count(),2);
  assert.deepEqual(await page.locator('table.record-table th').allTextContents(),['Jméno','Služba','Odhad ceny','Odkud / adresa','Kam','Změnit stav / detail','Stav','Štítky']);
  assert.ok((await page.locator('.record-row-from').first().textContent()).includes('TEST dlouhá adresa'));
  assert.equal(await page.locator('.record-row-to').nth(1).textContent(),'—');
  const widths=await page.locator('.record-table-scroll').evaluate(e=>({content:e.scrollWidth,visible:e.clientWidth}));
  if(mobile)assert.ok(widths.content>widths.visible,'Full responsive table scrolls horizontally');
  assert.equal(await page.locator('.record-detail-row:visible').count(),0);
  assert.ok(await page.locator('.record-row').first().evaluate(e=>{const h=e.getBoundingClientRect().height;return h>=44&&h<=48}),'Single row 44–48 px');
  assert.equal(await page.locator('.record-row-state .record-badge[data-state="new"]').first().evaluate(e=>getComputedStyle(e).color),'rgb(162, 28, 36)');
  assert.ok(!(await page.getByText('Telefon: '+inquiry.phone).first().isVisible()));
  assert.equal(await page.locator('#section-select').isVisible(),mobile);
  assert.equal(await page.locator('#nav').isVisible(),!mobile);
  if(mobile){
   const height=await page.locator('#section-select').evaluate(e=>e.getBoundingClientRect().height);
   assert.ok(height>=44,'Touch target');
   assert.equal(await page.locator('#section-select option').count(),11);
  }
  await page.getByLabel('Hledat v seznamu').fill('11000');
  assert.equal(await page.locator('.record-card:visible').count(),1);
  await page.getByLabel('Hledat v seznamu').fill('');
  await page.getByLabel('Záznamy',{exact:true}).selectOption('test');
  assert.equal(await page.locator('.record-card:visible').count(),1);
  await page.getByLabel('Záznamy',{exact:true}).selectOption('all');
  await page.getByLabel('Filtrovat podle stavu').selectOption('quoted');assert.equal(await page.locator('.record-card:visible').count(),0);
  await page.getByLabel('Filtrovat podle stavu').selectOption('all');
  await page.locator('.record-row-name').first().click();
  assert.ok(await page.getByText('Telefon: '+inquiry.phone).first().isVisible(),'Clicking name opens full details');
  await page.getByLabel('Stav poptávky',{exact:true}).first().selectOption('contacted');
  await page.getByRole('button',{name:'Uložit stav',exact:true}).first().click();await page.getByText('Operace potvrzena.').waitFor();
  await page.locator('.record-badge[data-state="contacted"]').waitFor();
  await page.getByText('Operace potvrzena.').waitFor();
  assert.equal(await page.locator('.record-badge[data-state="contacted"]').count(),1);
  assert.deepEqual(requests.find(x=>x.path==='inquiries/status')?.data,{id:inquiry.id,previous_status:'new',status:'contacted'});
  await page.locator('.record-row-price').first().click();
  assert.ok(await page.locator('.record-detail-row').first().isVisible(),'Clicking price opens details');
  assert.ok(await page.getByText('Telefon: '+inquiry.phone).first().isVisible());
  await page.getByText('Technické údaje a ID',{exact:true}).first().click();
  await checkOverflow(page,'expanded details '+width);
  await page.getByText('Zadat dohodnutou cenu',{exact:true}).first().click();
  await page.locator('.record-row-toggle').nth(1).click();
  await page.getByText('Zadat dohodnutou cenu',{exact:true}).nth(1).click();
  assert.ok(await page.locator('.record-card').nth(1).getByText('Platný poukaz:',{exact:false}).isVisible());
  assert.equal(await page.getByText('Platný poukaz:',{exact:false}).count(),voucher?2:1);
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
  await section('ad-results','Reklama a provize');
  assert.ok(await page.getByText('Sklik · Stěhování',{exact:true}).first().isVisible());
  assert.ok(await page.getByText('Za vybrané období nejsou doložené náklady.').isVisible());
  await section('operations','Provoz a měření');
  assert.ok(await page.getByText('Kontrola provozu',{exact:true}).isVisible());
  await section('partners','Partneři');
  await page.getByText('Přidat partnera',{exact:true}).click();
  await page.getByLabel('Jihočeský',{exact:true}).check();
  await page.getByLabel('Praha',{exact:true}).check();
  await checkOverflow(page,'partner regions '+width);
  await page.getByLabel('Území působnosti').selectOption('radius');
  await page.getByLabel('Maximální vzdálenost od sídla (km)').fill('60');
  await checkOverflow(page,'partner radius '+width);
  await section('invoices','Provize');
  await section('marketing/campaigns','E-mailové kampaně');
  await section('review','Ke kontrole');
  await section('jobs','Zakázky');
  assert.equal(await page.locator('.record-row-supplier').first().textContent(),'Nepřiděleno');
  await page.locator('.record-row-price').first().click();
  assert.ok(await page.getByText('Nabídnuto: TEST dodavatel',{exact:true}).isVisible());
  assert.ok(await page.getByText('Partner: Nepřiděleno',{exact:true}).isVisible());
  assert.ok(await page.getByRole('button',{name:'Nabídnout partnerovi',exact:true}).isVisible());
  await page.getByLabel('Partner, který potvrdil přijetí').selectOption('test-partner');
  await page.getByLabel('Doklad přijetí partnerem').fill('TEST potvrdil telefonicky');
  await page.getByRole('button',{name:'Zapsat potvrzené převzetí'}).click();await page.locator('.record-badge[data-state="assigned"]').waitFor();
  assert.equal(await page.locator('.record-row-supplier').textContent(),'TEST dodavatel');
  await page.locator('.record-badge[data-state="assigned"]').waitFor();
  await page.getByText('Operace potvrzena.').waitFor();
  assert.equal(await page.locator('.record-badge[data-state="assigned"]').count(),1);
  await page.locator('.record-row-toggle').first().click();
  await page.getByLabel('Doklad dokončení od partnera').fill('TEST dokončení');
  await page.getByRole('button',{name:'Zapsat dokončení partnerem'}).click();
  await page.locator('.record-badge[data-state="confirm"]').waitFor();
  await page.getByText('Operace potvrzena.').waitFor();
  assert.equal(await page.locator('.record-badge[data-state="confirm"]').count(),1);
  await page.locator('.record-row-toggle').first().click();
  await page.getByLabel('Doklad o potvrzení zákazníkem').fill('TEST zákazník potvrdil');
  await page.getByRole('button',{name:'Potvrdit dokončení'}).click();
  await page.locator('.record-badge[data-state="done"]').waitFor();
  await page.getByText('Operace potvrzena.').waitFor();
  assert.equal(await page.locator('.record-badge[data-state="done"]').count(),1);
  await section('inquiries','Poptávky');
  await page.locator('.record-row-toggle').first().click();
  await page.getByText('Zadat dohodnutou cenu',{exact:true}).first().click();
  const first=page.locator('.record-card').first();
  if(voucher){
   await first.getByLabel('Běžná dohodnutá cena před slevou (Kč)',{exact:true}).fill('2600');
   assert.match((await first.innerText()).replace(/\s/g,''),/Zákazníkzaplatí2500Kč·ProvizebezDPH500Kč·DPH21%105Kč·včetněDPH605Kč/);
  }else{
  await first.getByLabel('Dohodnutá cena (Kč)',{exact:true}).fill('5000');
  assert.match((await first.innerText()).replace(/\s/g,''),/ProvizebezDPH1000Kč·DPH21%210Kč·včetněDPH1210Kč/);
  }
  await first.getByRole('button',{name:'Vytvořit zakázku',exact:true}).click();
  await page.getByText('Operace potvrzena.').waitFor();
  assert.deepEqual(requests.find(x=>x.path==='jobs/create')?.data,{id:inquiry.id,previous_status:'contacted',price_czk:voucher?2600:5000,commission:'standard20',confirmed_total:voucher?2500:5000});
  assert.deepEqual(errors,[]);
  console.log('TEST viewport '+width+'px: nav, records, detail, quote, contacts, operations, campaigns, review, jobs OK');
  await page.close();
 }
 for(const width of [360,1280]){
  const page=await browser.newPage({viewport:{width,height:860}});
  const {requests,errors}=await fixture(page,'partner');
  await checkOverflow(page,'partner '+width);
  assert.equal(await page.locator('#section-select option').count(),1);
  await page.locator('.record-row-toggle').first().click();
  assert.ok(await page.getByRole('button',{name:'Přijmout nabídku',exact:true}).isVisible());
  assert.deepEqual(requests.map(x=>x.path),['me','jobs']);assert.deepEqual(errors,[]);
  await page.close();
 }
 {
  // Synthetic partner only. No external traffic or production credentials.
  const {partnerPage}=await import('../backend/partner-page.mjs');
  const page=await browser.newPage({viewport:{width:360,height:800}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const password=crypto.randomUUID(),token='f'.repeat(64);let proof,logged=false;
  await page.route('**/*',async route=>{
   const request=route.request(),u=new URL(request.url());
   if(u.origin!==origin)return route.abort();
   if(u.pathname.startsWith('/partner')){
    const response=partnerPage(u.pathname,{ready:true});
    return route.fulfill({status:200,headers:Object.fromEntries(response.headers),body:await response.text()});
   }
   if(u.pathname.startsWith('/api/partner/auth/')){
    const body=request.postDataJSON();
    if(u.pathname.endsWith('/set')){assert.equal(body.token,token);assert.match(body.proof,/^[a-f0-9]{64}$/);proof=body.proof}
    if(u.pathname.endsWith('/login')){assert.equal(body.proof,proof);logged=true}
    if(u.pathname.endsWith('/logout'))logged=false;
    return route.fulfill({json:{ok:true}});
   }
   if(u.pathname==='/api/partner/jobs/me'&&logged)return route.fulfill({json:{role:'partner'}});
   if(u.pathname==='/api/partner/jobs/jobs'&&logged)return route.fulfill({json:{jobs:[job]}});
   return route.abort();
  });
  await page.goto(origin+'/partner#pozvanka='+token);
  await page.locator('#email').fill('test@example.invalid');
  await page.locator('#pass').fill(password);await page.locator('#check').fill(password);
  await checkOverflow(page,'partner setup');
  await page.getByRole('button',{name:'Nastavit heslo'}).click();
  await page.getByText('Heslo je nastavené.',{exact:false}).waitFor();
  await page.locator('#pass').fill(password);
  await page.getByRole('button',{name:'Přihlásit se'}).click();
  await page.getByText('Moje zakázky',{exact:true}).waitFor();
  await page.locator('.record-row-toggle').first().click();
  assert.ok(await page.getByRole('button',{name:'Přijmout nabídku',exact:true}).isVisible());
  await page.getByText('Odhlásit se',{exact:true}).click();
  await page.getByRole('button',{name:'Přihlásit se'}).waitFor();
  assert.equal(logged,false);assert.deepEqual(errors,[]);await page.close();
  console.log('PASS isolated TEST partner activation, password login, jobs and logout');
 }
}finally{await browser.close();}
