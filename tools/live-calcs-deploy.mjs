import {indexNowKeys} from "../backend/seo.mjs";
import serviceGuides from '../backend/service-guides.json' with {type:'json'};
import {retainPhotos,retentionMode} from "../backend/photo-retention.mjs";
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,statSync,chmodSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {testClearance} from './clearance-check.mjs';
import {testRoad} from './road-check.mjs';
import {DEFAULT_PRICE_LIST,validatePricing,readStoredPricing,estimate} from '../pricing.js';
import {isDeepStrictEqual} from 'node:util';
// Calculator release only. Preserve existing pricing revisions and runtime configuration.
import {spawnSync} from 'node:child_process';
import {writeFileSync,rmSync,readdirSync,readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {activeVersion,checkDatabase,TARGET} from './preprod-deploy.mjs';
import {DESTINATION} from './preprod-migrate.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const DB_ID='571ba8ec-da8a-41e7-af05-44c1a5750e11';
const hosts=['https://zvladnem.to','https://vyklizeni.zvladnem.to','https://stehovani.zvladnem.to'];
const e=process.env,token=e.CLOUDFLARE_MIGRATION_API_TOKEN;
const check=(condition,message)=>{if(!condition)throw Error(message);};
check(e.GITHUB_ACTIONS==='true'&&e.GITHUB_REPOSITORY==='HonzaVitha/vyklid-to'&&e.GITHUB_REF==='refs/heads/main'&&e.GITHUB_RUN_ATTEMPT==='1'&&e.LIVE_CALCS_AUTH==='live-calcs-291226'&&/^[a-f0-9]{40}$/.test(e.GITHUB_SHA||'')&&e.VYRESIME_PREPROD_DEPLOY==='true','Authorization or exact Git revision missing.');
check(typeof token==='string'&&token.length>=20,'Scoped Cloudflare credential unavailable.');
const git=spawnSync('git',['ls-remote','origin','refs/heads/main'],{cwd:root,encoding:'utf8',timeout:20000});
check(git.status===0&&git.stdout.trim().split(/\s+/)[0]===e.GITHUB_SHA,'Main advanced or cannot be verified.');
const api=async(path,method='GET',body)=>{
 const response=await fetch('https://api.cloudflare.com/client/v4/accounts/'+DESTINATION+path,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(body!==undefined?{body:JSON.stringify(body)}:{}),redirect:'error',signal:AbortSignal.timeout(25000)});
 const result=await response.json().catch(()=>null);
 check(response.ok&&result?.success===true,'Scoped Cloudflare API failed (HTTP '+response.status+').');return result.result;
};
const sql=async(q,params=[])=>{const r=await api('/d1/database/'+DB_ID+'/query','POST',{sql:q,params});check(Array.isArray(r)&&r.length===1&&r[0].success===true&&Array.isArray(r[0].results),'Aggregate SQL verification failed.');return r[0].results;};
const deployments='/workers/scripts/'+TARGET+'/deployments',schedules='/workers/scripts/'+TARGET+'/schedules';
const active=async()=>activeVersion(await api(deployments));
const bindingMap=bindings=>{
 check(Array.isArray(bindings),'Missing version bindings.');
 const map=new Map(bindings.map(b=>[b.name,b]));
 check(map.size===bindings.length,'Duplicate bindings.');
 check(bindings.every(b=>['plain_text','secret_text'].includes(b.type)||b.name==='DB'&&b.type==='d1'||b.name==='ASSETS'&&b.type==='assets'),'Unexpected resource binding; no deploy.');
 check(map.get('DB')?.type==='d1'&&(map.get('DB').database_id??map.get('DB').id)===DB_ID,'D1 binding differs.');
 for(const k of ['MAIL_API_KEY','INTAKE_GUARD_SECRET'])check(map.get(k)?.type==='secret_text','Expected existing secret absent.');
 for(const [k,v] of Object.entries({INQUIRIES_ENABLED:'true',INTAKE_PROTECTION:'guard',PHOTOS_ENABLED:'true',MAPY_ENABLED:'false',METRICS_ENABLED:'true',PORTALS_ENABLED:'true',PRIVACY_URL:'/privacy.html',OPERATOR_EMAIL:'poptavky.nakup@gmail.com'}))check(map.get(k)?.type==='plain_text'&&map.get(k).text===v,'Unexpected intake/portal flag: '+k);
 for(const k of ['ACCESS_AUD','ACCESS_TEAM','MAIL_FROM'])check(map.get(k)?.type==='plain_text'&&map.get(k).text,'Existing portal/mail configuration missing.');
 check(!map.has('PHOTO_ESTIMATE_ENABLED')||map.get('PHOTO_ESTIMATE_ENABLED').text==='false','AI photo feature unexpectedly enabled.');
 return map;
};
const fingerprint=map=>JSON.stringify([...map].map(([k,b])=>[k,b.type,b.type==='plain_text'?b.text:null]).sort((a,b)=>a[0].localeCompare(b[0])));
const enableExpiry=spawnSync('git',['log','-1','--format=%s'],{encoding:'utf8'}).stdout.includes('[photos-30d]');
let expectExpiry=false;
async function smoke(after,seo=false,compact=false){
 for(const host of hosts){
  const res=await fetch(host+'/api/health',{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});const h=await res.json().catch(()=>null);
  check(res.ok&&h?.status==='ok'&&h.inquiries_enabled===true&&h.photos_enabled===true&&h.max_photos===10&&h.manual_photo_quote_enabled===true&&h.route_enabled===false&&h.analytics_enabled===true&&h.intake_protection==='guard'&&h.analytics_policy==='2026-12-29-first-party-v3'&&h.photo_estimate_enabled===false&&h.vouchers_enabled===true&&Boolean(h.lead_campaigns_enabled)===after,'Health did not match expected existing feature state.');
  if(compact){
   check(h.callback_enabled===true&&h.review_requests_enabled===true,'Callback or review choice unavailable');
   const totals=await get(host+'/api/completed-counts');
   check(totals.ok,'Completed-count endpoint '+host+' HTTP '+totals.status);
   const counts=await totals.json().catch(()=>{throw Error('Invalid completed-count response '+host)});
   check(totals.ok&&Object.keys(counts).length===1&&Number.isSafeInteger(counts.completed)&&counts.completed>=0,'Public completed count check failed');
  }
  if(compact&&expectExpiry)check(h.photo_retention_days===30,'Active photo retention could not be verified.');
  const page=await fetch(host+'/',{redirect:'follow',cache:'no-store',signal:AbortSignal.timeout(15000)});
  check(page.ok&&(seo?/^index, follow$/i:/noindex/i).test(page.headers.get('x-robots-tag')||''),'Public index state incorrect.');
  if(seo){
   const robots=await (await fetch(host+'/robots.txt')).text();
   check(robots.includes('Sitemap: '+host+'/sitemap.xml'),'Missing sitemap');
   const xml=await (await fetch(host+'/sitemap.xml')).text();
   const urls=[...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]);
   const service=new URL(host).hostname.split('.')[0];
   const expectedGuides=(serviceGuides[service]||[]).map(id=>host+'/sluzby/'+service+'/'+id);
   const guides=urls.filter(url=>url.includes('/sluzby/'));
   const baseCount=urls.length-guides.length;
   check(new Set(urls).size===urls.length&&(host===hosts[0]?baseCount===5:compact?baseCount===240:[115,196,240].includes(baseCount)),'Unexpected sitemap size');
   // The previous release may have no guides. Require the exact new set after deployment.
   if(compact||guides.length)check(isDeepStrictEqual(guides.sort(),expectedGuides.sort()),'Unexpected service guides');
   for(let i=0;i<urls.length;i+=5)await Promise.all(urls.slice(i,i+5).map(async url=>{
    check(url.startsWith(host+'/'),'Unexpected origin');
    const r=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(15000)}),body=await r.text();
    if(compact){
     check(body.includes('/assets/compact.css')&&(body.match(/<h1[ >]/g)||[]).length===1,'Missing compact design '+url);
     check(body.includes('href="tel:+420607952811"')&&body.includes('href="mailto:poptavky.nakup@gmail.com"')&&body.includes('property="og:image"'),'Contact or sharing metadata missing '+url);
     if(url.includes('/sluzby/'))check(body.includes('class="steps-guide"')&&body.includes('application/ld+json')&&body.includes('Spočítat orientační cenu'),'Guide content missing '+url);
     if(url.includes('/lokalni/'))check(body.includes('class="local-photo"')&&body.includes('data-model=')&&body.includes('models.js')&&body.includes('application/ld+json'),'Local content missing '+url);
    }
    check(r.status===200&&r.headers.get('x-robots-tag')==='index, follow'&&body.includes('rel="canonical" href="'+url+'"')&&body.includes('content="index,follow"'),'SEO check failed '+url);
   }));
   console.log(host+' verified '+urls.length+' canonical pages');
  }
  await page.body?.cancel();
 }
 const privateResponse=await fetch(hosts[0]+'/api/portal/operations',{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(15000)});
 check([302,303,307,401,403].includes(privateResponse.status),'Unauthenticated admin endpoint is unexpectedly accessible.');await privateResponse.body?.cancel();
 const dash=await fetch(hosts[0]+'/api/portal/marketing/dashboard?days=30&service=all',{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(15000)});
 check([302,303,307,401,403].includes(dash.status),'Unauthenticated dashboard endpoint is unexpectedly accessible.');await dash.body?.cancel();
}
const retrySmoke=async (after,seo=false,compact=false)=>{for(let i=0;i<8;i++){try{await smoke(after,seo,compact);return;}catch(err){if(i===7)throw err;await new Promise(r=>setTimeout(r,5000));}}};
const quoteCases=[
 {host:hosts[1],x:{service:'flat',size:15,fill:1,floor:3,elevator:'none',carry:2},path:'/?qa=1&service=flat&size=15&fill=1&floor=3&lift=none&carry=2',selector:'#price'},
 {host:hosts[2],x:{service:'moving',rooms:2,vehicle:'van',km:20,from:{floor:3,lift:0},to:{floor:0,lift:0}},path:'/stehovani?qa=1&rooms=2&vehicle=van&km=20&f0=5&l0=0&f1=2&l1=0#rozsah',selector:'#result'},
 {host:hosts[2],x:{service:'moving',rooms:3,vehicle:'large',km:20,from:{floor:0,lift:0},to:{floor:2,lift:1}},path:'/stehovani?qa=1&rooms=3&vehicle=large&km=20&f0=2&l0=0&f1=4&l1=1#rozsah',selector:'#result'},
 {host:hosts[2],x:{service:'moving',rooms:3,vehicle:'large',km:20,minutes:32,from:{floor:0,lift:0},to:{floor:2,lift:2}},path:'/stehovani?qa=1&rooms=3&vehicle=large&km=20&minutes=32&f0=2&l0=0&f1=4&l1=2#rozsah',selector:'#result'},
 {host:hosts[2],x:{service:'moving',rooms:1,vehicle:'van',km:1,from:{floor:0,lift:0},to:{floor:0,lift:0}},path:'/stehovani?qa=1&rooms=1&vehicle=van&km=1&f0=2&l0=0&f1=2&l1=0#rozsah',selector:'#result'}
];
const get=(url,options={})=>fetch(url,{cache:'no-store',signal:AbortSignal.timeout(20000),...options});
const liveRevision=async()=>Number((await sql('SELECT COALESCE(MAX(revision),0) AS revision FROM price_lists'))[0]?.revision);
async function getList(host,legacy=false){
 const r=await get(host+'/api/pricing?v=2',{redirect:'error'});check(r.ok&&/no-store/i.test(r.headers.get('cache-control')||'')&&!['HIT','STALE','UPDATING','EXPIRED','REVALIDATED'].includes((r.headers.get('cf-cache-status')||'').toUpperCase())&&Number(r.headers.get('age')||0)===0,'Public pricing response not fresh.');
 const list=await r.json();check(Number.isSafeInteger(list.revision)&&list.revision>=0,'Invalid pricing revision.');
 return {revision:list.revision,config:legacy?list.config:validatePricing(list.config)};
}
async function verifyPublic(list){
 const path=resolve(root,'backend/public/assets');
 const versions=readdirSync(path).filter(n=>/^modules-[a-f0-9]{20}$/.test(n));check(versions.length===1,'Missing generated module graph.');
 const dir='/assets/'+versions[0]+'/';
 for(const host of hosts){
  for(const name of ['compact.css','hero.webp','clear.webp','van.webp',versions[0]+'/models.js']){
   const response=await get(host+'/assets/'+name);
   check(response.ok&&Buffer.from(await response.arrayBuffer()).equals(readFileSync(resolve(path,name))),'Design asset differs '+host+' '+name);
  }
 }
 console.log('Verified compact design assets on all three hosts');
 for(const [host,page,marker] of [[hosts[1],'/','id="carry"'],[hosts[2],'/stehovani','name="rooms"']]){
  const r=await get(host+page),html=await r.text();
  check(r.ok&&html.includes(marker)&&html.includes(dir.slice(1)+'intake.js')&&!html.includes('Lokalita nakládky (nepovinné)'),'Public calculator HTML not current '+host+' status='+r.status+' scope='+html.includes(marker)+' module='+html.includes(dir.slice(1)+'intake.js')+' obsolete='+html.includes('Lokalita nakládky (nepovinné)'));
  for(const name of ['pricing.js','intake.js','address-book.js','road-worker.js','lead-discount.js','calculator.js','consent.js','hosting.js']){
   const js=await get(host+dir+name),actual=Buffer.from(await js.arrayBuffer()),expected=readFileSync(resolve(path,versions[0],name));
   check(js.ok&&actual.equals(expected),'Versioned module differs '+host+dir+name);
  }
 }
 for(const host of hosts)check(isDeepStrictEqual(await getList(host),list),'Live pricing differs from pre-deploy revision.');
 for(const host of hosts){
  const rules=await (await get(host+'/robots.txt')).text();
  check(rules.includes('Allow: /api/pricing?v=2$')&&rules.includes('Disallow: /\n')&&!rules.includes('Allow: /api/\n'),'Unexpected pricing policy');
  for(const lang of ['','/en']){
   const miss=await get(host+lang+'/test-404-zv3012',{redirect:'manual'}),html=await miss.text();
   check(miss.status===404&&html.includes('noindex')&&html.includes('stehovani#rozsah')&&html.includes('/#kalkulace'),'Missing 404 links '+host+lang);
  }
  const enPath=host===hosts[2]?'/en/stehovani':'/en/',en=await (await get(host+enPath)).text();
  check(en.includes('hreflang="cs"')&&en.includes('hreflang="en"')&&en.includes('hreflang="x-default"'),'Missing alternates '+host);
  if(host===hosts[0])check(en.includes('/en/stehovani?firma=1#rozsah')&&en.includes('/en/?firma=1#kalkulace'),'Incorrect business links');
  const privacy=await get(host+'/en/privacy.html');
  check(privacy.ok&&(await privacy.text()).includes('Version 30 December 2026 (v5).'),'EN privacy unavailable '+host);
  const proofKey=indexNowKeys[new URL(host).hostname],proof=await get(host+'/'+proofKey+'.txt',{redirect:'manual'});
  console.log('IndexNow proof '+host+' HTTP '+proof.status+' exact='+(await proof.text()===proofKey));
  console.log('Live TEST 404 CZ/EN, contacts, pricing robots, languages and EN privacy OK '+host);
 }
 const privateRes=await get(hosts[0]+'/api/portal/pricing',{redirect:'manual'});check([302,303,307,401,403].includes(privateRes.status),'Pricing admin must be protected.');await privateRes.body?.cancel();
 const {chromium}=createRequire(import.meta.url)('playwright'),browser=await chromium.launch({headless:true});
 try {
  for(const url of [hosts[0]+'/',hosts[1]+'/lokalni/vyklizeni/praha-4',hosts[2]+'/lokalni/stehovani/ceske-budejovice',hosts[1]+'/?firma=1',hosts[2]+'/stehovani?firma=1']){
   const p=await browser.newPage({locale:'cs-CZ',viewport:{width:375,height:812}});
   try{
    await p.goto(url,{waitUntil:'domcontentloaded'});
    await p.waitForFunction(()=>document.querySelector('[data-model]')&&[...document.querySelectorAll('[data-model]')].every(e=>e.textContent.includes('Kč')),{},{timeout:12000});
    if(url.includes('firma=1')){
     await p.locator('.photo-quote-toggle').waitFor({state:'visible',timeout:12000});
     check(await p.locator('#company-job').isChecked(),'Missing company mode '+url);
     await p.locator('.privacy-prompt').getByRole('button',{name:'Pouze nezbytné',exact:true}).click();
     const moving=url.includes('stehovani.'),field=p.locator(moving?'input[name=from]':'#address');
     for(const [typed,exact] of [['Seifertova 10 Praha','2871/10'],['Vinohradská 12 Praha','1409/12'],['Korunní 5 Praha','716/5']]){
      await field.fill(typed);
      await p.waitForFunction(number=>document.querySelector('.adr-choice')?.textContent.includes(number+','),exact,{timeout:20000});
      await field.press('Enter');
      check(await field.inputValue()===typed,'Unselected address changed');
     }
     console.log('Live TEST three exact Prague addresses and Enter OK '+new URL(url).hostname);
     await field.fill('Masarykovo namesti Trebon');
     await p.locator('.adr-choice').first().click({timeout:20000});
     check((await field.inputValue()).includes('37901'),'Address selection failed');
     if(moving){
      check(await p.locator('[name=vehicle]').inputValue()==='auto','Automatic vehicle not selected by default');
      await p.locator('.route-add').click();
      await p.locator('.route-stop input').fill('Panska Ceske Budejovice');
      await p.locator('.route-stop .adr-choice').first().click({timeout:15000});
      check((await p.locator('.route-stop input').inputValue()).includes('37001'),'Stop selection failed');
      await p.locator('.route-remove').click();
     }else check(!await p.locator('#carry').isVisible()&&!await p.locator('#locality').isVisible(),'Duplicate location fields');
     const photoToggle=p.getByRole('button',{name:'Kalkulace z fotografií',exact:true});
     check(await photoToggle.getAttribute('aria-expanded')==='false'&&await p.locator('#photo-picker').isHidden(),'Unexpected open photo picker');
     if(!moving)check((await p.locator('#clearance-plan').textContent()).includes('k autu do 10 m'),'Missing carry assumption');
     await photoToggle.click();
     await p.locator('#photo-picker input[type=file]').waitFor({state:'visible',timeout:12000});
     check(await p.locator('.photo-quote-toggle').getAttribute('aria-expanded')==='true','Photo picker did not expand');
     check(await p.locator('#manual-photo-mode').isChecked(),'Photo mode not enabled');
     await p.locator('#photo-picker input[type=file]').setInputFiles({name:'TEST.webp',mimeType:'image/webp',buffer:readFileSync(resolve(path,'van.webp'))});
     await p.locator('.photo-previews img').first().waitFor({state:'visible',timeout:12000});
     console.log('Live TEST address, postal code and photo preview OK '+new URL(url).hostname+'; no inquiry sent.');
    }
    if(url===hosts[0]+'/')check(await p.locator('.service-card').count()===3,'Missing homepage service');
    check(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&getComputedStyle(document.body).fontSize==='15px'),'Mobile layout '+url);
    console.log('Mobile layout and pricing OK '+url);
   }finally{await p.close()}
  }
  // Check real service handoff without creating an inquiry or submitting contact data.
  {
   const page=await browser.newPage({locale:'cs-CZ',viewport:{width:360,height:800}});
   page.setDefaultTimeout(15000);
   try{
    await page.goto(hosts[0]+'/?qa=1&locality=ceske-budejovice&rooms=2',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>new URL(document.querySelector('[data-service-link=clearance]').href).searchParams.get('locality')==='ceske-budejovice');
    const entries=[];
    for(const [service,host] of [['clearance',hosts[1]],['moving',hosts[2]]]){
     const url=new URL(await page.locator('[data-service-link='+service+']').first().getAttribute('href'));
     check(url.origin===host&&url.searchParams.get('qa')==='1'&&url.searchParams.get('locality')==='ceske-budejovice'&&url.searchParams.get('rooms')===(service==='moving'?'2':null),'Incorrect homepage handoff');
     entries.push([service,url.href]);
    }
    for(const [service,href] of entries){
     await page.goto(href,{waitUntil:'domcontentloaded'});
     await page.locator('.area-hint').waitFor();
     check((await page.locator('.area-hint').innerText()).includes('České Budějovice'),'Missing preferred area');
     if(service==='clearance'){
      check(await page.locator('.option[aria-pressed=true]').getAttribute('data-type')==='flat'&&await page.locator('#volume').inputValue()==='15','Missing default flat');
     }else check(await page.locator('[name=rooms]').inputValue()==='2','Missing room count');
    }
    console.log('Live TEST České Budějovice – both hub links, flat by default and two rooms OK');
   }finally{await page.close()}
  }
  // Follow actual model links in QA mode, without creating an intake session or sending an enquiry.
  for(const [host,area,key,value] of [[hosts[1],'vyklizeni','size','15'],[hosts[2],'stehovani','rooms','2']]){
   const page=await browser.newPage({locale:'cs-CZ',viewport:{width:360,height:800}});
   page.setDefaultTimeout(15000);
   try{
    await page.goto(host+'/lokalni/'+area+'/trebon?qa=1',{waitUntil:'domcontentloaded'});
    await page.locator('.privacy-prompt').getByRole('button',{name:'Pouze nezbytné',exact:true}).click();
    const model=page.locator('.models a').first();
    const href=new URL(await model.getAttribute('href'));
    check(href.origin===host&&href.searchParams.get(key)===value&&href.searchParams.get('locality')==='trebon'&&href.searchParams.get('qa')==='1','Incorrect handoff '+host);
    await model.click();
    await page.locator('.area-hint').waitFor();
    check((await page.locator('.area-hint').innerText()).includes('Třeboň'),'City preference missing');
    check(await page.locator(key==='size'?'#volume':'[name=rooms]').inputValue()===value,'Calculator preset missing');
    await page.locator('#entry-call').waitFor();
    check(await page.locator('#entry-pictures').isVisible()&&await page.locator('.proof-line').isVisible(),'Entry actions or references missing');
    console.log('Live TEST Třeboň – model link, callback and photos visible, correct preset '+area);
   }finally{await page.close()}
  }
  for(const {host,x,path,selector} of quoteCases){
   const apiResponse=await get(host+'/api/estimate',{method:'POST',redirect:'error',headers:{Origin:host,'Content-Type':'application/json'},body:JSON.stringify(x)});
   const expected=estimate(x,list),quote=await apiResponse.json();check(apiResponse.ok&&isDeepStrictEqual(quote,expected),'Live server quote differs from current pricing.');
   const page=await browser.newPage({locale:'cs-CZ',timezoneId:'Europe/Prague',viewport:{width:390,height:844},isMobile:true,hasTouch:true});
   const errors=[];page.on('pageerror',err=>errors.push(err.message));
   try{
    await page.goto(host+path,{waitUntil:'domcontentloaded'});
    await page.locator('.privacy-prompt').getByRole('button',{name:'Pouze nezbytné',exact:true}).click();
    const wanted=expected.min_czk+'–'+expected.max_czk;
    await page.waitForFunction(([selector,wanted])=>document.querySelector(selector)?.textContent.replace(/\s/g,'').includes(wanted),[selector,wanted],{timeout:15000});
    const call=page.locator('a.estimate-call[href="tel:+420607952811"]');
    check(await call.count()===1&&await call.isVisible(),'Missing estimate phone');
    if(x.service==='moving')check(await page.locator('#result a.moving-share-secondary[href^="mailto:"]').textContent({timeout:3500})==='Poslat kalkulaci e-mailem','Empty mail link');
    if(x===quoteCases[4].x){
     const floor=list.config.moving.minimum;
     const low=Math.max(floor,Math.round(expected.min_czk*.9)),high=Math.max(floor,Math.round(expected.max_czk*.9));
     const discounted=low===high?String(low):low+'–'+high;
     await page.locator('#moving-voucher-estimate').waitFor({state:'visible',timeout:15000});
     const preview=(await page.locator('#moving-voucher-estimate').innerText()).replace(/\s/g,'');
     check(preview.includes(discounted+'Kč')&&preview.includes('Minimum'+floor+'Kč'),'Incorrect live moving voucher preview');
     console.log('Live TEST moving voucher '+discounted+' Kč; minimum '+floor+' Kč, no inquiry.');
    }
    if(x===quoteCases[0].x)await testClearance(page,list);
    if(x===quoteCases[1].x)await testRoad(page,list);
    check(errors.length===0,'Live browser calculator error.');
    console.log('Live TEST '+x.service+' '+(x.vehicle||'')+' '+(x.to?.lift??'')+': '+wanted+' Kč; server and browser agree, no inquiry.');
   }finally{await page.close();}
  }
 }finally{await browser.close();}
}
const config=resolve(root,'backend/wrangler.live-calcs.jsonc');
let temp=null,restored=null;
let created=false,attempted=false,after=null,before=null,priorList=null;
try{
 await smoke(true,true);
 const sub=await api('/workers/subdomain');check(sub?.subdomain==='vithahonza','Wrong Cloudflare account.');
 const worker=await api('/workers/workers/'+TARGET);check(worker?.name===TARGET&&typeof worker.id==='string','Wrong Worker.');
 before=await active();
 const version=await api('/workers/workers/'+worker.id+'/versions/'+before);check(version.id===before,'Wrong previous version.');
 const original=bindingMap(version.bindings);check(original.get('METRICS_DETAIL_ENABLED')?.text==='true'&&original.get('LEAD_VOUCHERS_ENABLED')?.text==='true'&&original.get('LEAD_CAMPAIGNS_ENABLED')?.text==='true','Existing metrics, voucher or campaign flag differs.');
 checkDatabase(await api('/d1/database/'+DB_ID),DB_ID);
 const expected=new Map(original),vars={};
 if(enableExpiry){
  const current=original.get('PHOTO_RETENTION_MODE');
  check(!current||current.type==='plain_text'&&['audit','expire-30d'].includes(current.text),'Unexpected retention binding.');
  vars.PHOTO_RETENTION_MODE='expire-30d';
  expected.set('PHOTO_RETENTION_MODE',{type:'plain_text',text:vars.PHOTO_RETENTION_MODE});
 }
 expectExpiry=retentionMode({PHOTO_RETENTION_MODE:expected.get('PHOTO_RETENTION_MODE')?.text})==='expire';
 const cron=await api(schedules);check(Array.isArray(cron.schedules)&&cron.schedules.length===1&&cron.schedules[0].cron==='0 * * * *','Unexpected existing cron; stop.');
 const files=readdirSync(resolve(root,'backend/migrations')).filter(n=>n.endsWith('.sql')).sort(),applied=(await sql('SELECT name FROM d1_migrations ORDER BY id')).map(r=>r.name);
 const migration='0109_ad_spend.sql',pending=files.filter(n=>!applied.includes(n));
 check(applied.every(n=>files.includes(n))&&(!pending.length||(pending.join(',')===migration&&spawnSync('git',['log','-1','--format=%s'],{encoding:'utf8'}).stdout.includes('[cost-0109]'))),'Unexpected migration');
 check(applied.includes('0108_partner_login.sql')&&applied.includes('0104_lead_marketing_delivery.sql')&&applied.includes('0106_price_lists.sql'),'Required prior deployment not finished.');
 priorList=await getList(hosts[0],true);
 // Compare equivalent tariff documents during rollout without editing any stored revision.
 if(Object.hasOwn(priorList.config.clearance,'targetAfterVoucher'))priorList.config=readStoredPricing(priorList.config);
 // Apply only the agreed revision-zero tariff. Never overwrite an admin edit.
 const previous=structuredClone(DEFAULT_PRICE_LIST);
 previous.config.moving.hourly=1200;
 delete previous.config.clearance.hourly;
 if(isDeepStrictEqual(priorList,previous))priorList=DEFAULT_PRICE_LIST;
 else if(!priorList.revision)check(isDeepStrictEqual(priorList,DEFAULT_PRICE_LIST),'Unexpected default pricing');
 else validatePricing(priorList.config);

 check(await liveRevision()===priorList.revision,'Concurrent pricing revision before deployment.');
 console.log('Verified exact existing live account, three domains, single Worker and D1. Prior Worker '+before+'. Existing protection and secrets retained.');
 writeFileSync(config,JSON.stringify({name:TARGET,main:'worker.mjs',compatibility_date:'2026-12-10',workers_dev:true,preview_urls:false,keep_vars:true,vars,assets:{directory:'./public',binding:'ASSETS',run_worker_first:true},d1_databases:[{binding:'DB',database_name:TARGET,database_id:DB_ID,migrations_dir:'migrations'}],triggers:{crons:['0 * * * *']}}),{flag:'wx',mode:0o600});created=true;
 const env={...e,CLOUDFLARE_ACCOUNT_ID:DESTINATION,CLOUDFLARE_API_TOKEN:token,WRANGLER_SEND_METRICS:'false'};
 delete env.CLOUDFLARE_MIGRATION_API_TOKEN;
 const wrangler=(label,args)=>{const r=spawnSync(resolve(root,'node_modules/.bin/wrangler'),[...args,'--config',config],{cwd:root,env,encoding:'utf8',timeout:240000,maxBuffer:4*1024*1024});check(r.status===0,label+' failed; private output withheld.');console.log(label+' OK');};
 wrangler('D1 Time Travel recovery-point verification',['d1','time-travel','info','DB','--json']);
 check(await active()===before,'Concurrent Worker change before deploy.');
 const latest=spawnSync('git',['ls-remote','origin','refs/heads/main'],{cwd:root,encoding:'utf8',timeout:20000});
 check(latest.status===0&&latest.stdout.trim().split(/\s+/)[0]===e.GITHUB_SHA,'Main advanced before deployment.');
 if(enableExpiry||pending.length||spawnSync('git',['log','-1','--format=%s'],{encoding:'utf8'}).stdout.includes('[p0-safe]')){
 temp=mkdtempSync(resolve(tmpdir(),'zvladnem-partner-recovery-'));chmodSync(temp,0o700);
 const dump=resolve(temp,'production.sql');
 wrangler('Private D1 export',['d1','export','DB','--remote','--output',dump]);
 check(statSync(dump).size>0&&statSync(dump).size<=64*1024*1024,'Unexpected private export size.');chmodSync(dump,0o600);
 const hashTable=(db,table,key)=>{
  const digest=createHash('sha256');let count=0;
  for(const row of db.prepare('SELECT * FROM '+table+' ORDER BY '+key).iterate()){digest.update(JSON.stringify(row));digest.update('\n');count++;}
  return JSON.stringify([count,digest.digest('hex')]);
 };
 const tables=[['partner_logins','partner_id'],['partner_profiles','partner_id'],['partner_offer_mail','job_id,partner_id,revision'],['partners','id'],['partner_jobs','id'],['commission_invoices','id'],['portal_users','subject'],['inquiries','id'],['inquiry_photos','inquiry_id,ordinal'],['notification_outbox','inquiry_id,kind']];
 try{
  restored=new DatabaseSync(':memory:',{enableForeignKeyConstraints:false});
  restored.exec(readFileSync(dump,'utf8'));restored.exec('PRAGMA foreign_keys=ON');
  const integrity=()=>restored.prepare('PRAGMA integrity_check').get().integrity_check==='ok'&&restored.prepare('PRAGMA foreign_key_check').all().length===0;
  check(integrity(),'restore integrity');
  const history=restored.prepare('SELECT name FROM d1_migrations ORDER BY id').all().map(row=>row.name);
  check(JSON.stringify(history)===JSON.stringify(applied),'restore migration history');
  const offline={
   prepare:q=>({first:()=>restored.prepare(q).get(),run:()=>({meta:restored.prepare(q).run()})}),
   batch:statements=>statements.map(stmt=>stmt.run())
  };
  const audit=await retainPhotos(offline,'audit');
  check(audit.removed===0&&Number.isSafeInteger(audit.ready)&&Number.isSafeInteger(audit.held),'invalid photo audit');
  console.log('Restored DB photo audit over 30 days: ready='+audit.ready+' held='+audit.held+' removed='+audit.removed);
  if(enableExpiry){
   const counts=()=>restored.prepare(`SELECT
    (SELECT COUNT(*) FROM inquiries) AS inquiries,
    (SELECT COUNT(*) FROM notification_outbox) AS mail,
    (SELECT COUNT(*) FROM inquiry_photos) AS photos,
    (SELECT COUNT(*) FROM inquiry_photos p JOIN inquiries i ON p.inquiry_id=i.id
      WHERE julianday(i.created_at)>julianday('now','-30 days')) AS recent`).get();
   const prior=counts();
   restored.exec('SAVEPOINT retention_test');
   const trial=await retainPhotos(offline,'expire');
   const now=counts();
   check(prior.inquiries===now.inquiries&&prior.mail===now.mail&&prior.recent===now.recent&&
    trial.removed===prior.photos-now.photos&&trial.removed+trial.ready+trial.held===audit.ready+audit.held&&
    (prior.photos===prior.recent||trial.removed>0)&&integrity(),'retention scope');
   restored.exec('ROLLBACK TO retention_test; RELEASE retention_test');
   check(isDeepStrictEqual(counts(),prior)&&integrity(),'retention rehearsal rollback');
   console.log('Isolated 30-day expiry rehearsal and rollback verified. No live cleanup during deployment.');
  }
  if(pending.length){
  const snapshot=tables.map(([table,key])=>hashTable(restored,table,key));
  restored.exec('BEGIN;\n'+readFileSync(resolve(root,'backend/migrations',migration),'utf8')+'\nCOMMIT;');
  check(integrity(),'migration integrity');
  check(JSON.stringify(snapshot)===JSON.stringify(tables.map(([table,key])=>hashTable(restored,table,key))),'migration changed existing data');
  check(restored.prepare('SELECT count(*) n FROM ad_spend').get().n===0,'new cost table');
  }
 }catch{throw Error('Private restore or migration rehearsal failed; production untouched (private data withheld).');}
 console.log('Production export restored in isolated SQLite: integrity, FK and exact history verified. Private snapshot not logged or uploaded.');
 check(await active()===before,'Concurrent Worker change before migration.');
 const currentHistory=(await sql('SELECT name FROM d1_migrations ORDER BY id')).map(r=>r.name);
 check(JSON.stringify(currentHistory)===JSON.stringify(applied),'Concurrent migration; no changes made.');
 const migrationHead=spawnSync('git',['ls-remote','origin','refs/heads/main'],{cwd:root,encoding:'utf8',timeout:20000});
 check(migrationHead.status===0&&migrationHead.stdout.trim().split(/\s+/)[0]===e.GITHUB_SHA,'Main advanced before deployment.');

 check(await liveRevision()===priorList.revision,'Concurrent pricing revision');
 if(pending.length){
 wrangler('Apply approved ad spend schema 0109',['d1','migrations','apply','DB','--remote']);
 check(isDeepStrictEqual((await sql('SELECT name FROM d1_migrations ORDER BY id')).map(r=>r.name),[...applied,migration]),'Unexpected migration state');
 }
 check(await active()===before,'Concurrent Worker');
 check(spawnSync('git',['ls-remote','origin','refs/heads/main'],{cwd:root,encoding:'utf8',timeout:20000}).stdout.trim().split(/\s+/)[0]===e.GITHUB_SHA,'Main advanced');
 }
 attempted=true;
 wrangler('Live Worker deployment',['deploy','--keep-vars','--define','SEO_PRODUCTION:true']);
 after=await active();check(after!==before,'New version not active.');
 const next=await api('/workers/workers/'+worker.id+'/versions/'+after);check(next.id===after,'Wrong new version.');
 const nextMap=bindingMap(next.bindings);check(fingerprint(expected)===fingerprint(nextMap)&&nextMap.get('LEAD_CAMPAIGNS_ENABLED')?.text==='true','Unexpected binding change after deploy.');
 await retrySmoke(true,true,true);
 for(let i=0;i<12;i++){
  try{await verifyPublic(priorList);break;}catch(err){console.error('Live verification attempt '+(i+1)+': '+err.message);if(i===11)throw err;await new Promise(r=>setTimeout(r,5000));}
 }
 check(await liveRevision()===priorList.revision,'Pricing revision changed during verification.');
 check(await active()===after,'Concurrent Worker change prior to completion.');

 const enabled=await api(schedules);check(enabled.schedules?.length===1&&enabled.schedules[0].cron==='0 * * * *','Dedicated weekly-report trigger not verified.');
 if(expectExpiry)console.log('Verified 30-day photo retention on all three hosts and the hourly schedule.');
 if(spawnSync('git',['log','-1','--format=%s'],{encoding:'utf8'}).stdout.includes('[ga4-check]')){
  try{await (await import('./test-ga4.mjs')).verifyGA()}catch(error){console.error('GA4 verification failed',error.message);process.exitCode=1;}
 }
 console.log('Calculators deployed; anonymous dashboard/admin access denied, original customer features and hourly trigger preserved. Worker '+after+'. ');
}catch(err){
 console.error(err instanceof Error?err.message:'Live deployment stopped.');
 if(attempted && before){
  try{
   const current=await active();
   if(after&&current===after&&after!==before){
    check(priorList&&await liveRevision()===priorList.revision,'Pricing changed since deployment; do not roll back incompatible schema. Manual review required.');
    await api(deployments,'POST',{strategy:'percentage',versions:[{version_id:before,percentage:100}]});
    check(await active()===before,'Rollback not verified.');await retrySmoke(true,true);
    console.error('Restored and verified previous Worker. No automatic database rollback.');
   }else if(current!==before) console.error('Worker version changed unexpectedly; manual review required; no overwrite.');
  }catch{console.error('Automatic rollback not verified; inspect active Worker immediately.');}
 }
 process.exitCode=1;
}finally{restored?.close();if(temp)rmSync(temp,{recursive:true,force:true});if(created)rmSync(config,{force:true});}
