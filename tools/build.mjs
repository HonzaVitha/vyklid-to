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
for(const name of ['index.html','home.html','home.css','models.js','address-book.js','road-worker.js','stehovani.html','jak-to-funguje.html','consent.js','consent.css','service-pages.css','intake-extras.js','turnstile-ui.js','service-entry.js','brand.svg','intake.js','callback.js','lead-discount.js','intake.css','calculator.js','i18n.js','translations.js','hosting.js','pricing.js','validation.js','postal-codes.js','privacy.html','locations.json','lokality.html','agent-info.json'])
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
import {compact} from './compact.mjs';
await compact(out);


// Publish a content-addressed module graph. New HTML must never pick up an older
// calculator or price schema from an edge/browser cache. Keep original paths for
// legacy links while every generated page loads one consistent revision.
const areas=JSON.parse(await readFile(new URL('backend/areas.json',root),'utf8'));
await writeFile(new URL('area-names.js',out),'export const areaNames='+JSON.stringify(Object.fromEntries(areas.map(a=>[a.id,a.name])))+';\n');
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

// Bundle the four generated calculator HTML documents into the exact Worker
// release. Stable public URLs must not serve a prior asset manifest from an
// edge cache. Other public pages keep the ordinary static asset path.
const calculatorHTML={};
for(const name of ['index.html','stehovani.html','en/index.html','en/stehovani.html'])calculatorHTML[name]=await readFile(new URL(name,out),'utf8');
// Serve the matching browser modules and compact styles with the same Worker as the calculators.
const moduleFiles={};
for(const asset of [...modules.map(name=>revision+name),'assets/compact.css']){
 moduleFiles['/'+asset]=await readFile(new URL(asset,out),'utf8');
}
await writeFile(new URL('backend/calculator-html.mjs',root),'// Generated by npm run build; do not edit.\nexport const CALCULATOR_HTML=Object.freeze('+JSON.stringify(calculatorHTML)+');\nexport const PUBLIC_BUNDLE=Object.freeze('+JSON.stringify(moduleFiles)+');\n');


// Pin the Czech address data to a reviewed local snapshot. No network during builds.
import {gunzipSync,gzipSync} from 'node:zlib';
import {roadBands,streetIndex} from './mobile-data.mjs';
const packed=Buffer.concat(await Promise.all(Array.from({length:13},(_,i)=>readFile(new URL('tools/ruian/'+String(i).padStart(2,'0')+'.part',root)))));
if(createHash('sha256').update(packed).digest('hex')!=='3266cf49b4d11dd3b1d2ce14fc71347fef03fe383777356c302fe8a50efd8373')throw Error('Address snapshot mismatch');
const groups=JSON.parse(gunzipSync(packed,{maxOutputLength:40000000}).toString());
const locationData=new URL('assets/ruian-20261130/',out);
await mkdir(locationData,{recursive:true});
for(const [file,data] of Object.entries(groups)){
 if(!/^(index|[0-9]+)\.json$/.test(file))throw Error('Bad address file');
 await writeFile(new URL(file,locationData),JSON.stringify(data));
}
const streets=streetIndex(groups['index.json']);
await writeFile(new URL('streets-v1.bin',locationData),gzipSync(streets));
await writeFile(new URL('streets-v1.json',locationData),streets);
console.log('RUIAN street groups:',groups['index.json'].length);
// Separate address cells from the ODbL road network. No routing provider receives customer data.
async function packedRoad(name,count,hash){
 const data=Buffer.concat(await Promise.all(Array.from({length:count},(_,i)=>readFile(new URL('tools/roads/'+name+String(i).padStart(2,'0')+'.part',root)))));
 if(createHash('sha256').update(data).digest('hex')!==hash)throw Error('Routing snapshot mismatch');
 return data;
}
const xy=gunzipSync(await packedRoad('xy',13,'c4c98d0c392559ed1f83fd61e5677c2fbc53f7ee099612c22b4756a6b3b9bd02'));
let cursor=0;
function coord(){
 let n=0,s=0,b;
 do{if(cursor>=xy.length||s>28)throw Error('Bad coordinates');b=xy[cursor++];n|=(b&127)<<s;s+=7}while(b&128);
 return (n>>>1)^-(n&1);
}
for(let i=0;i<Math.ceil(groups['index.json'].length/256);i++){
 const cells=groups[i+'.json'].map(nums=>{let x=0,y=0;return nums.map(()=>[x+=coord(),y+=coord()])});
 await writeFile(new URL('xy'+i+'.json',locationData),JSON.stringify(cells));
}
if(cursor!==xy.length)throw Error('Unused coordinates');
const roadMap=await packedRoad('map',10,'32f4a17b31bdc0f9fe70b471c567de9507bab49585cf0eb2ad3c2aad8a5a447a');
await writeFile(new URL('assets/cz-261228.bin',out),roadMap);
const folder=new URL('assets/roads-261228-v1/',out);
await mkdir(folder,{recursive:true});
const {manifest,data}=roadBands(gunzipSync(roadMap));
await writeFile(new URL('manifest.json',folder),JSON.stringify(manifest));
for(const [i,bytes] of data.entries())await writeFile(new URL(i+'.bin',folder),bytes);
