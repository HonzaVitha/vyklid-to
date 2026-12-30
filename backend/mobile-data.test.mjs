import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {gzipSync,gunzipSync} from 'node:zlib';
import {streetIndex,roadBands} from '../tools/mobile-data.mjs';
import {network,roadRouter} from '../road-worker.js';
import {lookup} from '../address-book.js';

function snapshot(folder,prefix=''){
 const root=new URL('../tools/'+folder+'/',import.meta.url);
 return Buffer.concat(readdirSync(root).filter(name=>name.startsWith(prefix)&&name.endsWith('.part')).sort().map(name=>readFileSync(new URL(name,root))));
}

test('TEST compact local address index preserves RÚIAN IDs and never sends typed text',async t=>{
 const files=JSON.parse(gunzipSync(snapshot('ruian')));
 const original=files['index.json'],compact=streetIndex(original);
 let id=0;
 for(const [city,zip,...streets] of JSON.parse(compact)){
  for(const street of streets)assert.deepEqual([street,city,zip],original[id++]);
 }
 assert.equal(id,original.length);
 const binary=gzipSync(compact);
 assert.ok(binary.length<600000);
 const requests=[];
 t.mock.method(globalThis,'fetch',async(path,options)=>{
  assert.deepEqual(options,{referrerPolicy:'no-referrer',credentials:'omit',cache:'force-cache',redirect:'error'});
  assert.match(path,/^\/assets\/ruian-20261130\/(streets-v1\.(bin|json)|\d+\.json)$/);
  const name=path.split('/').pop();requests.push(name);
  if(name==='streets-v1.bin')return new Response(binary);
  if(name==='streets-v1.json')return new Response(compact);
  return Response.json(files[name]);
 });
 for(const text of ['','Tr','123'])assert.deepEqual(await lookup(text),[]);
 assert.deepEqual(requests,[]);
 assert.deepEqual(await lookup('Třeboň',()=>false),[]);
 assert.deepEqual(requests,['streets-v1.bin']);
 const found=await lookup('Masarykovo namesti 1 Trebon');
 assert.equal(found[0].address,'Masarykovo nám. 1, Třeboň, 37901');
 assert.deepEqual(await lookup('Masarykovo náměstí 1 Třeboň'),found);
 assert.equal((await lookup('Vaclavske namesti Praha 1'))[0].zip,'11000');
 assert.equal(requests.filter(name=>name.startsWith('streets')).length,1);
});

test('TEST partial Czech graph equals the full graph, including stops, automatic expansion and cache reuse',async()=>{
 const packed=snapshot('roads','map'),bytes=gunzipSync(packed);
 const {manifest,data}=roadBands(bytes),full=network(bytes);
 assert.ok(data.reduce((sum,b)=>sum+b.length,0)<packed.length*1.02);
 const downloaded=new Set();
 const piecewise=roadRouter(manifest,async i=>{
  assert.ok(!downloaded.has(i),'same road band fetched twice');
  downloaded.add(i);
  return gunzipSync(data[i]);
 });
 const trebon=[146766,233168],praha=[148538,208689],cb=[151192,233161],tabor=[146947,223960];
 const trips=[
  [[praha,[148373,208916]],3,5],
  [[trebon,cb],27,24],
  // This route reaches the edge of its initial seven bands before the
  // final stop. The router must expand the network before returning.
  [[trebon,cb,tabor,praha],181,136],
  [[trebon,praha],142,104],
  [[trebon,cb,praha],176,127],
  [[[164395,213977],[94032,220372]],460,254]
 ];
 for(const [points,km,minutes] of trips){
  const route=await piecewise(points);
  assert.deepEqual(route,full(points));
  assert.equal(route.km,km);assert.equal(route.minutes,minutes);
  if(km===181)assert.ok(downloaded.size>7&&downloaded.size<manifest.parts.length);
  if(km===3)assert.ok([...downloaded].reduce((s,i)=>s+data[i].length,0)<packed.length/4);
 }
 const broken=roadRouter(manifest,async()=>new Uint8Array());
 await assert.rejects(broken([praha,cb]),/Incomplete road band/);
});
