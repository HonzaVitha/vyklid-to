import {testLabel} from './inquiry-kind.mjs';
import {pragueDay} from './metrics.mjs';
export const TEST_ID='TEST-mail-partner';
// Internal partner IDs are assigned server-side. Production profiles use UUIDs.
// TEST-* covers TEST_ID and the earlier TEST-A/B/P/supplier fixtures. Never
// base a financial decision on a customer's name, note, or contact address.
export const livePartnerSQL="j.partner_id NOT GLOB 'TEST-*'";
export const liveInvoiceSQL=livePartnerSQL+" AND c.partner_id=j.partner_id";
const regions='Praha|Středočeský|Jihočeský|Plzeňský|Karlovarský|Ústecký|Liberecký|Královéhradecký|Pardubický|Vysočina|Jihomoravský|Olomoucký|Zlínský|Moravskoslezský'.split('|');
const clean=(v,n=160)=>typeof v==='string'&&v.trim().length<=n?v.trim():'';
export async function saveProfile(env,x,actor,reply){
 const db=env.DB,test=x.test===true,id=test?TEST_ID:x.id||crypto.randomUUID();
 const email=test?env.OPERATOR_EMAIL:clean(x.email,254).toLowerCase();
 const company=test?'TEST Partner':clean(x.company_name),ico=test?null:clean(x.company_id);
 if(!email||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!company||(!test&&(testLabel.test(company)||!/^\d{8}$/.test(ico)||email===env.OPERATOR_EMAIL?.toLowerCase()||id===TEST_ID)))return reply({error:'Zkontrolujte firmu, osmimístné IČO a e-mail.'},400);
 const p={};
 for(const k of ['name','phone','dic','address','billing','fleet','notes'])p[k]=clean(x[k],k==='fleet'||k==='notes'?1200:220);
 p.regions=regions.filter(r=>Array.isArray(x.regions)&&x.regions.includes(r));
 p.radius=x.mode==='radius'?Number(x.radius):null;
 if(p.radius!==null)p.regions=[];
 if(!test&&(!p.name||!p.phone||!p.address||!p.fleet||(!p.regions.length&&!(Number.isInteger(p.radius)&&p.radius>0&&p.radius<=2000))))return reply({error:'Doplňte kontakt, sídlo, vozový park a kraje nebo okruh 1–2 000 km.'},400);
 if(test)Object.assign(p,{name:'TEST Partner',regions:['Jihočeský'],fleet:'TEST dodávka',radius:null});
 const edits=!!x.id;
 let identityChanged=false;
 if(edits){
  if(test||typeof id!=='string'||!/^[a-zA-Z0-9-]{1,80}$/.test(id)||!Number.isSafeInteger(x.revision)||x.revision<0)return reply({error:'Neplatná revize.'},400);
  const old=await db.prepare("SELECT company_name,company_id,email,COALESCE(f.revision,0) revision FROM partners p LEFT JOIN partner_profiles f ON f.partner_id=p.id WHERE p.id=?").bind(id).first();
  if(!old||old.revision!==x.revision||testLabel.test(old.company_name))return reply({error:'Conflict'},409);
  identityChanged=old.email.toLowerCase()!==email||old.company_id!==ico;
 }
 if(await db.prepare("SELECT id FROM partners WHERE id<>? AND (lower(email)=lower(?) OR company_id=?) UNION ALL SELECT partner_id FROM partner_logins WHERE partner_id<>? AND email=?").bind(id,email,ico,id,email).first())return reply({error:'E-mail nebo IČO už patří jinému partnerovi.'},400);
 // Repeat uniqueness and revision checks inside the batch, including for a legacy profile's first edit.
 const unique="NOT EXISTS(SELECT 1 FROM partners WHERE id<>? AND (lower(email)=lower(?) OR company_id=?)) AND NOT EXISTS(SELECT 1 FROM partner_logins WHERE partner_id<>? AND email=?)";
 const keys=[id,email,ico,id,email];
 const stm=edits?db.prepare(`UPDATE partners SET company_name=?,email=?,company_id=?,
  status=CASE WHEN ? AND status<>'suspended' THEN 'pending' ELSE status END,
  contract_accepted_at=CASE WHEN ? THEN NULL ELSE contract_accepted_at END
  WHERE id=? AND COALESCE((SELECT revision FROM partner_profiles WHERE partner_id=partners.id),0)=? AND `+unique)
  .bind(company,email,ico,Number(identityChanged),Number(identityChanged),id,x.revision,...keys):
 db.prepare("INSERT INTO partners(id,company_name,company_id,email,status) SELECT ?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM partners WHERE id=?) AND "+unique).bind(id,company,ico,email,test?'approved':'pending',id,...keys);
 const statements=[stm,db.prepare("INSERT INTO partner_profiles(partner_id,profile_json,changed_by) SELECT ?,?,? WHERE changes()=1 ON CONFLICT(partner_id) DO UPDATE SET profile_json=excluded.profile_json,changed_by=excluded.changed_by,revision=revision+1,updated_at=CURRENT_TIMESTAMP").bind(id,JSON.stringify(p),actor.subject)];
 if(identityChanged){
  // Incrementing the generation makes every old invitation, reset link and session unusable,
  // even when an address is changed back. Also retire any prior Access identity.
  statements.push(db.prepare(`INSERT INTO partner_logins(partner_id,email) SELECT ?,? WHERE changes()=1
   ON CONFLICT(partner_id) DO UPDATE SET email=excluded.email,verifier=NULL,generation=generation+1,
   changed_at=CURRENT_TIMESTAMP,approval_note=NULL,approved_by=NULL`).bind(id,email),
   db.prepare("UPDATE portal_users SET enabled=0 WHERE partner_id=? AND role='partner' AND changes()=1").bind(id));
 }
 const r=await db.batch(statements);
 return r[1].meta.changes===1?reply({ok:true,id,identityChanged}):reply({error:'Conflict'},409);
}
export async function approveProfile(env,x,actor,reply){
 const {id,revision,contract_date:day}=x,evidence=clean(x.evidence,300);
 if(id===TEST_ID||!Number.isSafeInteger(revision)||revision<1||evidence.length<5)return reply({error:'Zkontrolujte profil a doplňte doklad o přijetí smlouvy.'},400);
 if(typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day)||day.startsWith('0000')||day>pragueDay()||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day)return reply({error:'Zadejte platné datum přijetí smlouvy nejpozději dnes.'},400);
 const db=env.DB;
 const r=await db.batch([
  db.prepare(`UPDATE partners SET status='approved',contract_accepted_at=?
   WHERE id=? AND status='pending' AND contract_accepted_at IS NULL
   AND EXISTS(SELECT 1 FROM partner_profiles f WHERE f.partner_id=partners.id AND f.revision=?)
   AND EXISTS(SELECT 1 FROM partner_logins a WHERE a.partner_id=partners.id AND a.email=lower(partners.email) AND a.verifier IS NOT NULL)`).bind(day,id,revision),
  db.prepare("UPDATE partner_logins SET approval_note=?,approved_by=? WHERE partner_id=? AND changes()=1").bind(evidence,actor.subject,id),
  db.prepare("UPDATE partner_profiles SET revision=revision+1,changed_by=?,updated_at=CURRENT_TIMESTAMP WHERE partner_id=? AND changes()=1").bind(actor.subject,id)
 ]);
 return r[2].meta.changes===1?reply({ok:true}):reply({error:'Conflict'},409);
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
