import {addTrust} from './public-work.mjs';
import {readFile,writeFile} from 'node:fs/promises';
// Static contacts are present even without JavaScript and in every generated area page.
function contacts(html,en=false,local=false){
 const number='+420 607 952 811',tel='tel:+420607952811',call=en?'Call':'Zavolat';
 const action='<a class="call-link" href="'+tel+'" aria-label="'+call+' '+number+'"><span class="call-label">'+call+'</span><span class="call-number">'+number+'</span></a>';
 const details='<span class="contact-links"><a href="'+tel+'">'+number+'</a><a href="mailto:poptavky.nakup@gmail.com">poptavky.nakup@gmail.com</a></span>';
 html=local?html.replace(/(<body[^>]*><nav><a[^>]*>[^<]+<\/a>)/,'$1'+action)
            :html.replace(/<a [^>]*class="language-switch"/,action+'$&');
 return html.replace('</footer>',details+'</footer>');
}
const picture=id=>'<img alt="" class="scene" src="/assets/'+id+'.webp">';
const card=(url,id,title,desc,cta,service)=>'<a class="service-card" href="'+url+'" '+(service?'data-service-link="'+service+'"':'')+'>'+picture(id)+'<strong>'+title+'</strong><small>'+desc+'</small><span class="jump">'+cta+' →</span></a>';
const model=(moving,en)=>'<div><b>'+(moving?(en?'Moving · 2 rooms':'Stěhování · 2+kk'):(en?'Clearance · 3 rooms':'Vyklízení · 3+kk'))+'</b> &nbsp;<strong data-model="'+(moving?2:0)+'">—</strong><small>'+(moving?(en?'Van · 20 km · ground floor at both ends':'Dodávka · 20 km · obě adresy v přízemí'):(en?'Standard furnishing · ground floor · carry up to 10 m':'Běžné vybavení · přízemí · k autu do 10 m'))+'</small></div>';
const samples=(items,en)=>'<div class="models"><b>'+(en?'Example prices':'Modelové ceny')+'</b>'+items.map(x=>model(x,en)).join('')+'</div>';
const guide=(items,title)=>'<section class="guide"><h2>'+title+'</h2>'+items.map(([q,a])=>'<details><summary>'+q+'</summary><p>'+a+'</p></details>').join('')+'</section>';
const services=[
 [['Byty, domy a pozůstalosti','Nejdřív si odložte osobní doklady, fotografie a cennosti. Co má zůstat, označte páskou. U pozůstalosti předem domluvte, kdo rozhodne o věcech bez označení.'],['Sklep, půda nebo garáž','Popište šířku schodů, přístup ke dveřím a vzdálenost k autu. Suť, barvy a chemikálie uveďte zvlášť. Jejich převzetí je nutné ověřit.'],['Kanceláře a sklady','Oddělte nábytek k odvozu od vybavení pro další použití. U elektroniky domluvte předání a u dokumentů zajistěte ochranu údajů.'],['Jak proběhne předání?','Před začátkem s firmou projděte místnosti a potvrďte si, zda cena zahrnuje demontáž, odnos, dopravu i likvidaci. Po práci společně zkontrolujte i sklep a společné prostory.']],
 [['Byty a rodinné domy','Spočítejte místnosti a uveďte, které skříně se nevejdou do dveří. Nezapomeňte na balkon, sklep a vybavení garáže.'],['Sedačka, skříň nebo těžký kus','Změřte nejdelší hranu, dveře i kabinu výtahu. U klavíru či trezoru doplňte hmotnost, aby firma ověřila vhodné vybavení.'],['Kanceláře a provozovny','Označte krabice číslem nové kanceláře. Do poptávky přidejte čas rezervace rampy a seznam pracovišť, která potřebujete zprovoznit jako první.'],['Co domluvit před stěhováním?','Potvrďte si termín, cenu obalů, rozebrání nábytku i montáž na nové adrese. Na místě ukažte posádce, co se stěhuje jako poslední a kam jednotlivé kusy patří.']]
];
const descriptions=[
 ['Nábytek k odvozu · přízemí, do 10 m k autu.','Běžné vybavení bytu, bez schodů.','Nábytek a vybavení domu, krátký odnos.'],
 ['Postel, stolek a krabice s oblečením.','Sedačka, stůl, židle, postel a krabice.','Vybavení tří pokojů, bez balení a montáže.']
];
export async function compact(out){
 for(const en of [false,true])for(const name of ['home','index','stehovani','jak-to-funguje','privacy']){
  const file=new URL((en?'en/':'')+name+'.html',out),t=(cs,eng)=>en?eng:cs;
  let html=(await readFile(file,'utf8')).replace('</head>','<link rel="stylesheet" href="/assets/compact.css"></head>');
  const script='<script type="module" src="'+(en?'../':'./')+'models.js"></script>';
  if(['home','index','stehovani'].includes(name)){
   html=html.replace('</body>',script+'</body>').replace(/<div class="notice">[^<]*<\/div>/,'<div class="notice">'+t('Nezávazná kalkulace bez zadání kontaktu','Free estimate without contact details')+'</div>');
  }
  if(name==='jak-to-funguje')html=html.replace(t('Předprodukční provoz – ceny a dostupnost nejsou potvrzené předem.','Preproduction – prices and availability are not confirmed in advance.'),t('Firma vám předem potvrdí rozsah, cenu a dostupný termín.','The provider will confirm the scope, price and date in advance.'));
  if(en&&name==='stehovani')html=html.replace('data-service-link="clearance">Property clearance</a>','data-service-link="clearance">Clearance</a>');
  if(name==='home'){
   const cards=card('./stehovani.html','hero',t('Stěhování','Moving'),t('Byty, domy a nábytek','Homes and furniture'),t('Spočítat cenu','Estimate cost'),'moving')+
    card('./','clear',t('Vyklízení','Clearance'),t('Od sklepa po celý dům','From cellars to entire homes'),t('Spočítat cenu','Estimate cost'),'clearance')+
    card('#firmy','van',t('Pro firmy','Business'),t('Kanceláře, sklady a provozy','Offices and warehouses'),t('Vybrat službu','Choose service'));
   html=html.replace(/<p class="intro">[^<]*<\/p>/,'').replace(/(<section class="service-grid"[^>]*>)[\s\S]*?<\/section>/,'$1'+cards+'</section>'+samples([true,false],en));
   if(!en)html=html.replace('<div class="business-links">','<p>Stěhujete jen část firmy? Sepište, co míří na novou adresu a co má jít k odvozu. Uveďte také dostupnost nákladního výtahu a čas, kdy lze přistavit auto.</p><div class="business-links">').replace('</main>','<section class="process"><h2>Život prakticky</h2><a href="https://magazin.calverdeneditorial.com/clanky/stehovani-bez-stresu.html">Jak připravit domácnost na přesun →</a><br><a href="https://magazin.calverdeneditorial.com/clanky/vyklizeni-bytu.html">Co si před vyklízením odložit stranou →</a></section></main>');
  }
  if(name==='index'||name==='stehovani'){
   html=html.replace(/<p class="price-range"><strong>[^<]+/g,'<p class="price-range"><strong>—');
   const m=name==='stehovani',id=m?'rozsah':'kalkulace';
   const title=m?t('Stěhování bytů a domů','Home moving'):t('Vyklízení bytů a domů','Home clearance');
   const firm=m?t('Stěhování firem','Business moving'):t('Vyklízení firem','Business clearance');
   const desc=m?t('Odhad ceny hned a bez kontaktu. Zadejte trasu, patra a výtah.','Get an instant estimate without contact details. Enter the route, floors and lifts.'):t('Odhad ceny hned a bez kontaktu. Vyberte, co potřebujete odvézt.','Get an instant estimate without contact details. Choose what to remove.');
   const cover='<section class="cover">'+picture(m?'hero':'clear')+'<h1 data-firm="'+firm+'">'+title+'</h1><p>'+desc+'</p><div class="entry-actions"><a class="jump" href="#'+id+'">'+t('Spočítat cenu','Estimate cost')+' →</a><button type="button" id="entry-pictures" hidden>'+t('Poslat fotky','Send photos')+'</button><button type="button" id="entry-call" aria-haspopup="dialog" hidden>'+t('Zavolejte mi','Request a call')+'</button></div></section>';
   html=html.replace(/<section class="hero">[\s\S]*?<\/section>/,cover+samples([m],en)).replace('<a href="../">','<a href="./" data-service-link="clearance">');
   if(!en){
    let idx=0;
    html=html.replace(/<p class="price-range">/g,()=>'<p>'+descriptions[+m][idx++]+'</p><p class="price-range">')
     .replace('<section class="info-panel"',guide(services[+m],m?'Co se bude stěhovat?':'Co potřebujete vyklidit?')+'<section class="info-panel"')
     .replace('</head>','<script type="application/ld+json">'+JSON.stringify({'@context':'https://schema.org','@type':'Service',name:title,serviceType:m?'Stěhování':'Vyklízení',areaServed:['Praha','Jihočeský kraj','Středočeský kraj'],url:m?'https://stehovani.zvladnem.to/stehovani':'https://vyklizeni.zvladnem.to/'})+'</script></head>');
   }
  }
  if(name==='index'||name==='stehovani')html=await addTrust(html,name==='stehovani',en);
  if(name==='privacy')html=html.replace('</main>','<h2>'+t('Žádost o zavolání','Callback requests')+'</h2><p>'+t('Pro zpětné zavolání potřebujeme jen jméno a telefon. Uložíme je spolu s vybranou službou a případně lokalitou jako nezávaznou poptávku. K odběru reklamních zpráv vás tím nepřihlásíme.','For a callback we need only your name and phone number. We store these with your chosen service and any selected area as a non-binding enquiry. We will not subscribe you to marketing messages.')+'</p></main>');
  if(name==='privacy')html=html.replace('</main>','<h2>'+t('Dobrovolné hodnocení','Optional review')+'</h2><p>'+t('Pokud si u poptávky vyžádáte odkaz k hodnocení, po potvrzeném dokončení zakázky vám ho jednou pošleme na uvedený e-mail. Volbu uložíme u poptávky. Odkaz vede na veřejný profil provozovatele Jana Vithy na Firmy.cz. Hodnocení je dobrovolné a nemá vliv na cenu. Svou volbu můžete před odesláním odkazu zrušit u správce.','If you request a review link, we record that choice with your enquiry. After confirmed completion we send one email with a link to the public Firmy.cz profile of the operator, Jan Vitha. Reviewing is optional and does not affect the price. Contact the operator to withdraw your request before the email is sent.')+'</p></main>');
  if(en&&name!=='privacy')html=html.replace('</main>','<p class="coverage-note">We accept enquiries from across the Czech Republic. We confirm availability and dates individually.</p></main>');
  await writeFile(file,contacts(html,en));
 }
}
export function localPage(html){
 // The same versioned consent module is used on the locality directory, city and guide pages.
 html=html.replace('</head>','<link rel="stylesheet" href="/consent.css"><script type="module" src="/consent.js"></script></head>')
  .replace('</footer>',' · <button type="button" data-privacy-settings>Nastavení soukromí</button></footer>');
 return contacts(html.replace('</head>','<link rel="stylesheet" href="/assets/compact.css"></head>').replace('<body>','<body class="compact-local">'),false,true);
}
export function localModel(move){
 const sample=samples([move],false);
 return (move?sample:sample.slice(0,-6)+'<div><b>Odvoz sedačky</b><strong data-model="sofa">—</strong><small>Jeden kus · přízemí</small></div></div>')+'<script type="module" src="../../models.js"></script>';
}
