import areas from './areas.json' with {type:'json'};
const reviewed=JSON.stringify(areas.flatMap(a=>['vyklizeni/'+a.id,'stehovani/'+a.id]));
export function publicSEO(env){
 return typeof SEO_PRODUCTION!=='undefined' && SEO_PRODUCTION===true && env.INQUIRIES_ENABLED==='true' && env.PORTALS_ENABLED==='true' && env.SEO_LAUNCH_APPROVED!=='false'
 ? {SEO_LAUNCH_APPROVED:'true',SEO_APPROVED_LOCAL_PAGES:reviewed} : env;
}
import locations from '../locations.json' with {type:'json'};

// One explicit, separately authorized runtime switch. Unknown hosts, HTTP,
// previews, static source/GitHub Pages and query-string URLs never get index.
export const SEO_HOSTS=Object.freeze(['zvladnem.to','stehovani.zvladnem.to','vyklizeni.zvladnem.to']);
const [apex,moving,clearance]=SEO_HOSTS;
// Public verification tags for Seznam Webmaster, scoped to the production homepages.
const seznamWmt=Object.freeze({
  "zvladnem.to": "Sz1mRqTYMYPSmie8lw4dg8rAHk6InzWn",
  "vyklizeni.zvladnem.to": "HOQlZ7uJiywIiwF946eBTNnB2TJpTc7M",
  "stehovani.zvladnem.to": "UHLdXcIBAjq9SmYd7V7J7HyctjrEbh03"
});
// IndexNow proof files are public and unique to each production hostname.
export const indexNowKeys=Object.freeze({
  "zvladnem.to": "96107da1df54a9ee345d4743ed7058c5",
  "vyklizeni.zvladnem.to": "8d7166ebcdf872fba8ee65bfe7bdc4af",
  "stehovani.zvladnem.to": "a6e968e9a9f8e0c7edaa1e148aa45184"
});
const owned=new Set([...SEO_HOSTS,'www.zvladnem.to']);
const locationIds=new Set([...locations.locations,...areas].map(x=>x.id));
const serviceHost={stehovani:moving,vyklizeni:clearance};
const core={
 [apex]:['/','/en/','/jak-to-funguje','/en/jak-to-funguje','/lokality'],
 [moving]:['/stehovani','/en/stehovani'],
 [clearance]:['/','/en/']
};
const resources=['/assets/','/lokalni/local.css','/brand.svg','/home.css','/service-pages.css','/intake.css','/consent.css','/hosting.js','/calculator.js','/intake.js','/intake-extras.js','/turnstile-ui.js','/service-entry.js','/lead-discount.js','/i18n.js','/translations.js','/consent.js','/pricing.js','/validation.js','/postal-codes.js'];
const publicMethod=method=>method==='GET'||method==='HEAD';
export const seoEnabled=(url,env)=>env.SEO_LAUNCH_APPROVED==='true'&&url.protocol==='https:'&&url.port===''&&owned.has(url.hostname);
const cleanPath=path=>path.endsWith('.html')?path.slice(0,-5):path;
const city=(service,id)=>({host:serviceHost[service],path:'/lokalni/'+service+'/'+id,key:service+'/'+id});
function approvedCities(env){
 // No bulk/wildcard approval; invalid or missing configuration fails closed.
 try{
  const keys=JSON.parse(env.SEO_APPROVED_LOCAL_PAGES||'[]');
  if(!Array.isArray(keys)||keys.some(key=>typeof key!=='string'||! /^(stehovani|vyklizeni)\/[a-z0-9-]+$/.test(key)||!locationIds.has(key.split('/')[1])))return new Set();
  return new Set(keys);
 }catch{return new Set()}
}
export function seoRoute(url){
 if(!owned.has(url.hostname)||url.protocol!=='https:'||url.port!=='')return null;
 const host=url.hostname==='www.zvladnem.to'?apex:url.hostname,p=cleanPath(url.pathname);
 const local=/^\/lokalni\/(stehovani|vyklizeni)\/([a-z0-9-]+)$/.exec(p);
 if(local&&locationIds.has(local[2]))return city(local[1],local[2]);
 if(p==='/home'||p==='/en/home')return {host:apex,path:p.startsWith('/en/')?'/en/':'/'};
 if(p==='/stehovani'||p==='/en/stehovani')return {host:moving,path:p};
 if(p==='/index'||p==='/en/index')return {host:clearance,path:p.startsWith('/en/')?'/en/':'/'};
 if(p==='/jak-to-funguje'||p==='/en/jak-to-funguje'||p==='/lokality')return {host:apex,path:p};
 if(p==='/'||p==='/en'||p==='/en/'){
  const en=p!=='/';
  return {host,path:host===moving?(en?'/en/stehovani':'/stehovani'):(en?'/en/':'/')};
 }
 return null;
}
const canonical=route=>'https://'+route.host+route.path;
const exact=(url,route)=>!!route&&url.hostname===route.host&&url.pathname===route.path;
const eligible=(route,env)=>!!route&&(!route.key||approvedCities(env).has(route.key));

