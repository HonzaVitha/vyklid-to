import assert from 'node:assert/strict';
import {estimate} from '../pricing.js';
export async function testClearance(page,list){
 const output=page.locator('#clearance-plan'),{moving:m,clearance:c}=list.config;
 for(const [service,index,fill] of [['item',2,1],['flat',2,.65],['flat',2,1],['house',3,1],['house',3,2],['cellar',3,1]]){
  await page.locator('.option[data-type="'+service+'"]').click();
  const [size]=await page.locator('#volume').selectOption({index});
  if(service!=='item')await page.locator('#fill').selectOption(String(fill));
  const volume=c.volumes[service][index]*(service==='item'?1:c.fill[[.35,.65,1,1.5,2].indexOf(fill)]/100);
  const a=Math.ceil(Number((volume/m.smallCapacity).toFixed(10))),b=Math.ceil(Number((volume/m.largeCapacity).toFixed(10)));
  const diff=a*m.smallKm-b*m.largeKm,big=diff>1e-8||Math.abs(diff)<1e-8&&b<a;
  await output.waitFor({state:'visible',timeout:6000});
  assert.equal(await output.getAttribute('data-vehicle'),big?'large':'van');
  assert.equal(await output.getAttribute('data-trips'),String(big?b:a));
  const q=estimate({service,size:Number(size),fill,floor:0,elevator:'none',carry:0},list);
  assert.equal((await page.locator('#price').textContent()).replace(/\s/g,''),q.min_czk+'–'+q.max_czk+'Kč');
  console.log('TEST clearance '+service+' '+await output.innerText()+' '+q.min_czk+'–'+q.max_czk+' Kč');
 }
}
