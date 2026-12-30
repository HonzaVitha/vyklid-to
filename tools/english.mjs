import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {translate} from '../i18n.js';
export const englishPages=['index.html','home.html','stehovani.html','privacy.html','jak-to-funguje.html'];
const decode=s=>s.replace(/&(?:amp|lt|gt|quot|apos|nbsp);|&#(?:x[0-9a-f]+|[0-9]+);/gi,x=>{
 const named={'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'",'&nbsp;':'\u00a0'};
 return named[x]??String.fromCodePoint(parseInt(x.slice(x[2]?.toLowerCase()==='x'?3:2,-1),x[2]?.toLowerCase()==='x'?16:10));
});
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function localizeText(s){const trimmed=s.trim(),translated=translate(decode(trimmed),'en');return translated===decode(trimmed)?s:s.replace(trimmed,escape(translated));}
export function englishHtml(html,page){
 // Keep script/style content, IDs, field values and business data untouched.
 let result=html.split(/(<script\b[^>]*>[\s\S]*?<\/script>|<style\b[^>]*>[\s\S]*?<\/style>)/gi).map(chunk=>/^<(script|style)\b/i.test(chunk)?chunk:chunk.split(/(<[^>]+>)/g).map(part=>part.startsWith('<')?part.replace(/(\b(?:alt|title|placeholder|aria-label|label|content)=)(["'])(.*?)\2/g,(_m,key,q,v)=>key+q+localizeText(v)+q):localizeText(part)).join('')).join('');
 result=result.replace('<html lang="cs">','<html lang="en">').replace('property="og:locale" content="cs_CZ"','property="og:locale" content="en_GB"');
 // Keep the business flag and calculator fragment on the English service hosts.
 result=result.replace('https://stehovani.zvladnem.to/stehovani?firma=1#rozsah','https://stehovani.zvladnem.to/en/stehovani?firma=1#rozsah')
  .replace('https://vyklizeni.zvladnem.to/?firma=1#kalkulace','https://vyklizeni.zvladnem.to/en/?firma=1#kalkulace');
 result=result.replace(/url\((["']?)\.\/assets\//g,'url($1../assets/');
 result=result.replace(/(src|href)="\.\/(assets\/[^"#]*|lokalni\/local\.css|(?:hosting|calculator|intake|i18n|service-entry|consent)\.js|(?:intake|consent|service-pages|home)\.css|brand\.svg|agent-info\.json)"/g,'$1="../$2"');
 result=result.replace(/href="\.\/lokality\.html"/g,'href="./#lokality"');
 result=result.replace(/href="\.\/en\/(?:[^"]*)"([^>]*data-language-switch[^>]*)>English<\/a>/g,`href="../${page}"$1>Čeština</a>`);
 result=result.replace('hreflang="en" lang="en" data-language-switch','hreflang="cs" lang="cs" data-language-switch');
 // Preview pages stay noindex; canonical/hreflang activation belongs to the domain launch.
 result=result.replace(/<link rel="canonical"[^>]*>/g,'');
 result=result.replace(/<meta property="og:url" content="[^"]*"\s*\/?\s*>/g,`<meta property="og:url" content="https://vyresime-to-preprod.vithahonza.workers.dev/en/${page==='index.html'?'':page}">`);
 return result;
}
export async function buildEnglish(root,out){
 const dest=new URL('en/',out);await mkdir(dest,{recursive:true});
 for(const page of englishPages)await writeFile(new URL(page,dest),englishHtml(await readFile(new URL(page,root),'utf8'),page));
}

