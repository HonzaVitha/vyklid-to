export const METRICS_POLICY='2026-12-26-first-party-v2';
export const metricsReady=env=>env.METRICS_ENABLED==='true'&&!!env.DB&&!!(env.INTAKE_GUARD_SECRET||env.TURNSTILE_SECRET);
const serviceNames=new Set(['moving','item','flat','house','cellar','clearance','process','privacy','removal','localities']);
export function metricEvent(x){
 if(x.analytics_consent!==true||x.analytics_policy!==METRICS_POLICY||!serviceNames.has(x.service)||!['page_view','estimate_completed','inquiry_start'].includes(x.event))return null;
 return {event:x.event,service:x.service};
}
export const sourceCategory=value=>['direct','google','seznam','bing','ai','advitha','magazine','social','paid','other'].includes(value)?value:'other';
export const pragueDay=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Prague'});
export function metricStatement(db,event,service,inquiryId){
 const prefix="INSERT INTO daily_metrics(day,event,service,total) ";
 const suffix=" ON CONFLICT(day,event,service) DO UPDATE SET total=total+1";
 return inquiryId?db.prepare(prefix+"SELECT ?,?,?,1 WHERE EXISTS(SELECT 1 FROM inquiries WHERE id=?)"+suffix).bind(pragueDay(),event,service,inquiryId):
 db.prepare(prefix+"VALUES (?,?,?,1)"+suffix).bind(pragueDay(),event,service);
}

export function sourceMetricStatement(db,event,service,source,inquiryId){
 const prefix="INSERT INTO daily_source_metrics(day,event,service,source,total) ";
 const suffix=" ON CONFLICT(day,event,service,source) DO UPDATE SET total=total+1";
 return inquiryId?db.prepare(prefix+"SELECT ?,?,?,?,1 WHERE EXISTS(SELECT 1 FROM inquiries WHERE id=? AND spam_state='clear')"+suffix).bind(pragueDay(),event,service,sourceCategory(source),inquiryId):
 db.prepare(prefix+"VALUES (?,?,?,?,1)"+suffix).bind(pragueDay(),event,service,sourceCategory(source));
}
