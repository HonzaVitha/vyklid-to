import {classifyInquiry,testInquiry,testLabel} from './inquiry-kind.mjs';
import {attribution} from './ad-results.mjs';
import {completedCounts,deliverReviews,reviewEmail,reviewHost} from './reviews.mjs';
import areas from './areas.json' with {type:'json'};
import {retainPhotos,retentionMode} from './photo-retention.mjs';
import {partnerSession,loginApi} from './partner-login.mjs';
import {partnerPage} from './partner-page.mjs';


import * as generatedPages from './calculator-html.mjs';
const {CALCULATOR_HTML,PUBLIC_BUNDLE={}}=generatedPages;
import {activePricing} from './price-admin.mjs';
import {publicSEO,seoEnabled,seoControl,seoAssetRequest,seoAssetResponse} from './seo.mjs';
import {marketingReady,deliverMarketing,marketingUnsubscribe} from './lead-marketing.mjs';
import {vouchersReady,voucherApi,deliverVouchers,matchVoucher,eligibleVoucher,VOUCHER_ELIGIBLE_SQL} from './lead-vouchers.mjs';
import {portal,identity,isPortalAuthProbe} from './portal.mjs';
import {STAFF_HTML,STAFF_JS} from './staff-ui.mjs';
import {normalizePhotos,MAX_PHOTOS,MAX_PHOTO_REQUEST_BYTES} from './photos.mjs';
import {photoEstimateReady,photoRequest,analyzePhotos,verifyPhotoEstimate} from './photo-estimate.mjs';
import {mapyReady,mapyRequest,fetchMapy} from './mapy.mjs';
import {metricsReady,metricEvent,metricStatement,sourceMetricStatement,METRICS_POLICY} from './metrics.mjs';
import {behaviorReady,BEHAVIOR_POLICY,behaviorEvent,behaviorStatement,storeWeeklyReport} from './behavior.mjs';
import {clearanceBreakdown,estimate} from '../pricing.js';
import {deliverNotifications,notifyReview} from './notifications.mjs';
import {normalizePhone,postcodeError} from '../validation.js';
import {GUARD_TTL_MS,protectionMode,guardReady,uuid,guardKey,riskReasons} from './intake-guard.mjs';
export {estimate,deliverNotifications};
export const PRIVACY_VERSION='2026-12-30-v5';
export function serviceSubdomainPath(host,path){
 if(['zvladnem.to','www.zvladnem.to'].includes(host))return path==='/en/'||path==='/en'?'/en/home':path==='/'?'/home':path;
 if(host==='stehovani.zvladnem.to')return path==='/en/'?'/en/stehovani.html':path==='/'?'/stehovani.html':path;
 return path;
}
const liveServices=new Set(['moving','item','flat','house','cellar']);
const json=(data,status=200,extra={})=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex',...extra}});
const hash=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,'0')).join('');
const ready=env=>env.INQUIRIES_ENABLED==='true'&&!!env.DB&&!!env.PRIVACY_URL&&!!env.MAIL_API_KEY&&!!env.MAIL_FROM&&!!env.OPERATOR_EMAIL&&
 (protectionMode(env)==='guard'?guardReady(env):protectionMode(env)==='turnstile'&&!!env.TURNSTILE_SECRET&&!!env.TURNSTILE_SITE_KEY);
