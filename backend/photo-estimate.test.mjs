import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {TEST_JPEG} from './test-photo-fixture.mjs';
import {cleanJpeg} from './photos.mjs';
import {photoRequest,parsePhotoAnswer,analyzePhotos,verifyPhotoEstimate,PHOTO_MODEL,photoEstimateReady} from './photo-estimate.mjs';
import {suggestPhotoScope,estimate} from '../pricing.js';
import worker from './worker.mjs';
import {englishHtml} from '../tools/english.mjs';
import {readFileSync} from 'node:fs';
const fixture=()=>({answer:'{"usable":true,"review":false,"low_m3":3,"high_m3":5}'});
const data={service:'moving',photos:[TEST_JPEG],photo_ai_consent:true,separate_views:false};
const env={PHOTO_ESTIMATE_ENABLED:'true',INTAKE_PROTECTION:'guard',INTAKE_GUARD_SECRET:'unit-only-32-characters-secret-here',DB:{prepare(q){assert.match(q,/FROM price_lists/);return {first:async()=>null}}},AI:{run:async()=>fixture()}};
test('TEST: AI requires feature flag, explicit consent, known service, clean photos and nonoverlapping views',()=>{
 assert.equal(photoEstimateReady(env),true);assert.equal(photoEstimateReady({...env,AI:null}),false);assert.equal(photoEstimateReady({...env,PHOTO_ESTIMATE_ENABLED:'false'}),false);
 assert.deepEqual(photoRequest(data),[cleanJpeg(TEST_JPEG)]);
 for(const patch of [{photo_ai_consent:false},{service:'clean'},{photos:[]},{photos:['invalid']},{photos:[TEST_JPEG,TEST_JPEG],separate_views:true},{photos:[TEST_JPEG,TEST_JPEG],separate_views:false}])assert.throws(()=>photoRequest({...data,...patch}));
});
test('TEST: unreliable and malformed model results cannot become a price',()=>{
 for(const answer of ['garbage','{"usable":true,"review":true,"low_m3":3,"high_m3":5}','{"usable":true,"review":false,"low_m3":0,"high_m3":7}','{"usable":true,"review":false,"low_m3":3,"high_m3":99}','{"usable":true,"review":false,"low_m3":"3","high_m3":5}','{"usable":true,"review":false,"low_m3":1,"high_m3":10}'])assert.throws(()=>parsePhotoAnswer({answer}));
 assert.deepEqual(parsePhotoAnswer(fixture()),{low_m3:3,high_m3:5});
});
test('TEST: both services use existing pricing scope, not AI-supplied prices; signed metadata cannot be forged',async()=>{
 for(const service of ['moving','item','flat','house','cellar']){
  let calls=0;
  const e={...env,AI:{run:async(model,input)=>{calls++;assert.equal(model,PHOTO_MODEL);assert.equal(input.image,'data:image/jpeg;base64,'+cleanJpeg(TEST_JPEG));assert.ok(input.question.includes('Never estimate prices'));assert.equal(input.phone,undefined);return fixture()}}};
  const r=await analyzePhotos({...data,service,phone:'do not send'},e);
  assert.equal(calls,1);assert.equal(r.binding,false);assert.ok(r.suggestion.volume_m3>=4);
  const scope={service,...r.suggestion,km:12,from:{floor:2,lift:0},to:{floor:0,lift:2},floor:2,elevator:'none',carry:1};
  const q=estimate(scope);assert.ok(q.min_czk>0&&q.max_czk>=q.min_czk);
  const meta=await verifyPhotoEstimate(r,service,[cleanJpeg(TEST_JPEG)],e);assert.equal(meta.method,'ai_photo_v1');assert.equal(meta.customer_confirmed,true);
  await assert.rejects(verifyPhotoEstimate({...r,high_m3:6},service,[cleanJpeg(TEST_JPEG)],e));
  await assert.rejects(verifyPhotoEstimate(r,service,[],e));
 }
 assert.equal(suggestPhotoScope('item',9),null);assert.equal(suggestPhotoScope('moving',61),null);
});
test('TEST: Worker checks origin, flag, consent, rate budget and real model errors',async t=>{
 const sql=new DatabaseSync(':memory:');t.after(()=>sql.close());
 sql.exec("CREATE TABLE intake_rate_limits(bucket TEXT PRIMARY KEY,count INTEGER,expires_at TEXT)");
 sql.exec(readFileSync(new URL('./migrations/0106_price_lists.sql',import.meta.url),'utf8'));
 const DB={prepare(q){return {first:async()=>sql.prepare(q).get(),bind(...args){return {first:async()=>sql.prepare(q).get(...args)}}}}};let calls=0;
 const e={...env,DB,AI:{run:async()=>{calls++;return fixture()}}};
 const req=(x,origin='https://test.example')=>new Request('https://test.example/api/photo-estimate',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','CF-Connecting-IP':'192.0.2.1'},body:JSON.stringify(x)});
 assert.equal((await worker.fetch(req(data,'https://attacker.example'),e,{})).status,403);
 assert.equal((await worker.fetch(req(data),{...e,PHOTO_ESTIMATE_ENABLED:'false'},{})).status,503);
 assert.equal((await worker.fetch(req({...data,photo_ai_consent:false}),e,{})).status,400);assert.equal(calls,0);
 for(let i=0;i<4;i++){const res=await worker.fetch(req(data),e,{});assert.equal(res.status,200);assert.equal((await res.json()).binding,false)}
 assert.equal((await worker.fetch(req(data),e,{})).status,429);assert.equal(calls,4);
});
test('TEST: privacy disclosure is translated in both languages',()=>{
 const privacy=readFileSync(new URL('../privacy.html',import.meta.url),'utf8');
 assert.match(privacy,/Volitelné nacenění pomocí AI/);
 assert.match(englishHtml(privacy,'privacy.html'),/Optional AI-assisted estimate/);
});

