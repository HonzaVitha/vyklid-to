import {STAFF_HTML,STAFF_JS} from './staff-ui.mjs';
const html=`<!doctype html><html lang="cs"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Partneři | Zvládnem.to</title>
<style>*{box-sizing:border-box}body{margin:0;padding:5vh 14px;background:#eff5f1;color:#12382e;font:16px/1.5 system-ui,sans-serif}main{max-width:430px;margin:auto;padding:clamp(18px,5vw,36px);background:white;border-radius:20px;box-shadow:0 12px 40px #13382e0c}strong{color:#075440;font-size:19px}h1{font-size:26px;line-height:1.2}label{display:block;font-weight:600;margin:16px 0}input,button{display:block;font:inherit;width:100%;border-radius:8px;padding:12px;border:1px solid #aebfb7}input{margin-top:5px;font-weight:400}button{background:#07553e;color:white;font-weight:650;cursor:pointer}button:disabled{opacity:.6}a{color:#07553e}p{font-size:15px}#msg{font-weight:600}[hidden]{display:none!important}</style></head>
<body><main><strong>Zvládnem.to · Partneři</strong><h1>Přihlášení partnera</h1><p id="help">Přihlaste se e-mailem, na který jste dostali pozvánku.</p>
<form><label>E-mail<input id="email" type="email" maxlength="254" required autocomplete="username"></label>
<label id="pw">Heslo<input id="pass" type="password" maxlength="128" required autocomplete="current-password"></label>
<label id="again" hidden>Heslo znovu<input id="check" type="password" maxlength="128" autocomplete="new-password"></label>
<button>Přihlásit se</button></form>
<p id="msg" role="status"></p><a id="forgot" href="#zapomenuto">Zapomenuté heslo</a><a id="back" hidden href="/partner">Zpět na přihlášení</a>
</main><script src="/partner/login.js"></script></body></html>`;
const script=String.raw`
const $=id=>document.getElementById(id),form=document.querySelector('form'),submit=document.querySelector('button'),title=document.querySelector('h1'),msg=$('msg');
const link=location.hash.match(/^#(pozvanka|obnova)=([a-f0-9]{64})$/);
let mode=link?'set':'login';
if(link){
 history.replaceState(null,'','/partner');
 title.textContent=submit.textContent='Nastavit heslo';
 $('help').textContent='Zadejte e-mail, na který přišel odkaz, a vlastní heslo o délce alespoň 15 znaků.';
 $('pass').autocomplete='new-password';$('again').hidden=false;$('check').required=true;$('forgot').hidden=true;$('back').hidden=false;
}
$('forgot').onclick=e=>{e.preventDefault();mode='forgot';$('pw').hidden=true;$('pass').required=false;$('pass').value='';$('back').hidden=false;$('forgot').hidden=true;msg.textContent='';title.textContent='Zapomenuté heslo';$('help').textContent='Zadejte e-mail svého účtu.';submit.textContent='Poslat odkaz pro obnovu'};
async function derive(email,password){
 const enc=new TextEncoder(),key=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits']);
 const value=await crypto.subtle.deriveBits({name:'PBKDF2',salt:enc.encode('zvladnem.to/partner/v1/'+email),iterations:600000,hash:'SHA-256'},key,256);
 return Array.from(new Uint8Array(value),b=>b.toString(16).padStart(2,'0')).join('');
}
form.onsubmit=async e=>{
 e.preventDefault();if(submit.disabled)return;
 const op=mode,email=$('email').value.trim().toLowerCase(),pass=$('pass').value;
 if(op==='set'&&([...pass].length<15||pass.trim().length<15||pass.toLowerCase()===email)){msg.textContent='Zvolte heslo s alespoň 15 znaky odlišné od e-mailu.';return}
 if(op==='set'&&pass!==$('check').value){msg.textContent='Hesla se neshodují.';return}
 submit.disabled=true;msg.textContent='Ověřuji…';
 try{
 const body={email};if(op!=='forgot')body.proof=await derive(email,pass);if(op==='set')body.token=link[2];
 const r=await fetch('/api/partner/auth/'+op,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 if(!r.ok){msg.textContent=r.status===429?'Příliš mnoho pokusů. Zkuste to za 15 minut.':op==='set'?'Zkontrolujte e-mail. Odkaz mohl vypršet nebo už byl použit.':r.status===401?'Nesprávný e-mail nebo heslo.':'Operaci se nepodařilo dokončit.';return}
 if(op==='login'){location.replace('/partner/zakazky');return}
 $('pass').value=$('check').value='';
 if(op==='forgot'){msg.textContent='Pokud je účet aktivní, zašleme odkaz. Platí 30 minut.';return}
 msg.textContent='Heslo je nastavené. Nyní se přihlaste.';mode='login';title.textContent='Přihlášení partnera';$('help').textContent='Použijte své nové heslo.';submit.textContent='Přihlásit se';$('again').hidden=true;$('check').required=false;$('pass').autocomplete='current-password';$('back').hidden=true;$('forgot').hidden=false;
 }catch{msg.textContent='Připojení se nezdařilo. Zkuste to znovu.'}finally{submit.disabled=false}
};
`;
const logout="document.getElementById('logout').onclick=async()=>{const r=await fetch('/api/partner/auth/logout',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});if(r.ok)location.replace('/partner');else document.getElementById('status').textContent='Odhlášení se nezdařilo.'};";
export function partnerPage(path,account){
 const headers={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex,nofollow','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",'Content-Type':path.endsWith('.js')?'application/javascript; charset=utf-8':'text/html; charset=utf-8'};
 if(path==='/partner')return new Response(html,{headers});
 if(path==='/partner/login.js')return new Response(script,{headers});
 if(!account)return new Response(null,{status:303,headers:{...headers,Location:'/partner'}});
 if(path==='/partner/jobs.js')return new Response(logout+(account.ready?STAFF_JS.replaceAll('/api/portal/','/api/partner/jobs/'):''),{headers});
 const panel=STAFF_HTML.replace('/staff.js','/partner/jobs.js').replace('<main>','<main><button type="button" id="logout">Odhlásit se</button>');
 return new Response(account.ready?panel:panel.replace('Přehled','Účet partnera').replace('Ověřuji přihlášení…','Přihlášení proběhlo. Zakázky se zpřístupní po schválení partnera a potvrzení smlouvy.'),{headers});
}
