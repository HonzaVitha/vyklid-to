// GitHub Pages serves the old test address but cannot process inquiries.
// Preserve the requested page, calculator parameters and section on the live Worker.
if(location.hostname==='honzavitha.github.io'&&location.pathname.startsWith('/vyklid-to/')){
 const path=location.pathname.slice('/vyklid-to'.length);
 location.replace('https://vyresime-to-preprod.honzavitha.workers.dev'+path+location.search+location.hash);
}
