import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,readdirSync,existsSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=dirname(fileURLToPath(import.meta.url)),dist=join(root,'dist');
const build=(args=[],env={})=>execFileSync(process.execPath,[join(root,'build.mjs'),...args],{env:{...process.env,PORADNA_APPROVED:'',PORADNA_ORIGIN:'',VYRESIME_LIVE_ORIGIN:'',...env},stdio:'pipe'});
const read=f=>readFileSync(join(dist,f),'utf8');
test('Preview: 7 HTML stránek, zákaz indexace, odkazy a bezpečné výstupy',()=>{
 build();const pages=readdirSync(dist).filter(x=>x.endsWith('.html'));assert.equal(pages.length,7);
 for(const p of pages){const h=read(p);assert.match(h,/<html lang="cs">/);assert.match(h,/name="robots" content="noindex,nofollow"/);assert.match(h,/IČO 88542190/);assert.doesNotMatch(h,/<script\b/);assert.doesNotMatch(h,/<link rel="canonical"/);assert.equal((h.match(/<h1>/g)||[]).length,1);for(const [,href] of h.matchAll(/\bhref="([^"]+)"/g)){if(href.startsWith('http')||href.startsWith('#'))continue;const target=href.split('#')[0];if(target)assert.ok(existsSync(join(dist,target)),p+' '+href)}}
 assert.match(read('robots.txt'),/Disallow: \//);assert.match(read('_headers'),/X-Robots-Tag: noindex, nofollow/);assert.ok(!existsSync(join(dist,'sitemap.xml')));assert.match(read('index.html'),/advitha.cz\/cenik/);
});
test('Publish fails closed without approval or custom hostname',()=>{assert.throws(()=>build(['--publish'],{PORADNA_ORIGIN:'https://test.example'}));assert.throws(()=>build(['--publish'],{PORADNA_APPROVED:'yes',PORADNA_ORIGIN:'https://test.pages.dev'}));assert.throws(()=>build(['--publish'],{PORADNA_APPROVED:'yes',PORADNA_ORIGIN:'https://test.example',VYRESIME_LIVE_ORIGIN:'https://demo.workers.dev'}));});
test('Production build: checked dummy hostname, canonical, sitemap, Article JSON-LD, no dead Vyřešíme.to link',()=>{
 try{build(['--publish'],{PORADNA_APPROVED:'yes',PORADNA_ORIGIN:'https://poradna.example'});assert.match(read('robots.txt'),/OAI-SearchBot\nAllow: \//);assert.equal((read('sitemap.xml').match(/<loc>/g)||[]).length,7);assert.match(read('kolik-stoji-stehovani.html'),/rel="canonical" href="https:\/\/poradna.example\/kolik-stoji-stehovani.html"/);assert.match(read('kolik-stoji-stehovani.html'),/"@type":"Article"/);assert.doesNotMatch(read('_headers'),/X-Robots-Tag/);assert.doesNotMatch(read('index.html'),/href="https:\/\/vyresime\.to/);assert.doesNotMatch(read('o-poradne.html'),/workers\.dev/);
 build(['--publish'],{PORADNA_APPROVED:'yes',PORADNA_ORIGIN:'https://poradna.example',VYRESIME_LIVE_ORIGIN:'https://projekt.example'});assert.match(read('index.html'),/https:\/\/projekt.example\/stehovani.html#kalkulace/);
 }finally{build()}
});
