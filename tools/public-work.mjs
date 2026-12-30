import {readFile} from 'node:fs/promises';

// Only manually redacted, individually released before/after photos. Never import
// customer uploads from the private quote system or publish a consent document.
const approvedWork=[];
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const base='https://www.poptavej.cz/firma/58207444/jan-vitha';
const firms='https://www.firmy.cz/detail/12730806-jan-vitha-autodoprava-stehovani-a-vyklizeci-prace-trebon-ii.html';
const link=(url,copy)=>'<a target="_blank" rel="noopener noreferrer" href="'+url+'">'+copy+'</a>';

export async function publishedWork(moving,en,entries=approvedWork,read=readFile){
 const cards=[];
 const t=(cz,english)=>en?english:cz;
 for(const job of entries){
  if(job.service!==(moving?'moving':'clearance')||job.approved!==true)continue;
  if(!/^[a-z0-9-]{3,48}$/.test(job.id)||!Number.isSafeInteger(job.price)||job.price<1||!Number.isSafeInteger(job.crew)||job.crew<1||!Number.isFinite(job.hours)||job.hours<=0||!job.cs||!job.en)throw Error('Incomplete approved work record');
  const shots=[];
  for(const [suffix,caption] of [['before',t('Před','Before')],['after',t('Po','After')]]){
   const path='assets/work/'+job.id+'-'+suffix+'.webp',bytes=await read(new URL('../'+path,import.meta.url));
   if(bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WEBP'||bytes.includes('EXIF')||bytes.includes('XMP '))throw Error('Please provide a clean WebP export');
   shots.push('<figure><img loading="lazy" src="/'+path+'" alt="'+esc(caption+' – '+t(job.cs,job.en))+'"><figcaption>'+caption+'</figcaption></figure>');
  }
  cards.push('<article><h3>'+esc(t(job.cs,job.en))+'</h3><div class="work-shots">'+shots.join('')+'</div><p>'+t('Počet pracovníků','Crew size')+' '+job.crew+' · '+job.hours.toLocaleString(en?'en-GB':'cs-CZ')+' h · <strong>'+job.price.toLocaleString('cs-CZ')+' Kč</strong></p></article>');
 }
 return cards.length?'<section class="guide"><h2>'+t('Před a po','Before and after')+'</h2>'+cards.join('')+'</section>':'';
}

export async function addTrust(html,moving,en){
 const t=(cz,english)=>en?english:cz;
 const attested=moving?t('Stěhování z bytu v Třeboni do rodinného domu ve Štítarech','Moving from a flat in Třeboň to a house in Štítary'):t('Odvoz sedačky, dvou křesel a koberce do sběrného dvora','Removal of a sofa, two armchairs and a carpet to a collection centre');
 const snippet=moving?t('Zákaznice ocenila průběh stěhování i cenu.','The customer appreciated the move and the price.'):t('Zákaznice ocenila rychlost práce.','The customer highlighted the speed of the work.');
 const details='<div class="review-story"><h3>'+attested+'</h3><p>'+snippet+' '+link(base,t('Hodnocení na Poptávej.cz →','Review on Poptávej.cz →'))+'</p></div>';
 const past='<p class="review-source">'+t('Hodnocení patří provozovateli Janu Vithovi a zahrnují i jeho dřívější zakázky.','These reviews belong to the operator, Jan Vitha, and include his earlier work.')+'</p>';
 const reviews='<section class="card" id="clearance-reviews"><h2>'+t('Zkušenosti a hodnocení','Experience and reviews')+'</h2>'+past+details+'<nav class="review-links">'+link(firms,t('Hodnocení na Firmy.cz →','Reviews on Firmy.cz →'))+link('https://share.google/BIUAuBa8s100THsdc',t('Profil na Googlu →','Google profile →'))+'</nav></section>';
 if(moving)html=html.replace('<blockquote class="review-quote">',past+details+'<blockquote class="review-quote">');
 else html=html.replace('<section class="info-panel"',reviews+'<section class="info-panel"');
 const anchor=moving?'moving-reviews-title':'clearance-reviews';
 if(!html.includes('id="'+anchor+'"'))throw Error('Missing customer reviews');
 const proof='<div class="proof-line"><a href="#'+anchor+'">'+t('Jan Vitha na Poptávej.cz','Jan Vitha on Poptávej.cz')+' · <b>100 %</b> '+t('z 5 hodnocení','from 5 reviews')+'</a><small>'+t('k 30. 12. 2026','on 30 Dec 2026')+'</small><span id="completed-count" hidden></span></div>';
 return html.replace('</section><div class="models">','</section>'+proof+'<div class="models">')
  .replace('<section class="info-panel"',(await publishedWork(moving,en))+'<section class="info-panel"');
}
