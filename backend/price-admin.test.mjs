import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {DEFAULT_PRICING,DEFAULT_PRICE_LIST,estimate,validatePricing,suggestPhotoScope} from '../pricing.js';
import {activePricing} from './price-admin.mjs';
import {portal} from './portal.mjs';
import worker from './worker.mjs';
function database(t){
 const sql=new DatabaseSync(':memory:');t.after(()=>sql.close());
 for(const file of readdirSync(new URL('./migrations/',import.meta.url)).sort())sql.exec(readFileSync(new URL('./migrations/'+file,import.meta.url),'utf8'));
 return {sql,prepare(query){let args=[];const stmt={bind(...v){args=v;return stmt;},first:async()=>sql.prepare(query).get(...args)||null,run:async()=>({meta:{changes:Number(sql.prepare(query).run(...args).changes)}})};return stmt;}};
}
const admin={role:'admin',subject:'TEST-admin'},partner={role:'partner',subject:'TEST-partner',partner_id:'TEST-partner'};
const req=(path,body,origin='https://test.example')=>new Request('https://test.example'+path,body===undefined?{}:{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)});
const moving=size=>({service:'moving',size,fill:1,km:20,from:{floor:0,lift:0},to:{floor:0,lift:0}});
const clearance={service:'flat',size:15,fill:1,floor:0,elevator:'none',carry:0};
test('TEST: current default prices and legacy input format',()=>{
 assert.deepEqual(estimate(moving(2)),{min_czk:5400,max_czk:7800,currency:'CZK',pricing_version:'moving-v1',binding:false,vat_status:'unconfirmed',availability:'unverified'});
 assert.deepEqual([estimate(clearance).min_czk,estimate(clearance).max_czk],[10500,14600]);
 assert.equal(validatePricing(DEFAULT_PRICING),DEFAULT_PRICING);
});
test('TEST: permission, origin, validation, audit, revision conflicts, public estimates and separate car rates',async t=>{
 const DB=database(t),env={DB};
 assert.deepEqual(await activePricing(DB),DEFAULT_PRICE_LIST);
 assert.equal((await portal(req('/api/portal/pricing'),env,partner)).status,403);
 assert.equal((await portal(req('/api/portal/pricing',{revision:0,config:DEFAULT_PRICING}),env,partner)).status,403);
 assert.equal((await portal(req('/api/portal/pricing',{revision:0,config:DEFAULT_PRICING},'https://evil.example'),env,admin)).status,403);
 const bad=structuredClone(DEFAULT_PRICING);bad.moving.largeCapacity=1;
 assert.equal((await portal(req('/api/portal/pricing',{revision:0,config:bad}),env,admin)).status,400);
 bad.moving.largeCapacity=32;bad.moving.smallKm=-2;
 assert.equal((await portal(req('/api/portal/pricing',{revision:0,config:bad}),env,admin)).status,400);
 assert.equal(DB.sql.prepare('SELECT count(*) n FROM price_lists').get().n,0);
 const config=structuredClone(DEFAULT_PRICING);config.moving.smallKm=25;config.moving.largeKm=40;config.clearance.rate=1000;
 const changed=await portal(req('/api/portal/pricing',{revision:0,config}),env,admin);
 assert.equal(changed.status,201);const latest=await changed.json();assert.equal(latest.revision,1);
 assert.equal(DB.sql.prepare('SELECT actor_subject FROM price_lists').get().actor_subject,'TEST-admin');
 const publicRes=await worker.fetch(req('/api/pricing?v=2'),env);assert.equal(publicRes.headers.get('Cache-Control'),'no-store');assert.deepEqual(await publicRes.json(),latest);
 const previous=await (await worker.fetch(req('/api/pricing'),env)).json();
 assert.equal(previous.config.clearance.targetAfterVoucher,699);
 assert.equal(Object.hasOwn(previous.config.clearance,'volumeRate'),false);
 for(const scope of [moving(1),moving(3),clearance]){
  const res=await worker.fetch(req('/api/estimate',scope),env);assert.equal(res.status,200);assert.deepEqual(await res.json(),estimate(scope,latest));assert.ok(estimate(scope,latest).min_czk>estimate(scope).min_czk);
 }
 assert.equal(estimate(moving(1),latest).min_czk,4700);
 assert.equal(estimate(moving(3),latest).min_czk,8300);
 assert.equal(estimate(clearance,latest).min_czk,18600);
 assert.equal((await portal(req('/api/portal/pricing',{revision:0,config:DEFAULT_PRICING}),env,admin)).status,409);
 config.clearance.volumes.flat[2]=30;
 assert.equal((await portal(req('/api/portal/pricing',{revision:1,config}),env,admin)).status,201);
 assert.equal(DB.sql.prepare('SELECT count(*) n FROM price_lists').get().n,2);
 assert.equal(estimate(clearance,await activePricing(DB)).min_czk,32100);
 assert.ok(suggestPhotoScope('flat',25,await activePricing(DB)).volume_m3>=25);
});
test('TEST: a database failure never silently displays default tariff',async()=>{
 const DB={prepare(){throw Error('offline')}};
 assert.equal((await worker.fetch(req('/api/pricing'),{DB})).status,503);
 assert.equal((await worker.fetch(req('/api/estimate',clearance),{DB})).status,503);
});

