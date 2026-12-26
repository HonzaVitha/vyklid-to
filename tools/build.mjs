import {mkdir,copyFile,cp,readFile,writeFile,rm,lstat} from 'node:fs/promises';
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
for(const name of ['index.html','stehovani.html','odvoz.html','jak-to-funguje.html','consent.js','consent.css','intake-extras.js','turnstile-ui.js','service-entry.js','brand.svg','intake.js','intake.css','calculator.js','i18n.js','translations.js','hosting.js','pricing.js','validation.js','postal-codes.js','privacy.html','locations.json','lokality.html','agent-info.json'])
  await copyFile(new URL(name,root),new URL(name,out));
await cp(new URL('assets/',root),new URL('assets/',out),{recursive:true});
await cp(new URL('lokalni/',root),new URL('lokalni/',out),{recursive:true});
await buildEnglish(root,out);
const catalog=JSON.parse(await readFile(new URL('agent-info.json',out),'utf8'));
catalog.status='preproduction_setup';
catalog.actions={...catalog.actions,live_api:false,inquiry_submission:false};
catalog.health_url='/api/health';
catalog.notice='Předprodukční web mimo index. Stav příjmu ověřte přes health_url; cena i termín jsou nezávazné.';
await writeFile(new URL('agent-info.json',out),JSON.stringify(catalog,null,2));
console.log('Public assets built from explicit allowlist.');

