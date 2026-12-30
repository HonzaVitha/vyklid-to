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
 assert.equal(translate('3 400–4 700 Kč','en'),'3 400–4 700 CZK');
 assert.equal(translate('Spočítat cenu vyklízení','en'),'Get a clearance estimate');
 assert.equal(translate('Kde působíme?','en'),'Where do we work?');
 assert.equal(translate('Třeboň','en'),'Třeboň');
 assert.match(translate('PSČ neodpovídá lokalitě Praha 1. Opravte PSČ nebo vyberte „Jiná obec / zatím nevím“ a upřesněte adresu.','en'),/does not match Prague 1/);
 assert.match(translate('Zadejte platné pětimístné PSČ.','en'),/five-digit/);
 assert.equal(translate('Telefon','cs'),'Telefon');
});

test('moving estimate sharing has Czech and English controls and excludes personal addresses',()=>{
 const intake=readFileSync(new URL('../intake.js',import.meta.url),'utf8');
 assert.match(intake,/movingShareParams=\{rooms:'rooms',vehicle:'vehicle',km:'km',floor0:'f0',lift0:'l0',floor1:'f1',lift1:'l1'\}/);
 const moving=readFileSync(new URL('../stehovani.html',import.meta.url),'utf8');
 assert.doesNotMatch(moving,/name="carry[01]"|Vzdálenost k vozidlu/);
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

test('clearance and moving have separate service pages and countrywide enquiry coverage',()=>{
 const home=readFileSync(new URL('../index.html',import.meta.url),'utf8'),moving=readFileSync(new URL('../stehovani.html',import.meta.url),'utf8'),calculator=readFileSync(new URL('../calculator.js',import.meta.url),'utf8');
 assert.match(home,/<title>Vyklízení bytů a domů \| Celá ČR/);
 assert.match(home,/3 400–4 700 Kč/);assert.match(home,/10 500–14 600 Kč/);assert.match(home,/25 200–35 000 Kč/);
 assert.match(home,/Poptávky na vyklízení přijímáme z celé České republiky/);
 assert.match(home,/data-service-link="moving"/);assert.doesNotMatch(home,/id="combined"|Mám zájem také o stěhování/);
 assert.doesNotMatch(home,/data-type="(?:clean|garden|green|rubble)"/);
 for(const [page,html] of [['index.html',home],['stehovani.html',moving]]){
  const en=englishHtml(html,page);
  assert.doesNotMatch(html,/<span class="n">PŘIPRAVUJEME|Další služby připravujeme|hodinového manžela|Hodinový manžel|Péče o zahradu|Úklid původního bytu|Vyklízení je naše hlavní služba/);
  assert.doesNotMatch(en,/IN PREPARATION|Other services are in preparation|Cleaning the original flat|Handyman|Property clearance is our main service/);
 }
 assert.match(englishHtml(home,'index.html'),/Property clearance across the Czech Republic, especially Prague and South Bohemia/);
 const localities=readFileSync(new URL('../lokality.html',import.meta.url),'utf8');
 assert.doesNotMatch(localities,/lokalni\/(?:uklid|zahrady|odvoz)\//);
 assert.equal(englishPages.includes('odvoz.html'),false);
 assert.match(moving,/1\+kk[\s\S]*?3 200–4 600 Kč/);assert.match(moving,/2\+kk[\s\S]*?5 400–7 800 Kč/);assert.match(moving,/3\+kk[\s\S]*?6 700–9 600 Kč/);assert.match(moving,/po celé České republice/);assert.match(moving,/data-service-link="clearance"/);
 assert.doesNotMatch(calculator,/querySelector\('#combined'\)/);
 for(const page of ['index.html','stehovani.html']){const source=readFileSync(new URL('../'+page,import.meta.url),'utf8'),html=englishHtml(source,page);assert.match(html,/(?:Example clearance estimates|How much might a move cost\?)/);assert.doesNotMatch(html,/Příklady orientačních cen|Poptávky na vyklízení přijímáme z celé České republiky/);}
 assert.match(englishHtml(home,'index.html'),/We accept property clearance enquiries from across the Czech Republic/);
 assert.match(englishHtml(moving,'stehovani.html'),/across the Czech Republic/);
});


test('service pages use their original distinct responsive artwork in CZ and EN',()=>{
 for(const [page,kind,w,h,cz,en] of [['index.html','vyklizeni',462,146,'Vyklízení','Property clearance'],['stehovani.html','stehovani',489,146,'Stěhování','Moving']]){
  const source=readFileSync(new URL('../'+page,import.meta.url),'utf8'),asset=kind+'-zvladnem-to.svg';
  const svg=readFileSync(new URL('../assets/'+asset,import.meta.url),'utf8');
  assert.ok(svg.includes('viewBox="0 0 '+w+' '+h+'"'));
  assert.ok(svg.includes('<title id="logo-title">'+cz+' – Zvládnem.to</title>'));
  assert.doesNotMatch(svg,/<(?:script|foreignObject|iframe|image)\b|\bon\w+\s*=|(?:href|src)\s*=/i);
  assert.ok(source.includes('src="./assets/'+asset+'" alt="'+cz+' – Zvládnem.to" width="'+w+'" height="'+h+'"'));
  const html=englishHtml(source,page);
  assert.ok(html.includes('src="../assets/'+asset+'" alt="'+en+' – Zvládnem.to"'));
  assert.match(readFileSync(new URL("../service-pages.css",import.meta.url),"utf8"),/header \.service-brand img\{[^}]*max-width:100%;height:auto/);
 }
});


test('moving page is a compact calculator without the vehicle illustration',()=>{
 const page=readFileSync(new URL('../stehovani.html',import.meta.url),'utf8'),en=englishHtml(page,'stehovani.html');
 assert.match(page,/data-layout="compact-moving"/);assert.doesNotMatch(page,/vehicle-scene|vehicles-title|vehicles-desc|<figure\b/);
 assert.match(page,/<h1>Spočítejte si cenu stěhování<\/h1>[\s\S]*?<form[^>]*id="moving"/);
 assert.match(page,/Co stěhujete\?[\s\S]*?name="rooms"[\s\S]*?Odkud a kam\?[\s\S]*?name="from"[\s\S]*?name="to"[\s\S]*?Kdy se stěhujete\?/);
 for(const field of ['rooms','vehicle','from','to','km','floor0','lift0','floor1','lift1','extras','timing','date','customer','phone','email','postcode','note','privacy'])assert.ok(page.includes('name="'+field+'"'),field);
 assert.doesNotMatch(page,/name="locality"|Lokalita nakládky|name="fill"|Jednotlivé kusy nábytku/);assert.match(en,/Number of rooms/);assert.match(en,/>Van<\/option>/);assert.doesNotMatch(en,/18 m³|44 m³|Orientační cena není/);assert.match(en,/We quote extras separately/);
 assert.match(page,/<details class="optional-services">[\s\S]*?name="extras"/);
 assert.match(page,/<button class="cta primary-action" type="submit">/);
 assert.match(en,/Calculate your moving estimate/);assert.match(en,/What are you moving\?/);assert.match(en,/Where from and where to\?/);assert.match(en,/When are you moving\?/);assert.match(en,/Additional services \(optional\)/);
 assert.equal([...page.matchAll(/<section\b/g)].length,[...page.matchAll(/<\/section>/g)].length);
});


test('moving experience statement uses the approved short 2012 wording in both languages',()=>{
 const page=readFileSync(new URL('../stehovani.html',import.meta.url),'utf8'),en=englishHtml(page,'stehovani.html');
 assert.ok(page.includes('<p>Zkušenosti se stěhováním máme už od roku 2012.</p>'));
 assert.ok(en.includes('<p>We have been moving homes and businesses since 2012.</p>'));
 assert.doesNotMatch(page,/Osobní zkušenosti se stěhováním od roku 2005/);
 assert.doesNotMatch(en,/Personal experience in moving since 2005/);
});


test('AI catalogue is discoverable in document metadata without visible customer copy',()=>{
 for(const page of ['index.html','stehovani.html']){
  const cs=readFileSync(new URL('../'+page,import.meta.url),'utf8'),en=englishHtml(cs,page);
  for(const [html,href] of [[cs,'./agent-info.json'],[en,'../agent-info.json']]){
   const head=html.split('</head>')[0],body=html.split('</head>')[1];
   assert.ok(head.includes('<link rel="describedby" type="application/json" href="'+href+'">'));
   assert.doesNotMatch(body,/Informace pro automatizované asistenty|Information for automated assistants|Strojově čitelný katalog služeb|Machine-readable service catalogue|href="[^"]*agent-info\.json"/i);
  }
 }
});


test('clearance and moving share the compact service layout, stylesheet and navigation in CZ and EN',()=>{
 for(const [page,kind,calc,heading] of [['index.html','clearance','kalkulace','Calculate your clearance estimate'],['stehovani.html','moving','rozsah','Calculate your moving estimate']]){
  const cs=readFileSync(new URL('../'+page,import.meta.url),'utf8'),en=englishHtml(cs,page);
  assert.ok(cs.includes('data-layout="compact-'+kind+'"'));
  assert.ok(cs.includes('<link rel="stylesheet" href="./service-pages.css">'));
  assert.ok(en.includes('<link rel="stylesheet" href="../service-pages.css">'));
  assert.ok(cs.includes('class="card calculator-card" id="'+calc+'"'));
  assert.match(cs,/<header>[\s\S]*?class="service-nav"[\s\S]*?class="language-switch"[\s\S]*?<\/header>/);
  assert.doesNotMatch(cs,/class="hero-photo"|<style>|class="dark"/);
  assert.equal((cs.match(/class="price-example"/g)||[]).length,3);
  assert.ok(en.includes(heading));
 }
});

test('brand migration keeps customer navigation and locale on public and preview hosts', async()=>{
 const vm=await import('node:vm');
 const script=readFileSync(new URL('../hosting.js',import.meta.url),'utf8');
 function navigate(page,service,href){
  const link={dataset:{serviceLink:service},href:new URL(href,page).href};
  vm.runInNewContext(script,{URL,location:new URL(page),document:{querySelectorAll:s=>s==='[data-service-link]'?[link]:[]}});
  return link.href;
 }
 assert.equal(navigate('https://stehovani.zvladnem.to/en/','clearance','../en/#kalkulace'),'https://vyklizeni.zvladnem.to/en/#kalkulace');
 assert.equal(navigate('https://vyklizeni.zvladnem.to/','moving','./stehovani.html?locality=trebon#rozsah'),'https://stehovani.zvladnem.to/?locality=trebon#rozsah');
 assert.equal(navigate('https://vyresime-to-preprod.vithahonza.workers.dev/en/','moving','./stehovani.html'),'https://vyresime-to-preprod.vithahonza.workers.dev/en/stehovani.html');
 for(const page of englishPages){
  const cs=readFileSync(new URL('../'+page,import.meta.url),'utf8'),en=englishHtml(cs,page);
  assert.match(cs,/Zvládnem\.to/);assert.match(en,/Zvládnem\.to/);
  assert.doesNotMatch(cs+en,/Vyřešíme\.to|vyresime\.to/);
 }
});

test('price list errors and example fallback respect the selected language',()=>{
 for(const [cs,en] of [
  ['Ceník se načítá nebo není dostupný.','The price list is loading or unavailable.'],
  ['Cenu nelze vypočítat.','Unable to calculate the price.'],
  ['Cena na dotaz','Price on request']
 ]){
  assert.equal(translate(cs,'en'),en);
  assert.equal(translate(cs,'cs'),cs);
 }
});

test('English business links keep the language, firm mode and calculator anchor',()=>{
 const cs=readFileSync(new URL('../home.html',import.meta.url),'utf8'),en=englishHtml(cs,'home.html');
 for(const [service,path] of [['stehovani','stehovani?firma=1#rozsah'],['vyklizeni','?firma=1#kalkulace']]){
  const base='https://'+service+'.zvladnem.to/';
  assert.ok(cs.includes('href="'+base+path+'"'));
  assert.ok(en.includes('href="'+base+'en/'+path+'"'));
  assert.ok(!en.includes('href="'+base+path+'"'));
 }
});
