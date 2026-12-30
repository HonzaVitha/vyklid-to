import {buildGuides,guideDirectory,regionalChoices} from './build-guides.mjs';
import {adviceFor} from './area-advice.mjs';
import facts from './local-facts.json' with {type:'json'};
import {localPage} from './compact.mjs';
import {calculatorHref,linkedModels} from './area-calculator.mjs';
import {readFile,writeFile} from 'node:fs/promises';
import areas from '../backend/areas.json' with {type:'json'};
const services={vyklizeni:'Vyklízení',stehovani:'Stěhování'};
const mag='https://magazin.calverdeneditorial.com/clanky/';
const link=(url,txt)=>'<a href="'+url+'">'+txt+'</a>';
const path=(k,a)=>'/lokalni/'+k+'/'+a.id;
const url=(k,a)=>'https://'+k+'.zvladnem.to'+path(k,a);
const hub='https://zvladnem.to/lokality';
const promise='Poptávky přijímáme z celé ČR.';
const byId=new Map(areas.map(a=>[a.id,a]));
const names=(a)=>a.name.replace(/^Praha – /,'');
const sort=(a,b)=>a.name.localeCompare(b.name,'cs',{numeric:true});
const style=`*{box-sizing:border-box}body{margin:0;background:#f5f8f6;color:#12383a;font:17px/1.6 system-ui,sans-serif}main,nav,footer{max-width:980px;margin:auto;padding:1.3rem}nav{display:flex;gap:1rem;flex-wrap:wrap;border-bottom:1px solid #bfd4ce}nav a:first-child{margin-right:auto;font-size:1.25rem;font-weight:800}a{color:#00635a;text-underline-offset:4px}a:hover{color:#8f3609}h1,h2{line-height:1.18;letter-spacing:-.03em}h1{font-size:clamp(2rem,6vw,3.8rem);margin:.5em 0}section{background:white;border:1px solid #d5e0dc;border-radius:20px;padding:clamp(1rem,3vw,2rem);margin:1rem 0}section h2{margin-top:0}p{max-width:70ch}.cta a{display:inline-block;background:#00635a;padding:.7rem 1.2rem;color:white;border-radius:12px;font-weight:bold;text-decoration:none}.row{display:flex;flex-wrap:wrap;gap:.35rem 1rem;padding:.65rem 0;border-top:1px solid #dfebe8}.row strong{flex:1 1 16rem}footer{font-size:.92rem}small{font-weight:bold;letter-spacing:.04em}
.presets{margin-bottom:1rem}.presets summary{font-weight:bold;cursor:pointer;padding:10px 0}.presets a{display:inline-flex;align-items:center;margin:0 6px 6px 0;padding:7px 10px;min-height:44px;background:#eff8f2;border-radius:6px}.steps-guide ol{padding-left:22px;margin-bottom:0}.steps-guide li{padding-left:5px;margin-bottom:.6rem;max-width:70ch}.steps-guide li::marker{font-weight:bold;color:#075c3d}.guide-tip{padding:.75rem 1rem;border-left:3px solid #08744b;background:#eff8f2}.preset-label{margin-top:1rem}.models a{display:inline-flex;align-items:center;min-height:44px}[hidden]{display:none!important}.street{display:flex;flex-wrap:wrap;justify-content:space-between;border-top:1px solid #0002;padding:7px 0;gap:2px 12px}.street small{letter-spacing:0;font-weight:400}.place-filter{display:block;font-weight:bold}#find-place{display:block;width:min(460px,100%);font:16px Arial;border:1px solid #0006;padding:11px;border-radius:4px}#place-count{display:block;margin:6px 0}.near a,#jump-groups a{display:inline-block;margin:4px 12px 4px 0}.near{padding:10px 0}.near h2{margin-bottom:4px}`;
function page(title,desc,body,data){
 return localPage('<!doctype html><html lang="cs"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,follow"><title>'+title+' | Zvládnem.to</title><meta name="description" content="'+desc+'"><style>'+style+'</style><script defer src="/assets/local-qa.js"></script><script type="application/ld+json">'+JSON.stringify({'@context':'https://schema.org',...data})+'</script></head><body><nav>'+link('https://zvladnem.to/','Zvládnem.to')+link(hub,'Všechny lokality')+link('https://magazin.calverdeneditorial.com/','Život prakticky')+'</nav><main>'+body+'</main><footer>'+promise+' Dostupnost, cenu a termín potvrdíme individuálně. Službu zprostředkovává Jan Vitha, IČO 88542190. '+link('https://zvladnem.to/jak-to-funguje','Jak to funguje a kontakt')+' · '+link('https://zvladnem.to/privacy.html','Soukromí')+'</footer></body></html>');
}
export async function buildAreas(out){
 // Central Bohemia: ČSÚ, 1 Jan 2026, status město/statutární město, population > 5000.
 // https://csu.gov.cz/stc/pocet-obyvatel-v-obcich-stredoceskeho-kraje-k-1-1-2026
 // Street examples use the pinned RÚIAN 2026-11-30 address index.
 const groups=[...new Set(areas.map(a=>a.group))];
 let html='<h1>Stěhování a vyklízení podle lokality</h1><p>Vyberte město nebo městskou část a službu. Najdete doporučení k příjezdu i kalkulaci bez zadání kontaktu.</p><label class="place-filter" hidden>Najít město nebo čtvrť<input type="search" id="find-place" placeholder="Např. Třeboň, Praha 2 nebo Libeň"></label><output id="place-count" aria-live="polite"></output><script defer src="/assets/local-search.js"></script><div id="jump-groups">'+groups.map((g,i)=>link('#g'+i,g)).join('')+'</div>';
 for(const [i,g] of groups.entries()){
  html+='<section id="g'+i+'"><h2>'+g+'</h2>';
  for(const a of areas.filter(a=>a.group===g).sort(sort)){
   html+='<div class="row"><strong>'+a.name+'</strong>'+Object.keys(services).map(k=>link(url(k,a),services[k])).join(' ')+'</div>';
   for(const [k,s] of Object.entries(services)){
    const move=k==='stehovani',prg=a.id.startsWith('praha-'),other=move?'vyklizeni':'stehovani';
    const title=s+' '+a.name,calc=calculatorHref(k,a.id);
    const article=prg?'praha-stehovani-vyklizeni-parkovani-objemny-odpad':a.id==='ceske-budejovice'&&move?'stehovani-ceske-budejovice-parkovani-pristup':!move&&['trebon','ceske-budejovice'].includes(a.id)?'kam-odvezt-nabytek-ceske-budejovice-trebon':move?'stehovani-bez-stresu':'vyklizeni-bytu';
    const map='https://mapy.com/cs/zakladni?q='+encodeURIComponent(a.name+(prg?'':', '+a.group));
    const guide=move?'<h2>Jak odhadnout čas na obou adresách</h2><p>Pro nakládku i vykládku si poznamenejte patro, rozměry výtahu a délku cesty od auta. Při deseti cestách s krabicemi znamená dalších 25 metrů od vchodu asi půl kilometru chůze tam a zpět.</p><p>Přidejte počet krabic, největší kus a čas převzetí klíčů. Pokud odvážíte jen část vybavení, označte nábytek, který zůstává.</p>':'<h2>Co se odváží a co zůstává?</h2><p>Projděte byt, sklep i půdu. Označte věci pro rodinu a k dalšímu použití. U zbytku sepište velké kusy a počet pytlů. Pokud má skříň 2 × 1 × 0,6 m, vcelku zabere přibližně 1,2 m³. Uveďte, jestli ji lze rozebrat.</p><p>Spotřebiče a suť uveďte zvlášť. Předem si potvrďte, zda nabídka zahrnuje snesení, dopravu i předání odpadu.</p>';
    const help=prg?link('https://parking.praha.eu/cs/mapa/','Ověřit parkovací úsek v Praze')+(!move?' · '+link('https://odpady.mojepraha.eu/vok','Kontejnery pro domácnosti')+' (ne pro firemní odvoz)':''):'';
    const [near,examples]=a.streets
     ? [areas.filter(b=>b.group===a.group&&b.id!==a.id).map(b=>b.id),a.streets.map(street=>[street,a.name,a.zip])]
     : facts[a.id];
    const related=near.map(id=>byId.get(id)).sort(sort);
    const label=prg?'Související části Prahy':'Další města v okrese';
    const links='<div class="near"><h2>'+label+'</h2>'+related.map(b=>link(url(k,b),b.name)).join('')+'</div>';
    const streetRows=examples.map(([street,part,zip])=>{
     const query=[street,part===street?'':part,prg?'Praha':a.name,zip].filter(Boolean).join(', ');
     return '<div class="street">'+link('https://mapy.com/cs/zakladni?q='+encodeURIComponent(query),street)+'<small>'+(street===part?'':part+' · ')+zip.slice(0,3)+' '+zip.slice(3)+'</small></div>';
    }).join('');
    const streetHelp=move?'U obou domů si na mapě najděte příjezd ke vchodu. Při domluvě s řidičem přidejte číslo domu a upřesněte, z které strany se nakládá.':'Na mapě si označte místo pro přistavení auta. U sklepa či dvora ověřte, zda se k němu vjíždí ze stejné ulice jako k hlavnímu vchodu.';
    const place='<section><h2>'+(move?'Příjezd ke stěhování':'Kudy odvézt vybavení')+' – '+names(a)+'</h2><p>'+streetHelp+'</p>'+streetRows+'<small>Vybrané adresní oblasti podle ČÚZK, RÚIAN 11/2026. PSČ se může v jedné ulici lišit podle čísla domu.</small></section>';
    const crumbs={'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:[['Zvládnem.to','https://zvladnem.to/'],['Lokality',hub],[title,url(k,a)]].map(([name,item],i)=>({'@type':'ListItem',position:i+1,name,item}))};
    const body='<small>'+(a.streets?'Středočeský kraj · ':'')+a.group+'</small><h1>'+title+'</h1><p>'+(!move&&a.clearTip?a.clearTip:a.tip)+'</p><p>'+link(map,'Mapa pro plánování příjezdu – '+a.name)+(help?' · '+help:'')+'</p><p class="cta">'+link(calc,'Spočítat cenu '+s.toLowerCase())+'</p>'+linkedModels(k,a.id)+regionalChoices(k,a)+'<img class="local-photo" src="/assets/'+(move?'hero':'clear')+'.webp" width="640" height="250" alt="" loading="lazy"><section>'+guide+'<p>'+adviceFor(a,move,examples)+'</p></section>'+place+links+'<script type="application/ld+json">'+JSON.stringify(crumbs)+'</script><p>'+link(mag+article+'.html','Život prakticky – '+(prg?'parkování a odvoz věcí v Praze':move?'příprava na stěhování':'co s vybavením bytu'))+'</p><p>'+link(url(other,a),services[other]+' – '+a.name)+' · '+link(hub+'#g'+i,'Další lokality')+'</p>';
    await writeFile(new URL(path(k,a).slice(1)+'.html',out),page(title,title+'. '+(move?'Odhad podle místností, pater a trasy. ':'Odhad podle vybavení a přístupu. ')+'Příjezd a PSČ pro '+examples.slice(0,2).map(x=>x[0]).join(', ')+'.',body,{'@type':'Service',name:title,url:url(k,a),serviceType:s,areaServed:{'@type':prg?(a.group.includes('• čtvrti')||a.group.includes('místní názvy')?'Place':'AdministrativeArea'):'City',name:a.name}}));
   }
  }
  html+='</section>';
 }
 await writeFile(new URL('lokality.html',out),page('Lokality pro stěhování a vyklízení','Stěhování a vyklízení v Praze, jižních Čechách a 44 městech Středočeského kraje. Vyberte lokalitu, ověřte přístup k domu a zjistěte orientační cenu.',html,{'@type':'CollectionPage',name:'Lokality služeb',url:hub}));
 await buildGuides(out,page);
 for(const file of ['home.html','index.html','stehovani.html','jak-to-funguje.html']){
  const dest=new URL(file,out),source=await readFile(dest,'utf8');
  const top=['ceske-budejovice','trebon','tabor','praha-1','praha-2','praha-vinohrady','praha-liben','kladno','mlada-boleslav','kolin','pribram'].map(x=>byId.get(x));
  const cross=file==='index.html'||file==='stehovani.html'?guideDirectory(file==='index.html'?'vyklizeni':'stehovani')+'<section class="guide"><h2>Praha, jižní a střední Čechy</h2>'+top.map(x=>link(url(file==='index.html'?'vyklizeni':'stehovani',x),x.name)).join(' · ')+'</section>':'';
  const extra=cross+'<p style="max-width:70ch;margin:1.5rem auto;padding:0 1rem;line-height:1.6">'+promise+' Dostupnost a termín potvrdíme individuálně. '+link(hub,'Praha, Jihočeský a Středočeský kraj')+'</p>';
  await writeFile(dest,source.replace('</main>',extra+'</main>'));
 }
}


