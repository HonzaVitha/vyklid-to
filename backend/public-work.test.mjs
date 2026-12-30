import test from 'node:test';
import assert from 'node:assert/strict';
import {publishedWork} from '../tools/public-work.mjs';

test('TEST released before/after pairs only, no empty gallery, no cross-service photos, both languages',async()=>{
 const sample={service:'moving',id:'test-only',cs:'TEST byt',en:'TEST flat',price:12000,hours:3,crew:2};
 const read=async()=>Buffer.from('RIFF0000WEBP');
 assert.equal(await publishedWork(true,false), '');
 assert.equal(await publishedWork(true,false,[sample],read), '');
 sample.approved=true;
 assert.equal(await publishedWork(false,false,[sample],read), '');
 const html=await publishedWork(true,true,[sample],read);
 assert.match(html,/TEST flat/);
 assert.equal((html.match(/<figure>/g)||[]).length,2);
 assert.match(await publishedWork(true,false,[sample],read),/TEST byt/);
 await assert.rejects(publishedWork(true,false,[sample],async()=>Buffer.from('RIFF0000WEBPEXIF')));
 await assert.rejects(publishedWork(true,false,[{...sample,id:'../foo'}],read));
});
