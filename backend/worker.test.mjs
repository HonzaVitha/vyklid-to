import assert from 'node:assert/strict';import {estimate} from './worker.mjs';
const a={service:'flat',size:15,fill:1,floor:0,elevator:'none',carry:0};
assert.deepEqual([estimate(a).min_czk,estimate(a).max_czk],[9000,12600]);
assert.ok(estimate({...a,floor:3}).min_czk>estimate(a).min_czk);
assert.ok(estimate({...a,floor:3,elevator:'large'}).min_czk<estimate({...a,floor:3}).min_czk);
assert.equal(estimate({...a,service:'item',size:1}).min_czk,2000);
assert.throws(()=>estimate({...a,size:999}));assert.throws(()=>estimate({...a,fill:-1}));
console.log('pricing tests passed');
