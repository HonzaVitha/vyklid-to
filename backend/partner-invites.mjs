// Invitations use the existing Resend sender and signed Cloudflare Access identity.
// No password, customer data or access token is sent in email. Disabled by default.
export const inviteReady=env=>env.PARTNER_INVITES_ENABLED==='true'&&env.PORTALS_ENABLED==='true'&&Boolean(env.DB&&env.MAIL_API_KEY&&env.MAIL_FROM&&env.OPERATOR_EMAIL);
const normalizeEmail=s=>typeof s==='string'&&s.length<=254&&/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(s)?s.trim().toLowerCase():null;
const validId=s=>typeof s==='string'&&/^[a-zA-Z0-9-]{1,80}$/.test(s);
const response=(data,status=200)=>({data,status});
const isTest=s=>/(?:^|\s)(?:TEST|REG)(?:[\s–—:#-]|$)/i.test(String(s||''));
export async function listPartners(env){
 if(!inviteReady(env)){
  const r=await env.DB.prepare("SELECT id,company_name,company_id,email,status,contract_accepted_at FROM partners ORDER BY company_name LIMIT 200").all();
  return {partners:r.results||[],invites_enabled:false};
 }
 const r=await env.DB.prepare("SELECT p.id,p.company_name,p.company_id,p.email,p.status,p.contract_accepted_at,i.sent_at,i.verified_at,i.approved_at,i.expires_at,i.first_attempt,i.last_attempt FROM partners p LEFT JOIN partner_invitations i ON i.partner_id=p.id ORDER BY p.company_name LIMIT 200").all();
 return {partners:r.results||[],invites_enabled:true};
}
async function sendInvite(env,id,fetcher){
 // Resend's idempotency window is 24h. Unknown outcomes past 23h require manual review.
 const claim=await env.DB.prepare("UPDATE partner_invitations SET first_attempt=COALESCE(first_attempt,CURRENT_TIMESTAMP),last_attempt=CURRENT_TIMESTAMP WHERE partner_id=? AND sent_at IS NULL AND expires_at>CURRENT_TIMESTAMP AND (first_attempt IS NULL OR first_attempt>datetime('now','-23 hours')) AND (last_attempt IS NULL OR last_attempt<datetime('now','-2 minutes'))").bind(id).run();
 if(claim.meta?.changes!==1)return response({error:'Invitation already sent or needs review'},409);
 const p=await env.DB.prepare("SELECT email,company_name FROM partners WHERE id=? AND status='pending'").bind(id).first();
 if(!p)return response({error:'Partner unavailable'},409);
 if(isTest(p.company_name)&&p.email!==env.PARTNER_INVITES_TEST_EMAIL)return response({error:'TEST destination not configured'},409);
 try{
  const result=await fetcher('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.MAIL_API_KEY,'Content-Type':'application/json','Idempotency-Key':'partner-invite/'+id},body:JSON.stringify({from:env.MAIL_FROM,to:[p.email],reply_to:env.OPERATOR_EMAIL,subject:'Pozvánka do portálu dodavatele – Zvládnem.to',text:'Dobrý den,\n\nbyli jste pozváni do osobní administrace dodavatele Zvládnem.to. Přihlaste se pomocí Google účtu s touto e-mailovou adresou:\nhttps://zvladnem.to/staff?invite=1\n\nPozvánka platí 14 dní. Po ověření účtu musí správce potvrdit spolupráci a smluvní podmínky, teprve poté uvidíte vlastní zakázky. Neposílejte nám heslo.\n\nZvládnem.to'}),signal:AbortSignal.timeout(15000)});
  const body=await result.json().catch(()=>null);
  if(result.ok&&typeof body?.id==='string'){
   await env.DB.prepare("UPDATE partner_invitations SET sent_at=CURRENT_TIMESTAMP,provider_id=? WHERE partner_id=? AND sent_at IS NULL").bind(body.id,id).run();
   return response({id,provider_accepted:true},201);
  }
 }catch{/* No contacts or provider payload in logs. */}
 return response({id,provider_accepted:false,needs_review:true},202);
}
export async function partnerInviteAdmin(env,actor,path,x,fetcher=fetch){
 if(actor.role!=='admin')return response({error:'Forbidden'},403);
 if(!inviteReady(env))return response({error:'Invitations disabled'},409);
 if(path==='create'){
  const email=normalizeEmail(x.email),name=typeof x.company_name==='string'?x.company_name.trim():'',companyId=typeof x.company_id==='string'?x.company_id.trim():'';
  if(!email||name.length<2||name.length>120||/[\r\n]/.test(name)||(companyId&&!/^\d{8}$/.test(companyId))||x.access_confirmed!==true)return response({error:'Invalid fields or missing Access confirmation'},400);
  if(isTest(name)&&email!==env.PARTNER_INVITES_TEST_EMAIL)return response({error:'TEST destination not configured'},400);
  const existing=await env.DB.prepare("SELECT id FROM partners WHERE lower(email)=?").bind(email).first();
  if(existing)return response({error:'Partner email already registered'},409);
  const id=crypto.randomUUID();
  await env.DB.batch([
   env.DB.prepare("INSERT INTO partners(id,company_name,company_id,email,status) VALUES (?,?,?,?,'pending')").bind(id,name,companyId||null,email),
   env.DB.prepare("INSERT INTO partner_invitations(partner_id,created_by) VALUES (?,?)").bind(id,actor.subject)
  ]);
  return sendInvite(env,id,fetcher);
 }
 if(!validId(x.id))return response({error:'Invalid partner'},400);
 if(path==='retry'){
  if(x.access_confirmed!==true)return response({error:'Access confirmation required'},400);
  return sendInvite(env,x.id,fetcher);
 }
 if(path==='approve'){
  const evidence=typeof x.evidence==='string'?x.evidence.trim():'';
  if(x.contract_confirmed!==true||evidence.length<5||evidence.length>500)return response({error:'Contract evidence required'},400);
  const id=x.id;
  const r=await env.DB.batch([
   env.DB.prepare("INSERT INTO portal_users(subject,role,partner_id,enabled) SELECT i.verified_subject,'partner',p.id,1 FROM partner_invitations i JOIN partners p ON p.id=i.partner_id WHERE p.id=? AND p.status='pending' AND i.sent_at IS NOT NULL AND i.verified_at IS NOT NULL AND i.expires_at>CURRENT_TIMESTAMP AND i.approved_at IS NULL AND NOT EXISTS(SELECT 1 FROM portal_users u WHERE u.partner_id=p.id) ON CONFLICT(subject) DO NOTHING").bind(id),
   env.DB.prepare("UPDATE partners SET status='approved',contract_accepted_at=CURRENT_TIMESTAMP WHERE id=? AND status='pending' AND changes()=1 AND EXISTS(SELECT 1 FROM portal_users u JOIN partner_invitations i ON i.partner_id=u.partner_id WHERE u.partner_id=partners.id AND u.subject=i.verified_subject AND u.role='partner' AND u.enabled=1)").bind(id),
   env.DB.prepare("UPDATE partner_invitations SET approved_at=CURRENT_TIMESTAMP,approved_by=?,contract_evidence=? WHERE partner_id=? AND approved_at IS NULL AND changes()=1").bind(actor.subject,evidence,id)
  ]);
  return r[2].meta?.changes===1?response({ok:true}):response({error:'Invitation not verified or already used'},409);
 }
 return response({error:'Unknown action'},404);
}
// Only verified, email-matching pending invitations can see the onboarding shell.
// A valid Access token is not itself a portal role.
export async function invitationCandidate(env,claims){
 const email=normalizeEmail(claims?.email),sub=claims?.sub;
 if(!inviteReady(env)||!email||typeof sub!=='string'||!sub||sub.length>255)return null;
 return env.DB.prepare("SELECT p.id,i.verified_at FROM partner_invitations i JOIN partners p ON p.id=i.partner_id WHERE p.email=? AND p.status='pending' AND i.sent_at IS NOT NULL AND i.expires_at>CURRENT_TIMESTAMP AND i.approved_at IS NULL AND (i.verified_subject IS NULL OR i.verified_subject=?) AND NOT EXISTS(SELECT 1 FROM portal_users u WHERE u.subject=? OR u.partner_id=p.id)").bind(email,sub,sub).first();
}
export async function enrollInvitation(env,claims){
 const p=await invitationCandidate(env,claims);if(!p)return response({error:'Invitation unavailable'},403);
 if(p.verified_at)return response({ok:true});
 const r=await env.DB.prepare("UPDATE partner_invitations SET verified_subject=?,verified_at=CURRENT_TIMESTAMP WHERE partner_id=? AND verified_subject IS NULL AND approved_at IS NULL AND expires_at>CURRENT_TIMESTAMP AND NOT EXISTS(SELECT 1 FROM portal_users WHERE subject=?)").bind(claims.sub,p.id,claims.sub).run();
 return r.meta?.changes===1?response({ok:true}):response({error:'Invitation conflict'},409);
}
export const INVITE_HTML='<!doctype html><html lang="cs"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Pozvánka | Zvládnem.to</title><style>body{font:16px system-ui;max-width:560px;margin:2rem auto;padding:1rem;background:#f4f4ed;color:#19362c}button{font:inherit;background:#215d47;color:white;border:0;padding:1rem;border-radius:8px}a{color:#215d47}</style></head><body><h1>Pozvánka dodavatele</h1><p>Ověřili jsme váš Google účet. Potvrďte jeho spojení s pozvánkou. Přístup k zakázkám získáte až po schválení spolupráce správcem.</p><button id="enroll">Potvrdit účet</button><p id="result" role="status"></p><p><a href="/staff">Moje zakázky (po schválení)</a></p><script src="/staff.js?invite=1" defer></script></body></html>';
export const INVITE_JS="document.getElementById('enroll').addEventListener('click',async()=>{const b=document.getElementById('enroll');b.disabled=true;const s=document.getElementById('result');try{const r=await fetch('/api/portal/partners/enroll',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});if(!r.ok)throw Error();s.textContent='Účet ověřen. Vyčkejte na schválení spolupráce.';}catch{s.textContent='Ověření se nepodařilo. Zkuste to znovu nebo kontaktujte správce.';b.disabled=false;}});";
