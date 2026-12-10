import {portal} from './portal.mjs';
const version='demo-size-v4';
const sizes={item:[1,2.5,4,8],flat:[7,10,15,20,26,34],house:[15,24,36,48],cellar:[3,6,12,20],clean:[30,60,90,150],garden:[50,150,300,600],green:[1,3,6,12],rubble:[.5,1,2,4]};
const rates={item:[1200,590],flat:[1200,590],house:[1200,590],cellar:[1200,590],clean:[800,55],garden:[1200,22],green:[1200,650],rubble:[1800,2200]};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex'}});
function fail(message){throw new Error(message)}
function movingEstimate(x){const volumes=[2,8,14,22,32,40,16],fill=[.55,1,1.5];if(!Number.isInteger(x.size)||!volumes[x.size]||!Number.isInteger(x.fill)||!fill[x.fill]||!Number.isFinite(x.km)||x.km<0||x.km>1500)throw Error('Neplatný rozsah nebo vzdálenost');const volume=volumes[x.size]*fill[x.fill];const vanCapacity=14,largeCapacity=32;const trips=Math.ceil(volume/(volume<=vanCapacity?vanCapacity:largeCapacity));const vehicle=volume<=vanCapacity?'dodávka':'větší stěhovací vůz';const access=a=>{if(!Number.isInteger(a.floor)||a.floor< -2||a.floor>10||![0,1,2].includes(a.lift)||![0,1,2,3].includes(a.carry))throw Error('Neplatný přístup');return (a.floor===0?1:a.lift===2?1.05:a.lift===1?1.2:1+.2*Math.abs(a.floor))*(1+[0,.1,.25,.5][a.carry])};const labor=Math.max(2,volume/5)*((access(x.from)+access(x.to))/2);const transport=15*2*x.km*trips;const base=1000+transport+labor*850;return {min:Math.ceil(Math.max(2500,base*.9)/100)*100,max:Math.ceil(Math.max(2500,base*1.3)/100)*100,vehicle,trips};}
export function estimate(x){
 if(x?.service==='moving'){if(!x.from||!x.to)fail('Invalid moving scope');if(x.km===null){movingEstimate({...x,km:0});return {min_czk:null,max_czk:null,currency:'CZK',pricing_version:'moving-v1',binding:false,vat_status:'unconfirmed',availability:'unverified'};}const q=movingEstimate(x);return {min_czk:q.min,max_czk:q.max,currency:'CZK',pricing_version:'moving-v1',binding:false,vat_status:'unconfirmed',availability:'unverified'};}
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
 if(u.pathname.startsWith('/api/portal/'))return portal(req,env);
 if(u.pathname==='/api/health')return json({status:'ok',inquiries_enabled:env.INQUIRIES_ENABLED==='true'&&!!env.DB&&!!env.TURNSTILE_SECRET&&!!env.TURNSTILE_SITE_KEY&&!!env.PRIVACY_URL&&!!env.MAIL_API_KEY&&!!env.MAIL_FROM&&!!env.OPERATOR_EMAIL,turnstile_site_key:env.TURNSTILE_SITE_KEY||null,privacy_url:env.PRIVACY_URL||null});
 if(u.pathname==='/robots.txt')return new Response('User-agent: *\nDisallow: /api/\n',{headers:{'Content-Type':'text/plain'}});
 if(!u.pathname.startsWith('/api/')){const res=await env.ASSETS.fetch(req);const headers=new Headers(res.headers);headers.set('X-Robots-Tag','noindex');return new Response(res.body,{status:res.status,headers})}
 if(req.method!=='POST')return json({error:'Method not allowed'},405);
 if(req.headers.get('Origin')&&req.headers.get('Origin')!==u.origin)return json({error:'Origin not allowed'},403);
 if(!req.headers.get('Content-Type')?.startsWith('application/json'))return json({error:'JSON required'},415);
 let x;try{const raw=await req.text();if(raw.length>16000)return json({error:'Too large'},413);x=JSON.parse(raw)}catch{return json({error:'Invalid JSON'},400)}
 let q;try{q=estimate(x)}catch(e){return json({error:e.message},400)}
 if(u.pathname==='/api/estimate')return json(q);
 if(u.pathname!=='/api/inquiries')return json({error:'Not found'},404);
 if(env.INQUIRIES_ENABLED!=='true'||!env.DB||!env.TURNSTILE_SECRET||!env.TURNSTILE_SITE_KEY||!env.PRIVACY_URL||!env.MAIL_API_KEY||!env.MAIL_FROM||!env.OPERATOR_EMAIL)return json({error:'Inquiry service not enabled'},503);
 const str=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
 if(!str(x.name,100)||!str(x.phone,20)||!/^\+?[0-9 ()-]{9,20}$/.test(x.phone)||!/^\d{5}$/.test(x.postcode)||!str(x.request_key,80)||!str(x.turnstile_token,2048)||!['asap','week','flexible','specific'].includes(x.timing)||x.privacy_ack!==true)return json({error:'Invalid inquiry'},400);
 if(x.email&&(!str(x.email,254)||!/^\S+@\S+\.\S+$/.test(x.email)))return json({error:'Invalid email'},400);
 if(x.note&&typeof x.note!=='string'||(x.note||'').length>1000)return json({error:'Invalid note'},400);
 if(x.timing==='specific'&&(!/^\d{4}-\d{2}-\d{2}$/.test(x.date||'')||!Number.isFinite(Date.parse(x.date))||new Date(x.date).toISOString().slice(0,10)!==x.date||x.date<new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Prague'})))return json({error:'Invalid date'},400);
 try{
 const verify=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',body:new URLSearchParams({secret:env.TURNSTILE_SECRET,response:x.turnstile_token})});
 const proof=await verify.json();if(!proof.success||proof.hostname!==u.hostname||proof.action!=='inquiry')return json({error:'Verification failed'},403);
 if(x.service==='moving'&&(!str(x.from_address,160)||!str(x.to_address,160)))return json({error:'Invalid moving addresses'},400);
 const id=crypto.randomUUID(),scope=JSON.stringify(x.service==='moving'?{size:x.size,fill:x.fill,km:x.km,from:x.from,to:x.to,from_address:x.from_address,to_address:x.to_address,extras:Array.isArray(x.extras)?x.extras.filter(v=>typeof v==='string').slice(0,4).map(v=>v.slice(0,100)):[],locality:x.locality||null}:{size:x.size,fill:x.fill,floor:x.floor,elevator:x.elevator,carry:x.carry,combined:x.combined===true,locality:typeof x.locality==='string'&&/^[a-z0-9-]{1,80}$/.test(x.locality)?x.locality:null});
 const attr={};if(x.marketing_consent===true)for(const k of ['utm_source','utm_medium','utm_campaign','utm_content','gclid','fbclid','sznclid'])if(typeof x.attribution?.[k]==='string')attr[k]=x.attribution[k].slice(0,200);
 // D1 batch is atomic: an accepted inquiry always has an operator notification.
 await env.DB.batch([
 env.DB.prepare('INSERT INTO inquiries(id,request_key,service,postcode,scope_json,estimate_min_czk,estimate_max_czk,pricing_version,name,phone,email,timing,preferred_date,note,attribution_json,marketing_consent) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(request_key) DO NOTHING').bind(id,x.request_key,x.service,x.postcode,scope,q.min_czk??0,q.max_czk??0,q.pricing_version,x.name,x.phone,x.email||null,x.timing,x.timing==='specific'?x.date:null,x.note||null,JSON.stringify(attr),x.marketing_consent===true?1:0),
 env.DB.prepare("INSERT INTO notification_outbox(inquiry_id,kind) SELECT id,'operator' FROM inquiries WHERE request_key=? ON CONFLICT(inquiry_id,kind) DO NOTHING").bind(x.request_key),
 env.DB.prepare("INSERT INTO notification_outbox(inquiry_id,kind) SELECT id,'customer' FROM inquiries WHERE request_key=? AND email IS NOT NULL AND email<>'' ON CONFLICT(inquiry_id,kind) DO NOTHING").bind(x.request_key)
 ]);
 const row=await env.DB.prepare('SELECT id FROM inquiries WHERE request_key=?').bind(x.request_key).first();
 return json({inquiry_id:row.id,accepted:true,new_inquiry:row.id===id},row.id===id?201:200)
 }catch{return json({error:'Inquiry temporarily unavailable'},503)}
 },async scheduled(_event,env,ctx){ctx.waitUntil(deliverNotifications(env));}};
export async function deliverNotifications(env){
 if(!env.DB||!env.MAIL_API_KEY||!env.MAIL_FROM||!env.OPERATOR_EMAIL)return;
 const rows=await env.DB.prepare("SELECT o.inquiry_id,o.kind,i.email,i.name,i.phone,i.service,i.postcode,i.scope_json,i.timing,i.preferred_date,i.note,i.estimate_min_czk,i.estimate_max_czk FROM notification_outbox o JOIN inquiries i ON i.id=o.inquiry_id WHERE o.sent_at IS NULL AND o.attempts<10 AND (o.last_attempt IS NULL OR o.last_attempt<datetime('now','-2 minutes')) AND o.created_at>datetime('now','-23 hours') ORDER BY o.created_at LIMIT 20").all();
 for(const row of rows.results||[]){
 const claim=await env.DB.prepare("UPDATE notification_outbox SET attempts=attempts+1,last_attempt=CURRENT_TIMESTAMP WHERE inquiry_id=? AND kind=? AND sent_at IS NULL AND attempts<10 AND (last_attempt IS NULL OR last_attempt<datetime('now','-2 minutes'))").bind(row.inquiry_id,row.kind).run();if(claim.meta?.changes!==1)continue;
 const customer=row.kind==='customer';const recipient=customer?row.email:env.OPERATOR_EMAIL;if(!recipient)continue;
 const subject=customer?'Děkujeme za Vaši poptávku – Vyřešíme.to':'Nová poptávka – Vyřešíme.to';
 const body=customer?'Dobrý den,\\n\\nděkujeme za Vaši poptávku. V pořádku jsme ji obdrželi a co nejdříve se jí budeme věnovat. Ozveme se Vám s dalším postupem.\\n\\nTým Vyřešíme.to\\nČíslo poptávky: '+row.inquiry_id:['Nová poptávka byla uložena do evidence.', 'Číslo: '+row.inquiry_id,'Služba: '+row.service,'PSČ: '+row.postcode,'Jméno: '+row.name,'Telefon: '+row.phone,'E-mail: '+(row.email||'neuveden'),'Termín: '+row.timing+' '+(row.preferred_date||''),'Odhad: '+(row.estimate_max_czk?row.estimate_min_czk+'–'+row.estimate_max_czk+' Kč':'individuální'),'Rozsah: '+row.scope_json,'Poznámka: '+(row.note||'')].join('\n');
 try{const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.MAIL_API_KEY,'Content-Type':'application/json','Idempotency-Key':'inquiry/'+row.inquiry_id+'/'+row.kind},body:JSON.stringify({from:env.MAIL_FROM,to:[recipient],subject,text:body})});if(response.ok)await env.DB.prepare("UPDATE notification_outbox SET sent_at=CURRENT_TIMESTAMP WHERE inquiry_id=? AND kind=?").bind(row.inquiry_id,row.kind).run()}catch{/* retained for bounded retry */}
 }
}
