export const MAPY_LINK='https://mapy.com/';
export const mapyReady=env=>env.MAPY_ENABLED==='true'&&!!env.MAPY_API_KEY&&!!env.DB&&!!(env.INTAKE_GUARD_SECRET||env.TURNSTILE_SECRET);
const position=p=>p&&Number.isFinite(p.lon)&&Number.isFinite(p.lat)&&p.lon>=11.5&&p.lon<=19.2&&p.lat>=48.3&&p.lat<=51.3;
const clean=(s,max)=>typeof s==='string'&&s.length<=max&&!/[\x00-\x1f\x7f]/.test(s)?s.trim():'';
const types=new Set(['regional.address','regional.street','regional.municipality','regional.municipality_part']);
export function mapyRequest(kind,data){
 if(data.mapy_requested!==true)throw Error('Vyhledávání nebylo povoleno.');
 const url=new URL(kind==='suggest'?'https://api.mapy.com/v1/suggest':'https://api.mapy.com/v1/routing/route');
 if(kind==='suggest'){
  const q=clean(data.query,120);if(q.length<4)throw Error('Zadejte alespoň čtyři znaky adresy.');
  url.searchParams.set('query',q);url.searchParams.set('locality','cz');url.searchParams.set('limit','5');url.searchParams.set('lang',data.language==='en'?'en':'cs');
  // Regional excludes POIs and geographic-coordinate search. Filter types again on response.
  url.searchParams.set('type','regional');
 }else{
  if(kind!=='route'||!position(data.from)||!position(data.to))throw Error('Vyberte obě místa z nabídky adres.');
  url.searchParams.set('start',data.from.lon+','+data.from.lat);url.searchParams.set('end',data.to.lon+','+data.to.lat);url.searchParams.set('routeType','car_fast');url.searchParams.set('format','polyline');
 }
 return url;
}
export function mapyResult(kind,result){
 if(kind==='suggest'){
  return {items:(Array.isArray(result?.items)?result.items:[]).filter(x=>types.has(x?.type)&&position(x.position)&&clean(x.name,100)).slice(0,5).map(x=>{
   const name=clean(x.name,100),place=clean(x.location,100);return {label:(place&&!name.includes(place)?name+', '+place:name).slice(0,160),position:{lon:x.position.lon,lat:x.position.lat},type:x.type};
  })};
 }
 if(!Number.isFinite(result?.length)||result.length<0||result.length>1500000||result.routePoints?.some(p=>p.restricted===true))throw Error('Trasu nelze spolehlivě určit.');
 return {km:Math.ceil(result.length/1000),source:'Mapy.com',vehicle:'passenger_car',binding:false};
}
export async function fetchMapy(kind,data,env,fetcher=fetch){
 const url=mapyRequest(kind,data);
 const response=await fetcher(url,{headers:{'X-MAPY-API-KEY':env.MAPY_API_KEY},signal:AbortSignal.timeout(7000),redirect:'error'});
 if(!response.ok)throw Error('Mapová služba není dostupná.');
 return mapyResult(kind,await response.json());
}
