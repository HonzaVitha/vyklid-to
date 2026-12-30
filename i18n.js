import {english} from './translations.js';
export const language=typeof document!=='undefined'&&document.documentElement.lang==='en'?'en':'cs';
export const numberLocale=language==='en'?'en-GB':'cs-CZ';
export function translate(text,locale=language){
 if(locale!=='en'||typeof text!=='string')return text;
 if(Object.hasOwn(english,text))return english[text];
 const currency=text.match(/^(.*?)\s*Kč$/);if(currency)return `${translate(currency[1],'en')} CZK`;
 const floor=text.match(/^(\d+)\. patro$/);if(floor)return `Floor ${floor[1]}`;
 const district=text.match(/^Praha (\d+)$/);if(district)return `Prague ${district[1]}`;
 const postcode=text.match(/^PSČ neodpovídá lokalitě (.+)\. Opravte PSČ nebo vyberte „Jiná obec \/ zatím nevím“ a upřesněte adresu\.$/);
 if(postcode)return `The postcode does not match ${translate(postcode[1],'en')}. Correct it or select “Another location / not sure yet” and specify the address.`;
 return text;
}
// Only calculator choices and sections are carried across languages; never contacts or notes.
// The service hub filters its own public presets in hosting.js.
if(typeof document!=='undefined'&&document.body?.dataset?.layout!=='service-hub'){
 document.querySelectorAll('[data-language-switch]').forEach(link=>{
  const target=new URL(link.href);target.search=location.search;target.hash=location.hash;link.href=target.href;
 });
}
