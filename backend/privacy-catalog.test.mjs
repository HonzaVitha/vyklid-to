import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CONFIG,POLICY_VERSION,readChoice,serializeChoice,eventPayload,MAX_AGE} from '../consent.js';
import worker, {PRIVACY_VERSION} from './worker.mjs';
import {englishHtml,englishPages} from '../tools/english.mjs';
const catalog=JSON.parse(readFileSync(new URL('../agent-info.json',import.meta.url)));
test('privacy defaults deny disabled vendors and reject expired, malformed or old choices',()=>{
 const now=1000000000000, active={analytics:true,marketing:false};
 assert.deepEqual(CONFIG,{analytics:false,marketing:false});
 const grant=serializeChoice({analytics:true,marketing:true},active,now);
 assert.deepEqual(readChoice(grant,active,now),{analytics:true,marketing:false});
 assert.deepEqual(readChoice(grant,CONFIG,now),{analytics:false,marketing:false});
 assert.equal(readChoice(grant,active,now+MAX_AGE),null);
 assert.equal(readChoice(grant,active,now-1),null);
 assert.equal(readChoice('invalid',active,now),null);
 assert.equal(readChoice(JSON.stringify({version:POLICY_VERSION+'-old',at:now,analytics:true,marketing:true}),active,now),null);
 assert.equal(readChoice(JSON.stringify({version:POLICY_VERSION,at:now,analytics:'true',marketing:false}),active,now),null);
 assert.deepEqual(readChoice(serializeChoice({analytics:false,marketing:false},active,now),active,now),{analytics:false,marketing:false});
});
test('measurement requires active analytics and explicit choice; only allowlisted events',()=>{
 const active={analytics:true,marketing:false},choice={analytics:true,marketing:false},id='b115ded7-2040-405d-81b7-1c446d1e26d1';
 assert.equal(eventPayload('generate_lead','moving',id,choice),null);
 assert.equal(eventPayload('generate_lead','moving',id,null,active),null);
 assert.equal(eventPayload('generate_lead','moving','fake',choice,active),null);
 assert.equal(eventPayload('unknown','moving',id,choice,active),null);
 assert.equal(eventPayload('inquiry_start','cleaning',null,choice,active),null);
 assert.equal(eventPayload('generate_lead','moving',id,choice,active),null); // conversions are counted on server only
 assert.deepEqual(eventPayload('estimate_completed','flat','not-included',choice,active),{event:'estimate_completed',service:'flat',analytics_consent:true,analytics_policy:POLICY_VERSION});
});
test('Czech and English customer pages have functional shared privacy and process links',()=>{
 assert.ok(englishPages.includes('jak-to-funguje.html'));
 for(const page of englishPages){
  const cs=readFileSync(new URL('../'+page,import.meta.url),'utf8'),en=englishHtml(cs,page);
  assert.match(cs,/data-privacy-settings>Nastavení soukromí/);
  assert.match(en,/data-privacy-settings>Privacy settings/);
  assert.match(en,/src="\.\.\/consent\.js"/);
  assert.match(en,/href="\.\.\/consent\.css"/);
  assert.match(en,/noindex,follow/);
  assert.doesNotMatch(en,/Nastavení soukromí|Od kalkulace po realizaci/);
 }
 const process=englishHtml(readFileSync(new URL('../jak-to-funguje.html',import.meta.url),'utf8'),'jak-to-funguje.html');
 assert.match(process,/From estimate to completion/);
 assert.match(process,/contract directly with the selected service provider/);
 for(const source of [process,englishHtml(readFileSync(new URL('../privacy.html',import.meta.url),'utf8'),'privacy.html')]){
  assert.ok(source.includes('href="mailto:poptavky.nakup@gmail.com"'));
  assert.ok(source.includes('Phone: <a href="tel:+420607952811">+420 607 952 811</a>'));
  assert.ok(!source.includes('info@zvladnem.to'));
 }

});
test('AI catalogue reports real readiness, never claims bookings, and lists only active service types',async()=>{
 const assets={fetch:()=>new Response(JSON.stringify(catalog))};
 const base={ASSETS:assets};
 const request=new Request('https://preview.example/agent-info.json');
 for(const env of [base,{...base,INQUIRIES_ENABLED:'true',DB:{},TURNSTILE_SECRET:'test',TURNSTILE_SITE_KEY:'test',PRIVACY_URL:'/privacy.html',MAIL_API_KEY:'test',MAIL_FROM:'test',OPERATOR_EMAIL:'test'}]){
  const res=await worker.fetch(request,env,{}),body=await res.json(),enabled=!!env.DB;
  assert.equal(res.headers.get('X-Robots-Tag'),'noindex');
  assert.equal(body.actions.inquiry_submission,enabled);
  assert.equal(body.actions.live_booking,false);
  assert.equal(body.actions.attachments,false);
  assert.equal(body.indexing_enabled,false);
  assert.equal(body.coverage.availability_verified,false);
  assert.equal(body.services.find(s=>s.id==='moving').status,enabled?'inquiries_enabled':'intake_setup');
  assert.equal(body.services.find(s=>s.id==='moving').binding,false);
  assert.deepEqual(body.services.map(s=>s.id),['clearance','moving']);
 }
});


