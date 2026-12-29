import test from 'node:test';
import assert from 'node:assert/strict';
import {campaigns,popupText,DAY_MS,voucherExpiry,shouldShowPopup,dueMessage,CONSENT_VERSION} from './lead-campaigns.mjs';
const now=Date.UTC(2026,11,27,12);
const lead={service:'moving',language:'cs',verified:true,reviewState:'clear',issuedAt:now,requestedVoucher:true,sentDays:[],marketingConfirmed:true,marketingConfirmedAt:now,consentVersion:CONSENT_VERSION};
test('both campaigns contain five messages in each supported language',()=>{
 for(const service of ['moving','clearance'])for(const lang of ['cs','en']){
  const c=campaigns[service][lang];
  assert.ok(c.popup.heading&&c.popup.cta&&popupText[lang].consent);
  assert.deepEqual(c.emails.map(m=>m.day),[0,2,4,7,13]);
  for(const m of c.emails)assert.ok(m.subject&&m.preheader&&m.body.length&&m.cta);
 }
});
test('popup defaults off and does not interrupt the calculator or consent prompt',()=>{
 const x={enabled:true,service:'moving',elapsedMs:15000,visible:true,now};
 assert.equal(shouldShowPopup({ ...x, enabled:false}),false);
 assert.equal(shouldShowPopup(x),true);
 assert.equal(shouldShowPopup({...x,elapsedMs:14999}),false);
 for(const key of ['calculatorActive','contactFormActive','privacyDialogOpen','alreadyRequested']) assert.equal(shouldShowPopup({...x,[key]:true}),false);
 assert.equal(shouldShowPopup({...x,lastShownAt:now-29*DAY_MS}),false);
 assert.equal(shouldShowPopup({...x,lastShownAt:now-30*DAY_MS}),true);
 assert.equal(shouldShowPopup({...x,variant:'5s',elapsedMs:5000}),true);
 assert.equal(shouldShowPopup({...x,variant:'exit',desktopExitIntent:false}),false);
});
test('requested coupon is independent of marketing opt-in, but not verification or review',()=>{
 assert.equal(dueMessage(lead,{now}),null);
 assert.equal(dueMessage({...lead,marketingConfirmed:false},{now,enabled:true}).kind,'requested-voucher');
 for(const patch of [{verified:false},{reviewState:'pending'},{requestedVoucher:false},{sentDays:[0]}])assert.equal(dueMessage({...lead,...patch},{now,enabled:true}),null);
});
test('marketing reminders require current confirmed consent and initial delivery',()=>{
 for(const service of ['moving','clearance']) for(const language of ['cs','en'])for(const day of [2,4,7,13]){
  const row={...lead,service,language,sentDays:[0]}; const n=now+day*DAY_MS;
  assert.equal(dueMessage(row,{now:n,enabled:true}).kind,'marketing');
  for(const patch of [{marketingConfirmed:false},{consentVersion:'old'},{marketingConfirmedAt:n+1},{sentDays:[]},{sentDays:[0,day]},{unsubscribed:true},{inquirySubmitted:true},{ordered:true},{redeemed:true},{bounced:true},{complaint:true}])
   assert.equal(dueMessage({...row,...patch},{now:n,enabled:true}),null);
 }
});
test('no expired or stale reminder, no catch-up spam',()=>{
 assert.equal(voucherExpiry(now),now+14*DAY_MS);
 for(const days of [-1,1,3,5,8,14,30])assert.equal(dueMessage({...lead,sentDays:[0]},{now:now+days*DAY_MS,enabled:true}),null);
});
