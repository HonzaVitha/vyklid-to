import {guardKey} from './intake-guard.mjs';
export const TEST_ID='TEST-mail-partner';
const regions='Praha|Středočeský|Jihočeský|Plzeňský|Karlovarský|Ústecký|Liberecký|Královéhradecký|Pardubický|Vysočina|Jihomoravský|Olomoucký|Zlínský|Moravskoslezský'.split('|');
const clean=(v,n=160)=>typeof v==='string'&&v.trim().length<=n?v.trim():'';
const label=/(?:^|\s)(?:TEST|REG)(?:[\s–—:#-]|$)/i;
export async function saveProfile(env,x,actor,reply){
 const db=env.DB,test=x.test===true,id=test?TEST_ID:x.id||crypto.randomUUID();
 const email=test?env.OPERATOR_EMAIL:clean(x.email,254).toLowerCase();
 const company=test?'TEST Partner':clean(x.company_name),ico=test?null:clean(x.company_id);
 if(!email||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email)||!company||(!test&&(label.test(company)||!/^\d{8}$/.test(ico)||email===env.OPERATOR_EMAIL?.toLowerCase()||id===TEST_ID)))return reply({error:'Zkontrolujte firmu, osmimístné IČO a e-mail.'},400);
 const p={};
 for(const k of ['name','phone','dic','address','billing','fleet','notes'])p[k]=clean(x[k],k==='fleet'||k==='notes'?1200:220);
 p.regions=regions.filter(r=>Array.isArray(x.regions)&&x.regions.includes(r));
 p.radius=x.mode==='radius'?Number(x.radius):null;
 if(p.radius!==null)p.regions=[];
 if(!test&&(!p.name||!p.phone||!p.address||!p.fleet||(!p.regions.length&&!(Number.isInteger(p.radius)&&p.radius>0&&p.radius<=2000))))return reply({error:'Doplňte kontakt, sídlo, vozový park a kraje nebo okruh 1–2 000 km.'},400);
 if(test)Object.assign(p,{name:'TEST Partner',regions:['Jihočeský'],fleet:'TEST dodávka',radius:null});
 if(await db.prepare("SELECT id FROM partners WHERE id<>? AND (lower(email)=? OR company_id=?)").bind(id,email,ico).first())return reply({error:'E-mail nebo IČO už patří jinému partnerovi.'},400);
 const edits=!!x.id;
 if(edits&&(test||!Number.isSafeInteger(x.revision)))return reply({error:'Neplatná revize.'},400);
 const stm=edits?db.prepare("UPDATE partners SET company_name=? WHERE id=? AND email=? AND company_id=? AND EXISTS(SELECT 1 FROM partner_profiles WHERE partner_id=? AND revision=?)").bind(company,id,email,ico,id,x.revision):
 db.prepare("INSERT INTO partners(id,company_name,company_id,email,status) SELECT ?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM partners WHERE lower(email)=? OR company_id=? OR id=?)").bind(id,company,ico,email,test?'approved':'pending',email,ico,id);
 const r=await db.batch([stm,db.prepare("INSERT INTO partner_profiles(partner_id,profile_json,changed_by) SELECT ?,?,? WHERE changes()=1 ON CONFLICT(partner_id) DO UPDATE SET profile_json=excluded.profile_json,changed_by=excluded.changed_by,revision=revision+1,updated_at=CURRENT_TIMESTAMP").bind(id,JSON.stringify(p),actor.subject)]);
 return r[1].meta.changes===1?reply({ok:true,id}):reply({error:'Conflict'},409);
}
export const testOffer=(pair,env)=>pair.email===env.OPERATOR_EMAIL&&pair.company_name==='TEST Partner'&&/^TEST\s/.test(pair.name)&&String(pair.customer).toLowerCase().startsWith(env.OPERATOR_EMAIL.split('@')[0]+'+test-voucher-')&&String(pair.customer).endsWith('@'+env.OPERATOR_EMAIL.split('@')[1]);
const signature=(env,id,v)=>guardKey(env.INTAKE_GUARD_SECRET,'test-partner-offer-v1',id+'|'+v+'|'+env.OPERATOR_EMAIL);
export async function notifyOffer(env,id,pid,v,pair,send=fetch){
 const test=pid===TEST_ID;
 if(test&&!testOffer(pair,env))return false;
 const link=test?'https://zvladnem.to/test-nabidka#'+id+'.'+v+'.'+await signature(env,id,v):'https://zvladnem.to/staff';
 const title=(test?'TEST – ':'')+'Nabídka zakázky – '+(pair.service==='moving'?'Stěhování':'Vyklízení');
 const body=title+'\nCena zákazníkovi '+pair.price_czk+' Kč\nProvize bez DPH '+pair.fee_czk+' Kč\n\n'+(test?'Otevřít TEST nabídku do 24 hodin. Odkaz nepřeposílejte.':'Přihlaste se do portálu partnera.')+'\n'+link+'\n\nTým Zvládnem.to';
 try{
 const res=await send('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.MAIL_API_KEY,'Content-Type':'application/json','Idempotency-Key':'partner-offer/'+id+'/'+pid+'/'+v},body:JSON.stringify({from:env.MAIL_FROM,to:[pair.email],subject:title,text:body}),signal:AbortSignal.timeout(12000)});
 if(!res.ok||!(await res.json()).id)return false;
 await env.DB.prepare("UPDATE partner_offer_mail SET sent_at=CURRENT_TIMESTAMP WHERE job_id=? AND partner_id=? AND revision=?").bind(id,pid,v).run();return true;
 }catch{return false}
}
export async function testAction(req,env,reply,run){
 if(req.method!=='POST'||req.headers.get('Origin')!=='https://zvladnem.to'||!req.headers.get('Content-Type')?.startsWith('application/json')||env.PORTALS_ENABLED!=='true')return reply({},403);
 const raw=await req.text();if(raw.length>480)return reply({},400);
 const {key,action}=JSON.parse(raw);
 if(!/^[a-f0-9-]{36}\.\d{1,9}\.[a-f0-9]{64}$/.test(key)||!['show','accept','complete'].includes(action))return reply({},400);
 const [id,v,s]=key.split('.');
 if(await signature(env,id,v)!==s)return reply({},403);
 const row=await env.DB.prepare("SELECT j.price_czk,j.fee_czk,j.status,j.revision,j.partner_id,i.name,i.email customer,i.service,p.company_name,p.email,o.status offer FROM partner_offer_mail m JOIN partners p ON p.id=m.partner_id JOIN partner_jobs j ON j.id=m.job_id JOIN inquiries i ON i.id=j.inquiry_id JOIN job_offers o ON o.job_id=j.id AND o.partner_id=p.id WHERE m.partner_id=? AND m.job_id=? AND m.revision=? AND m.created_at>datetime('now','-24 hours') AND p.status='approved'").bind(TEST_ID,id,Number(v)).first();
 if(!row||!testOffer(row,env))return reply({},403);
 const open=row.offer==='open'&&row.status==='offered'&&row.revision===Number(v);
 const assigned=row.offer==='accepted'&&row.partner_id===TEST_ID;
 if(!open&&!assigned)return reply({},409);
 if(action==='show')return reply({status:row.status,price:row.price_czk,fee:row.fee_czk,service:row.service});
 if(action==='accept'?!open:!assigned||row.status!=='assigned')return reply({},409);
 return run(action,id,{subject:'TEST-email-partner',role:'partner',partner_id:TEST_ID});
}
