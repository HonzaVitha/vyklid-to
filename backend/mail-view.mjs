const e=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;').replace(/\r?\n/g,'<br>');
const green='#08744b',fine='font-size:13px;line-height:20px;color:#46564d';
const table='role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="border-collapse:collapse;table-layout:fixed;width:100%"';
const logo='<td width="52"><img alt="" src="https://zvladnem.to/assets/mail-logo.png" width="42" height="42" style="display:block;border:0"></td>';
const tag='font-size:12px;line-height:18px;font-weight:bold;letter-spacing:1px;color:'+green+';text-transform:uppercase';
const p=(x,css='')=>'<p style="margin:0 0 12px;'+css+'">'+e(x)+'</p>';
const h=x=>'<h2 style="margin:22px 0 8px;font-size:17px;line-height:23px">'+e(x)+'</h2>';
const panel=(label,value,info,code=false)=>'<table '+table+'><tr><td bgcolor="#edf7f1" style="border-left:4px solid '+green+';padding:16px;overflow-wrap:anywhere"><div style="'+tag+'">'+e(label)+'</div><div style="font-weight:bold;margin:6px 0;color:#074d35;'+(code?'font-family:monospace;font-size:15px;line-height:23px;word-break:break-all':'font-size:25px;line-height:32px')+'">'+e(value)+'</div><div style="'+fine+'">'+e(info)+'</div></td></tr></table>';
function layout(en,label,title,lead,content,operator=false){
 const t=(cz,eng)=>en?eng:cz,home='https://zvladnem.to/'+(en?'en/':'');
 return '<!doctype html><html lang="'+(en?'en':'cs')+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+e(title)+'</title>'+
 '<style>@media only screen and (max-width:480px){.pad{padding:20px 16px!important}.outer{padding:6px!important}.field{display:block!important;width:auto!important;padding:5px 0!important}.key{border:0!important;padding-bottom:0!important}}</style></head>'+
 '<body style="margin:0;background:#f2f4f3;color:#151c18;font:15px/1.5 Arial,sans-serif"><table '+table+'><tr><td class="outer" align="center" style="padding:24px 10px">'+
 '<table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" bgcolor="#ffffff" style="max-width:600px;width:100%;table-layout:fixed;border-top:5px solid '+green+';border-radius:8px"><tr><td align="left" class="pad" style="font:15px/1.5 Arial,sans-serif;color:#151c18;padding:26px 32px;overflow-wrap:anywhere">'+
 '<table '+table+'><tr>'+logo+'<td style="font:bold 23px Arial,sans-serif;letter-spacing:-.7px">zvládnem<span style="color:'+green+'">.to</span></td></tr></table>'+
 '<div style="margin:24px 0 6px;'+tag+'">'+e(label)+'</div><h1 style="font-size:25px;line-height:31px;margin:0 0 10px">'+e(title)+'</h1>'+p(lead)+content+
 '<div style="margin:24px 0 16px;border-top:1px solid #dfe7e1"></div><table '+table+'><tr>'+logo+'<td style="font:15px/22px Arial,sans-serif">'+
 (operator?'':t('Děkujeme za důvěru.','Thank you for choosing us.')+'<br>')+'<strong>'+t('Tým Zvládnem.to','The Zvládnem.to team')+'</strong></td></tr></table>'+
 '<p style="margin:18px 0 0;'+fine+'">Jan Vitha · '+t('IČO','Business ID')+' 88542190<br><a style="color:'+green+'" href="'+home+'">zvladnem.to</a> &nbsp;·&nbsp; <a style="color:'+green+'" href="'+home+'privacy.html">'+t('Ochrana osobních údajů','Privacy information')+'</a></p></td></tr></table></td></tr></table></body></html>';
}
function fields(rows){
 return '<table '+table+'>'+rows.map(([k,v])=>'<tr><td class="field key" valign="top" width="36%" style="padding:9px 8px 9px 0;border-bottom:1px solid #e3ebe5;'+fine+'">'+e(k)+'</td><td class="field" style="padding:9px 0;border-bottom:1px solid #e3ebe5;font-size:15px;line-height:21px;word-break:break-word">'+e(v)+'</td></tr>').join('')+'</table>';
}
export function callbackHtml(title,service,rows,en){
 return layout(en,title,service,'',fields(rows),true);
}
export function receiptHtml(row,en,customer,details,service,timing){
 const s=JSON.parse(row.scope_json),t=(cz,eng)=>en?eng:cz,manual=s.quote_mode==='manual_photos',discount=s.voucher?.percent===10;
 const fmt=n=>n.toLocaleString(en?'en-GB':'cs-CZ');
 const price=manual?t('Nacenění z fotografií','Quote from photos'):fmt(row.estimate_min_czk)+'–'+fmt(row.estimate_max_czk)+t(' Kč',' CZK');
 const lead=customer?t('Děkujeme za poptávku. Ozveme se vám s nabídkou a ověříme termín. Poptávka je nezávazná a termín zatím není rezervovaný.','Thank you for your enquiry. We will contact you with a quote and check availability. This is not a booking.'):'Poptávka je uložená v administraci.'+(s.language==='en'?' Zákazník žádá odpověď v angličtině.':'');
 const rows=[[t('Termín','Preferred date'),timing+(row.preferred_date?' · '+row.preferred_date:'')]];
 for(const line of details){
  const k=line.indexOf(': ');
  rows.push(k<0?[t('Upřesnění','Details'),line]:[line.slice(0,k),line.slice(k+2)]);
 }
 if(s.photo_count)rows.push([t('Počet fotografií','Photos'),s.photo_count]);
 if(s.photo_estimate)rows.push([t('Odhad z fotografií','Photo estimate'),s.photo_estimate.low_m3+'–'+s.photo_estimate.high_m3+' m³']);
 const note=manual?t('Fotografie projdeme a cenu pošleme e-mailem.','We will review your photos and email a quote.'):t('Konečnou cenu potvrdíme podle rozsahu práce a dopravy.','We will confirm the final price after checking the scope and transport.');
 const voucher=discount?t('Poukaz 10 % evidujeme. Slevu odečteme z dohodnuté ceny.','Your 10% voucher is recorded. We will deduct it from the agreed price.')+(row.service==='moving'?t(' Platí minimální cena stěhování.',' The minimum moving charge applies.'):''):'';
 const extra=s.heavy?t('Manipulaci s těžkým břemenem naceníme zvlášť.','Heavy item handling is quoted separately.'):s.cleaning?t('Úklid naceníme zvlášť.','Cleaning is quoted separately.'):'';
 return layout(en,(customer?t('Potvrzení poptávky','Enquiry received'):'Nová poptávka')+' · '+String(row.inquiry_id).slice(0,8),service,lead,
 panel(manual?t('Individuální nabídka','Individual quotation'):t('Orientační cena','Estimated price')+(discount?t(' před slevou',' before discount'):''),price,[note,extra,voucher].filter(Boolean).join(' '))+
 h(customer?t('Co jste poptali','Enquiry details'):'Podrobnosti poptávky')+fields(rows)+
 (row.note?h(t('Poznámka','Notes'))+p(row.note,'word-break:break-word'):'')+
 h(t('Kontaktní údaje','Contact details'))+fields([[t('Jméno','Name'),row.name],[t('Telefon','Phone'),row.phone],...(row.email?[['E-mail',row.email]]:[]),[t('PSČ','Postcode'),row.postcode]])+
 (customer?p(t('Chcete něco doplnit? Stačí odpovědět na tento e-mail.','To add anything, just reply to this email.'),'margin-top:20px'):'')+
 p(t('Číslo poptávky','Reference')+' · '+row.inquiry_id,fine+';word-break:break-all;margin-top:12px')+
 (customer?'':p([row.created_at+' UTC',row.pricing_version,row.privacy_version].filter(Boolean).join(' · '),fine)),!customer);
}
export function voucherHtml(en,moving,code,expires,base,minimum){
 const t=(cz,eng)=>en?eng:cz;
 const title=moving?t('Sleva 10 % na stěhování','10% off your move'):t('Sleva 10 % na vyklízení','10% off your clearance');
 return layout(en,t('Slevový poukaz','Your voucher'),title,t('Nejdřív otevřete odkaz níže a klikněte na „Potvrdit poukaz“. Samotný kód nestačí.','First open the link below and click “Confirm voucher”. The code alone will not activate the discount.'),
 panel(t('Váš slevový kód','Your discount code'),'DEKUJEME10',t('Platí do ','Valid until ')+expires+t(' (čas v Praze)',' (Prague time)'),true)+
 '<p style="margin:22px 0"><a href="'+e(base+'#voucher='+encodeURIComponent(code))+'" style="background:'+green+';border:1px solid '+green+';border-radius:6px;padding:13px 20px;display:inline-block;text-decoration:none;color:#ffffff;font-weight:bold">'+t('Uplatnit slevu 10 % →','Use my 10% voucher →')+'</a></p>'+
 p(t('V poptávce použijte stejný e-mail. Po potvrzení se kód vyplní automaticky.','Use the same email for your enquiry. The code is filled in after confirmation.'))+
 h(t('Jak sleva funguje','How it works'))+
 p(t('Poptávku odešlete do konce platnosti poukazu. Samotná zakázka může proběhnout později.','Submit your enquiry before the voucher expires. The job can take place later.'))+
 p(t('Slevu počítáme z běžné dohodnuté ceny první způsobilé zakázky. Na jeden e-mail platí jeden poukaz. Slevy nelze kombinovat. Cenu a termín potvrdíme individuálně. Souhlas s marketingem není nutný.','The discount applies to the ordinary agreed price of your first eligible job. One voucher per email, no combined offers. We confirm price and availability individually. Marketing consent is optional.')+minimum,fine));
}

export function reviewHtml(en,subject,text,label,profile){
 const button='<a href="'+e(profile)+'" style="display:inline-block;background:'+green+';color:#fff;font-weight:bold;text-decoration:none;padding:12px 18px;border-radius:6px">'+e(label)+'</a>';
 return layout(en,en?'Your feedback':'Vaše zkušenost',subject,text,button);
}
