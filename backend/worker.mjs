const version='demo-size-v4';
const sizes={item:[1,2.5,4,8],flat:[7,10,15,20,26,34],house:[15,24,36,48],cellar:[3,6,12,20],clean:[30,60,90,150],garden:[50,150,300,600],green:[1,3,6,12],rubble:[.5,1,2,4]};
const rates={item:[1200,590],flat:[1200,590],house:[1200,590],cellar:[1200,590],clean:[800,55],garden:[1200,22],green:[1200,650],rubble:[1800,2200]};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex'}});
function fail(message){throw new Error(message)}
export function estimate(x){
 if(!x||!Object.hasOwn(sizes,x.service)||!sizes[x.service].includes(x.size))fail('Invalid service or size');
 const t=x.service,fillTypes=['flat','house','cellar'],moving=['item','flat','house','cellar','green','rubble'];
 const fill=fillTypes.includes(t)?x.fill:1;
 if(![.35,.65,1,1.5,2].includes(fill))fail('Invalid furnishing level');
 if(!Number.isInteger(x.floor)||x.floor< -2||x.floor>10||!['none','small','large'].includes(x.elevator)||![0,1,2,3].includes(x.carry))fail('Invalid access');
 const q=x.size*fill,[base,rate]=rates[t],carry=1+[0,.10,.25,.50][x.carry],stairs=x.floor===0?1:x.elevator==='large'?1.05:x.elevator==='small'?1.20:1+.25*Math.abs(x.floor);
 const total=base+q*rate+(moving.includes(t)?q*rate*.5*((t==='green'?carry:stairs*carry)-1):0);
 const min=['item','flat','house','cellar'].includes(t)?2000:0;
 const round=n=>Math.round(n/100)*100;
 return {min_czk:round(Math.max(min,total*.9)),max_czk:round(Math.max(min,total*1.25)),currency:'CZK',pricing_version:version,binding:false,vat_status:'unconfirmed',availability:'unverified',additional_services_excluded:true};
}
export default {async fetch(req,env){
 const u=new URL(req.url);
 if(u.pathname==='/api/health')return json({status:'ok',inquiries_enabled:env.INQUIRIES_ENABLED==='true'&&!!env.DB&&!!env.TURNSTILE_SECRET&&!!env.TURNSTILE_SITE_KEY&&!!env.PRIVACY_URL,turnstile_site_key:env.TURNSTILE_SITE_KEY||null,privacy_url:env.PRIVACY_URL||null});
 if(u.pathname==='/robots.txt')return new Response('User-agent: *\nDisallow: /api/\n',{headers:{'Content-Type':'text/plain'}});
 if(!u.pathname.startsWith('/api/')){const res=await env.ASSETS.fetch(req);const headers=new Headers(res.headers);headers.set('X-Robots-Tag','noindex');return new Response(res.body,{status:res.status,headers})}
 if(req.method!=='POST')return json({error:'Method not allowed'},405);
 if(req.headers.get('Origin')&&req.headers.get('Origin')!==u.origin)return json({error:'Origin not allowed'},403);
 if(!req.headers.get('Content-Type')?.startsWith('application/json'))return json({error:'JSON required'},415);
 let x;try{const raw=await req.text();if(raw.length>16000)return json({error:'Too large'},413);x=JSON.parse(raw)}catch{return json({error:'Invalid JSON'},400)}
 let q;try{q=estimate(x)}catch(e){return json({error:e.message},400)}
 if(u.pathname==='/api/estimate')return json(q);
 if(u.pathname!=='/api/inquiries')return json({error:'Not found'},404);
 if(env.INQUIRIES_ENABLED!=='true'||!env.DB||!env.TURNSTILE_SECRET||!env.TURNSTILE_SITE_KEY||!env.PRIVACY_URL)return json({error:'Inquiry service not enabled'},503);
 const str=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
 if(!str(x.name,100)||!str(x.phone,20)||!/^\+?[0-9 ()-]{9,20}$/.test(x.phone)||!/^\d{5}$/.test(x.postcode)||!str(x.request_key,80)||!str(x.turnstile_token,2048)||!['asap','week','flexible','specific'].includes(x.timing)||x.privacy_ack!==true)return json({error:'Invalid inquiry'},400);
 if(x.email&&(!str(x.email,254)||!/^\S+@\S+\.\S+$/.test(x.email)))return json({error:'Invalid email'},400);
 if(x.note&&typeof x.note!=='string'||(x.note||'').length>1000)return json({error:'Invalid note'},400);
 if(x.timing==='specific'&&(!/^\d{4}-\d{2}-\d{2}$/.test(x.date||'')||!Number.isFinite(Date.parse(x.date))||new Date(x.date).toISOString().slice(0,10)!==x.date||x.date<new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Prague'})))return json({error:'Invalid date'},400);
 try{
 const verify=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',body:new URLSearchParams({secret:env.TURNSTILE_SECRET,response:x.turnstile_token})});
 const proof=await verify.json();if(!proof.success||proof.hostname!==u.hostname||proof.action!=='inquiry')return json({error:'Verification failed'},403);
 const id=crypto.randomUUID(),scope=JSON.stringify({size:x.size,fill:x.fill,floor:x.floor,elevator:x.elevator,carry:x.carry,combined:x.combined===true,locality:typeof x.locality==='string'&&/^[a-z0-9-]{1,80}$/.test(x.locality)?x.locality:null});
 const attr={};if(x.marketing_consent===true)for(const k of ['utm_source','utm_medium','utm_campaign','utm_content','gclid','fbclid','sznclid'])if(typeof x.attribution?.[k]==='string')attr[k]=x.attribution[k].slice(0,200);
 await env.DB.prepare('INSERT INTO inquiries(id,request_key,service,postcode,scope_json,estimate_min_czk,estimate_max_czk,pricing_version,name,phone,email,timing,preferred_date,note,attribution_json,marketing_consent) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(request_key) DO NOTHING').bind(id,x.request_key,x.service,x.postcode,scope,q.min_czk,q.max_czk,version,x.name,x.phone,x.email||null,x.timing,x.timing==='specific'?x.date:null,x.note||null,JSON.stringify(attr),x.marketing_consent===true?1:0).run();
 const row=await env.DB.prepare('SELECT id FROM inquiries WHERE request_key=?').bind(x.request_key).first();
 return json({inquiry_id:row.id,accepted:true,new_inquiry:row.id===id},row.id===id?201:200)
 }catch{return json({error:'Inquiry temporarily unavailable'},503)}
 }};
