import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanJpeg,normalizePhotos} from './photos.mjs';
import {TEST_JPEG} from './test-photo-fixture.mjs';
import {mapyRequest,mapyResult,fetchMapy,mapyReady} from './mapy.mjs';
import {metricEvent,METRICS_POLICY} from './metrics.mjs';
import {readFileSync} from 'node:fs';
import {englishHtml} from '../tools/english.mjs';
const binary=atob(TEST_JPEG);
test('JPEG photos are structurally checked, metadata is discarded, unrelated formats and appended data are rejected',()=>{
 const cleaned=cleanJpeg(TEST_JPEG);assert.ok(cleaned.length<TEST_JPEG.length);
 assert.equal(atob(cleaned).slice(0,2),'\xff\xd8');
 assert.equal(atob(cleaned).slice(-2),'\xff\xd9');
 const tagged=btoa(binary.slice(0,2)+'\xff\xe1\x00\x0a'+'SECRET12'+binary.slice(2));
 assert.equal(cleanJpeg(tagged),cleaned);
 assert.throws(()=>cleanJpeg(btoa(binary+'<script>')));
 assert.throws(()=>cleanJpeg(btoa('<svg onload=alert(1)>')));
 assert.throws(()=>cleanJpeg(btoa(binary.slice(0,-2))));
 assert.throws(()=>normalizePhotos([TEST_JPEG],false));
 assert.equal(normalizePhotos(Array(10).fill(TEST_JPEG),true).length,10);
 assert.throws(()=>normalizePhotos(Array(11).fill(TEST_JPEG),true));
 assert.deepEqual(normalizePhotos([TEST_JPEG],true),[cleaned]);
 assert.deepEqual(normalizePhotos(undefined,false),[]);
});
test('Mapy.com proxy uses documented endpoints, private key header and only bounded regional fields',async()=>{
 assert.equal(mapyReady({}),false);
 assert.throws(()=>mapyRequest('suggest',{query:'Třeboň'}));
 assert.throws(()=>mapyRequest('suggest',{query:'abc',mapy_requested:true}));
 const input={query:'Třeboň',mapy_requested:true,language:'cs',phone:'do not send'};
 let calls=0;
 const r=await fetchMapy('suggest',input,{MAPY_API_KEY:'unit-key'},async(url,options)=>{
  calls++;assert.equal(url.origin,'https://api.mapy.com');assert.equal(url.pathname,'/v1/suggest');assert.equal(url.searchParams.get('locality'),'cz');assert.equal(url.searchParams.get('query'),'Třeboň');assert.equal(url.searchParams.has('phone'),false);assert.equal(url.searchParams.has('apikey'),false);assert.equal(options.headers['X-MAPY-API-KEY'],'unit-key');
  return Response.json({items:[{name:'Třeboň',location:'Česko',type:'regional.municipality',position:{lat:49.0,lon:14.77},extra:'private'},{name:'Bad',type:'poi',position:{lat:49,lon:14}},{name:'Wrong',type:'regional.address',position:{lat:0,lon:0}}]});
 });
 assert.equal(calls,1);assert.deepEqual(r.items,[{label:'Třeboň, Česko',position:{lat:49,lon:14.77},type:'regional.municipality'}]);
 const u=mapyRequest('route',{mapy_requested:true,from:{lon:14.77,lat:49},to:{lon:14.47,lat:48.98}});
 assert.equal(u.pathname,'/v1/routing/route');assert.equal(u.searchParams.get('routeType'),'car_fast');assert.equal(u.searchParams.get('start'),'14.77,49');
 assert.deepEqual(mapyResult('route',{length:24701}),{km:25,source:'Mapy.com',vehicle:'passenger_car',binding:false});
 assert.throws(()=>mapyResult('route',{length:10,routePoints:[{restricted:true}]}));
 assert.throws(()=>mapyResult('route',{length:Infinity}));
 assert.throws(()=>mapyRequest('route',{mapy_requested:true,from:{lon:0,lat:0},to:{lon:14.47,lat:48.98}}));
});
test('measurement accepts only explicit versioned first-party consent and never accepts client-created conversion',()=>{
 const good={analytics_consent:true,analytics_policy:METRICS_POLICY,event:'page_view',service:'moving',email:'not persisted'};
 assert.deepEqual(metricEvent(good),{event:'page_view',service:'moving'});
 for(const patch of [{analytics_consent:false},{analytics_policy:'old'},{event:'generate_lead'},{service:'https://example.com'},{event:'arbitrary'}])assert.equal(metricEvent({...good,...patch}),null);
});
test('new privacy disclosures are translated and customer forms no longer promise unavailable photo uploads',()=>{
 const privacy=englishHtml(readFileSync(new URL('../privacy.html',import.meta.url),'utf8'),'privacy.html');
 assert.match(privacy,/Optional photos/);assert.match(privacy,/Optional address and route search/);assert.match(privacy,/Optional aggregate measurement/);
 assert.doesNotMatch(privacy,/Doplňkové fotografie|Volitelné vyhledávání|Volitelné souhrnné/);
 for(const p of ['index.html','stehovani.html','jak-to-funguje.html'])assert.doesNotMatch(readFileSync(new URL('../'+p,import.meta.url),'utf8'),/zatím nelze k poptávce přes web přiložit/);
});

test('traffic attribution stores only an allowlisted category, never an arbitrary URL or term',async()=>{
 const {classifySource}=await import('../consent.js');
 const {sourceCategory,metricsReady}=await import('./metrics.mjs');
 assert.equal(classifySource('https://test.example/?utm_source=magazine&utm_campaign=private'), 'magazine');
 assert.equal(classifySource('https://test.example/','https://chatgpt.com/c/private'),'ai');
 assert.equal(classifySource('https://test.example/','https://www.seznam.cz/'),'seznam');
 assert.equal(classifySource('https://test.example/','https://www.google.cz/?q=private'),'google');
 assert.equal(classifySource('https://test.example/','https://advitha.cz/'),'advitha');
 assert.equal(classifySource('https://test.example/','https://magazin.calverdeneditorial.com/clanek.html'),'magazine');
 assert.equal(classifySource('https://test.example/?utm_medium=cpc'),'paid');
 assert.equal(sourceCategory('private@example.com'),'other');assert.equal(sourceCategory('magazine'),'magazine');
 assert.equal(metricsReady({METRICS_ENABLED:'true',DB:{},INTAKE_GUARD_SECRET:'test'}),true);
});
