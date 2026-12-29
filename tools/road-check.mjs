// Test addresses only. Never open the contact step or send an enquiry.
import {estimate} from '../pricing.js';
import assert from 'node:assert/strict';
export async function testRoad(p,list){
 const km=p.locator('[name=km]'),stops=p.locator('.route-stop');
 async function choose(sel,value){
  await p.locator(sel).last().fill(value);
  await p.locator('.adr-choice').first().click({timeout:20000});
 }
 async function verify(expected,vehicle='van'){
  await p.locator('.road-result[data-state="ready"]').waitFor({timeout:35000});
  assert.equal(Number(await km.inputValue()),expected);
  const minutes=Number(await km.getAttribute('data-minutes'));
  assert.equal(minutes,({142:104,176:127,181:136})[expected]);
  const x={minutes,service:'moving',rooms:2,vehicle,km:expected,from:{floor:3,lift:0},to:{floor:0,lift:0}};
  const q=estimate(x,list),wanted=q.min_czk+'–'+q.max_czk;
  await p.waitForFunction(w=>document.querySelector('#result').textContent.replace(/\s/g,'').includes(w),wanted,{timeout:10000});
  console.log('TEST route '+expected+' km '+minutes+' min '+vehicle+' '+wanted+' Kč revision '+list.revision);
 }
 await choose('[name=from]','Masarykovo namesti Trebon');
 await choose('[name=to]','Vaclavske namesti Praha 1');
 await verify(142);
 await p.locator('.route-add').click();assert.equal(await km.inputValue(),'');
 await choose('.route-stop input','Panska Ceske Budejovice');await verify(176);
 await p.locator('.route-add').click();assert.equal(await stops.count(),2);
 await choose('.route-stop input','Husovo namesti Tabor');await verify(181);
 await p.locator('[name=vehicle]').selectOption('large');await verify(181,'large');
 await stops.last().locator('.route-remove').click();await verify(176,'large');
 await stops.first().locator('.route-remove').click();await verify(142,'large');
 const vehicle=p.locator('[name=vehicle]'),rooms=p.locator('[name=rooms]');
 await vehicle.selectOption('auto');
 for(const count of [1,2,5,2]){
  await rooms.selectOption(String(count));
  const m=list.config.moving,volume=count*m.roomVolume;
  const small=Math.ceil(volume/m.smallCapacity),big=Math.ceil(volume/m.largeCapacity);
  const helper=104*m.helperHourly/60;
  const delta=small*(142*m.smallKm+helper)-big*(142*m.largeKm+helper);
  const chosen=delta>0||delta===0&&big<small?'large':'van';
  const info=p.locator('.vehicle-plan');
  assert.equal(await info.getAttribute('data-vehicle'),chosen);
  assert.equal(await info.getAttribute('data-trips'),String(chosen==='large'?big:small));
  const q=estimate({service:'moving',rooms:count,vehicle:chosen,km:142,minutes:104,from:{floor:3,lift:0},to:{floor:0,lift:0}},list);
  const wanted=q.min_czk+'–'+q.max_czk;
  await p.waitForFunction(w=>document.querySelector('#result').textContent.replace(/\s/g,'').includes(w),wanted,{timeout:10000});
  console.log('TEST auto '+count+' rooms '+await info.innerText()+' '+wanted+' Kč');
 }
 await p.locator('.route-add').click();await choose('.route-stop input','Panska Ceske Budejovice');
 await verify(176,await p.locator('.vehicle-plan').getAttribute('data-vehicle'));
}
