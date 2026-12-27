export const MAX_PHOTOS=10;
export const MAX_BYTES=210000;
export const MAX_PHOTO_REQUEST_BYTES=MAX_PHOTOS*280000+40000;
const bad=()=>{throw Error('Fotografie není platný podporovaný obrázek. Vyberte jinou fotografii nebo ji odeberte.');};
const encode=bytes=>btoa(Array.from(bytes,x=>String.fromCharCode(x)).join(''));
// Accept the narrow baseline-JPEG subset produced by a browser canvas.
// Strip all application and comment segments (EXIF, ICC, GPS, arbitrary comments).
// This is structural validation, not a malware scanner or a full image decoder.
export function cleanJpeg(input){
 if(typeof input!=='string'||input.length>280000||input.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(input))bad();
 let a;try{const raw=atob(input);if(btoa(raw)!==input)bad();a=Uint8Array.from(raw,c=>c.charCodeAt(0))}catch{bad()}
 if(a.length<40||a.length>MAX_BYTES||a[0]!==255||a[1]!==216)bad();
 const out=[255,216];let i=2,sof=false,dqt=false,dht=false,components=0;
 while(i<a.length){
  const at=i;if(a[i++]!==255)bad();const mark=a[i++];
  if(mark===255||mark===0||mark===216||mark===217||i+1>=a.length)bad();
  const length=(a[i]<<8)|a[i+1],end=i+length;if(length<2||end>a.length)bad();
  if(mark===192){
   if(sof||length<11||a[i+2]!==8)bad();
   const h=(a[i+3]<<8)|a[i+4],w=(a[i+5]<<8)|a[i+6];components=a[i+7];
   if(w<1||h<1||w>1200||h>1200||![1,3].includes(components)||length!==8+3*components)bad();sof=true;
  }else if(mark===219){dqt=true;}else if(mark===196){dht=true;}
  else if(mark===221){if(length!==4)bad();}
  else if(mark===218){
   const count=a[i+2];if(!sof||!dqt||!dht||count!==components||length!==6+2*count)bad();
   if(a[end-3]!==0||a[end-2]!==63||a[end-1]!==0)bad();
   for(let j=end;j<a.length;j++){
    if(a[j]!==255)continue;
    const next=a[++j];
    if(next===0||(next>=208&&next<=215))continue;
    if(next===217&&j===a.length-1){for(let k=at;k<a.length;k++)out.push(a[k]);return encode(out);}
    bad();
   }
   bad();
  }else if(!((mark>=224&&mark<=239)||mark===254))bad();
  if(!((mark>=224&&mark<=239)||mark===254))for(let k=at;k<end;k++)out.push(a[k]);
  i=end;
 }
 bad();
}
export function normalizePhotos(value,enabled){
 if(value===undefined||Array.isArray(value)&&value.length===0)return [];
 if(!enabled)throw Error('Přikládání fotografií zatím není dostupné. Odeberte fotografie a zkuste znovu.');
 if(!Array.isArray(value)||value.length>MAX_PHOTOS)bad();
 return value.map(cleanJpeg);
}
