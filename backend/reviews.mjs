import {SEO_HOSTS} from './seo.mjs';
import {reviewHtml} from './mail-view.mjs';

// The production Worker alone is built with SEO_PRODUCTION. A workers.dev
// preview must never record permission to contact someone about a review.
const production=env=>typeof SEO_PRODUCTION!=='undefined'&&SEO_PRODUCTION===true&&
 env.SEO_LAUNCH_APPROVED!=='false'&&env.INQUIRIES_ENABLED==='true'&&env.PORTALS_ENABLED==='true'&&!!env.DB;
export const reviewHost=(url,env)=>production(env)&&url.protocol==='https:'&&!url.port&&SEO_HOSTS.includes(url.hostname);
export const reviewEmail=value=>typeof value==='string'&&value.length<=254&&/^[^\s,;<>@]+@[^\s,;<>@]+\.[^\s,;<>@]+$/.test(value);
export const profile='https://www.firmy.cz/detail/12730806-jan-vitha-autodoprava-stehovani-a-vyklizeci-prace-trebon-ii.html';

// Match standalone TEST / REG labels including TEST01, TEST-mail and +test-
// aliases. Count each verified job once even if the audit has multiple rows.
const notTest=['i.name','i.note','i.email','p.id','p.company_name','p.email'].flatMap(column=>
 ['test','reg'].map(label=>"(' '||lower(coalesce("+column+",''))||' ') NOT GLOB '*[^a-z0-9]"+label+"[^a-z]*'")).join(' AND ');
const verified=`FROM partner_jobs j
 JOIN inquiries i ON i.id=j.inquiry_id JOIN partners p ON p.id=j.partner_id
 WHERE j.status IN ('done','archive') AND j.completed_at IS NOT NULL
 AND i.spam_state='clear' AND i.service IN ('moving','item','flat','house','cellar','clearance')
 AND p.contract_accepted_at IS NOT NULL AND ${notTest}
 AND NOT EXISTS(SELECT 1 FROM lead_email_contacts l WHERE l.is_test=1 AND (l.voucher_inquiry_id=i.id OR l.email=lower(trim(i.email))))
 AND EXISTS(SELECT 1 FROM job_events e WHERE e.job_id=j.id AND e.event_type='customer_confirmation_verified'
  AND CASE WHEN json_valid(e.detail_json) THEN length(trim(json_extract(e.detail_json,'$.evidence')))>=5 ELSE 0 END)`;

const privateHeaders={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex'};
export async function completedCounts(req,env,ctx){
 const url=new URL(req.url);
 if(!reviewHost(url,env))return new Response(null,{status:404,headers:privateHeaders});
 if(req.method!=='GET')return new Response(null,{status:405,headers:{...privateHeaders,Allow:'GET'}});
 // No request headers or query strings (including ad identifiers) enter the cache key.
 const cache=globalThis.caches?.default,key=new Request(url.origin+'/api/completed-counts');
 const hit=cache&&await cache.match(key).catch(()=>null);
 if(hit)return hit;
 try{
  const row=await env.DB.prepare('SELECT count(*) completed '+verified).first();
  if(!Number.isSafeInteger(row?.completed)||row.completed<0)throw Error();
  const response=Response.json({completed:row.completed},{headers:{...privateHeaders,'Cache-Control':'public, max-age=300, s-maxage=900'}});
  if(ctx&&cache)ctx.waitUntil(cache.put(key,response.clone()).catch(()=>{}));
  return response;
 }catch{return new Response(null,{status:503,headers:privateHeaders})}
}

// The affirmative, versioned choice exists only on new, email-bearing
// inquiries. No backfill, marketing subscription, link tracking or pixels.
const eligible=verified+`
 AND p.status='approved' AND i.email IS NOT NULL AND lower(trim(i.email))<>lower(trim(?))
 AND CASE WHEN json_valid(i.scope_json) THEN json_extract(i.scope_json,'$.review_request')='v1'
  AND coalesce(json_extract(i.scope_json,'$.quote_mode'),'')<>'callback' ELSE 0 END
 AND NOT EXISTS(SELECT 1 FROM lead_email_suppressions s WHERE s.email=lower(trim(i.email)))
 AND EXISTS(SELECT 1 FROM notification_outbox o WHERE o.inquiry_id=i.id AND o.kind='customer' AND o.sent_at IS NOT NULL)
 AND NOT EXISTS(SELECT 1 FROM job_events c WHERE c.id='review/v1/'||j.id)`;

function message(env,row){
 const en=row.language==='en';
 const service=row.service==='moving'?(en?'move':'stěhování'):(en?'clearance':'vyklízení');
 const subject=en?'How was your experience with Zvládnem.to?':'Jak se vám spolupracovalo se Zvládnem.to?';
 const text=en?
  'You asked for a review link after your '+service+'. You can share your experience arranging the service with Zvládnem.to on the Firmy.cz profile of its operator, Jan Vitha. We welcome both praise and criticism. Leaving a review is optional.':
  'U poptávky na '+service+' jste si vyžádali odkaz k hodnocení. Na profilu provozovatele Jana Vithy na Firmy.cz můžete popsat, jak se vám služba přes Zvládnem.to domlouvala. Uvítáme pochvalu i připomínky. Hodnocení je dobrovolné.';
 const label=en?'View the profile on Firmy.cz':'Otevřít profil na Firmy.cz';
 return {from:env.MAIL_FROM,to:[row.email],reply_to:env.OPERATOR_EMAIL,subject,
  text:[en?'Hello,':'Dobrý den,',text,label+'\n'+profile,en?'The Zvládnem.to team':'Tým Zvládnem.to'].join('\n\n'),
  html:reviewHtml(en,subject,text,label,profile)};
}

export async function deliverReviews(env,send=fetch){
 if(!production(env)||!env.MAIL_API_KEY||!env.MAIL_FROM||!env.OPERATOR_EMAIL)return;
 const db=env.DB;
 const rows=await db.prepare("SELECT j.id,i.email,json_extract(i.scope_json,'$.language') language,i.service "+eligible+
  ' ORDER BY j.completed_at,j.id LIMIT 5').bind(env.OPERATOR_EMAIL).all();
 for(const row of rows.results||[]){
  if(!reviewEmail(row.email))continue;
  // Atomic eligibility recheck + deterministic PK. A crash or uncertain
  // provider outcome leaves a visible claim for review, never a blind resend.
  const key='review/v1/'+row.id;
  const claim=await db.prepare(`INSERT INTO job_events(id,job_id,actor_subject,event_type)
   SELECT ?,j.id,'system','review_request_claimed' ${eligible} AND j.id=? AND i.email=?
   ON CONFLICT(id) DO NOTHING`).bind(key,env.OPERATOR_EMAIL,row.id,row.email).run();
  if(claim.meta?.changes!==1)continue;
  let accepted=false;
  try{
   const result=await send('https://api.resend.com/emails',{method:'POST',
    headers:{Authorization:'Bearer '+env.MAIL_API_KEY,'Content-Type':'application/json','Idempotency-Key':key},
    body:JSON.stringify(message(env,row)),signal:AbortSignal.timeout(10000)});
   const body=await result.json();
   accepted=result.ok&&typeof body?.id==='string'&&body.id.length>0;
  }catch{/* No contacts or provider response bodies in logs. */}
  await db.prepare("INSERT INTO job_events(id,job_id,actor_subject,event_type) VALUES(?,?,'system',?)")
   .bind(key+'/result',row.id,accepted?'review_request_accepted':'review_request_check_required').run();
  if(!accepted)console.error('review_request_check_required');
 }
}
