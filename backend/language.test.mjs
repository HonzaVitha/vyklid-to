import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {englishHtml,englishPages} from '../tools/english.mjs';
import {translate} from '../i18n.js';

test('English pages keep working form values, shared assets and explicit language navigation',()=>{
 for(const page of englishPages){
  const source=readFileSync(new URL('../'+page,import.meta.url),'utf8'),html=englishHtml(source,page);
  assert.match(html,/<html lang="en">/);assert.match(html,/noindex,follow/);
  assert.ok(html.includes('href="../'+page+'"'));assert.match(html,/>Čeština<\/a>/);
  assert.doesNotMatch(html,/(?:src|href)="\.\/(?:intake|calculator|i18n|service-entry)\.(?:js|css)"/);
  assert.deepEqual([...html.matchAll(/\b(?:name|value|id)="([^"]*)"/g)].map(x=>x[0]),[...source.matchAll(/\b(?:name|value|id)="([^"]*)"/g)].map(x=>x[0]));
  assert.doesNotMatch(html,/>Odeslat (?:nezávaznou )?poptávku|>Ochrana osobních údajů</);
 }
});

test('English validation retains locality and explains mismatched Czech postcodes',()=>{
 assert.equal(translate('Praha 22','en'),'Prague 22');
 assert.equal(translate('Třeboň','en'),'Třeboň');
 assert.match(translate('PSČ neodpovídá lokalitě Praha 1. Opravte PSČ nebo vyberte „Jiná obec / zatím nevím“ a upřesněte adresu.','en'),/does not match Prague 1/);
 assert.match(translate('Zadejte platné pětimístné PSČ.','en'),/five-digit/);
 assert.equal(translate('Telefon','cs'),'Telefon');
});
