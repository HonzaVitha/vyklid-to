import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_PRICE_LIST,vehiclePlan,estimate} from '../pricing.js';
test('TEST automatic vehicle compares all trips, both rates and capacity boundaries',()=>{
 const list=structuredClone(DEFAULT_PRICE_LIST),m=list.config.moving;
 Object.assign(m,{helperHourly:0,roomVolume:8,smallCapacity:14,largeCapacity:32,smallKm:15,largeKm:15,roundTrip:2});
 assert.equal(vehiclePlan(1,20,list).vehicle,'van');
 assert.deepEqual(vehiclePlan(2,20,list),{volume:16,vehicle:'large',trips:1,transport:600});
 m.largeKm=30;
 assert.equal(vehiclePlan(2,20,list).vehicle,'large');
 m.largeKm=31;
 assert.equal(vehiclePlan(2,20,list).vehicle,'van');
 assert.equal(vehiclePlan(2,null,list).vehicle,'van');
 assert.equal(vehiclePlan(2,0,list).vehicle,'large');
 assert.equal(vehiclePlan(2,20,list,'large').vehicle,'large');
 for(let rooms=1;rooms<=20;rooms++)for(const km of [0,null,0.5,20,1500]){
  const p=vehiclePlan(rooms,km,list),a={floor:0,lift:0};
  const quote=vehicle=>estimate({rooms,km,service:'moving',vehicle,from:a,to:a},list);
  for(const key of ['min_czk','max_czk'])assert.equal(quote(p.vehicle)[key],Math.min(quote('van')[key],quote('large')[key]));
 }
 m.roomVolume=1.1;m.smallCapacity=3.3;
 assert.equal(vehiclePlan(3,10,list,'van').trips,1);
});
import {clearancePlan,clearanceBreakdown} from '../pricing.js';
test('TEST clearance uses configured volume, fill, capacities and rates without a second transport fee',()=>{
 const list=structuredClone(DEFAULT_PRICE_LIST),{moving:m,clearance:c}=list.config;
 m.smallKm=15;m.largeKm=15;c.targetAfterVoucher=0;
 const flat={service:'flat',size:15,fill:1,floor:0,elevator:'none',carry:0};
 assert.deepEqual(clearancePlan(flat,list),{volume:15,trips:1,vehicle:'large'});
 assert.deepEqual(clearancePlan({...flat,fill:.65},list),{volume:9.75,trips:1,vehicle:'van'});
 assert.equal(clearancePlan({...flat,quote_mode:'manual_photos'},list),null);
 assert.equal(clearancePlan({service:'moving'},list),null);
 const q=estimate(flat,list);
 m.largeKm=44;
 assert.deepEqual(clearancePlan(flat,list),{volume:15,trips:2,vehicle:'van'});
 assert.ok(estimate(flat,list).min_czk>q.min_czk);
 c.volumes.flat[2]=28;c.fill[2]=150;m.smallCapacity=14;m.largeCapacity=42;
 assert.deepEqual(clearancePlan(flat,list),{volume:42,trips:1,vehicle:'large'});
 m.largeKm=70;assert.equal(clearancePlan(flat,list).vehicle,'large');
 m.largeKm=71;assert.equal(clearancePlan(flat,list).vehicle,'van');
});
test('TEST moving charges driver by km, second worker by minutes both ways per trip',()=>{
 const list=DEFAULT_PRICE_LIST,m=list.config.moving;
 assert.deepEqual([m.hourly,m.smallKm,m.largeKm,m.helperHourly,m.roomLargeLift],[1400,17,25,500,10]);
 assert.equal(vehiclePlan(2,60,list,'van',60).transport,(60*17+500)*4);
 assert.equal(vehiclePlan(2,60,list,'large',60).transport,(60*25+500)*2);
 assert.equal(vehiclePlan(2,60,list,'auto',60).vehicle,'large');
 const a={floor:0,lift:0},x={service:'moving',rooms:1,vehicle:'van',km:60,minutes:60,from:a,to:a};
 const q=estimate(x,list);
 // 1000 + 1400 + 2 * (60*17 + 500) = 5440
 assert.deepEqual([q.min_czk,q.max_czk],[4900,7100]);
 assert.equal(estimate({...x,from:{floor:2,lift:2}},list).min_czk,5100);
 assert.throws(()=>estimate({...x,minutes:-1},list));
 const changed=structuredClone(list);changed.config.moving.largeKm=36;
 assert.equal(vehiclePlan(2,60,changed,'auto',60).vehicle,'large');
 assert.equal(vehiclePlan(2,60,changed,'auto',25).vehicle,'large');
 changed.config.moving.largeKm=39;
 assert.equal(vehiclePlan(2,60,changed,'auto',25).vehicle,'van');
});
test('TEST four agreed clearance examples and per-trip disposal model',()=>{
 for(const [service,size,volume,hours,vehicle,trips,driver,helper,total] of [
  ['flat',10,10,2,'van',1,340,250,6490],['flat',15,15,3,'large',1,500,250,9100],
  ['flat',20,20,4,'large',1,500,250,11550],['house',36,36,6,'large',2,1000,500,18700]
 ]){
  const x={service,size,fill:1,floor:0,elevator:'none',carry:0};
  const p=clearanceBreakdown(x);
  assert.equal(Math.round(p.total*.9),volume*699);
  assert.equal(p.volumeAdjustment+p.components,p.total);
  assert.deepEqual([p.volume,p.hours,p.labor,p.vehicle,p.trips,p.driver,p.helper,p.disposal,p.components],[volume,hours,1200*hours,vehicle,trips,driver,helper,250*volume,total]);
 }
});
test('TEST moving and clearance crew rates are independent even with stairs',()=>{
 const list=structuredClone(DEFAULT_PRICE_LIST);
 const x={service:'item',size:4,fill:1,floor:2,elevator:'none',carry:0};
 const ground={floor:0,lift:0},job={service:'moving',rooms:2,vehicle:'large',km:0,from:ground,to:ground};
 assert.equal(list.config.clearance.hourly,1200);
 const before=clearanceBreakdown(x,list);
 list.config.moving.hourly=1700;
 assert.deepEqual(clearanceBreakdown(x,list),before);
 const quote=estimate(job,list);
 list.config.clearance.hourly=1300;
 assert.deepEqual(estimate(job,list),quote);
 assert.ok(clearanceBreakdown(x,list).labor>before.labor);
});
