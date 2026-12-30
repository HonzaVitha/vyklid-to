import {noTest,testInquiry,testLabel} from './inquiry-kind.mjs';
import {leadWindow} from './lead-dashboard.mjs';
import {pragueDay} from './metrics.mjs';
import {behaviorReady,BEHAVIOR_POLICY} from './behavior.mjs';
import {TEST_ID} from './partner-profiles.mjs';
const ads=['google_ads','sklik'],services=['moving','clearance'];
const validDay=(v,today)=>typeof v==='string'&&/^20\d\d-\d\d-\d\d$/.test(v)&&v<=today&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
export function attribution(env,x,data){
 if(!behaviorReady(env)||x.analytics_consent!==true||x.analytics_policy!==BEHAVIOR_POLICY||x.ad_scope!=='cost-v1'||x.analytics_mode!=='live'||testInquiry(data)||testLabel.test(data.email||''))return '{}';
 const channel=ads.includes(x.ad_channel)?x.ad_channel:'other';
 return JSON.stringify({scope:'cost-v1',channel});
}
export async function saveSpend(db,rows,today=pragueDay()){
 if(!Array.isArray(rows)||!rows.length||rows.length>90)return false;
 const seen=new Set(),statements=[];
 for(const row of rows){
  if(!row||!validDay(row.day,today)||!ads.includes(row.channel)||!services.includes(row.service)||!Number.isSafeInteger(row.halere)||row.halere<0||row.halere>1e9)return false;
  const key=[row.day,row.channel,row.service].join('/');
  if(seen.has(key))return false;
  seen.add(key);
  statements.push(db.prepare('INSERT INTO ad_spend(day,channel,service,halere) VALUES(?,?,?,?) ON CONFLICT(day,channel,service) DO UPDATE SET halere=excluded.halere,updated_at=CURRENT_TIMESTAMP WHERE ad_spend.halere<>excluded.halere').bind(row.day,row.channel,row.service,row.halere));
 }
 await db.batch(statements);return true;
}
export async function adResults(db,days=7,end=pragueDay(),today=pragueDay()){
 if(![1,7,30,90].includes(days)||!validDay(end,today)||end<'2026-01-01')return null;
 const dates=leadWindow(days===1?7:days,end).dates.slice(-days),start=dates[0].day;
 const costs=(await db.prepare('SELECT day,channel,service,halere FROM ad_spend WHERE day BETWEEN ? AND ? ORDER BY day DESC,channel,service').bind(start,end).all()).results;
 // One inquiry per row. Both joins use a UNIQUE foreign key. Never send customer fields to the browser.
 const query=`SELECT ${noTest} AS live,i.email,i.service,i.attribution_json,j.partner_id,j.status,
 j.price_czk,c.fee_czk,c.status AS invoice,
 EXISTS(SELECT 1 FROM lead_email_contacts l WHERE l.is_test=1 AND (l.voucher_inquiry_id=i.id OR l.email=lower(trim(i.email)))) AS test_contact
 FROM inquiries i LEFT JOIN partner_jobs j ON j.inquiry_id=i.id LEFT JOIN commission_invoices c ON c.job_id=j.id AND c.partner_id=j.partner_id
 WHERE i.spam_state='clear' AND julianday(i.created_at)>=julianday(?) AND julianday(i.created_at)<julianday(?)`;
 const rows=[];
 for(const service of services)for(const channel of [...ads,'other','unknown']){
  const spend=costs.filter(c=>c.service===service&&c.channel===channel);
  rows.push({service,channel,covered:spend.length,spent:spend.length?spend.reduce((a,c)=>a+c.halere,0)/100:null,leads:0,jobs:0,done:0,turnover:0,fees:0,paid:0});
 }
 let excluded=0;
 const {results}=await db.prepare(query).bind(dates[0].start,dates.at(-1).end).all();
 for(const x of results){
  if(x.partner_id===TEST_ID||/^(TEST|REG)-/i.test(x.partner_id||'')||x.test_contact||!x.live||testLabel.test(x.email||'')){excluded++;continue}
  let source;try{source=JSON.parse(x.attribution_json)}catch{}
  const channel=source?.scope==='cost-v1'&&[...ads,'other'].includes(source.channel)?source.channel:'unknown';
  const r=rows.find(r=>r.channel===channel&&r.service===(x.service==='moving'?'moving':'clearance'));
  r.leads++;
  if(x.status)r.jobs++;
  if(x.status==='done'||(x.status==='archive'&&x.invoice)){
   r.done++;r.turnover+=x.price_czk||0;
   if(x.invoice&&x.invoice!=='void')r.fees+=x.fee_czk;
   if(x.invoice==='paid')r.paid+=x.fee_czk;
  }
 }
 for(const r of rows){
  const complete=r.covered===days;
  r.cpl=complete&&r.leads?r.spent/r.leads:null;
  r.cpa=complete&&r.done?r.spent/r.done:null;
  r.balance=complete?r.fees-r.spent:null;
  r.cash=complete?r.paid-r.spent:null;
  r.roas=complete&&r.spent>0?r.fees/r.spent:null;
 }
 return {today,days,start,end,rows,costs,excluded};
}
