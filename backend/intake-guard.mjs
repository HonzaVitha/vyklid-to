// First-party abuse control for the low-volume pilot. No assertion of human identity.
// All timing is server-side; opaque sessions are single-use, with transactional claims.
export const GUARD_TTL_MS=2*60*60*1000;
export const protectionMode=env=>env.INTAKE_PROTECTION==null?'turnstile':env.INTAKE_PROTECTION;
export const guardReady=env=>protectionMode(env)==='guard'&&typeof env.INTAKE_GUARD_SECRET==='string'&&env.INTAKE_GUARD_SECRET.length>=32;
export const uuid=value=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
export async function guardKey(secret,label,value){
 const encoder=new TextEncoder(),key=await crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',key,encoder.encode(label+'|'+value))),n=>n.toString(16).padStart(2,'0')).join('');
}
export function riskReasons(data,issued,now){
 const notes=[data.note,data.name,data.scope.address,data.scope.from_address,data.scope.to_address].filter(Boolean).join(' ');
 const reasons=[];
 if(now-issued<2000)reasons.push('quick_submission');
 // A single URL or short note is not suspicious by itself: customers may share a listing.
 if((notes.match(/(?:https?:\/\/|www\.)[^\s]+/gi)||[]).length>=3)reasons.push('many_links');
 if(/(.)\1{19,}/u.test(notes))reasons.push('repeated_text');
 return reasons;
}
