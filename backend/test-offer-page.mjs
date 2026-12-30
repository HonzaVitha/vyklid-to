export function testPage(js){
 const html=`<!doctype html><html lang="cs"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>TEST nabídka | Zvládnem.to</title><style>body{background:#edf5f1;color:#123c31;font:17px/1.5 system-ui;margin:6vw auto;max-width:540px;padding:20px}main{background:white;padding:28px;border-radius:20px}button{background:#07553b;color:white;border:0;border-radius:9px;padding:15px;font:inherit;cursor:pointer}h1{font-size:26px}small{color:#7a4917}</style><main><strong>Zvládnem.to · Partner</strong><h1>TEST nabídka</h1><p id="price"></p><p role="status">Ověřuji nabídku…</p><button hidden></button><p><small>Pouze test. Nevzniká závazná objednávka ani povinnost úhrady.</small></p></main><script src="/test-nabidka.js"></script></html>`;
 const script=`const key=location.hash.slice(1),btn=document.querySelector('button'),msg=document.querySelector('[role=status]');
 history.replaceState(null,'',location.pathname);
 async function act(action){
 btn.hidden=true;
 try{
 const r=await fetch('/api/test-nabidka',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key,action})});
 if(!r.ok)throw Error();
 if(action!=='show')return act('show');
 const d=await r.json();
 document.querySelector('h1').textContent='TEST · '+(d.service==='moving'?'Stěhování':'Vyklízení');
 document.querySelector('#price').textContent='Cena '+d.price+' Kč · provize bez DPH '+d.fee+' Kč';
 msg.textContent=({offered:'Nabídka čeká na přijetí.',assigned:'Zakázku jste přijali.',confirm:'Dokončení nahlášeno. Čeká na potvrzení.',done:'Zakázka dokončena.'})[d.status]||'Uzavřeno';
 if(['offered','assigned'].includes(d.status)){const open=d.status==='offered';btn.textContent=open?'Přijmout TEST nabídku':'Nahlásit dokončení TEST zakázky';btn.onclick=()=>act(open?'accept':'complete');btn.hidden=false}
 }catch{msg.textContent='Nabídku nelze ověřit. Otevřete poslední odkaz z e-mailu (platnost 24 hodin).'}
 }act('show');`;
 return new Response(js?script:html,{headers:{'Content-Type':js?'application/javascript; charset=utf-8':'text/html; charset=utf-8','Cache-Control':'no-store','X-Robots-Tag':'noindex','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'"}});
}
