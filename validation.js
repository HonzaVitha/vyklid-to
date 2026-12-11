import {postalCodes} from './postal-codes.js';

// HTML pattern uses Unicode sets (v): literal parentheses and hyphens need escaping.
export const PHONE_PATTERN=String.raw`[+0-9 \(\)\-]{9,24}`;
export function normalizePhone(value){
 if(typeof value!=='string'||value.length>24||!/^[+0-9 ()-]+$/.test(value))throw Error('Zadejte platný telefon s 9 až 15 číslicemi, případně s předvolbou +.');
 const phone=value.replace(/[ ()-]/g,'');
 if(!/^\+?[0-9]{9,15}$/.test(phone)||/^\+420/.test(phone)&&phone.length!==13)throw Error('Zadejte platný telefon s 9 až 15 číslicemi; za +420 patří 9 číslic.');
 return phone;
}
export function postcodeError(locality,value){
 const postcode=typeof value==='string'?value.trim().replace(' ',''):'';
 if(!/^\d{5}$/.test(postcode))return 'Zadejte platné pětimístné PSČ.';
 const place=Object.hasOwn(postalCodes,locality)?postalCodes[locality]:null;
 if(place&&!place.codes.includes(postcode))return 'PSČ neodpovídá lokalitě '+place.name+'. Opravte PSČ nebo vyberte „Jiná obec / zatím nevím“ a upřesněte adresu.';
 return '';
}
