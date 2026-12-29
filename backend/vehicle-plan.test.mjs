import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_PRICE_LIST,vehiclePlan,estimate} from '../pricing.js';
test('TEST automatic vehicle compares all trips, both rates and capacity boundaries',()=>{
 const list=structuredClone(DEFAULT_PRICE_LIST),m=list.config.moving;
 Object.assign(m,{roomVolume:8,smallCapacity:14,largeCapacity:32,smallKm:15,largeKm:15,roundTrip:2});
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
import {clearancePlan} from '../pricing.js';
test('TEST clearance uses configured volume, fill, capacities and rates without a second transport fee',()=>{
 const list=structuredClone(DEFAULT_PRICE_LIST),{moving:m,clearance:c}=list.config;
 const flat={service:'flat',size:15,fill:1,floor:0,elevator:'none',carry:0};
 assert.deepEqual(clearancePlan(flat,list),{volume:15,trips:1,vehicle:'large'});
 assert.deepEqual(clearancePlan({...flat,fill:.65},list),{volume:9.75,trips:1,vehicle:'van'});
 assert.equal(clearancePlan({...flat,quote_mode:'manual_photos'},list),null);
 assert.equal(clearancePlan({service:'moving'},list),null);
 const q=estimate(flat,list);
 m.largeKm=31;
 assert.deepEqual(clearancePlan(flat,list),{volume:15,trips:2,vehicle:'van'});
 assert.deepEqual(estimate(flat,list),q);
 c.volumes.flat[2]=28;c.fill[2]=150;m.smallCapacity=14;m.largeCapacity=42;
 assert.deepEqual(clearancePlan(flat,list),{volume:42,trips:1,vehicle:'large'});
 m.largeKm=45;assert.equal(clearancePlan(flat,list).vehicle,'large');
 m.largeKm=46;assert.equal(clearancePlan(flat,list).vehicle,'van');
});