test('TEST service catalogue describes live indexing separately from previews',async()=>{
 const env={SEO_LAUNCH_APPROVED:'true',ASSETS:{fetch:()=>Response.json(catalog)},INQUIRIES_ENABLED:'true',DB:{},TURNSTILE_SECRET:'test',TURNSTILE_SITE_KEY:'test',PRIVACY_URL:'/privacy.html',MAIL_API_KEY:'test',MAIL_FROM:'test',OPERATOR_EMAIL:'test'};
 for(const host of ['zvladnem.to','stehovani.zvladnem.to','vyklizeni.zvladnem.to','preview.workers.dev']){
  const res=await worker.fetch(new Request('https://'+host+'/agent-info.json'),env,{});
  const body=await res.json(),live=host.endsWith('zvladnem.to');
  assert.equal(body.indexing_enabled,live);
  assert.equal(body.status,live?'production':'preproduction');
  assert.equal(res.headers.get('X-Robots-Tag'),'noindex');
 }
});

test('visible CZ and EN privacy notice matches the server acknowledgement version', async()=>{
 const cs=readFileSync(new URL('../privacy.html',import.meta.url),'utf8'),en=englishHtml(cs,'privacy.html');
 const match=/^2026-12-30-(v\d+)$/.exec(PRIVACY_VERSION);
 assert.ok(match,'Update the notice date and test with the published server version.');
 assert.ok(cs.includes('Verze 30. prosince 2026 ('+match[1]+').'));
 assert.ok(en.includes('Version 30 December 2026 ('+match[1]+').'));
 for(const html of [cs,en])assert.ok(html.includes('__Secure-zv-choice-v2'));
 assert.ok(en.includes('including refusal')&&en.includes('any of the three sites'));
 const result=await worker.fetch(new Request('https://preview.example/api/health'),{},{});
 assert.equal((await result.json()).privacy_version,PRIVACY_VERSION);
});

 test('new public host catalogue links lead to the corresponding service in both languages', async()=>{
 const assets={fetch:()=>new Response(JSON.stringify(catalog))};
 const res=await worker.fetch(new Request('https://stehovani.zvladnem.to/agent-info.json'),{ASSETS:assets},{});
 const body=await res.json();
 assert.equal(body.brand,'Zvládnem.to');
 assert.deepEqual(body.services.map(s=>s.pages),[{cs:'https://vyklizeni.zvladnem.to/',en:'https://vyklizeni.zvladnem.to/en/'},{cs:'https://stehovani.zvladnem.to/',en:'https://stehovani.zvladnem.to/en/'}]);
 assert.equal(body.indexing_enabled,false);
 assert.equal(res.headers.get('X-Robots-Tag'),'noindex');
 });