export function sitemapUrls(host,env){
 if(!SEO_HOSTS.includes(host))return [];
 const urls=core[host].map(path=>'https://'+host+path);
 for(const key of approvedCities(env)){
  const [service,id]=key.split('/'),route=city(service,id);
  if(route.host===host)urls.push(canonical(route));
 }
 return urls.sort();
}
function robotPaths(){
 // Public routes only. Allow the public aliases to be crawled so that a
 // crawler can see redirects/noindex (including ?qa=1 and other parameters).
 // Do not whitelist arbitrary /api, /staff, /admin, /TEST, or JS paths.
 const paths=new Set(['/','/en','/en/']);
 for(const path of ['/home','/en/home','/index','/en/index','/stehovani','/en/stehovani','/jak-to-funguje','/en/jak-to-funguje','/lokality','/privacy','/en/privacy']){
  paths.add(path);paths.add(path+'.html');
 }
 for(const service of Object.keys(serviceHost))for(const id of locationIds){
  const path=city(service,id).path;paths.add(path);paths.add(path+'.html');
 }
 return [...paths].sort();
}
function robots(host,open){
 if(!open)return 'User-agent: *\nDisallow: /\n';
 return ['User-agent: *','Disallow: /',...robotPaths().flatMap(path=>['Allow: '+path+'$','Allow: '+path+'?']),...resources.map(path=>'Allow: '+path+(path.endsWith('/')?'':'$')),
  ...(SEO_HOSTS.includes(host)?['Allow: /'+indexNowKeys[host]+'.txt'Sitemap: https://'+host+'/sitemap.xml']:[])].join('\n')+'\n';
}
const noindexHeaders=type=>({'Content-Type':type+'; charset=utf-8','X-Robots-Tag':'noindex','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
const bodyFor=(request,body)=>request.method==='HEAD'?null:body;
// Only special SEO endpoints and known public aliases; never intercept an
// API, authenticated portal, POST, unknown path or a query-based journey.
export function seoControl(request,url,env){
 const open=seoEnabled(url,env)&&!url.search,method=publicMethod(request.method);
 if(url.pathname==='/robots.txt')return new Response(bodyFor(request,method?robots(url.hostname,open):'Method not allowed'),{status:method?200:405,headers:noindexHeaders('text/plain')});
 if(/^\/[a-f0-9]{32}\.txt$/.test(url.pathname)){
  const key=indexNowKeys[url.hostname];
  const ok=method&&open&&SEO_HOSTS.includes(url.hostname)&&url.pathname==='/'+key+'.txt';
  return new Response(bodyFor(request,ok?key:'Not found'),{status:ok?200:404,headers:noindexHeaders('text/plain')});
 }
 if(url.pathname==='/sitemap.xml'){
  if(!method||!open||!SEO_HOSTS.includes(url.hostname))return new Response(bodyFor(request,method?'Not found':'Method not allowed'),{status:method?404:405,headers:noindexHeaders('text/plain')});
  const xml='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+sitemapUrls(url.hostname,env).map(url=>'  <url><loc>'+url+'</loc></url>').join('\n')+'\n</urlset>\n';
  return new Response(bodyFor(request,xml),{headers:noindexHeaders('application/xml')});
 }
 if(!open||!method)return null;
 const route=seoRoute(url);
 if(route&&!exact(url,route))return new Response(null,{status:301,headers:{...noindexHeaders('text/plain'),Location:canonical(route)}});
 return null;
}
export function seoAssetRequest(request,url,env){
 // Read a complete HTML representation (also for HEAD), not a cached
 // conditional/partial response, before deciding whether to lift noindex.
 if(!seoEnabled(url,env)||url.search||!publicMethod(request.method)||!exact(url,seoRoute(url)))return request;
 const headers=new Headers(request.headers);
 for(const name of ['if-none-match','if-modified-since','if-match','if-unmodified-since','if-range','range'])headers.delete(name);
 return new Request(request.url,{method:'GET',headers});
}
function canonicalLocalLinks(headOrBody){
 return headOrBody.replace(/href="(?:\.\/lokalni\/|\.\.\/)(stehovani|vyklizeni)\/([a-z0-9-]+)\.html"/g,(match,service,id)=>locationIds.has(id)?'href="'+canonical(city(service,id))+'"':match)
  .replace(/href="(?:\.\/|\.\.\/\.\.\/)lokality\.html"/g,'href="https://'+apex+'/lokality"');
}
export async function seoAssetResponse(response,headers,request,url,env){
 const route=seoRoute(url),head=request.method==='HEAD';
 const unchanged=body=>new Response(head?null:body,{status:response.status,headers});
 if(!seoEnabled(url,env)||url.search||!publicMethod(request.method)||!exact(url,route)||response.status!==200||!/^text\/html(?:;|$)/i.test(headers.get('Content-Type')||''))return unchanged(response.body);
 const original=await response.text();
 // Rebuilt representation is decoded even if we fail closed below.
 for(const name of ['Content-Length','Content-Encoding','ETag','Last-Modified','Content-MD5','Digest','Accept-Ranges'])headers.delete(name);
 headers.set('Cache-Control','no-store');
 // Fail closed on unexpected upstream directives, template changes or
 // missing preproduction marker. Never blanket-remove arbitrary noindex.
 if(response.headers.has('X-Robots-Tag')||!/<\/head>/i.test(original))return unchanged(original);
 const headMatch=original.match(/<head\b[^>]*>[\s\S]*?<\/head>/i);
 if(!headMatch)return unchanged(original);
 const sourceHead=headMatch[0];
 const marker=/<meta\s+name="robots"\s+content="noindex,follow"\s*\/?\s*>/gi;
 if([...sourceHead.matchAll(marker)].length!==1||[...sourceHead.matchAll(/<meta\b[^>]*\bname=["']robots["']/gi)].length!==1||/<link\b[^>]*\brel=["']canonical["']/i.test(sourceHead)||/<meta\b[^>]*\bname=["'](?:googlebot|bingbot|seznambot)["']/i.test(sourceHead))return unchanged(original);
 const index=eligible(route,env);
 const target=canonical(route);
 const wmt=index&&(url.pathname==='/'||(url.hostname===moving&&url.pathname==='/stehovani'))&&seznamWmt[url.hostname];
 const updated=sourceHead.replace(marker,index?'<meta name="robots" content="index,follow">':'<meta name="robots" content="noindex,follow">')
  .replace(/<meta\s+property="og:url"\s+content="[^"]*"\s*\/?\s*>/gi,'<meta property="og:url" content="'+target+'">')
  .replace(/<\/head>/i,'<link rel="canonical" href="'+target+'">'+(wmt?'<meta name="seznam-wmt" content="'+wmt+'" />':'')+'</head>');
 const html=canonicalLocalLinks(original.replace(sourceHead,updated));
 // Transformed bytes and canonical decision vary by host and flag. Never
 // retain stale validators/lengths or cache indexable content across rollback.
 headers.set('X-Robots-Tag',index?'index, follow':'noindex');
 return unchanged(html);
}
, 'Allow: /sitemap.xml'Sitemap: https://'+host+'/sitemap.xml']:[])].join('\n')+'\n';
}
const noindexHeaders=type=>({'Content-Type':type+'; charset=utf-8','X-Robots-Tag':'noindex','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
const bodyFor=(request,body)=>request.method==='HEAD'?null:body;
// Only special SEO endpoints and known public aliases; never intercept an
// API, authenticated portal, POST, unknown path or a query-based journey.
export function seoControl(request,url,env){
 const open=seoEnabled(url,env)&&!url.search,method=publicMethod(request.method);
 if(url.pathname==='/robots.txt')return new Response(bodyFor(request,method?robots(url.hostname,open):'Method not allowed'),{status:method?200:405,headers:noindexHeaders('text/plain')});
 if(url.pathname==='/sitemap.xml'){
  if(!method||!open||!SEO_HOSTS.includes(url.hostname))return new Response(bodyFor(request,method?'Not found':'Method not allowed'),{status:method?404:405,headers:noindexHeaders('text/plain')});
  const xml='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+sitemapUrls(url.hostname,env).map(url=>'  <url><loc>'+url+'</loc></url>').join('\n')+'\n</urlset>\n';
  return new Response(bodyFor(request,xml),{headers:noindexHeaders('application/xml')});
 }
 if(!open||!method)return null;
 const route=seoRoute(url);
 if(route&&!exact(url,route))return new Response(null,{status:301,headers:{...noindexHeaders('text/plain'),Location:canonical(route)}});
 return null;
}
export function seoAssetRequest(request,url,env){
 // Read a complete HTML representation (also for HEAD), not a cached
 // conditional/partial response, before deciding whether to lift noindex.
 if(!seoEnabled(url,env)||url.search||!publicMethod(request.method)||!exact(url,seoRoute(url)))return request;
 const headers=new Headers(request.headers);
 for(const name of ['if-none-match','if-modified-since','if-match','if-unmodified-since','if-range','range'])headers.delete(name);
 return new Request(request.url,{method:'GET',headers});
}
function canonicalLocalLinks(headOrBody){
 return headOrBody.replace(/href="(?:\.\/lokalni\/|\.\.\/)(stehovani|vyklizeni)\/([a-z0-9-]+)\.html"/g,(match,service,id)=>locationIds.has(id)?'href="'+canonical(city(service,id))+'"':match)
  .replace(/href="(?:\.\/|\.\.\/\.\.\/)lokality\.html"/g,'href="https://'+apex+'/lokality"');
}
export async function seoAssetResponse(response,headers,request,url,env){
 const route=seoRoute(url),head=request.method==='HEAD';
 const unchanged=body=>new Response(head?null:body,{status:response.status,headers});
 if(!seoEnabled(url,env)||url.search||!publicMethod(request.method)||!exact(url,route)||response.status!==200||!/^text\/html(?:;|$)/i.test(headers.get('Content-Type')||''))return unchanged(response.body);
 const original=await response.text();
 // Rebuilt representation is decoded even if we fail closed below.
 for(const name of ['Content-Length','Content-Encoding','ETag','Last-Modified','Content-MD5','Digest','Accept-Ranges'])headers.delete(name);
 headers.set('Cache-Control','no-store');
 // Fail closed on unexpected upstream directives, template changes or
 // missing preproduction marker. Never blanket-remove arbitrary noindex.
 if(response.headers.has('X-Robots-Tag')||!/<\/head>/i.test(original))return unchanged(original);
 const headMatch=original.match(/<head\b[^>]*>[\s\S]*?<\/head>/i);
 if(!headMatch)return unchanged(original);
 const sourceHead=headMatch[0];
 const marker=/<meta\s+name="robots"\s+content="noindex,follow"\s*\/?\s*>/gi;
 if([...sourceHead.matchAll(marker)].length!==1||[...sourceHead.matchAll(/<meta\b[^>]*\bname=["']robots["']/gi)].length!==1||/<link\b[^>]*\brel=["']canonical["']/i.test(sourceHead)||/<meta\b[^>]*\bname=["'](?:googlebot|bingbot|seznambot)["']/i.test(sourceHead))return unchanged(original);
 const index=eligible(route,env);
 const target=canonical(route);
 const wmt=index&&(url.pathname==='/'||(url.hostname===moving&&url.pathname==='/stehovani'))&&seznamWmt[url.hostname];
 const updated=sourceHead.replace(marker,index?'<meta name="robots" content="index,follow">':'<meta name="robots" content="noindex,follow">')
  .replace(/<meta\s+property="og:url"\s+content="[^"]*"\s*\/?\s*>/gi,'<meta property="og:url" content="'+target+'">')
  .replace(/<\/head>/i,'<link rel="canonical" href="'+target+'">'+(wmt?'<meta name="seznam-wmt" content="'+wmt+'" />':'')+'</head>');
 const html=canonicalLocalLinks(original.replace(sourceHead,updated));
 // Transformed bytes and canonical decision vary by host and flag. Never
 // retain stale validators/lengths or cache indexable content across rollback.
 headers.set('X-Robots-Tag',index?'index, follow':'noindex');
 return unchanged(html);
}
,'Sitemap: https://'+host+'/sitemap.xml']:[])].join('\n')+'\n';
}
const noindexHeaders=type=>({'Content-Type':type+'; charset=utf-8','X-Robots-Tag':'noindex','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
const bodyFor=(request,body)=>request.method==='HEAD'?null:body;
// Only special SEO endpoints and known public aliases; never intercept an
// API, authenticated portal, POST, unknown path or a query-based journey.
export function seoControl(request,url,env){
 const open=seoEnabled(url,env)&&!url.search,method=publicMethod(request.method);
 if(url.pathname==='/robots.txt')return new Response(bodyFor(request,method?robots(url.hostname,open):'Method not allowed'),{status:method?200:405,headers:noindexHeaders('text/plain')});
 if(url.pathname==='/sitemap.xml'){
  if(!method||!open||!SEO_HOSTS.includes(url.hostname))return new Response(bodyFor(request,method?'Not found':'Method not allowed'),{status:method?404:405,headers:noindexHeaders('text/plain')});
  const xml='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+sitemapUrls(url.hostname,env).map(url=>'  <url><loc>'+url+'</loc></url>').join('\n')+'\n</urlset>\n';
  return new Response(bodyFor(request,xml),{headers:noindexHeaders('application/xml')});
 }
 if(!open||!method)return null;
 const route=seoRoute(url);
 if(route&&!exact(url,route))return new Response(null,{status:301,headers:{...noindexHeaders('text/plain'),Location:canonical(route)}});
 return null;
}
export function seoAssetRequest(request,url,env){
 // Read a complete HTML representation (also for HEAD), not a cached
 // conditional/partial response, before deciding whether to lift noindex.
 if(!seoEnabled(url,env)||url.search||!publicMethod(request.method)||!exact(url,seoRoute(url)))return request;
 const headers=new Headers(request.headers);
 for(const name of ['if-none-match','if-modified-since','if-match','if-unmodified-since','if-range','range'])headers.delete(name);
 return new Request(request.url,{method:'GET',headers});
}
function canonicalLocalLinks(headOrBody){
 return headOrBody.replace(/href="(?:\.\/lokalni\/|\.\.\/)(stehovani|vyklizeni)\/([a-z0-9-]+)\.html"/g,(match,service,id)=>locationIds.has(id)?'href="'+canonical(city(service,id))+'"':match)
  .replace(/href="(?:\.\/|\.\.\/\.\.\/)lokality\.html"/g,'href="https://'+apex+'/lokality"');
}
export async function seoAssetResponse(response,headers,request,url,env){
 const route=seoRoute(url),head=request.method==='HEAD';
 const unchanged=body=>new Response(head?null:body,{status:response.status,headers});
 if(!seoEnabled(url,env)||url.search||!publicMethod(request.method)||!exact(url,route)||response.status!==200||!/^text\/html(?:;|$)/i.test(headers.get('Content-Type')||''))return unchanged(response.body);
 const original=await response.text();
 // Rebuilt representation is decoded even if we fail closed below.
 for(const name of ['Content-Length','Content-Encoding','ETag','Last-Modified','Content-MD5','Digest','Accept-Ranges'])headers.delete(name);
 headers.set('Cache-Control','no-store');
 // Fail closed on unexpected upstream directives, template changes or
 // missing preproduction marker. Never blanket-remove arbitrary noindex.
 if(response.headers.has('X-Robots-Tag')||!/<\/head>/i.test(original))return unchanged(original);
 const headMatch=original.match(/<head\b[^>]*>[\s\S]*?<\/head>/i);
 if(!headMatch)return unchanged(original);
 const sourceHead=headMatch[0];
 const marker=/<meta\s+name="robots"\s+content="noindex,follow"\s*\/?\s*>/gi;
 if([...sourceHead.matchAll(marker)].length!==1||[...sourceHead.matchAll(/<meta\b[^>]*\bname=["']robots["']/gi)].length!==1||/<link\b[^>]*\brel=["']canonical["']/i.test(sourceHead)||/<meta\b[^>]*\bname=["'](?:googlebot|bingbot|seznambot)["']/i.test(sourceHead))return unchanged(original);
 const index=eligible(route,env);
 const target=canonical(route);
 const wmt=index&&(url.pathname==='/'||(url.hostname===moving&&url.pathname==='/stehovani'))&&seznamWmt[url.hostname];
 const updated=sourceHead.replace(marker,index?'<meta name="robots" content="index,follow">':'<meta name="robots" content="noindex,follow">')
  .replace(/<meta\s+property="og:url"\s+content="[^"]*"\s*\/?\s*>/gi,'<meta property="og:url" content="'+target+'">')
  .replace(/<\/head>/i,'<link rel="canonical" href="'+target+'">'+(wmt?'<meta name="seznam-wmt" content="'+wmt+'" />':'')+'</head>');
 const html=canonicalLocalLinks(original.replace(sourceHead,updated));
 // Transformed bytes and canonical decision vary by host and flag. Never
 // retain stale validators/lengths or cache indexable content across rollback.
 headers.set('X-Robots-Tag',index?'index, follow':'noindex');
 return unchanged(html);
}
