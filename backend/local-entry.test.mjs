import test from 'node:test';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {lookup,areaPreset,roomPreset} from '../address-book.js';
import areas from './areas.json' with {type:'json'};
import {streetIndex} from '../tools/mobile-data.mjs';

const names=Object.fromEntries(areas.map(a=>[a.id,a.name]));
const preference=query=>areaPreset(new URLSearchParams(query),names);

test('TEST all public locality slugs allow only a verified name, never a customer address',()=>{
 for(const {id,name} of areas){
  assert.deepEqual(preference('qa=1&locality='+id+'&from=TEST&postcode=99999&phone=TEST'),{id,name});
 }
 for(const invalid of ['','not-a-city','constructor','__proto__','trebon&locality=tabor','Praha 2','<b>TEST</b>','../trebon']){
  assert.equal(preference('locality='+invalid),null);
 }
});

test('TEST simple moving links restore only valid room counts in Czech and English',()=>{
 for(const path of ['/stehovani','/en/stehovani']){
  const url=new URL('https://stehovani.zvladnem.to'+path+'?locality=trebon&rooms=3&firma=1&qa=1#rozsah');
  assert.equal(roomPreset(url.searchParams),'3');
  assert.deepEqual(areaPreset(url.searchParams,names),{id:'trebon',name:'Třeboň'});
 }
 for(const rooms of ['1','2','5','10','20'])assert.equal(roomPreset(new URLSearchParams({rooms})),rooms);
 for(const rooms of ['','0','21','03','2.1','-1','2&rooms=3','2&vehicle=van','2&km=20','2&f1=3','2&size=1']){
  assert.equal(roomPreset(new URLSearchParams('rooms='+rooms)),null);
 }
});

test('TEST prefer a selected town or Prague district without blocking other addresses or transmitting the query',async t=>{
 const group=[
  ['Husova','Tábor','39001'],['Husova','Třeboň','37901'],
  ['Husova','Staré Město, Praha 1','11000'],['Husova','Vinohrady, Praha 2','12000'],
  ['Husova','Chodov, Praha 4','14900']
 ];
 const streets=streetIndex(group);
 t.mock.method(globalThis,'fetch',async path=>{
  if(path==='/assets/ruian-20261130/streets-v1.bin')return new Response(gzipSync(streets));
  if(path==='/assets/ruian-20261130/streets-v1.json')return new Response(streets);
  assert.equal(path,'/assets/ruian-20261130/0.json');
  return Response.json([['110/1','20/2'],['1','21'],['1'],['1'],['1']]);
 });
 async function first(query,id){
  const [row]=await lookup(query,()=>true,preference('locality='+id));
  return row;
 }
 assert.equal((await first('Husova 1','trebon')).address,'Husova 1, Třeboň, 37901');
 assert.equal((await first('Husova 1 Tábor','trebon')).zip,'39001');
 assert.equal((await first('Husova 2','trebon')).zip,'39001');
 assert.equal((await first('Husova 1','praha-1')).zip,'11000');
 assert.equal((await first('Husova 1','praha-vinohrady')).zip,'12000');
 assert.equal((await first('Husova 1','praha-11')).zip,'14900');
 assert.equal((await lookup('Husova 1'))[0].zip,'39001');
});
