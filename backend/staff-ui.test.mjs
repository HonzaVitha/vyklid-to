import test from 'node:test';
import assert from 'node:assert/strict';
import {Script} from 'node:vm';
import {STAFF_JS} from './staff-ui.mjs';

test('TEST protected staff browser script runs standalone without Worker bundler helpers', async()=>{
 const script=new Script(STAFF_JS,{filename:'staff.js'});
 for(const role of ['admin','partner'])for(const hash of ['','#review']){
  const firstSection=role==='admin'?(hash?'review':'inquiries'):'jobs';
  class Element {
   constructor(){this.textContent='';this.children=[];this.attributes={};}
   append(child){this.children.push(child);}
   replaceChildren(){this.children=[];}
   addEventListener(){}
   setAttribute(key,value){this.attributes[key]=value;}
   removeAttribute(key){delete this.attributes[key];}
   querySelectorAll(){return [];}
  }
  const elements=Object.fromEntries(['title','nav','status','content','section-select'].map(id=>[id,new Element()]));
  const calls=[];
  const data={me:{role},partners:{partners:[]},review:{inquiries:[]},inquiries:{inquiries:[]},jobs:{jobs:[]}};
  const fetch=async path=>{const key=path.replace('/api/portal/','');calls.push(key);assert.ok(key in data);return Response.json(data[key]);};
  script.runInNewContext({document:{getElementById:id=>elements[id],createElement:()=>new Element()},location:{hash},fetch});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(elements.title.textContent,role==='admin'?'Administrace':'Moje zakázky');
  assert.equal(elements.status.textContent,'Aktuální údaje ze systému.');
  assert.deepEqual(calls,role==='admin'?['me','partners',firstSection]:['me','jobs']);
  assert.equal(elements['section-select'].value,firstSection);
  assert.equal(elements.nav.children[firstSection==='review'?1:0].attributes['aria-current'],'page');
  assert.equal(elements['section-select'].children.length,role==='admin'?11:1);
  assert.deepEqual(elements.nav.children.map(x=>x.textContent),role==='admin'?['Poptávky','Ke kontrole','Zakázky','Partneři','Provize','Provoz a měření','Reklama a provize','Přehled leadů','E-mailové kontakty','E-mailové kampaně','Ceník']:['Zakázky']);
 }
});

