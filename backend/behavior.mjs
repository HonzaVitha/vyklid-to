import {livePartnerSQL,liveInvoiceSQL} from './partner-profiles.mjs';
import {sourceCategory,pragueDay,metricsReady} from './metrics.mjs';
export const BEHAVIOR_POLICY='2026-12-29-first-party-v3';
export const behaviorReady=env=>metricsReady(env)&&env.METRICS_DETAIL_ENABLED==='true';
const services=new Set(['hub','moving','clearance','process','privacy','localities']);
const events=new Set(['page_view','service_click','estimate_start','estimate_completed','inquiry_start','submit_attempt','validation_error','submit_error','scroll_50','scroll_90','engaged_30']);
const regions=new Set(['prague','south_bohemia','other','unknown']);
const screens=new Set(['narrow','wide','unknown']);
export const south=new Set(['ceske-budejovice','tabor','pisek','strakonice','jindrichuv-hradec','cesky-krumlov','prachatice','trebon','milevsko','tyn-nad-vltavou','kaplice','vodnany','vimperk','sezimovo-usti','dacice','sobeslav','blatna','veseli-nad-luznici','hluboka-nad-vltavou','trhove-sviny']);
export const coarseRegion=locality=>typeof locality==='string'&&locality?(/^praha(?:-|$)/.test(locality)?'prague':south.has(locality)?'south_bohemia':'other'):'unknown';
export const metricService=service=>['item','flat','house','cellar','removal','clearance'].includes(service)?'clearance':service;
export const testInquiry=(data)=>[data?.name,data?.note].some(v=>typeof v==='string'&&/\b(?:TEST|REG)\b/i.test(v));
export function behaviorEvent(x,lead=null){
 if(!x||x.analytics_consent!==true||x.analytics_policy!==BEHAVIOR_POLICY)return null;
 const service=metricService(lead?.service??x.service),event=lead?'generate_lead':x.event;
 if(!services.has(service)||(!lead&&!events.has(event)))return null;
 return {event,service,source:sourceCategory(x.analytics_source),region:lead?coarseRegion(lead.scope?.locality):regions.has(x.analytics_region)?x.analytics_region:'unknown',screen:screens.has(x.analytics_screen)?x.analytics_screen:'unknown',mode:x.analytics_mode==='qa'||(lead&&testInquiry(lead))?'qa':'live'};
}
export function behaviorStatement(db,item,day=pragueDay()){
 return db.prepare('INSERT INTO daily_behavior_metrics(day,event,service,source,region,screen,mode,total) VALUES (?,?,?,?,?,?,?,1) ON CONFLICT(day,event,service,source,region,screen,mode) DO UPDATE SET total=total+1').bind(day,item.event,item.service,item.source,item.region,item.screen,item.mode);
}
// UTC date arithmetic on Prague calendar labels, not on local machine time.
function shift(day,n){const d=new Date(day+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
export function period(today=pragueDay()){
 const weekday=new Date(today+'T00:00:00Z').getUTCDay();
 const end=shift(today,-((weekday+6)%7)); // Monday, exclusive; previous complete Mon-Sun
 return {start:shift(end,-7),end,previousStart:shift(end,-14)};
}
const totals=(rows)=>Object.fromEntries(['page_view','service_click','estimate_start','estimate_completed','inquiry_start','submit_attempt','validation_error','submit_error','generate_lead','scroll_50','scroll_90','engaged_30'].map(e=>[e,rows.filter(r=>r.event===e).reduce((a,r)=>a+Number(r.total),0)]));
const percentage=(n,d)=>d?Math.round(n/d*1000)/10:null;
export function summarize(rows,window){
 const live=rows.filter(r=>r.mode==='live'),now=live.filter(r=>r.day>=window.start&&r.day<window.end),past=live.filter(r=>r.day>=window.previousStart&&r.day<window.start);
 const total=totals(now),previous=totals(past),qa=totals(rows.filter(r=>r.mode==='qa'&&r.day>=window.start&&r.day<window.end));
 const grouped=(key)=>[...new Set(now.map(r=>r[key]))].map(value=>({[key]:value,...totals(now.filter(r=>r[key]===value))})).sort((a,b)=>b.page_view-a.page_view);
 const service=grouped('service'),source=grouped('source'),region=grouped('region'),screen=grouped('screen');
 const suggestions=[];
 for(const s of service.filter(x=>['moving','clearance'].includes(x.service))){
  const name=s.service==='moving'?'Stěhování':'Vyklízení';
  if(s.page_view>=50&&s.estimate_start/s.page_view<0.25)suggestions.push({priority:2,text:name+': ověřte viditelnost kalkulačky a CTA na mobilu (málo zahájených kalkulací).',evidence:s.estimate_start+' zahájení / '+s.page_view+' zobrazení'});
  if(s.estimate_start>=30&&s.estimate_completed/s.estimate_start<0.6)suggestions.push({priority:3,text:name+': zjednodušte rozsah a vysvětlete vstupy, ověřte chyby kalkulačky.',evidence:s.estimate_completed+' dokončení / '+s.estimate_start+' zahájení'});
  if(s.submit_attempt>=10&&s.submit_error/s.submit_attempt>=0.15)suggestions.push({priority:5,text:name+': prověřte chyby odesílání a připojení dříve než zahájíte propagaci.',evidence:s.submit_error+' chyb / '+s.submit_attempt+' pokusů'});
  if(s.inquiry_start>=30&&s.generate_lead/s.inquiry_start<0.35)suggestions.push({priority:4,text:name+': zkraťte kontaktní krok a ověřte validaci, pokud to dovolí požadavky provozu.',evidence:s.generate_lead+' měřených přijetí / '+s.inquiry_start+' zahájení'});
 }
 if(!suggestions.length)suggestions.push({priority:0,text:total.page_view<50?'Zatím nedostatečný vzorek. Ověřte sběr dat a souhlasy; nedělejte závěry o chování.':'Výrazná odchylka podle kontrolních pravidel nebyla zjištěna. Prohlédněte segmenty; zatím neměňte web jen podle objemu.',evidence:total.page_view+' měřených zobrazení'});
 return {...window,total,previous,qa,service,source,region,screen,ratios:{leadPerView:percentage(total.generate_lead,total.page_view)},suggestions:suggestions.sort((a,b)=>b.priority-a.priority).slice(0,3)};
}
// Operational totals are separate from consented analytics; no cross-user matching.
// Date intervals use explicit Prague-local midnight converted to UTC; even across DST.
function midnightUtc(day){const target=Date.parse(day+'T00:00:00Z');const fmt=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Prague',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});let m=target;for(let i=0;i<2;i++){const local=fmt.format(new Date(m)).replace(' ','T')+'Z';m+=target-Date.parse(local);}return new Date(m).toISOString().slice(0,19).replace('T',' ');}
const mark=field=>"(' '||upper(replace(replace(replace(coalesce(i."+field+",''),'-',' '),'–',' '),':',' '))||' ')";
export const noTest="NOT ("+['name','note'].flatMap(field=>['TEST','REG'].map(word=>mark(field)+" LIKE '% "+word+" %'")).join(' OR ')+")";
export async function makeReport(db,today=pragueDay()){
 const window=period(today);
 const r=await db.prepare('SELECT day,event,service,source,region,screen,mode,total FROM daily_behavior_metrics WHERE day>=? AND day<?').bind(window.previousStart,window.end).all();
 const start=midnightUtc(window.start),end=midnightUtc(window.end);
 const business=await db.prepare(`SELECT
  (SELECT count(*) FROM inquiries i WHERE i.created_at>=? AND i.created_at<? AND i.spam_state='clear' AND ${noTest}) inquiries,
  (SELECT count(*) FROM partner_jobs j JOIN inquiries i ON i.id=j.inquiry_id
   WHERE j.created_at>=? AND j.created_at<? AND ((j.partner_id IS NULL AND ${noTest}) OR ${livePartnerSQL})) jobs_created,
  (SELECT count(*) FROM partner_jobs j WHERE EXISTS (SELECT 1 FROM job_events e WHERE e.job_id=j.id AND e.event_type='customer_confirmation_verified' AND e.created_at>=? AND e.created_at<?)
   AND j.status IN ('done','archive') AND ${livePartnerSQL}) jobs_completed,
  (SELECT coalesce(sum(c.fee_czk),0) FROM commission_invoices c JOIN partner_jobs j ON j.id=c.job_id
   WHERE EXISTS (SELECT 1 FROM job_events e WHERE e.job_id=j.id AND e.event_type='customer_confirmation_verified' AND e.created_at>=? AND e.created_at<?)
   AND c.status!='void' AND ${liveInvoiceSQL}) commission_recorded`).bind(start,end,start,end,start,end,start,end).first();
 return {...summarize(r.results||[],window),business};
}
// Store the previous completed week privately on the first hourly run after it ends.
// A late run within the following week is safe; no external messages, no AI calls, no PII in logs.
export async function storeWeeklyReport(db,today=pragueDay()){
 const {end}=period(today);
 const old=await db.prepare('SELECT 1 AS exists_report FROM weekly_behavior_reports WHERE week_end=?').bind(end).first();if(old)return false;
 const report=await makeReport(db,today);
 await db.prepare('INSERT INTO weekly_behavior_reports(week_end,report_json) VALUES (?,?) ON CONFLICT(week_end) DO NOTHING').bind(end,JSON.stringify(report)).run();return true;
}

// Read aggregate-only report state; current-week QA is separated from the closed-week snapshot.
export async function reportStatus(db,today=pragueDay()){
 const {end}=period(today);
 const saved=await db.prepare('SELECT week_end,created_at FROM weekly_behavior_reports WHERE week_end=?').bind(end).first();
 const qa=await db.prepare("SELECT event,SUM(total) AS total FROM daily_behavior_metrics WHERE mode='qa' AND day>=? AND day<=? GROUP BY event").bind(end,today).all();
 return {saved:saved||null,qaCurrent:qa.results||[]};
}
