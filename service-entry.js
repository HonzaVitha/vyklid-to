import {postalCodes} from './postal-codes.js';
const locality=new URLSearchParams(location.search).get('locality');
if(locality&&Object.hasOwn(postalCodes,locality)){
 document.getElementById('removal-locality').textContent='Lokalita: '+postalCodes[locality].name+'. Dostupnost potvrdíme individuálně.';
 document.querySelectorAll('[data-intake-service]').forEach(link=>{
  const url=new URL(link.href);url.searchParams.set('locality',locality);link.href=url.href;
 });
}
