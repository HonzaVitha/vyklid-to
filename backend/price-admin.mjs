import {DEFAULT_PRICE_LIST,validatePricing,readStoredPricing} from '../pricing.js';

export async function activePricing(db){
 if(!db)return DEFAULT_PRICE_LIST;
 const row=await db.prepare('SELECT revision,config_json FROM price_lists ORDER BY revision DESC LIMIT 1').first();
 if(!row)return DEFAULT_PRICE_LIST;
 if(!Number.isSafeInteger(row.revision)||row.revision<1)throw Error('Invalid stored revision');
 return {revision:row.revision,config:readStoredPricing(JSON.parse(row.config_json))};
}
const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex'}});
export async function pricingAdmin(req,env,actor){
 if(actor?.role!=='admin')return reply({error:'Forbidden'},403);
 if(!env.DB)return reply({error:'Ceník není dostupný.'},503);
 if(req.method==='GET'){
  try{return reply(await activePricing(env.DB));}catch{return reply({error:'Ceník nelze načíst.'},503);}
 }
 if(req.method!=='POST')return reply({error:'Method not allowed'},405);
 if(req.headers.get('Origin')!==new URL(req.url).origin||!req.headers.get('Content-Type')?.startsWith('application/json'))return reply({error:'Invalid origin or content type'},403);
 let x;
 try{const raw=await req.text();if(raw.length>12000)return reply({error:'Too large'},413);x=JSON.parse(raw);if(!x||!Number.isSafeInteger(x.revision)||x.revision<0||x.revision>=Number.MAX_SAFE_INTEGER)throw Error('Neplatná verze ceníku.');validatePricing(x.config);}catch(e){return reply({error:e.message||'Neplatný ceník.'},400);}
 try{
  // Atomic compare-and-swap. Every change is an immutable audited revision.
  const result=await env.DB.prepare('INSERT INTO price_lists(revision,config_json,actor_subject) SELECT ?,?,? WHERE (SELECT COALESCE(MAX(revision),0) FROM price_lists)=? ON CONFLICT(revision) DO NOTHING').bind(x.revision+1,JSON.stringify(x.config),actor.subject,x.revision).run();
  if(result.meta?.changes!==1)return reply({error:'Ceník byl mezitím změněn. Obnovte administraci.'},409);
  return reply({revision:x.revision+1,config:x.config},201);
 }catch{return reply({error:'Ceník se nepodařilo uložit.'},503);}
}

