import test from 'node:test';
import assert from 'node:assert/strict';
import {estimate,MOVING_ROOM_RATES,roomMovingEstimate} from '../pricing.js';

const ground={floor:0,lift:0};
const job={service:'moving',rooms:3,vehicle:'van',km:0,from:ground,to:ground};
const exact={...MOVING_ROOM_RATES,crewHourly:1200,vanKm:18,largeKm:28,baseFee:0,minimum:0,lowerFactor:1,upperFactor:1,roomVolume:1};
const quote=(changes={})=>roomMovingEstimate({...job,...changes},exact).min_czk;

test('TEST: one room equals one hour of a two person crew, independent of furnishing',()=>{
 assert.equal(quote({rooms:1}),1200);
 assert.equal(quote({rooms:3,fill:2}),3600);
 assert.equal(quote({rooms:3,fill:0}),3600);
 assert.equal(quote({rooms:4}),4800);
});
test('TEST: both endpoints, floors and lift change only the relevant half of work',()=>{
 assert.equal(quote({from:{floor:3,lift:0}}),4700);
 assert.equal(quote({to:{floor:3,lift:0}}),4700);
 assert.equal(quote({from:{floor:3,lift:0},to:{floor:3,lift:0}}),5800);
 assert.equal(quote({from:{floor:3,lift:1}}),4200);
 assert.equal(quote({from:{floor:3,lift:2}}),3600);
 assert.equal(quote({from:{floor:-2,lift:0}}),4400);
});
test('TEST: car and distance separately affect transport and unknown route is labelled',()=>{
 assert.equal(quote({km:20}),4400);
 assert.equal(quote({km:20,vehicle:'large'}),4800);
 assert.equal(estimate({...job,km:null}).transport_excluded,true);
 assert.equal(estimate({...job,km:0}).transport_excluded,undefined);
 assert.ok(estimate({...job,km:20,rooms:3,vehicle:'large'}).min_czk<estimate({...job,km:20,rooms:3,vehicle:'van'}).min_czk);
});
test('TEST: validates count, access and vehicle and preserves historical format',()=>{
 for(const bad of [{rooms:0},{rooms:21},{rooms:1.5},{rooms:'3'},{rooms:null},{vehicle:'wrong'},{km:-1},{km:1501},{from:{floor:11,lift:0}},{to:{floor:1,lift:3}}]){
  assert.throws(()=>estimate({...job,...bad}));
 }
 assert.equal(estimate({service:'moving',size:2,fill:1,km:0,from:ground,to:ground}).pricing_version,'moving-v1');
 assert.equal(estimate(job).pricing_version,'moving-rooms-v3');
});
test('TEST: displayed examples match standard moving calculator',()=>{
 assert.deepEqual([1,2,3].map(rooms=>{const q=estimate({...job,rooms,km:20});return [q.min_czk,q.max_czk]}),[[2500,3200],[3600,5100],[4300,6200]]);
});