const photosReady=env=>ready(env)&&env.PHOTOS_ENABLED==='true';
const text=(v,max,required=false)=>{
 if(v==null&&!required)return '';
 if(typeof v!=='string'||v.length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v)||required&&!v.trim())throw Error('Zkontrolujte vyplněné údaje.');
 return v.trim();
};
// A callback is an operator-only inquiry. The legacy NOT NULL price columns
// use the same pending-price convention as photo quotes, never a free quote.
const callbackFields=new Set(['callback','service','language','locality','name','phone','privacy_ack','privacy_version','website','request_key','guard_token','turnstile_token','analytics_consent','analytics_policy','analytics_source','analytics_mode','analytics_screen','analytics_region','ad_scope','ad_channel']);
function normalizeCallback(x,name,phone){
 if(Object.keys(x).some(key=>!callbackFields.has(key))||/[\r\n\t]/.test(name)||!/\p{L}/u.test(name))throw Error('Zkontrolujte jméno a údaje pro zavolání.');
 const locality=text(x.locality,80);
 const area=locality&&areas.find(a=>a.id===locality);
 if(locality&&!area)throw Error('Neplatná lokalita.');
 const scope={quote_mode:'callback',...(area?{locality,locality_name:area.name}:{}),...(x.language==='en'?{language:'en'}:{})};
 const synthetic=x.analytics_mode==='qa'||testLabel.test(name);
 return {service:x.service,postcode:'',scope,quote:{min_czk:0,max_czk:0,pricing_version:'callback-v1',binding:false,quote_pending:true},
  name,phone,email:'',timing:'',date:null,note:synthetic?'TEST – nevolat':'',privacy_version:PRIVACY_VERSION};
}
export function normalizeInquiry(x,priceList){
 if(!x||!(x.callback===true ? ['moving','clearance'].includes(x.service) : liveServices.has(x.service)))throw Error('Tuto službu zatím nelze poptat.');
 if(x.language!=null&&!['cs','en'].includes(x.language))throw Error('Neplatný jazyk poptávky.');
 const name=text(x.name,100,true),phone=normalizePhone(text(x.phone,24,true)),email=text(x.email,254).toLowerCase();
 if(x.privacy_ack!==true||x.privacy_version!==PRIVACY_VERSION)throw Error('Potvrďte aktuální informace o zpracování údajů.');
 if(x.callback===true)return normalizeCallback(x,name,phone);
 if(!/^\d{5}$/.test(x.postcode)||email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('Zkontrolujte e-mail a PSČ.');
 if(!['asap','week','flexible','specific'].includes(x.timing))throw Error('Vyberte požadovaný termín.');
 let date=null;
 if(x.timing==='specific'){
  if(typeof x.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(x.date)||!Number.isFinite(Date.parse(x.date))||new Date(x.date).toISOString().slice(0,10)!==x.date||x.date<new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Prague'}))throw Error('Vyberte platné datum, které již neuplynulo.');
  date=x.date;
 }
 const locality=text(x.locality,80);
 if(locality&&!/^[a-z0-9-]+$/.test(locality))throw Error('Neplatná lokalita.');
 const locationError=postcodeError(locality,x.postcode);
 if(locationError)throw Error(locationError);
 const scope=x.service==='moving'?{
  ...(Object.hasOwn(x,'rooms')?{rooms:x.rooms,vehicle:x.vehicle}:{size:x.size,fill:x.fill}),km:x.km,...(x.minutes!=null&&x.km>0?{minutes:x.minutes}:{}),
  from:{floor:x.from?.floor,lift:x.from?.lift},
  to:{floor:x.to?.floor,lift:x.to?.lift},
  from_address:text(x.from_address,160,true),to_address:text(x.to_address,160,true),
  extras:Array.isArray(x.extras)?[...new Set(x.extras.map(v=>text(v,100)))].sort().slice(0,4):[],locality
 }:{size:x.size,fill:['flat','house','cellar'].includes(x.service)?x.fill:1,floor:x.floor,elevator:x.elevator,carry:x.carry,combined:x.combined===true,locality,address:text(x.address,160,true)};
 if(x.review_request===true){
  if(!reviewEmail(email))throw Error('Pro odkaz k hodnocení zadejte platný e-mail.');
  if(x.analytics_mode!=='qa')scope.review_request='v1';
 }
 if(x.business===true)scope.business=true;
 if(x.heavy===true&&x.service==='moving')scope.heavy=true;
 if(x.cleaning===true&&x.service!=='moving')scope.cleaning=true;
 const manual=x.manual_photo_quote===true;
 if(manual&&(!email||x.photo_estimate!=null))throw Error('Pro nacenění z fotografií zadejte e-mail a nepoužívejte automatický odhad.');
 // Validate access and route against the established calculator with a neutral allowed scope.
 // No unknown furniture quantity or price is saved as a real estimate.
 let quote;
 if(manual){
  const neutral={moving:0,item:1,flat:7,house:15,cellar:3};
  estimate({service:x.service,...scope,size:neutral[x.service],fill:1},priceList);
  delete scope.size;delete scope.fill;delete scope.rooms;delete scope.vehicle;scope.quote_mode='manual_photos';
  quote={min_czk:0,max_czk:0,pricing_version:'manual-photo-v1',binding:false,quote_pending:true};
 }else quote=estimate({service:x.service,...scope},priceList);
 // Presentation preference is persisted without changing the pricing or historical Czech records.
 if(x.language==='en')scope.language='en';
 return {service:x.service,postcode:x.postcode,scope,quote,name,phone,email,timing:x.timing,date,note:text(x.note,1000),privacy_version:PRIVACY_VERSION};
}
async function limit(db,bucket,maximum){
 const row=await db.prepare("INSERT INTO intake_rate_limits(bucket,count,expires_at) VALUES (?,1,datetime('now','+1 hour')) ON CONFLICT(bucket) DO UPDATE SET count=count+1 RETURNING count").bind(bucket).first();
 return row.count<=maximum;
}
export default {
 async fetch(req,env,ctx){
  const originalUrl=new URL(req.url),seoEnv=publicSEO(env);
  const control=seoControl(req,originalUrl,seoEnv);if(control)return control;
  const u=new URL(req.url),servicePath=serviceSubdomainPath(u.hostname,u.pathname);
  if(servicePath!==u.pathname){u.pathname=servicePath;req=new Request(u,req)}
  if(u.hostname==='zvladnem.to'&&env.PORTALS_ENABLED==='true'){
   if(u.pathname==='/partner'||u.pathname.startsWith('/partner/')||u.pathname.startsWith('/api/partner/')){
    try{
     if(u.pathname.startsWith('/api/partner/auth/'))return await loginApi(req,env,ctx,u.pathname.slice('/api/partner/auth/'.length));
     if(req.method==='GET'&&['/partner','/partner/login.js'].includes(u.pathname))return partnerPage(u.pathname);
     const account=await partnerSession(req,env);
     if(req.method==='GET'&&['/partner/zakazky','/partner/jobs.js'].includes(u.pathname))return partnerPage(u.pathname,account);
     if(!account?.ready)return json({error:'Přihlášení vyžadováno.'},401);
     const action=u.pathname.slice('/api/partner/jobs/'.length);
     if(!u.pathname.startsWith('/api/partner/jobs/')||!(req.method==='GET'?['me','jobs']:['jobs/accept','jobs/complete']).includes(action))return json({},403);
     return await portal(new Request('https://zvladnem.to/api/portal/'+action,req),env,account);
    }catch{return json({error:'Přihlášení dočasně nedostupné.'},503)}
   }
   if(u.pathname==='/api/test-nabidka')return json({},410);
   if(u.pathname==='/test-nabidka'||u.pathname==='/test-nabidka.js')return Response.redirect('https://zvladnem.to/partner#login',303);
  }
  if(u.pathname.startsWith('/api/portal/'))return portal(req,env,undefined,ctx);
  if(['/staff','/staff/','/staff.js'].includes(u.pathname)){
   const probe=await isPortalAuthProbe(req);let failure;
   if(req.method!=='GET'||!await identity(req,env,probe?stage=>{failure=stage}:undefined))return json({error:'Přihlášení vyžadováno.',...(probe&&failure?{diagnostic:failure}:{})},401);
   return new Response(u.pathname.endsWith('.js')?STAFF_JS:STAFF_HTML,{headers:{'Content-Type':u.pathname.endsWith('.js')?'application/javascript; charset=utf-8':'text/html; charset=utf-8','Cache-Control':'no-store','X-Robots-Tag':'noindex','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}});
  }
  if(u.pathname.startsWith('/api/marketing/unsubscribe/'))return marketingUnsubscribe(req,env);
  if(u.pathname==='/api/completed-counts')return completedCounts(req,env,ctx);
  if(u.pathname==='/api/pricing'){if(req.method!=='GET')return json({error:'Použijte GET.'},405,{Allow:'GET'});try{
   const list=await activePricing(env.DB);
   if(u.searchParams.get('v')==='2')return json(list);
   // Tabs already open during rollout still use the old strict JSON schema.
   const {volumeRate,...clearance}=list.config.clearance;
   return json({revision:list.revision,config:{moving:list.config.moving,clearance:{...clearance,targetAfterVoucher:Number((volumeRate*.9).toFixed(2))}}});
  }catch{return json({error:'Ceník není právě dostupný.'},503);}}
  if(u.pathname==='/api/health')return json({status:'ok',release:'preproduction-operations-1',inquiries_enabled:ready(env),callback_enabled:ready(env),review_requests_enabled:ready(env)&&reviewHost(u,env),intake_protection:protectionMode(env),turnstile_site_key:protectionMode(env)==='turnstile'?env.TURNSTILE_SITE_KEY||null:null,privacy_url:env.PRIVACY_URL||null,privacy_version:PRIVACY_VERSION,vouchers_enabled:vouchersReady(env),lead_campaigns_enabled:marketingReady(env),services:[...liveServices],photos_enabled:photosReady(env),photo_retention_days:retentionMode(env)==='expire'?30:null,max_photos:MAX_PHOTOS,manual_photo_quote_enabled:photosReady(env),photo_estimate_enabled:photoEstimateReady(env),route_enabled:mapyReady(env),analytics_enabled:metricsReady(env),analytics_policy:behaviorReady(env)?BEHAVIOR_POLICY:METRICS_POLICY});
  if(u.pathname==='/agent-info.json'){
   const catalog=await (await env.ASSETS.fetch(req)).json();
   const enabled=ready(env);
   catalog.indexing_enabled=seoEnabled(u,seoEnv);
   catalog.status=enabled?(catalog.indexing_enabled?'production':'preproduction'):'preproduction_setup';
   catalog.actions={...catalog.actions,live_api:true,live_booking:false,inquiry_submission:enabled,attachments:photosReady(env),manual_photo_quote:photosReady(env),photo_estimate:photoEstimateReady(env),automatic_route:mapyReady(env),first_party_metrics:metricsReady(env)};
   catalog.health_url='/api/health';
   catalog.services=catalog.services.map(service=>({...service,status:['clearance','moving'].includes(service.id)?(enabled?'inquiries_enabled':'intake_setup'):'planned'}));
   if(['zvladnem.to','www.zvladnem.to','stehovani.zvladnem.to','vyklizeni.zvladnem.to'].includes(u.hostname)){
    catalog.services=catalog.services.map(service=>{const origin='https://'+(service.id==='moving'?'stehovani':'vyklizeni')+'.zvladnem.to';return {...service,pages:{cs:origin+'/',en:origin+'/en/'}}});
   }
   catalog.notice=enabled?'Web přijímá nezávazné poptávky. Cena a termín se potvrzují individuálně.':'Předprodukční web mimo index; příjem poptávek zatím není aktivní. Cena a termín jsou nezávazné.';
   return json(catalog);
  }
  if(!u.pathname.startsWith('/api/')){
   if(['GET','HEAD'].includes(req.method)&&Object.hasOwn(PUBLIC_BUNDLE,u.pathname)){
    const css=u.pathname.endsWith('.css');
    return new Response(req.method==='HEAD'?null:PUBLIC_BUNDLE[u.pathname],{headers:{
     'Content-Type':css?'text/css; charset=utf-8':'application/javascript; charset=utf-8',
     'X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex',
     'Cache-Control':css?'no-cache':'public, max-age=31536000, immutable'
    }});
   }
   const filename=({'/':'index.html','/index':'index.html','/index.html':'index.html','/stehovani':'stehovani.html','/stehovani.html':'stehovani.html','/en/':'en/index.html','/en':'en/index.html','/en/index':'en/index.html','/en/index.html':'en/index.html','/en/stehovani':'en/stehovani.html','/en/stehovani.html':'en/stehovani.html'})[u.pathname];
   const bundled=filename&&['GET','HEAD'].includes(req.method)&&Object.hasOwn(CALCULATOR_HTML,filename);
   const res=bundled?new Response(CALCULATOR_HTML[filename],{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}}):await env.ASSETS.fetch(seoAssetRequest(req,originalUrl,seoEnv));
   const headers=new Headers(res.headers);
   headers.set('X-Robots-Tag','noindex');headers.set('X-Content-Type-Options','nosniff');headers.set('Referrer-Policy','strict-origin-when-cross-origin');headers.set('X-Frame-Options','DENY');headers.set('Permissions-Policy','camera=(), microphone=(), geolocation=()');
   headers.set('Content-Security-Policy',"default-src 'self'; script-src 'self' https://challenges.cloudflare.com https://www.googletagmanager.com; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: https://api.mapy.com; frame-src https://challenges.cloudflare.com; connect-src 'self' https://challenges.cloudflare.com https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com; base-uri 'self'; form-action 'self'; frame-ancestors 'none'");
   if(headers.get('Content-Type')?.includes('text/html'))headers.set('Cache-Control',bundled?'no-store':'no-cache');
   return seoAssetResponse(res,headers,req,originalUrl,seoEnv);
  }
  if(!['/api/inquiries','/api/inquiry-session','/api/estimate','/api/photo-estimate','/api/address-suggest','/api/route','/api/metrics','/api/voucher/request','/api/voucher/confirm','/api/voucher/revoke'].includes(u.pathname))return json({error:'Nenalezeno.'},404);
  if(req.method!=='POST')return json({error:'Použijte POST.'},405,{Allow:'POST'});
  if(req.headers.get('Origin')!==u.origin)return json({error:'Nepovolený původ požadavku.'},403);
  if(!req.headers.get('Content-Type')?.startsWith('application/json'))return json({error:'Je vyžadován JSON.'},415);
  let x;
  try{
   const reader=req.body?.getReader();let size=0,chunks=[];
   if(!reader)throw Error();
   while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>(u.pathname==='/api/inquiries'&&photosReady(env)?MAX_PHOTO_REQUEST_BYTES:u.pathname==='/api/photo-estimate'&&photoEstimateReady(env)?600000:16000)){await reader.cancel();return json({error:'Příliš velký požadavek.'},413)}chunks.push(value)}
   x=JSON.parse(await new Blob(chunks).text());
   if(!x||typeof x!=='object'||Array.isArray(x))throw Error();
  }catch{return json({error:'Neplatný požadavek.'},400)}
  if(u.pathname.startsWith('/api/voucher/'))return voucherApi(req,env,ctx,x);
  if(u.pathname==='/api/inquiry-session'){
   if(!ready(env)||!guardReady(env))return json({error:'Příjem poptávek nyní není dostupný. Zkuste to prosím později.'},503);
   try{
    const now=Date.now(),hour=Math.floor(now/3600000),ip=req.headers.get('CF-Connecting-IP')||'unknown';
    const bucket=await guardKey(env.INTAKE_GUARD_SECRET,'session-ip',ip+'|'+hour);
    if(!await limit(env.DB,'guard:session:'+bucket,40)||!await limit(env.DB,'guard:session:global:'+hour,500))return json({error:'Příliš mnoho pokusů. Zkuste to prosím později.'},429,{'Retry-After':'3600'});
    const token=crypto.randomUUID(),tokenHash=await guardKey(env.INTAKE_GUARD_SECRET,'session-token',token);
    await env.DB.prepare('INSERT INTO intake_guard_sessions(token_hash,host,issued_ms,expires_ms) VALUES (?,?,?,?)').bind(tokenHash,u.hostname,now,now+GUARD_TTL_MS).run();
    return json({token,ttl_ms:GUARD_TTL_MS},201);
   }catch{return json({error:'Online odesílání je nyní nedostupné. Vyplněné údaje ponechte na stránce a zkuste znovu načíst připojení.'},503)}
  }
  if(u.pathname==='/api/photo-estimate'){
   if(!photoEstimateReady(env))return json({error:'Nacenění z fotografií nyní není dostupné.'},503);
   let photos;try{photos=photoRequest(x)}catch(e){return json({error:e.message},400)}
   try{
    const hour=Math.floor(Date.now()/3600000),day=Math.floor(Date.now()/86400000),ip=req.headers.get('CF-Connecting-IP')||'unknown';
    const bucket=await guardKey(env.INTAKE_GUARD_SECRET,'photo-ai-ip',ip+'|'+hour);
    if(!await limit(env.DB,'photo-ai:'+bucket,4)||!await limit(env.DB,'photo-ai:global:'+hour,12))return json({error:'Limit analýz byl dosažen. Použijte běžnou kalkulačku.'},429,{'Retry-After':'3600'});
    const daily=await env.DB.prepare("INSERT INTO intake_rate_limits(bucket,count,expires_at) VALUES (?,1,datetime('now','+1 day')) ON CONFLICT(bucket) DO UPDATE SET count=count+1 RETURNING count").bind('photo-ai:day:'+day).first();
    if(daily.count>30)return json({error:'Denní limit analýz byl dosažen. Použijte běžnou kalkulačku.'},429,{'Retry-After':'3600'});
    return json(await analyzePhotos(x,env,photos));
   }catch{return json({error:'Z fotografií se nepodařilo spolehlivě odhadnout rozsah. Použijte běžnou kalkulačku.'},422)}
  }
  if(u.pathname==='/api/estimate'){let list;try{list=await activePricing(env.DB);}catch{return json({error:'Ceník není právě dostupný.'},503)}try{return json(estimate(x,list))}catch{return json({error:'Zkontrolujte rozsah kalkulace.'},400)}}
  if(u.pathname==='/api/address-suggest'||u.pathname==='/api/route'){
   if(!mapyReady(env))return json({error:'Mapové vyhledávání není dostupné. Zadejte vzdálenost ručně.'},503);
   const kind=u.pathname==='/api/route'?'route':'suggest';
   try{mapyRequest(kind,x)}catch(e){return json({error:e.message},400)}
   try{
    const hour=Math.floor(Date.now()/3600000),ip=req.headers.get('CF-Connecting-IP')||'unknown';
    const bucket=await guardKey(env.INTAKE_GUARD_SECRET||env.TURNSTILE_SECRET,'mapy',ip+'|'+hour);
    if(!await limit(env.DB,'mapy:'+kind+':'+bucket,kind==='route'?8:36)||!await limit(env.DB,'mapy:global:'+hour,100))return json({error:'Limit mapových dotazů byl dosažen. Vzdálenost zadejte ručně.'},429);
    return json(await fetchMapy(kind,x,env));
   }catch{return json({error:'Mapová služba není dostupná. Zadejte vzdálenost ručně.'},503)}
  }
  if(u.pathname==='/api/metrics'){
   if(!metricsReady(env))return json({error:'Měření není aktivní.'},503);
   const detailed=behaviorReady(env);
   const item=detailed?behaviorEvent(x):metricEvent(x);if(!item)return json({error:'Neplatná událost.'},400);
   try{
    const hour=Math.floor(Date.now()/3600000),ip=req.headers.get('CF-Connecting-IP')||'unknown';
    const bucket=await guardKey(env.INTAKE_GUARD_SECRET||env.TURNSTILE_SECRET,'metrics',ip+'|'+hour);
    if(!await limit(env.DB,'metrics:'+bucket,60)||!await limit(env.DB,'metrics:global:'+hour,1000))return json({accepted:false},429);
    if(detailed)await behaviorStatement(env.DB,item).run();
     else await env.DB.batch([metricStatement(env.DB,item.event,item.service),sourceMetricStatement(env.DB,item.event,item.service,x.analytics_source)]);return json({accepted:true});
   }catch{return json({accepted:false},503)}
  }
  if(!ready(env))return json({error:'Příjem poptávek nyní není dostupný. Zkuste to prosím později.'},503);
  if(x.website)return json({error:'Ověření proti spamu selhalo.'},400);
  if(x.review_request===true&&!reviewHost(u,env))return json({error:'Žádost o odkaz k hodnocení není zde dostupná.'},400);
  if(typeof x.request_key!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(x.request_key))return json({error:'Neplatný identifikátor odeslání.'},400);
  let priceList;
  if(x.callback!==true){try{priceList=await activePricing(env.DB);}catch{return json({error:"Ceník není právě dostupný."},503);}}
  let data,photos;
  try{data=normalizeInquiry(x,priceList);photos=normalizePhotos(x.photos,photosReady(env));if(data.scope.quote_mode==='manual_photos'&&photos.length===0)throw Error('Pro nacenění přiložte alespoň jednu fotografii.');if(photos.length)data.scope.photo_count=photos.length;const analysis=await verifyPhotoEstimate(x.photo_estimate,data.service,photos,env);if(analysis)data.scope.photo_estimate=analysis;}catch(e){return json({error:e.message},400)}
  try{
   let voucher=null;
   if(x.voucher_code){
    voucher=await matchVoucher(env,x.voucher_code,data.email,data.service);
    if(!voucher)return json({error:x.language==='en'?'Check the code and email address. First open the link in your voucher email and click “Confirm voucher”. Use the same address for this service, or remove the code to continue without the discount.':'Zkontrolujte kód a e-mail. Nejdřív otevřete odkaz z e-mailu a klikněte na „Potvrdit poukaz“. Pro tuto službu použijte stejný e-mail, nebo kód smažte a pokračujte bez slevy.'},400);
    data.scope.voucher={id:voucher.id,percent:10};
   }
   // Changing the UI language must not create another job or invalidate an otherwise identical retry.
   const previous=await env.DB.prepare('SELECT r.inquiry_id,r.payload_hash,i.spam_state,i.estimate_min_czk,i.estimate_max_czk,i.pricing_version FROM intake_requests r JOIN inquiries i ON i.id=r.inquiry_id WHERE r.request_key=?').bind(x.request_key).first();
   if(previous){data.quote={...data.quote,min_czk:previous.estimate_min_czk,max_czk:previous.estimate_max_czk,pricing_version:previous.pricing_version};}
   const fingerprintData={...data,scope:{...data.scope}};delete fingerprintData.scope.language;
   if(photos.length)fingerprintData.photo_hashes=await Promise.all(photos.map(hash));
   const payloadHash=await hash(JSON.stringify(fingerprintData));
   // A retry after a lost response returns the existing record even if its proof/session was consumed.
   if(previous){if(previous.payload_hash!==payloadHash)return json({error:'Údaje se změnily. Obnovte odeslání.'},409);return json({accepted:true,inquiry_id:previous.inquiry_id,new_inquiry:false,review_pending:previous.spam_state!=='clear'})}
   if(voucher&&!await eligibleVoucher(env,voucher.id))return json({error:x.language==='en'?'Voucher expired or already used.':'Poukaz vypršel nebo již byl využit.'},409);
   const ip=req.headers.get('CF-Connecting-IP')||'unknown',hour=Math.floor(Date.now()/3600000);
   const own=protectionMode(env)==='guard';
   let tokenHash=null,reasons=[],now=Date.now();
   if(own){
    if(!uuid(x.guard_token))return json({error:'Ověření formuláře vypršelo. Zkuste poptávku odeslat znovu.'},400);
    const bucket=await guardKey(env.INTAKE_GUARD_SECRET,'submit-ip',ip+'|'+hour);
    if(!await limit(env.DB,'guard:submit:'+bucket,25)||!await limit(env.DB,'guard:submit:global:'+hour,100))return json({error:'Příliš mnoho pokusů. Zkuste to prosím později.'},429,{'Retry-After':'3600'});
    tokenHash=await guardKey(env.INTAKE_GUARD_SECRET,'session-token',x.guard_token);
    const session=await env.DB.prepare('SELECT host,issued_ms,expires_ms,request_key FROM intake_guard_sessions WHERE token_hash=?').bind(tokenHash).first();
    if(!session||session.host!==u.hostname||session.expires_ms<now||session.request_key)return json({error:'Ověření formuláře vypršelo. Zkuste poptávku odeslat znovu.'},403);
    reasons=riskReasons(data,session.issued_ms,now);
    const phone=await guardKey(env.INTAKE_GUARD_SECRET,'phone',data.phone+'|'+hour);
    if(!await limit(env.DB,'guard:phone:'+phone,4))return json({error:'Pro tento telefon už evidujeme více poptávek. Zkuste to prosím později.'},429,{'Retry-After':'3600'});
    if(data.email){
     const email=await guardKey(env.INTAKE_GUARD_SECRET,'email',data.email+'|'+hour);
     if(!await limit(env.DB,'guard:email:'+email,4))return json({error:'Příliš mnoho pokusů. Zkuste to prosím později.'},429,{'Retry-After':'3600'});
    }
    // A strict global budget bounds email amplification even across distributed senders.
    if(!reasons.length&&!await limit(env.DB,'guard:notification:global:'+hour,30))reasons.push('notification_budget');
   }else{
    const bucket=await hash(env.TURNSTILE_SECRET+'|'+ip+'|'+hour);
    if(!await limit(env.DB,'ip:'+bucket,30))return json({error:'Příliš mnoho pokusů. Zkuste to prosím později.'},429,{'Retry-After':'3600'});
    if(typeof x.turnstile_token!=='string'||x.turnstile_token.length<1||x.turnstile_token.length>2048)return json({error:'Dokončete ověření proti spamu.'},400);
    const verified=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',body:new URLSearchParams({secret:env.TURNSTILE_SECRET,response:x.turnstile_token,remoteip:ip,idempotency_key:x.request_key}),signal:AbortSignal.timeout(10000)});
    if(!verified.ok)return json({error:'Ověření je dočasně nedostupné. Zkuste odeslání znovu.'},503);
    const proof=await verified.json();
    if(!proof.success||proof.hostname!==u.hostname||proof.action!=='inquiry')return json({error:'Ověření vypršelo. Dokončete ho znovu.'},403);
    const phoneBucket=await hash(env.TURNSTILE_SECRET+'|'+data.phone+'|'+hour);
    if(!await limit(env.DB,'phone:'+phoneBucket,8))return json({error:'Pro tento telefon už evidujeme více poptávek. Zkuste to prosím později.'},429,{'Retry-After':'3600'});
   }
   const spamState=reasons.length?'review':'clear';
   const gate=own?' AND EXISTS(SELECT 1 FROM intake_guard_sessions WHERE token_hash=? AND request_key=?)':'';
   const bindings=own?[tokenHash,x.request_key]:[];
   const voucherGate=voucher?' AND EXISTS(SELECT 1 FROM lead_email_contacts l WHERE l.id=? AND '+VOUCHER_ELIGIBLE_SQL+')':'';
   const voucherBindings=voucher?[voucher.id]:[];
   const id=crypto.randomUUID();
   // Save the derived recommendation outside the customer payload fingerprint.
   const plan=data.scope.quote_mode==='callback'?null:clearanceBreakdown({service:data.service,...data.scope},priceList);
   classifyInquiry(data,x.analytics_mode);
   const storedScope=plan?{...data.scope,clearancePlan:plan}:data.scope;
   // Inquiry + deduplication alias + both notifications form one atomic D1 transaction.
   await env.DB.batch([
    ...(own?[env.DB.prepare('UPDATE intake_guard_sessions SET request_key=? WHERE token_hash=? AND host=? AND expires_ms>=? AND request_key IS NULL').bind(x.request_key,tokenHash,u.hostname,now)]:[]),
    env.DB.prepare("INSERT INTO inquiries(id,request_key,service,postcode,scope_json,estimate_min_czk,estimate_max_czk,pricing_version,name,phone,email,timing,preferred_date,note,attribution_json,marketing_consent,payload_hash,fingerprint,privacy_version,spam_state,spam_reasons) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM inquiries WHERE fingerprint=? AND created_at>=datetime('now','-15 minutes'))" + gate + voucherGate + " ON CONFLICT(request_key) DO NOTHING").bind(id,x.request_key,data.service,data.postcode,JSON.stringify(storedScope),data.quote.min_czk,data.quote.max_czk,data.quote.pricing_version,data.name,data.phone,data.email||null,data.timing,data.date,data.note||null,attribution(env,x,data),payloadHash,payloadHash,PRIVACY_VERSION,spamState,JSON.stringify(reasons),payloadHash,...bindings,...voucherBindings),
    ...(voucher?[env.DB.prepare("UPDATE lead_email_contacts SET verified_at=COALESCE(verified_at,CURRENT_TIMESTAMP),voucher_redeemed_at=CURRENT_TIMESTAMP,voucher_inquiry_id=? WHERE id=? AND EXISTS(SELECT 1 FROM inquiries WHERE id=?)").bind(id,voucher.id,id)]:[]),
    env.DB.prepare("INSERT INTO intake_requests(request_key,inquiry_id,payload_hash) SELECT ?,id,? FROM inquiries WHERE (request_key=? OR (fingerprint=? AND created_at>=datetime('now','-15 minutes')))" + gate + " ORDER BY created_at DESC LIMIT 1 ON CONFLICT(request_key) DO NOTHING").bind(x.request_key,payloadHash,x.request_key,payloadHash,...bindings),
    env.DB.prepare("INSERT INTO notification_outbox(inquiry_id,kind) SELECT r.inquiry_id,'operator' FROM intake_requests r JOIN inquiries i ON i.id=r.inquiry_id WHERE r.request_key=? AND i.spam_state='clear' ON CONFLICT(inquiry_id,kind) DO NOTHING").bind(x.request_key),
    env.DB.prepare("INSERT INTO notification_outbox(inquiry_id,kind) SELECT r.inquiry_id,'customer' FROM intake_requests r JOIN inquiries i ON i.id=r.inquiry_id WHERE r.request_key=? AND i.spam_state='clear' AND i.email IS NOT NULL AND i.email<>'' ON CONFLICT(inquiry_id,kind) DO NOTHING").bind(x.request_key),
    ...photos.map((content,i)=>env.DB.prepare('INSERT INTO inquiry_photos(inquiry_id,ordinal,content_b64) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM inquiries WHERE id=?)').bind(id,i+1,content,id))
   ]);
   const saved=await env.DB.prepare('SELECT r.inquiry_id,r.payload_hash,i.spam_state FROM intake_requests r JOIN inquiries i ON i.id=r.inquiry_id WHERE r.request_key=?').bind(x.request_key).first();
   if(!saved||saved.payload_hash!==payloadHash)return json({error:'Údaje se změnily. Obnovte odeslání.'},409);
   // Only the newly inserted inquiry is a conversion; measurement failure never rejects it.
   if(saved.inquiry_id===id&&saved.spam_state==='clear'&&metricsReady(env)&&x.analytics_consent===true){
    try{if(behaviorReady(env)){const item=behaviorEvent(x,data);if(item)await behaviorStatement(env.DB,item).run();}
    else if(x.analytics_policy===METRICS_POLICY&&!(x.callback===true&&data.note))await env.DB.batch([metricStatement(env.DB,'generate_lead',data.service,id),sourceMetricStatement(env.DB,'generate_lead',data.service,x.analytics_source,id)]);
    }catch{console.error('aggregate_metric_failed')}
   }
   if(ctx&&saved.inquiry_id===id){
    const delivery=saved.spam_state==='review'?notifyReview(env,id):deliverNotifications(env,fetch,id);
    ctx.waitUntil(delivery.catch(()=>console.error('notification_delivery_failed')));
   }
   return json({accepted:true,inquiry_id:saved.inquiry_id,new_inquiry:saved.inquiry_id===id,...(saved.inquiry_id===id?{test_inquiry:testInquiry(data)}:{}),review_pending:saved.spam_state!=='clear'},saved.inquiry_id===id?201:200);
  }catch{return json({error:'Přijetí poptávky se nepodařilo potvrdit. Zkuste odeslání znovu se stejnými údaji.'},503)}
 },
 async scheduled(event,env,ctx){
  if(!env.DB)return;
  // Production has one hourly trigger. Keep the legacy minute trigger compatible.
  // Run independent jobs even when another service or table is unavailable.
  const hourly=event?.cron==='0 * * * *';
  const jobs=[];
  function run(label,job){jobs.push(Promise.resolve().then(job).catch(()=>console.error(label)))}
  if(env.INQUIRIES_ENABLED==='true'){
   run('notification_delivery_failed',()=>deliverNotifications(env));
   if(hourly)run('review_notice_failed',()=>notifyReview(env));
   if(hourly)run('review_request_failed',()=>deliverReviews(env));
   run('rate_cleanup_failed',()=>env.DB.prepare("DELETE FROM intake_rate_limits WHERE expires_at<datetime('now','-1 hour')").run());
   run('session_cleanup_failed',()=>env.DB.prepare('DELETE FROM intake_guard_sessions WHERE expires_ms<?').bind(Date.now()).run());
   if(hourly&&env.PORTALS_ENABLED==='true')run('partner_session_cleanup_failed',()=>env.DB.prepare('DELETE FROM partner_sessions WHERE expires<=?').bind(Math.floor(Date.now()/1000)).run());
  }
  // Stop accepting new uploads independently of the 30-day limit on existing copies.
  if(hourly)run('photo_retention_failed',async()=>{
   const mode=retentionMode(env);
   let removed=0;
   for(let batch=0;batch<5;batch++){
    const counts=await retainPhotos(env.DB,mode);
    removed+=counts.removed;
    if(!counts.removed||!counts.ready&&!counts.held||batch===4){
     console.log('photo_retention',{...counts,removed});
     break;
    }
   }
  });
  if(behaviorReady(env)&&(hourly||new Date(event?.scheduledTime??Date.now()).getUTCMinutes()===0))run('weekly_behavior_report_failed',()=>storeWeeklyReport(env.DB));
  if(hourly&&marketingReady(env))run('lead_marketing_run_failed',()=>deliverMarketing(env));
  if(hourly&&vouchersReady(env)){
   run('voucher_delivery_failed',()=>deliverVouchers(env));
   run('voucher_cleanup_failed',()=>env.DB.prepare("DELETE FROM lead_email_contacts WHERE verified_at IS NULL AND voucher_inquiry_id IS NULL AND created_at<datetime('now','-30 days')").run());
  }
  ctx.waitUntil(Promise.all(jobs));
 }
};
