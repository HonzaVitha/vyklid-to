import {postalCodes} from './postal-codes.js';
import {language,translate} from './i18n.js';
const locality=new URLSearchParams(location.search).get('locality');
if(locality&&Object.hasOwn(postalCodes,locality)){
 document.getElementById('removal-locality').textContent=language==='en'?'Area: '+translate(postalCodes[locality].name)+'. Availability will be confirmed individually.':'Lokalita: '+postalCodes[locality].name+'. Dostupnost potvrdíme individuálně.';
 document.querySelectorAll('[data-intake-service]').forEach(link=>{
  const url=new URL(link.href);url.searchParams.set('locality',locality);link.href=url.href;
 });
}
