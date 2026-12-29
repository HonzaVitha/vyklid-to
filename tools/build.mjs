import {mkdir,copyFile,cp,readFile,writeFile,rm,lstat,readdir} from 'node:fs/promises';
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
