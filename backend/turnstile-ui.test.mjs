import test from 'node:test';
import assert from 'node:assert/strict';
import {verificationFailure,verificationOptions} from '../turnstile-ui.js';
import {translate} from '../i18n.js';

test('challenge failure 600010 permits explicit retry; configuration failure does not',()=>{
 const detail=verificationFailure('600010');
 assert.equal(detail.code,'600010');assert.equal(detail.retryable,true);
 assert.match(detail.message,/Údaje zůstávají vyplněné/);
 for(const code of [110100,110110,110200,200100,400020,400021,400070])assert.equal(verificationFailure(code).retryable,false);
 assert.equal(verificationFailure('<untrusted>').code,'');
 assert.notEqual(translate(detail.message,'en'),detail.message);
 assert.notEqual(translate(verificationFailure(110200).message,'en'),verificationFailure(110200).message);
});
test('Turnstile options require real successful token callback and no automatic failure loop',()=>{
 const events=[];
 const options=verificationOptions({sitekey:'unit-only',language:'en',ready:()=>events.push('ready'),failure:code=>events.push(code),expired:()=>events.push('expired'),timeout:()=>events.push('timeout')});
 assert.equal(options.action,'inquiry');assert.equal(options.retry,'never');assert.equal(options['refresh-expired'],'auto');
 assert.equal(options['refresh-timeout'],'manual');
 options.callback('');options['error-callback'](600010);options.callback('test-token');
 options['expired-callback']();options['timeout-callback']();
 assert.deepEqual(events,['',600010,'ready','expired','timeout']);
});
