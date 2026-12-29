import {localPage,localModel} from './compact.mjs';
import {readFile,writeFile} from 'node:fs/promises';
import areas from '../backend/areas.json' with {type:'json'};
const services={vyklizeni:'Vyklízení',stehovani:'Stěhování'};
const mag='https://magazin.calverdeneditorial.com/clanky/';
const link=(url,txt)=>'<a href="'+url+'">'+txt+'</a>';
const path=(k,a)=>'/lokalni/'+k+'/'+a.id;
const url=(k,a)=>'https://'+k+'.zvladnem.to'+path(k,a);
const hub='https://zvladnem.to/lokality';
const promise='Máme spolehlivé firmy po celé ČR.';
const style=`*{box-sizing:border-box}body{margin:0;background:#f5f8f6;color:#12383a;font:17px/1.6 system-ui,sans-serif}main,nav,footer{max-width:980px;margin:auto;padding:1.3rem}nav{display:flex;gap:1rem;flex-wrap:wrap;border-bottom:1px solid #bfd4ce}nav a:first-child{margin-right:auto;font-size:1.25rem;font-weight:800}a{color:#00635a;text-underline-offset:4px}a:hover{color:#8f3609}h1,h2{line-height:1.18;letter-spacing:-.03em}h1{font-size:clamp(2rem,6vw,3.8rem);margin:.5em 0}section{background:white;border:1px solid #d5e0dc;border-radius:20px;padding:clamp(1rem,3vw,2rem);margin:1rem 0}section h2{margin-top:0}p{max-width:70ch}.cta a{display:inline-block;background:#00635a;padding:.7rem 1.2rem;color:white;border-radius:12px;font-weight:bold;text-decoration:none}.row{display:flex;flex-wrap:wrap;gap:.35rem 1rem;padding:.65rem 0;border-top:1px solid #dfebe8}.row strong{flex:1 1 16rem}footer{font-size:.92rem}small{font-weight:bold;letter-spacing:.04em}`;
function page(title,desc,body,data){
 return localPage('<!doctype html><html lang="cs"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,follow"><title>'+title+' | Zvládnem.to</title><meta name="description" content="'+desc+'"><style>'+style+'</style><script type="application/ld+json">'+JSON.stringify({'@context':'https://schema.org',...data})+'</script></head><body><nav>'+link('https://zvladnem.to/','Zvládnem.to')+link(hub,'Všechny lokality')+link('https://magazin.calverdeneditorial.com/','Život prakticky')+'</nav><main>'+body+'</main><footer>'+promise+' Dostupnost, cenu a termín potvrdíme individuálně. Službu zprostředkovává Jan Vitha, IČO 88542190. '+link('https://zvladnem.to/jak-to-funguje','Jak to funguje a kontakt')+' · '+link('https://zvladnem.to/privacy.html','Soukromí')+'</footer></body></html>');
}
export async function buildAreas(out){
 const groups=[...new Set(areas.map(a=>a.group))];
 let html='<h1>Stěhování a vyklízení podle lokality</h1><p>Vyberte město nebo městskou část a službu. Najdete doporučení k příjezdu i kalkulaci bez zadání kontaktu.</p>'+groups.map((g,i)=>link('#g'+i,g)).join(' · ');
 for(const [i,g] of groups.entries()){
  html+='<section id="g'+i+'"><h2>'+g+'</h2>';
  for(const a of areas.filter(a=>a.group===g)){
   html+='<div class="row"><strong>'+a.name+'</strong>'+Object.keys(services).map(k=>link(url(k,a),services[k])).join(' ')+'</div>';
   for(const [k,s] of Object.entries(services)){
    const move=k==='stehovani',prg=a.id.startsWith('praha-'),other=move?'vyklizeni':'stehovani';
    const title=s+' – '+a.name,calc='https://'+k+'.zvladnem.to/'+(move?'stehovani':'');
    const article=prg?'praha-stehovani-vyklizeni-parkovani-objemny-odpad':a.id==='ceske-budejovice'&&move?'stehovani-ceske-budejovice-parkovani-pristup':!move&&['trebon','ceske-budejovice'].includes(a.id)?'kam-odvezt-nabytek-ceske-budejovice-trebon':move?'stehovani-bez-stresu':'vyklizeni-bytu';
    const map='https://mapy.com/cs/zakladni?q='+encodeURIComponent(a.name+(prg?'':', '+a.group));
    const guide=move?'<h2>Jak odhadnout čas na obou adresách</h2><p>Pro nakládku i vykládku si poznamenejte patro, rozměry výtahu a délku cesty od auta. Při deseti cestách s krabicemi znamená dalších 25 metrů od vchodu asi půl kilometru chůze tam a zpět.</p><p>Přidejte počet krabic, největší kus a čas převzetí klíčů. Pokud odvážíte jen část vybavení, označte nábytek, který zůstává.</p>':'<h2>Co se odváží a co zůstává?</h2><p>Projděte byt, sklep i půdu. Označte věci pro rodinu a k dalšímu použití. U zbytku sepište velké kusy a počet pytlů. Pokud má skříň 2 × 1 × 0,6 m, vcelku zabere přibližně 1,2 m³. Uveďte, jestli ji lze rozebrat.</p><p>Spotřebiče a suť uveďte zvlášť. Předem si potvrďte, zda nabídka zahrnuje snesení, dopravu i předání odpadu.</p>';
    const help=prg?link('https://parking.praha.eu/cs/mapa/','Ověřit parkovací úsek v Praze')+(!move?' · '+link('https://odpady.mojepraha.eu/vok','Kontejnery pro domácnosti')+' (ne pro firemní odvoz)':''):'';
    const body='<small>'+a.group+'</small><h1>'+title+'</h1><p>'+a.tip+'</p><p>'+link(map,'Mapa pro plánování příjezdu – '+a.name)+(help?' · '+help:'')+'</p><p class="cta">'+link(calc,'Spočítat cenu '+s.toLowerCase())+'</p>'+localModel(move)+'<img class="local-photo" src="/assets/'+(move?'hero':'clear')+'.webp" width="640" height="250" alt="" loading="lazy"><section>'+guide+'</section><p>'+link(mag+article+'.html','Život prakticky – '+(prg?'parkování a odvoz věcí v Praze':move?'příprava na stěhování':'co s vybavením bytu'))+'</p><p>'+link(url(other,a),services[other]+' – '+a.name)+' · '+link(hub+'#g'+i,'Další lokality')+'</p>';
    await writeFile(new URL(path(k,a).slice(1)+'.html',out),page(title,title+'. '+a.tip+' Orientační cena bez kontaktu.',body,{'@type':'Service',name:title,url:url(k,a),serviceType:s,areaServed:{'@type':prg?'AdministrativeArea':'City',name:a.name}}));
   }
  }
  html+='</section>';
 }
 await writeFile(new URL('lokality.html',out),page('Lokality pro stěhování a vyklízení','Přehled 56 měst jižních Čech a 57 městských částí Prahy. Vyberte lokalitu, ověřte přístup k domu a zjistěte orientační cenu.',html,{'@type':'CollectionPage',name:'Lokality služeb',url:hub}));
 for(const file of ['home.html','index.html','stehovani.html','jak-to-funguje.html']){
  const dest=new URL(file,out),source=await readFile(dest,'utf8');
  const extra='<p style="max-width:70ch;margin:1.5rem auto;padding:0 1rem;line-height:1.6">'+promise+' Dostupnost a termín potvrdíme individuálně. '+link(hub,'Města jižních Čech a městské části Prahy')+'</p>';
  await writeFile(dest,source.replace('</main>',extra+'</main>'));
 }
}

