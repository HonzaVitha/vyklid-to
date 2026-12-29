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
  const parts=c.base+c.hours[service][index]*m.hourly+Math.min(a*(c.haulKm*m.smallKm+helper),b*(c.haulKm*m.largeKm+helper))*m.roundTrip+volume*c.rate;
  const total=['flat','house'].includes(service)?Math.max(parts,Math.round(c.targetAfterVoucher*volume/.9)):parts;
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
