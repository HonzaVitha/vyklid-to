import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {gunzipSync,gzipSync} from 'node:zlib';
import {streetIndex} from '../tools/mobile-data.mjs';
import {lookup} from '../address-book.js';

test('TEST orientation numbers outrank prefixes across Prague districts and preserve road coordinate IDs',async t=>{
 const root=new URL('../tools/ruian/',import.meta.url);
 const parts=readdirSync(root).filter(name=>name.endsWith('.part')).sort();
 const data=JSON.parse(gunzipSync(Buffer.concat(parts.map(name=>readFileSync(new URL(name,root))))));
 const streets=streetIndex(data['index.json']);
 t.mock.method(globalThis,'fetch',async path=>{
  assert.match(path,/^\/assets\/ruian-20261130\/(streets-v1\.(bin|json)|\d+\.json)$/);
  const name=path.split('/').pop();
  if(name==='streets-v1.bin')return new Response(gzipSync(streets));
  if(name==='streets-v1.json')return new Response(streets);
  return Response.json(data[name]);
 });
 for(const [query,street,house,district,zip] of [
  ['Seifertova 10 Praha','Seifertova','2871/10','Žižkov, Praha 3','13000'],
  ['Vinohradská 12 Praha','Vinohradská','1409/12','Vinohrady, Praha 2','12000'],
  ['Korunní 5 Praha','Korunní','716/5','Vinohrady, Praha 2','12000'],
  ['Praha 2, Korunni 5','Korunní','716/5','Vinohrady, Praha 2','12000'],
  ['Seifertova 2871 / 10 Praha 3','Seifertova','2871/10','Žižkov, Praha 3','13000'],
  ['Seifertova 12A Praha','Seifertova','2919/12a','Žižkov, Praha 3','13000'],
  ['Masarykovo namesti 1 Trebon','Masarykovo nám.','1','Třeboň','37901']
 ]){
  const [first]=await lookup(query);
  assert.equal(first?.address,street+' '+house+', '+district+', '+zip,query);
  assert.equal(first.exact,true);assert.equal(first.zip,zip);
  assert.deepEqual(data['index.json'][first.group],[street,district,zip]);
  assert.equal(data[Math.floor(first.group/256)+'.json'][first.group%256][first.index],house);
 }
 assert.equal((await lookup('Vaclavske namesti Praha 1'))[0].zip,'11000');
 assert.deepEqual(await lookup('Seifertova 10 Praha',()=>false),[]);
});