test('TEST: old audited revisions upgraded only on read, new room prices writable and shared',async t=>{
 const DB=database(t),env={DB};
 const old=structuredClone(DEFAULT_PRICING);
 for(const k of ['roomHours','roomVolume','roomStairs','roomSmallLift','roomLargeLift'])delete old.moving[k];
 delete old.clearance.hourly;old.moving.hourly=950;old.moving.smallKm=19;old.moving.volumes[1]=7;
 const json=JSON.stringify(old);
 DB.sql.prepare('INSERT INTO price_lists(revision,config_json,actor_subject) VALUES(?,?,?)').run(1,json,'TEST-admin');
 const projected=await activePricing(DB);
 assert.equal(projected.config.clearance.hourly,950);assert.equal(projected.revision,1);assert.equal(projected.config.moving.hourly,950);
 assert.equal(projected.config.moving.smallKm,19);assert.equal(projected.config.moving.roomVolume,7);
 assert.equal(projected.config.moving.roomHours,1);assert.equal(projected.config.moving.roomSmallLift,10);
 assert.equal(projected.config.moving.roomLargeLift,0);
 assert.equal(DB.sql.prepare('SELECT config_json FROM price_lists WHERE revision=1').get().config_json,json);
 const scope={service:'moving',rooms:2,vehicle:'van',km:20,from:{floor:3,lift:0},to:{floor:4,lift:1}};
 const before=estimate(scope,projected);
 const updated=structuredClone(projected.config);
 Object.assign(updated.moving,{roomHours:1.5,roomVolume:6,roomStairs:30,roomSmallLift:12,roomLargeLift:2,hourly:1000,smallKm:25,largeKm:40});
 updated.clearance.rate=1000;
 const partial=structuredClone(updated);delete partial.moving.roomHours;
 assert.equal((await portal(req('/api/portal/pricing',{revision:1,config:partial}),env,admin)).status,400);
 const invalid=structuredClone(updated);invalid.moving.roomHours=0;
 assert.equal((await portal(req('/api/portal/pricing',{revision:1,config:invalid}),env,admin)).status,400);
 assert.equal((await portal(req('/api/portal/pricing',{revision:1,config:updated}),env,admin)).status,201);
 const list=await activePricing(DB);
 assert.equal(list.revision,2);
 for(const x of [scope,{...scope,vehicle:'large',to:{floor:4,lift:2}},clearance]){
  const res=await worker.fetch(req('/api/estimate',x),env);assert.equal(res.status,200);assert.deepEqual(await res.json(),estimate(x,list));
 }
 assert.ok(estimate(scope,list).min_czk>before.min_czk);
 assert.equal(estimate(scope,list).pricing_version,'moving-rooms-v4-r2');
 assert.equal(DB.sql.prepare('SELECT config_json FROM price_lists WHERE revision=1').get().config_json,json);
 assert.equal(DB.sql.prepare('SELECT count(*) n FROM price_lists').get().n,2);
});

test('TEST ordinary volume tariff is independent of vouchers, historic targets are read-only',async t=>{
 const DB=database(t);
 const old=structuredClone(DEFAULT_PRICING);
 delete old.clearance.volumeRate;
 old.clearance.targetAfterVoucher=699;
 const json=JSON.stringify(old);
 DB.sql.prepare('INSERT INTO price_lists(revision,config_json,actor_subject) VALUES(?,?,?)').run(1,json,'TEST-admin');
 const list=await activePricing(DB);
 assert.equal(list.config.clearance.volumeRate,776.6667);
 assert.equal(DB.sql.prepare('SELECT config_json FROM price_lists').get().config_json,json);
 const {clearanceBreakdown,voucherPrice}=await import('../pricing.js');
 for(const service of ['flat','house'])for(const size of list.config.clearance.volumes[service])for(const fill of [.35,.65,1,1.5,2]){
  const x={...clearance,service,size,fill};
  const p=clearanceBreakdown(x,list);
  assert.equal(p.standard,Math.round(p.volume*699/.9));
  assert.deepEqual(clearanceBreakdown({...x,voucher_code:'DEKUJEME10'},list),p);
 }
 const p=clearanceBreakdown(clearance,list);
 assert.deepEqual([p.components,p.total,voucherPrice(p.total)],[9100,11650,10485]);
 list.config.clearance.volumeRate=650;
 assert.equal(clearanceBreakdown(clearance,list).total,9750);
 list.config.clearance.volumeRate=0;
 assert.equal(clearanceBreakdown(clearance,list).total,p.components);
});
