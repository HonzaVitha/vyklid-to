// No secrets, contact details, third-party tracking, inquiry submissions or email.
 // Read-only public UI review; calculation inputs are hypothetical and no submit is clicked.
import {chromium, firefox, webkit} from 'playwright';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
const axePath=require.resolve('axe-core/axe.min.js');
const origin='https://vyresime-to-preprod.honzavitha.workers.dev';
const engine=process.argv[2],type={chromium,firefox,webkit}[engine];
assert.ok(type,'Select an approved browser engine.');
assert.equal(process.env.GITHUB_REPOSITORY,'HonzaVitha/vyklid-to');
assert.equal(process.env.GITHUB_REF,'refs/heads/main');
const browser=await type.launch({headless:true});
const pages=['/','/stehovani','/en/','/en/stehovani','/privacy','/en/privacy','/jak-to-funguje','/en/jak-to-funguje'];
const viewports=[{width:320,height:780},{width:1280,height:900}];
let passed=0,layoutIssues=0,a11yIssues=0,errors=0;const issues=new Map();
try{
 for(const viewport of viewports)for(const path of pages){
  const en=path.startsWith('/en/'),context=await browser.newContext({viewport,locale:en?'en-GB':'cs-CZ',timezoneId:'Europe/Prague'});
  // Browser-internal instrumentation; keep the site's real CSP enabled and unchanged.
  await context.addInitScript({path:axePath});
  const p=await context.newPage();p.setDefaultTimeout(15000);
  const broken=[],jsErrors=[];let deniedPosts=0;
  // Strictly prevent changes to server data, even an accidental form submission.
  await p.route('**/*',r=>{
   const req=r.request(),url=new URL(req.url());
   if(req.method()!=='GET'&&req.method()!=='HEAD'){deniedPosts++;return r.abort();}
   return r.continue();
  });
  p.on('pageerror',e=>jsErrors.push(e.name));
  p.on('response',r=>{if(new URL(r.url()).origin===origin&&r.status()>=400)broken.push(new URL(r.url()).pathname);});
  try{
   const response=await p.goto(origin+path+'?qa=1',{waitUntil:'load'});
   assert.ok(response?.ok(),'HTTP load failed');assert.match(response.headers()['x-robots-tag']||'',/noindex/i);
   assert.equal(await p.locator('html').getAttribute('lang'),en?'en':'cs');
   assert.equal(await p.locator('h1').count(),1,'Expected one H1');
   assert.ok((await p.title()).trim(),'Missing title');
   const prompt=p.locator('.privacy-prompt');await prompt.getByRole('button',{name:en?'Essential only':'Pouze nezbytné',exact:true}).click();
   await p.locator('[data-privacy-settings]').first().click();
   const dialog=p.locator('#privacy-preferences');await dialog.waitFor({state:'visible'});
   assert.equal(await dialog.locator('input[name=analytics]').isChecked(),false,'Consent unexpectedly enabled');
   await dialog.getByRole('button',{name:en?'Save choices':'Uložit výběr',exact:true}).click();
   await dialog.waitFor({state:'hidden'});
   if(path.endsWith('/privacy'))assert.match(await p.locator('main').innerText(),/26.*2026 \(v3\)/);
   if(path==='/'||path==='/en/'){
    await p.locator('.option[data-type="flat"]').click();
    await p.locator('#volume').selectOption({index:1});
    await p.locator('#floor').selectOption({index:1});
   }else if(path.endsWith('/stehovani')){
    await p.locator('#moving [name="rooms"]').selectOption({index:1});
    await p.locator('#moving [name="km"]').fill('20');
   }
   const layout=await p.evaluate(()=>({width:document.documentElement.scrollWidth,viewport:innerWidth,brokenImages:[...document.images].filter(i=>i.complete&&!i.naturalWidth).length,ttfb:Math.round(performance.getEntriesByType('navigation')[0]?.responseStart||0),load:Math.round(performance.getEntriesByType('navigation')[0]?.loadEventEnd||0)}));
   if(layout.width>layout.viewport+2){layoutIssues++;console.log('LAYOUT '+engine+' '+viewport.width+' '+path+' width='+layout.width);}
   if(layout.brokenImages||broken.length||jsErrors.length||deniedPosts)throw Error('Broken assets '+layout.brokenImages+'/'+broken.length+'; page JS '+jsErrors.length+'; blocked writes '+deniedPosts);
   assert.match(response.headers()['content-security-policy']||'',/script-src 'self'/);
   assert.doesNotMatch((response.headers()['content-security-policy']||'').split(';').find(s=>s.trim().startsWith('script-src '))||'',/'unsafe-inline'/);
   const audit=await p.evaluate(async()=>{const r=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}});return {violations:r.violations.map(v=>({id:v.id,impact:v.impact,count:v.nodes.length,targets:v.nodes.map(n=>n.target.map(String).join(' ')).slice(0,8)})),incomplete:r.incomplete.length};});
   for(const v of audit.violations){console.log('AXE TARGETS '+engine+' '+viewport.width+' '+path+' '+v.id+' '+v.targets.join(' | '));a11yIssues+=v.count;const key=v.id+' '+v.impact;issues.set(key,(issues.get(key)||0)+v.count);}
   console.log('AUDIT '+engine+' '+viewport.width+' '+path+' HTTP OK; TTFB '+layout.ttfb+'ms; load '+layout.load+'ms; Axe '+audit.violations.map(v=>v.id+':'+v.count).join(',')+'; manual checks '+audit.incomplete);
   passed++;
  }catch(e){errors++;console.error('QUALITY '+engine+' '+viewport.width+' '+path+' '+String(e.message).split('\n')[0].slice(0,200));}
  finally{await context.close();}
 }
}finally{await browser.close();}
console.log('QUALITY SUMMARY '+engine+' '+passed+'/'+(pages.length*viewports.length)+' page flows; horizontal overflow '+layoutIssues+'; accessibility findings '+a11yIssues+'; functional errors '+errors);
for(const [id,count] of issues)console.log('AXE '+id+' '+count);
if(errors||layoutIssues||a11yIssues)process.exitCode=1;

