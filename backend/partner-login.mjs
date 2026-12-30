import {guardKey,guardReady} from './intake-guard.mjs';
import {TEST_ID} from './partner-profiles.mjs';
const origin='https://zvladnem.to';
const cookie='__Host-zvpartner';
const opaque=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('');
const valid=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const hash=(env,kind,value)=>guardKey(env.INTAKE_GUARD_SECRET,'partners-v1-'+kind,value);
const reply=(body,status=200,session)=>new Response(JSON.stringify(body),{status,headers:{
 'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Robots-Tag':'noindex',
 ...(session===undefined?{}:{'Set-Cookie':cookie+'='+session+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+(session?28800:0)})
}});
const fail=()=>reply({ok:false},401);
const keyOf=req=>req.headers.get('Cookie')?.split(';').map(v=>v.trim()).find(v=>v.startsWith(cookie+'='))?.slice(cookie.length+1);
const now=()=>Math.floor(Date.now()/1000);
async function limit(env,bucket,maximum,seconds){
 const key=await hash(env,'rate',bucket+'|'+Math.floor(now()/seconds));
 const row=await env.DB.prepare("INSERT INTO intake_rate_limits(bucket,count,expires_at) VALUES (?,1,datetime('now','+2 hours')) ON CONFLICT(bucket) DO UPDATE SET count=count+1 RETURNING count").bind('partner:'+key).first();
 return row.count<=maximum;
}
const active="p.status<>'suspended' AND lower(p.email)=a.email";
export async function invite(env,id,subject,reset=false,expectedEmail){
 if(!guardReady(env)||!env.MAIL_API_KEY||!env.MAIL_FROM)return false;
 const db=env.DB;
 const p=await db.prepare("SELECT p.id,lower(p.email) email,a.verifier FROM partners p LEFT JOIN partner_logins a ON a.partner_id=p.id WHERE p.id=? AND p.status<>'suspended' AND (a.email IS NULL OR a.email=lower(p.email))").bind(id).first();
 if(!p||!!p.verifier!==reset||(expectedEmail!==undefined&&expectedEmail!==p.email)||!await limit(env,'mail:'+id,4,3600))return false;
 if(id===TEST_ID&&p.email!==env.OPERATOR_EMAIL.toLowerCase())return false;
 const token=opaque(),digest=await hash(env,'link',token);
 const saved=await db.batch([
 db.prepare("DELETE FROM partner_links WHERE expires<=?").bind(now()),
 db.prepare("DELETE FROM partner_sessions WHERE expires<=?").bind(now()),
 db.prepare("INSERT INTO partner_logins(partner_id,email) VALUES (?,?) ON CONFLICT(partner_id) DO NOTHING").bind(id,p.email),
 db.prepare("INSERT INTO partner_links(digest,partner_id,generation,expires,issued_by) SELECT ?,partner_id,generation,?,? FROM partner_logins WHERE partner_id=? AND email=? AND (verifier IS NOT NULL)=?").bind(digest,now()+(reset?1800:86400),subject,id,p.email,Number(reset))
 ]);
 if(saved[3].meta.changes!==1)return false;
 const url=origin+'/partner#'+(reset?'obnova':'pozvanka')+'='+token;
 const title=reset?'Obnovení hesla':'Pozvánka do partnerské administrace';
 const cta=reset?'Obnovit heslo':'Nastavit vlastní heslo';
 const note='Odkaz lze použít jednou a platí '+(reset?'30 minut.':'24 hodin.')+' Pokud jste zprávu nečekali, ignorujte ji. Odkaz nikomu nepřeposílejte.';
 const info='Vaše přihlašovací jméno je tento e-mail. Příště se přihlaste e-mailem a vlastním heslem.';
 const body={from:env.MAIL_FROM,to:[p.email],subject:(id===TEST_ID?'TEST – ':'')+title+' – Zvládnem.to',
 text:[title,info,cta,url,note,'Přihlášení: '+origin+'/partner','Tým Zvládnem.to'].join('\n\n'),
 html:'<div style="font:16px/1.6 Arial;color:#123e34;max-width:560px;margin:auto"><img width="154" alt="Zvládnem.to" src="'+origin+'/assets/mail-logo.png"><h2>'+title+'</h2><p>'+info+'</p><p><a style="display:inline-block;background:#075941;color:white;border-radius:8px;padding:12px 18px" href="'+url+'">'+cta+'</a></p><p>'+note+'</p><a href="'+origin+'/partner">Přihlášení pro partnery</a><p>Tým Zvládnem.to</p></div>'};
 try{
 const res=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.MAIL_API_KEY,'Content-Type':'application/json','Idempotency-Key':'partner-login/'+digest},body:JSON.stringify(body),signal:AbortSignal.timeout(12000)});
 if(res.ok&&(await res.json()).id)return true;
 }catch{}
 await db.prepare('DELETE FROM partner_links WHERE digest=?').bind(digest).run();return false;
}
export async function partnerSession(req,env){
 const raw=keyOf(req);
 if(!valid(raw)||!guardReady(env)||env.PORTALS_ENABLED!=='true')return null;
 const p=await env.DB.prepare("SELECT p.id,p.status,p.contract_accepted_at,a.email FROM partner_sessions s JOIN partner_logins a ON a.partner_id=s.partner_id AND a.generation=s.generation JOIN partners p ON p.id=a.partner_id WHERE s.digest=? AND s.expires>? AND "+active).bind(await hash(env,'session',raw),now()).first();
 if(!p||p.id===TEST_ID&&p.email!==env.OPERATOR_EMAIL.toLowerCase())return null;
 return {role:'partner',subject:'partner-login:'+p.id,partner_id:p.id,ready:p.status==='approved'&&!!(p.contract_accepted_at||p.id===TEST_ID)};
}
export async function loginApi(req,env,ctx,op){
 const db=env.DB;
 if(!guardReady(env)||env.PORTALS_ENABLED!=='true'||req.method!=='POST'||req.headers.get('Origin')!==origin||!req.headers.get('Content-Type')?.startsWith('application/json'))return reply({},403);
 const raw=await req.text();if(raw.length>1500)return reply({},413);
 let x;try{x=JSON.parse(raw)}catch{return reply({},400)}
 if(op==='logout'){
 const key=keyOf(req);if(valid(key))await db.prepare('DELETE FROM partner_sessions WHERE digest=?').bind(await hash(env,'session',key)).run();
 return reply({ok:true},200,'');
 }
 if(!['login','set','forgot'].includes(op))return reply({},404);
 const email=typeof x?.email==='string'?x.email.trim().toLowerCase():'';
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)return fail();
 const ip=req.headers.get('CF-Connecting-IP')||'unknown';
 if(!await limit(env,op+':ip:'+ip,30,900)||!await limit(env,op+':email:'+email,op==='forgot'?3:10,900))return reply({},429);
 if(op==='forgot'){
 const send=async()=>{const r=await db.prepare('SELECT partner_id FROM partner_logins WHERE email=? AND verifier IS NOT NULL').bind(email).first();if(r)await invite(env,r.partner_id,'self',true,email)};
 ctx.waitUntil(send().catch(()=>{}));return reply({ok:true},202);
 }
 if(!valid(x.proof))return fail();
 const verifier=await hash(env,'verifier',email+'|'+x.proof);
 if(op==='set'){
 if(!valid(x.token))return fail();
 const digest=await hash(env,'link',x.token);
 const results=await db.batch([
 db.prepare("UPDATE partner_logins SET verifier=?,generation=generation+1,changed_at=CURRENT_TIMESTAMP WHERE email=? AND EXISTS(SELECT 1 FROM partner_links l JOIN partners p ON p.id=l.partner_id WHERE l.digest=? AND l.expires>? AND p.status<>'suspended' AND lower(p.email)=partner_logins.email AND l.partner_id=partner_logins.partner_id AND l.generation=partner_logins.generation)").bind(verifier,email,digest,now()),
 db.prepare("DELETE FROM partner_links WHERE partner_id IN (SELECT partner_id FROM partner_logins WHERE email=?) AND changes()=1").bind(email)
 ]);
 return results[0].meta.changes===1?reply({ok:true},200,''):fail();
 }
 const key=opaque();
 const result=await db.prepare("INSERT INTO partner_sessions(digest,partner_id,generation,expires) SELECT ?,a.partner_id,a.generation,? FROM partner_logins a JOIN partners p ON p.id=a.partner_id WHERE a.email=? AND a.verifier=? AND "+active).bind(await hash(env,'session',key),now()+28800,email,verifier).run();
 return result.meta.changes===1?reply({ok:true},200,key):fail();
}
