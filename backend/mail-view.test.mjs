import test from 'node:test';
import assert from 'node:assert/strict';
import {inquirySummary} from './notifications.mjs';
import {voucherHtml} from './mail-view.mjs';
for(const lang of ['cs','en']){
 test('receipt: safe details, estimated price, voucher and manual quote '+lang,()=>{
  const scope={address:'TEST 1 <evil>',size:15,fill:1,floor:0,elevator:'none',voucher:{percent:10}};
  const row={service:'flat',kind:'customer',timing:'asap',inquiry_id:'abcdef12',name:'A & B',note:'<img onerror=abc>',estimate_min_czk:2500,estimate_max_czk:3400},view={};
  inquirySummary({...row,scope_json:JSON.stringify(scope)},lang,view);
  assert.match(view.html,/mail-logo.png/);assert.match(view.html,/2.500–3.400/);
  assert.match(view.html,/&lt;img onerror=abc&gt;/);assert.match(view.html,/A &amp; B/);
  assert.doesNotMatch(view.html,/<evil>|<img onerror/);assert.match(view.html,/before discount|před slevou/);
  inquirySummary({...row,scope_json:JSON.stringify({...scope,quote_mode:'manual_photos'}),estimate_min_czk:null,estimate_max_czk:null},lang,view);
  assert.match(view.html,/Quote from photos|Nacenění z fotografií/);assert.doesNotMatch(view.html,/2.500–3.400/);
 });
 test('voucher: expiry, code, CTA and signature '+lang,()=>{
  const html=voucherHtml(lang==='en',true,'ZV-TEST','01.01.2027','https://stehovani.zvladnem.to/','');
  for(const x of ['01.01.2027','href="https://stehovani.zvladnem.to/#voucher=ZV-TEST"','>DEKUJEME10<','mail-logo.png',lang==='en'?'The Zvládnem.to team':'Tým Zvládnem.to'])assert.ok(html.includes(x),x);
 });
}
