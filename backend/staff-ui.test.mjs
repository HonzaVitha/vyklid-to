import test from 'node:test';
import assert from 'node:assert/strict';
import {Script} from 'node:vm';
import {STAFF_JS} from './staff-ui.mjs';

test('TEST protected staff browser script runs standalone without Worker bundler helpers', async()=>{
 const script=new Script(STAFF_JS,{filename:'staff.js'});
 for(const role of ['admin','partner']){
  class Element {
   constructor(){this.textContent='';this.children=[];}
   append(child){this.children.push(child);}
   replaceChildren(){this.children=[];}
   addEventListener(){}
  }
  const elements=Object.fromEntries(['title','nav','status','content'].map(id=>[id,new Element()]));
  const calls=[];
  const data={me:{role},partners:{partners:[]},inquiries:{inquiries:[]},jobs:{jobs:[]}};
  const fetch=async path=>{const key=path.replace('/api/portal/','');calls.push(key);assert.ok(key in data);return Response.json(data[key]);};
  script.runInNewContext({document:{getElementById:id=>elements[id],createElement:()=>new Element()},location:{hash:''},fetch});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(elements.title.textContent,role==='admin'?'Administrace':'Moje zakázky');
  assert.equal(elements.status.textContent,'Aktuální údaje ze systému.');
  assert.deepEqual(calls,role==='admin'?['me','partners','inquiries']:['me','jobs']);
  assert.deepEqual(elements.nav.children.map(x=>x.textContent),role==='admin'?['Poptávky','Karanténa','Zakázky','Dodavatelé','Provize','Provoz a měření','E-mailové kontakty','E-mailové kampaně']:['Zakázky','Provize']);
 }
});
