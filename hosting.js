// GitHub Pages is a legacy entry. Only route to fixed first-party hosts.
if(location.hostname==='honzavitha.github.io'&&location.pathname.startsWith('/vyklid-to/')){
 const path=location.pathname.slice('/vyklid-to'.length).replace(/\.html$/,'');
 const locale=/^\/en(?:\/|$)/.test(path)?'/en':'';
 const page=path.slice(locale.length)||'/';
 const local=/^\/lokalni\/(vyklizeni|stehovani)\/[a-z0-9-]+$/.exec(page);
 const root=page==='/'||page==='/index';
 const clearance=root&&(page==='/index'||location.hash==='#kalkulace'||location.hash.startsWith('#voucher=')||
  ['service','size','fill','floor','lift','carry','firma','locality'].some(key=>new URL(location.href).searchParams.has(key)));
 let target='https://zvladnem.to'+locale+'/';
 if(local)target='https://'+local[1]+'.zvladnem.to'+page;
 else if(page==='/stehovani'||(root&&location.hash==='#rozsah'))target='https://stehovani.zvladnem.to'+locale+'/stehovani';
 else if(clearance)target='https://vyklizeni.zvladnem.to'+locale+'/';
 else if(['/privacy','/jak-to-funguje','/lokality'].includes(page))target='https://zvladnem.to'+locale+page;
 location.replace(target+location.search+location.hash);
}

// Keep cross-service navigation inside the same preview; switch hosts only on the owned domain.
const brandHost=['zvladnem.to','www.zvladnem.to','stehovani.zvladnem.to','vyklizeni.zvladnem.to'].includes(location.hostname);
const english=location.pathname==='/en'||location.pathname.startsWith('/en/');
for(const link of document.querySelectorAll('[data-service-link]')){
 const moving=link.dataset.serviceLink==='moving';
 const path=brandHost?(english?'/en/':'/'):(english?(moving?'/en/stehovani.html':'/en/'):(moving?'/stehovani.html':'/'));
 const target=new URL(path,brandHost?'https://'+(moving?'stehovani':'vyklizeni')+'.zvladnem.to':location.origin);
 const existing=new URL(link.href);
 target.search=existing.search;target.hash=existing.hash;
 link.href=target.href;
}
// Localized service pages preserve calculator parameters and switch to the correct service host.
if(brandHost&&location.pathname.startsWith('/lokalni/')){
 for(const link of document.querySelectorAll('a.cta')){
  const target=new URL(link.href);
  if(location.pathname.startsWith('/lokalni/vyklizeni/')){target.hostname='vyklizeni.zvladnem.to';target.pathname='/';}
  else if(location.pathname.startsWith('/lokalni/stehovani/')){target.hostname='stehovani.zvladnem.to';target.pathname='/';}
  link.href=target.href;
 }
}


// Home links target the main domain only after it is connected.
for(const link of document.querySelectorAll('[data-home-link]')){
 link.href=brandHost?'https://zvladnem.to'+(english?'/en/':'/'):(english?'/en/home.html':'/home.html');
}
// The language switch on the hub points at its apex entry (rather than a service).
if(brandHost&&document.body?.dataset?.layout==='service-hub'){
 for(const link of document.querySelectorAll('[data-language-switch]'))link.href='https://zvladnem.to'+(english?'/':'/en/');
}

if(brandHost&&!new URL(location.href).searchParams.has('qa'))document.querySelector?.('body>.notice')?.remove();
