import assert from 'node:assert/strict';
import {estimate} from '../pricing.js';
export async function testClearance(page,list){
 const output=page.locator('#clearance-plan'),{moving:m,clearance:c}=list.config;
 for(const [service,index,fill] of [['item',2,1],['flat',2,.65],['flat',1,1],['flat',2,1],['flat',3,1],['house',2,1],['house',3,1],['house',3,2],['cellar',3,1]]){
  await page.locator('.option[data-type="'+service+'"]').click();
  const [size]=await page.locator('#volume').selectOption({index});
  if(service!=='item')await page.locator('#fill').selectOption(String(fill));
  const volume=c.volumes[service][index]*(service==='item'?1:c.fill[[.35,.65,1,1.5,2].indexOf(fill)]/100);
  const a=Math.ceil(Number((volume/m.smallCapacity).toFixed(10))),b=Math.ceil(Number((volume/m.largeCapacity).toFixed(10)));
  const helper=c.haulMinutes*m.helperHourly/60;
  const diff=a*(c.haulKm*m.smallKm+helper)-b*(c.haulKm*m.largeKm+helper),big=diff>1e-8||Math.abs(diff)<1e-8&&b<a;
  await output.waitFor({state:'visible',timeout:6000});
  assert.equal(await output.getAttribute('data-vehicle'),big?'large':'van');
  assert.equal(await output.getAttribute('data-trips'),String(big?b:a));
  const q=estimate({service,size:Number(size),fill,floor:0,elevator:'none',carry:0},list);
  assert.equal((await page.locator('#price').textContent()).replace(/\s/g,''),q.min_czk+'–'+q.max_czk+'Kč');
  const panel=page.locator('#clearance-breakdown');
  const parts=c.base+c.hours[service][index]*c.hourly+Math.min(a*(c.haulKm*m.smallKm+helper),b*(c.haulKm*m.largeKm+helper))*m.roundTrip+volume*c.rate;
  const total=['flat','house'].includes(service)?Math.max(parts,Math.round(c.volumeRate*volume)):parts;
  assert.ok(Math.abs(Number(await panel.getAttribute('data-total'))-Math.max(c.minimum,total))<.02);
  await panel.locator('summary').click();await panel.getByText('Likvidace',{exact:false}).last().waitFor({state:'visible',timeout:5000});
  if(['flat','house'].includes(service)){
   const txt=(await panel.innerText()).replace(/\s/g,'');
   assert.ok(txt.includes('Splatným10%poukazem'+Math.round(Math.max(total,c.minimum)*.9)+'Kč'));
  }
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'Mobile breakdown overflow');
  await panel.locator('summary').click();
  console.log('TEST clearance '+total+' Kč '+service+' '+await output.innerText()+' '+q.min_czk+'–'+q.max_czk+' Kč');
 }
}

// TEST only. Use the local Worker even for links whose published host is absolute.
export async function testLocalEntry(page,site){
 assert.match(site,/^http:\/\/127\.0\.0\.1:\d+$/);
 const city='ceske-budejovice';
 async function clearance(path,service,size){
  await page.goto(site+path);
  await page.locator('#company-job').waitFor({state:'attached'});
  assert.equal(await page.locator('.option[aria-pressed=true]').getAttribute('data-type'),service,path);
  assert.equal(await page.locator('#volume').inputValue(),size,path);
  assert.equal(await page.locator('#address').inputValue(),'');
  assert.equal(await page.locator('#postcode').inputValue(),'');
  if(path.includes(city))assert.match(await page.locator('.area-hint').innerText(),/České Budějovice/);
 }
 const pathOf=u=>u.pathname+u.search+u.hash;
 for(const lang of ['/','/en/']){
  await clearance(lang+'?qa=1','flat','15');
  await clearance(lang+'?qa=1&service=item&size=1','item','1');
 }
 await page.goto(site+'/lokalni/vyklizeni/'+city+'?qa=1');
 const direct=new URL(await page.locator('.cta a').first().getAttribute('href'));
 assert.equal(direct.hostname,'vyklizeni.zvladnem.to');
 assert.equal(direct.searchParams.get('locality'),city);
 await clearance(pathOf(direct),'flat','15');
 await page.goto(site+'/home.html?qa=1&locality='+city+'&service=house&size=36&rooms=2&phone=TEST&address=TEST');
 const card=async selector=>new URL(await page.locator(selector).evaluate(a=>a.href));
 await page.waitForFunction(id=>new URL(document.querySelector('[data-service-link=clearance]').href).searchParams.get('locality')===id,city,{timeout:5000});
 const clear=await card('[data-service-link=clearance]'),move=await card('[data-service-link=moving]'),language=await card('[data-language-switch]');
 for(const url of [clear,move,language]){
  assert.equal(url.searchParams.get('locality'),city);
  assert.equal(url.searchParams.get('qa'),'1');
  assert.doesNotMatch(url.href,/phone|address|TEST/);
 }
 assert.equal(clear.searchParams.has('rooms'),false);
 assert.equal(move.searchParams.get('rooms'),'2');
 assert.equal(move.searchParams.has('service')||move.searchParams.has('size'),false);
 assert.equal(language.searchParams.get('service'),'house');
 await clearance(pathOf(clear),'house','36');
 const english=await card('[data-language-switch]');
 assert.equal(english.pathname,'/en/');
 await clearance(pathOf(english),'house','36');
 console.log('PASS TEST generic clearance defaults to flat, explicit item, ČB and CZ/EN hub presets');
}
