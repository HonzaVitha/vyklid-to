export const TEST_ID='TEST-mail-partner';
// Internal partner IDs are assigned server-side. Production profiles use UUIDs.
// TEST-* covers TEST_ID and the earlier TEST-A/B/P/supplier fixtures. Never
// base a financial decision on a customer's name, note, or contact address.
export const livePartnerSQL="j.partner_id NOT GLOB 'TEST-*'";
export const liveInvoiceSQL=livePartnerSQL+" AND c.partner_id=j.partner_id";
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
export async function notifyOffer(env,id,pid,v,pair,send=fetch){
 const test=pid===TEST_ID;
 if(test&&!testOffer(pair,env))return false;
 const link='https://zvladnem.to/partner';
 const title=(test?'TEST – ':'')+'Nabídka zakázky – '+(pair.service==='moving'?'Stěhování':'Vyklízení');
 const body=title+'\nCena zákazníkovi '+pair.price_czk+' Kč\nProvize bez DPH '+pair.fee_czk+' Kč\n\n'+'Přihlaste se e-mailem a vlastním heslem do portálu partnera.'+'\n'+link+'\n\nTým Zvládnem.to';
 try{
 const res=await send('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.MAIL_API_KEY,'Content-Type':'application/json','Idempotency-Key':'partner-offer/'+id+'/'+pid+'/'+v},body:JSON.stringify({from:env.MAIL_FROM,to:[pair.email],subject:title,text:body}),signal:AbortSignal.timeout(12000)});
 if(!res.ok||!(await res.json()).id)return false;
 await env.DB.prepare("UPDATE partner_offer_mail SET sent_at=CURRENT_TIMESTAMP WHERE job_id=? AND partner_id=? AND revision=?").bind(id,pid,v).run();return true;
 }catch{return false}
}
