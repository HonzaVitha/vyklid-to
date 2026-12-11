// GitHub Pages serves the old test address but cannot process inquiries.
// Preserve the requested page, calculator parameters and section on the live Worker.
if(location.hostname==='honzavitha.github.io'&&location.pathname.startsWith('/vyklid-to/')){
 const path=location.pathname.slice('/vyklid-to'.length);
 location.replace('https://vyresime-to-preprod.honzavitha.workers.dev'+path+location.search+location.hash);
}

// Keep the service sites on their own subdomains after the production domain is connected.
const preproduction=location.hostname.endsWith('.workers.dev')||location.hostname==='honzavitha.github.io';
const english=location.pathname.startsWith('/en/');
for(const link of document.querySelectorAll('[data-service-link="moving"]'))link.href=preproduction?(english?'/en/stehovani.html':'/stehovani.html'):'https://stehovani.vyresime.to/';
for(const link of document.querySelectorAll('[data-service-link="clearance"]'))link.href=preproduction?(english?'/en/':'/'):'https://vyklizeni.vyresime.to/';
