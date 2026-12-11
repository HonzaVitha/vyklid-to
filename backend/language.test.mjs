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

test('moving estimate sharing has Czech and English controls and excludes personal addresses',()=>{
 const intake=readFileSync(new URL('../intake.js',import.meta.url),'utf8');
 assert.match(intake,/movingShareParams=\{size:'size',fill:'fill',km:'km',floor0:'f0',lift0:'l0',carry0:'c0',floor1:'f1',lift1:'l1',carry1:'c1'\}/);
 assert.match(intake,/String\(input\.selectedIndex\)/);
 assert.match(intake,/input\.selectedIndex=candidate/);
 assert.match(intake,/t\('Zkopírovat odkaz'\)/);
 assert.match(intake,/t\('Posílám odkaz na orientační kalkulaci stěhování:'\)/);
 assert.doesNotMatch(intake,/url\.searchParams\.set\('(from|to|customer|phone|email|postcode|note|date)'/);
 assert.match(intake,/!\['from','to'\]\.every\(name=>field\(name\)\.reportValidity\(\)\)/);
 assert.match(intake,/if\(!sharedMovingUrl\)return/);
 assert.match(intake,/Pokračovat k nezávazné poptávce/);
 assert.match(intake,/allowedExtras\.has\(extra\)/);
 assert.match(intake,/input\.tagName==='SELECT'/);
 assert.match(intake,/if\(!validation\.validity\.valid\)return false/);
 for(const [cs,en] of [['Zkopírovat odkaz','Copy link'],['Odkaz zkopírován.','Link copied.'],['Pokračovat k nezávazné poptávce','Continue to a no-obligation enquiry']])assert.equal(translate(cs,'en'),en);
});
