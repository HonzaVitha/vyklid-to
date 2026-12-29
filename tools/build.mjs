import {mkdir,copyFile,cp,readFile,writeFile,rm,lstat,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {buildEnglish} from './english.mjs';
const root=new URL('../',import.meta.url),out=new URL('../backend/public/',import.meta.url);
const outputPath=resolve(fileURLToPath(out));
if(outputPath!==resolve(fileURLToPath(root),'backend','public'))throw Error('Unexpected public build target.');
if((await lstat(outputPath).catch(()=>null))?.isSymbolicLink())throw Error('Public output must not be a symlink.');
// Only this verified, ignored, generated directory is removed; no source files are touched.
await rm(outputPath,{recursive:true,force:true});
await mkdir(out,{recursive:true});
// Explicit allowlist: never publish backend source, docs, secrets or staff interfaces.
for(const name of ['index.html','home.html','home.css','stehovani.html','jak-to-funguje.html','consent.js','consent.css','service-pages.css','intake-extras.js','turnstile-ui.js','service-entry.js','brand.svg','intake.js','lead-discount.js','intake.css','calculator.js','i18n.js','translations.js','hosting.js','pricing.js','validation.js','postal-codes.js','privacy.html','locations.json','lokality.html','agent-info.json'])
  await copyFile(new URL(name,root),new URL(name,out));
await cp(new URL('assets/',root),new URL('assets/',out),{recursive:true,filter:path=>!path.endsWith('-vyresime-to.svg')});
// Publish only active service areas. Preserve future service source files in the repository, outside the Worker assets.
await mkdir(new URL('lokalni/',out),{recursive:true});
await copyFile(new URL('lokalni/local.css',root),new URL('lokalni/local.css',out));
for(const service of ['vyklizeni','stehovani']){
 const path='lokalni/'+service+'/';
 await mkdir(new URL(path,out),{recursive:true});
 for(const name of await readdir(new URL(path,root))){
  if(!name.endsWith('.html'))continue;
  const html=await readFile(new URL(path+name,root),'utf8');
  await writeFile(new URL(path+name,out),html.replaceAll('Vyřešíme.to','Zvládnem.to').replaceAll('Vyřešíme<span>','Zvládnem<span>').replaceAll('vyresime.to','zvladnem.to').replace(/<li><a href="\.\.\/(?:uklid|zahrady|odvoz)\/[^"]+">[^<]*<\/a><\/li>/g,''));
 }
}
await buildEnglish(root,out);
const catalog=JSON.parse(await readFile(new URL('agent-info.json',out),'utf8'));
catalog.status='preproduction_setup';
catalog.actions={...catalog.actions,live_api:false,inquiry_submission:false};
catalog.health_url='/api/health';
catalog.notice='Předprodukční web mimo index. Stav příjmu ověřte přes health_url; cena i termín jsou nezávazné.';
await writeFile(new URL('agent-info.json',out),JSON.stringify(catalog,null,2));
console.log('Public assets built from explicit allowlist.');



import {buildAreas} from './build-areas.mjs';
await buildAreas(out);


// Publish a content-addressed module graph. New HTML must never pick up an older
// calculator or price schema from an edge/browser cache. Keep original paths for
// legacy links while every generated page loads one consistent revision.
const modules=(await readdir(out)).filter(name=>name.endsWith('.js')).sort();
const digest=createHash('sha256');
for(const name of modules)digest.update(name+'\0').update(await readFile(new URL(name,out))).update('\0');
const revision='assets/modules-'+digest.digest('hex').slice(0,20)+'/';
await mkdir(new URL(revision,out),{recursive:true});
for(const name of modules)await copyFile(new URL(name,out),new URL(revision+name,out));
const names=new Set(modules);
async function versionScripts(dir){
 for(const entry of await readdir(dir,{withFileTypes:true})){
  const file=new URL(entry.name+(entry.isDirectory()?'/':''),dir);
  if(entry.isDirectory()){if(entry.name!=='assets')await versionScripts(file);continue;}
  if(!entry.name.endsWith('.html'))continue;
  const source=await readFile(file,'utf8');
  const html=source.replace(/(<script\b[^>]*?\bsrc=["'])([./]*)([a-z0-9-]+\.js)(["'])/gi,(match,start,prefix,name,end)=>names.has(name)?start+prefix+revision+name+end:match);
  if(html!==source)await writeFile(file,html);
 }
}
await versionScripts(out);
console.log('Versioned public JavaScript module graph: '+revision);
