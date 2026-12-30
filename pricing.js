/* The option IDs are stable for existing quotes, shared links and photo suggestions.
 * All commercial values come from the versioned price list. Revision 0 preserves
 * the previously published legacy calculations; room-based work has its own fields. */
const sizeIds={item:[1,2.5,4,8],flat:[7,10,15,20,26,34],house:[15,24,36,48],cellar:[3,6,12,20],clean:[30,60,90,150],garden:[50,150,300,600],green:[1,3,6,12],rubble:[.5,1,2,4]};
const fillIds=[.35,.65,1,1.5,2];
const freeze=x=>{if(x&&typeof x==='object'){Object.values(x).forEach(freeze);Object.freeze(x)}return x;};
const roomDefaults=freeze({roomHours:1,roomVolume:8,roomStairs:20,roomSmallLift:10,roomLargeLift:10});
const haulDefaults=freeze({haulKm:10,haulMinutes:15,hours:{item:[.5,1,1,1.5],flat:[1,2,3,4,5,6],house:[2,4,6,7],cellar:[1,1.5,2,3]}});
export const DEFAULT_PRICING=freeze({
 moving:{base:1000,hourly:1400,helperHourly:500,minimum:2500,smallCapacity:14,largeCapacity:32,smallKm:17,largeKm:25,roundTrip:2,productivity:5,minHours:2,volumes:[2,8,14,22,32,40,16],fill:[55,100,150],stairs:20,smallLift:20,largeLift:5,low:90,high:130,...roomDefaults},
 clearance:{...haulDefaults,hourly:1200,volumeRate:776.6667,base:1000,rate:250,minimum:2000,volumes:{item:[1,2.5,4,8],flat:[7,10,15,20,26,34],house:[15,24,36,48],cellar:[3,6,12,20]},fill:[35,65,100,150,200],stairs:25,smallLift:20,largeLift:5,laborShare:50,carry:[0,10,25,50],low:90,high:125}
});
export const DEFAULT_PRICE_LIST=freeze({revision:0,config:DEFAULT_PRICING});
const futureRates={clean:[800,55],garden:[1200,22],green:[1200,650],rubble:[1800,2200]};
function fail(message){throw Error(message)}
// Strictly validate the entire submitted document; no partial or unknown keys.
export function validatePricing(config){
 function shape(v,d,precision=100){
  if(typeof d==='number'){if(typeof v!=='number'||!Number.isFinite(v)||v<0||v>1000000||Math.abs(v*precision-Math.round(v*precision))>1e-6)fail('Neplatná číselná sazba.');return;}
  if(Array.isArray(d)){if(!Array.isArray(v)||v.length!==d.length)fail('Neplatná struktura ceníku.');d.forEach((item,i)=>shape(v[i],item));return;}
  if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==Object.keys(d).length||Object.keys(d).some(k=>!Object.hasOwn(v,k)))fail('Neplatná struktura ceníku.');
  Object.keys(d).forEach(k=>shape(v[k],d[k],k==='volumeRate'?10000:100));
 }
 shape(config,DEFAULT_PRICING);
 const {moving:m,clearance:c}=config;
 const inRange=(v,a,b)=>v>=a&&v<=b;
 if(![m.base,m.hourly,m.helperHourly,m.minimum,c.hourly,c.base,c.rate,c.minimum].every(v=>inRange(v,0,100000))||![m.smallKm,m.largeKm].every(v=>inRange(v,0,1000))||m.hourly===0||c.hourly===0||c.rate===0||!inRange(m.smallCapacity,1,100)||!inRange(m.largeCapacity,m.smallCapacity,200)||!inRange(m.roundTrip,1,4)||!inRange(m.productivity,.1,100)||!inRange(m.minHours,.1,24))fail('Zkontrolujte ceny, kapacity vozů a pracovní sazby.');
 if(c.volumeRate>111111.1111)fail('Neplatný objemový tarif.');
 if(![...m.volumes,...Object.values(c.volumes).flat()].every(v=>inRange(v,.1,200))||![...m.fill,...c.fill].every(v=>inRange(v,1,500)))fail('Neplatný objem nebo zaplněnost.');
 if(![m.stairs,m.smallLift,m.largeLift,c.stairs,c.smallLift,c.largeLift,...c.carry].every(v=>inRange(v,0,500))||!inRange(c.laborShare,0,100)||![m.low,c.low].every(v=>inRange(v,1,100))||![m.high,c.high].every(v=>inRange(v,100,300)))fail('Neplatné procento nebo cenové rozpětí.');
 if(!inRange(m.roomHours,.1,24)||!inRange(m.roomVolume,.1,200)||![m.roomStairs,m.roomSmallLift,m.roomLargeLift].every(v=>inRange(v,0,500)))fail('Zkontrolujte hodiny, objem místnosti a příplatky za patro.');
 if(!inRange(c.haulKm,0,1500)||!Number.isInteger(c.haulMinutes)||!inRange(c.haulMinutes,0,9000)||(c.haulKm===0)!==(c.haulMinutes===0)||!Object.values(c.hours).flat().every(h=>inRange(h,.01,500)))fail('Zkontrolujte hodiny práce, kilometry a celé minuty odvozu.');
 driveMinutes(c.haulKm,c.haulMinutes);
 if(m.minimum%100||c.minimum%100)fail('Minimální cena musí být násobkem 100 Kč.');
 return config;
}
// Old audited JSON revisions are projected to the new room fields on read only.
 // Never rewrite a historical config or estimate. A partial new schema is invalid.
export function readStoredPricing(config){
 // Historical lists used the moving crew rate for both services.
 if(config?.clearance&&!Object.hasOwn(config.clearance,'hourly'))config={...config,clearance:{...config.clearance,hourly:config.moving?.hourly}};
 // Translate historical post-discount targets once on read. New lists store the
 // ordinary public tariff, independent of whether vouchers are available.
 if(config?.clearance&&!Object.hasOwn(config.clearance,'volumeRate')){
  const {targetAfterVoucher=0,...clearance}=config.clearance;
  if(typeof targetAfterVoucher!=='number'||targetAfterVoucher<0||targetAfterVoucher>100000||Math.abs(targetAfterVoucher*100-Math.round(targetAfterVoucher*100))>1e-6)fail('Neplatná historická sazba.');
  config={...config,clearance:{...clearance,volumeRate:Number((targetAfterVoucher/.9).toFixed(4))}};
 }
 // The old bundled rate included work and transport. Never use it as disposal cost.
 if(config?.clearance&&!Object.keys(haulDefaults).some(k=>Object.hasOwn(config.clearance,k))){
  config={...config,clearance:{...config.clearance,...haulDefaults,rate:DEFAULT_PRICING.clearance.rate}};
 }
 if(config?.moving&&!Object.hasOwn(config.moving,'helperHourly'))config={...config,moving:{...config.moving,helperHourly:0}};
 const m=config?.moving;
 if(m&&typeof m==='object'&&!Object.keys(roomDefaults).some(k=>Object.hasOwn(m,k))){
  return validatePricing({...config,moving:{...m,...roomDefaults,roomLargeLift:0,roomVolume:m.volumes?.[1],roomStairs:m.stairs}});
 }
 return validatePricing(config);
}
const version=(service,revision)=>service+(revision===0?'':'-r'+revision);
const roomRates=m=>({
 hoursPerRoom:m.roomHours,crewSize:2,crewHourly:m.hourly,helperHourly:m.helperHourly,baseFee:m.base,minimum:m.minimum,
 noLiftPerFloor:m.roomStairs/100,passengerLiftPerFloor:m.roomSmallLift/100,largeLiftPerFloor:m.roomLargeLift/100,
 roomVolume:m.roomVolume,vanCapacity:m.smallCapacity,largeCapacity:m.largeCapacity,vanKm:m.smallKm,largeKm:m.largeKm,
 roundTrip:m.roundTrip,lowerFactor:m.low/100,upperFactor:m.high/100
});
export const MOVING_ROOM_RATES=freeze(roomRates(DEFAULT_PRICING.moving));
// All other charges are independent of vehicle. Compare unrounded transport
// before the shared minimum and rounding, using one km until the route is known.
export function driveMinutes(km,minutes){
 if(km==null||km===0)return 0;
 if(minutes==null)return Math.ceil(km*60/50);
 if(!Number.isSafeInteger(minutes)||minutes<1||minutes>9000||minutes<Math.floor((km-1)*60/150))fail('Neplatná doba jízdy.');
 return minutes;
}
function transportPlan(volume,km,r,vehicle,minutes){
 const large=vehicle==='large',capacity=large?r.largeCapacity:r.vanCapacity;
 const trips=Math.ceil(Number((volume/capacity).toPrecision(14)));
 const rate=large?r.largeKm:r.vanKm;
 const travel=driveMinutes(km,minutes)*(r.helperHourly??0)/60;
 return {volume,vehicle,trips,transport:((km??1)*rate+travel)*(r.roundTrip??2)*trips};
}
export function vehiclePlan(rooms,km,list,mode='auto',minutes){
 const r=roomRates(list.config.moving);
 return chooseVehicle(rooms*r.roomVolume,km,r,mode,minutes);
}
function chooseVehicle(volume,km,r,mode,minutes){
 if(mode==='van'||mode==='large')return transportPlan(volume,km,r,mode,minutes);
 const van=transportPlan(volume,km,r,'van',minutes),large=transportPlan(volume,km,r,'large',minutes);
 const difference=large.transport-van.transport;
 return Math.abs(difference)<1e-8?(large.trips<van.trips?large:van):difference<0?large:van;
}
function clearanceVolume(x,c){
 const i=sizeIds[x.service]?.indexOf(x.size)??-1;
 const fill=x.service==='item'?2:fillIds.indexOf(x.fill);
 if(i<0||fill<0)fail('Invalid clearance scope');
 return c.volumes[x.service][i]*(x.service==='item'?1:c.fill[fill]/100);
}
// Haul distance and minutes are one-way assumptions, not a customer's address.
export function clearancePlan(x,list=DEFAULT_PRICE_LIST){
 const {moving:m,clearance:c}=list.config;
 if(x.quote_mode==='manual_photos'||!Object.hasOwn(c.volumes,x.service))return null;
 const volume=Number(clearanceVolume(x,c).toPrecision(14));
 const {vehicle,trips}=chooseVehicle(volume,c.haulKm,roomRates(m),'auto',c.haulMinutes);
 return {vehicle,trips,volume};
}
export function clearanceBreakdown(x,list=DEFAULT_PRICE_LIST){
 const plan=clearancePlan(x,list);if(!plan)return null;
 const {moving:m,clearance:c}=list.config;
 const hours=c.hours[x.service][sizeIds[x.service].indexOf(x.size)];
 const stairs=x.floor===0?0:x.elevator==='large'?c.largeLift:x.elevator==='small'?c.smallLift:c.stairs*Math.abs(x.floor);
 const factor=(1+stairs/100)*(1+c.carry[x.carry]/100);
 const money=n=>Math.round((n+Number.EPSILON)*100)/100;
 const labor=money(hours*c.hourly*(1+(factor-1)*c.laborShare/100));
 const distance=c.haulKm*m.roundTrip*plan.trips,minutes=c.haulMinutes*m.roundTrip*plan.trips;
 const driver=money(distance*(plan.vehicle==='van'?m.smallKm:m.largeKm));
 const helper=money(minutes*m.helperHourly/60);
 const disposal=money(plan.volume*c.rate);
 const components=money(c.base+labor+driver+helper+disposal);
 // Standard public rate. Only a redeemed voucher reduces the actual agreed price.
 const standard=['flat','house'].includes(x.service)?Math.round(plan.volume*c.volumeRate):0;
 const access=money(labor-hours*c.hourly);
 const subtotal=Math.max(components,money(standard+access));
 const volumeAdjustment=money(subtotal-components);
 return {...plan,standard,components,access,volumeAdjustment,hours,distance,minutes,base:c.base,labor,driver,helper,disposal,rate:c.rate,subtotal,total:Math.max(c.minimum,subtotal)};
}
// The voucher applies once to the agreed amount, subject to the moving minimum.
export function voucherPrice(amount,minimum=0){
 return Math.max(minimum,Math.round(amount*0.9));
}
export function roomMovingEstimate(x,r=MOVING_ROOM_RATES){
 if(!Number.isInteger(x.rooms)||x.rooms<1||x.rooms>20||!['van','large'].includes(x.vehicle)||
    (x.km!==null&&(!Number.isFinite(x.km)||x.km<0||x.km>1500)))fail('Neplatný rozsah nebo vzdálenost');
 const surcharge=a=>{
  if(!a||!Number.isInteger(a.floor)||a.floor< -2||a.floor>10||![0,1,2].includes(a.lift))fail('Neplatný přístup');
  const floors=Math.abs(a.floor);
  return floors*[r.noLiftPerFloor,r.passengerLiftPerFloor,r.largeLiftPerFloor][a.lift];
 };
 const fromSurcharge=surcharge(x.from),toSurcharge=surcharge(x.to);
 // One hour for a two-person crew covers both loading and unloading; each address
 // changes only its half of the crew time, not the travel or fixed fee.
 const laborHours=x.rooms*r.hoursPerRoom*(1+(fromSurcharge+toSurcharge)/2);
 const labor=laborHours*r.crewHourly;
 const transport=x.km===null?0:transportPlan(x.rooms*r.roomVolume,x.km,r,x.vehicle,x.minutes).transport;
 const base=r.baseFee+labor+transport;
 const round=n=>Math.ceil(n/100)*100;
 return {min_czk:round(Math.max(r.minimum,base*r.lowerFactor)),max_czk:round(Math.max(r.minimum,base*r.upperFactor)),currency:'CZK',pricing_version:'moving-rooms-v4',binding:false,vat_status:'unconfirmed',availability:'unverified',...(x.km===null?{transport_excluded:true}:{})};
}
function movingEstimate(x,m){
 if(!Number.isInteger(x.size)||!m.volumes[x.size]||!Number.isInteger(x.fill)||!m.fill[x.fill]||!Number.isFinite(x.km)||x.km<0||x.km>1500)fail('Neplatný rozsah nebo vzdálenost');
 const volume=m.volumes[x.size]*(m.fill[x.fill]/100),small=volume<=m.smallCapacity;
 const trips=Math.ceil(volume/(small?m.smallCapacity:m.largeCapacity));
 const access=a=>{if(!a||!Number.isInteger(a.floor)||a.floor< -2||a.floor>10||![0,1,2].includes(a.lift))fail('Neplatný přístup');return a.floor===0?1:a.lift===2?1+m.largeLift/100:a.lift===1?1+m.smallLift/100:1+m.stairs/100*Math.abs(a.floor)};
 const labor=Math.max(m.minHours,volume/m.productivity)*((access(x.from)+access(x.to))/2);
 const transport=((small?m.smallKm:m.largeKm)*x.km+driveMinutes(x.km,x.minutes)*m.helperHourly/60)*m.roundTrip*trips;
 const base=m.base+transport+labor*m.hourly;
 const round=n=>Math.ceil(Math.max(m.minimum,n)/100)*100;
 return {min:round(base*(m.low/100)),max:round(base*(m.high/100))};
}
export function estimate(x,list=DEFAULT_PRICE_LIST){
 const {moving:m,clearance:c}=list.config;
 if(x?.service==='moving'){
  if(Object.hasOwn(x,'rooms')){
   const q=roomMovingEstimate(x,roomRates(m));
   return {...q,pricing_version:version('moving-rooms-v4',list.revision)};
  }
  if(!x.from||!x.to)fail('Invalid moving scope');
  const q=movingEstimate(x.km===null?{...x,km:0}:x,m);
  return {min_czk:q.min,max_czk:q.max,currency:'CZK',pricing_version:version('moving-v1',list.revision),binding:false,...(x.km===null?{transport_excluded:true}:{}),vat_status:'unconfirmed',availability:'unverified'};
 }
 if(!x||!Object.hasOwn(sizeIds,x.service)||!sizeIds[x.service].includes(x.size))fail('Invalid service or size');
 const t=x.service,fillTypes=['flat','house','cellar'],moving=['item','flat','house','cellar','green','rubble'];
 const fillIndex=fillTypes.includes(t)?fillIds.indexOf(x.fill):2;
 if(fillIndex<0)fail('Invalid furnishing level');
 if(!Number.isInteger(x.floor)||x.floor< -2||x.floor>10||!['none','small','large'].includes(x.elevator)||![0,1,2,3].includes(x.carry))fail('Invalid access');
 const active=Object.hasOwn(c.volumes,t);
 if(active){
  const {subtotal}=clearanceBreakdown(x,list);
  const bound=p=>Math.round(Math.max(c.minimum,subtotal*p/100)/100)*100;
  return {min_czk:bound(c.low),max_czk:bound(c.high),currency:'CZK',pricing_version:version('clearance-v7',list.revision),binding:false,vat_status:'unconfirmed',availability:'unverified',additional_services_excluded:true};
 }
 const q=x.size,[base,rate]=futureRates[t];
 const carry=1+[0,10,25,50][x.carry]/100;
 const stairs=x.floor===0?1:x.elevator==='large'?1+5/100:x.elevator==='small'?1+20/100:1+25/100*Math.abs(x.floor);
 const total=base+q*rate+(moving.includes(t)?q*rate*.5*((t==='green'?carry:stairs*carry)-1):0);
 const round=n=>Math.round(n/100)*100;
 return {min_czk:round(total*.9),max_czk:round(total*1.25),currency:'CZK',pricing_version:'clearance-v5',binding:false,vat_status:'unconfirmed',availability:'unverified',additional_services_excluded:true};
}
export function suggestPhotoScope(service,volume,list=DEFAULT_PRICE_LIST){
 if(!Number.isFinite(volume)||volume<=0)return null;
 const {moving:m,clearance:c}=list.config;
 const volumes=service==='moving'?m.volumes:c.volumes[service];
 if(!volumes)return null;
 const levels=service==='moving'?m.fill:service==='item'?[100]:c.fill;
 const options=volumes.flatMap((size,i)=>levels.map((fill,j)=>({size:service==='moving'?i:sizeIds[service][i],fill:service==='moving'?j:service==='item'?1:fillIds[j],volume_m3:Math.round(size*fill)/100})));
 return options.sort((a,b)=>a.volume_m3-b.volume_m3).find(x=>x.volume_m3>=volume)||null;
}
// Browser-only price list session. Static GitHub Pages is a separate demo;
// the live Worker never silently uses old rates on a failed price-list request.
let current=null,pending=null,listeners=new Set(),started=false;
export function getPriceList(){return current;}
export function watchPricing(listener){
 listeners.add(listener);
 if(!started){started=true;
  if(location.hostname.endsWith('.github.io')){current=DEFAULT_PRICE_LIST;return;}
  refreshPricing();
  window.addEventListener('focus',refreshPricing);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshPricing();});
  setInterval(()=>{if(!document.hidden)refreshPricing();},15000);
 }
}
export function refreshPricing(){
 if(location.hostname.endsWith('.github.io')){current=DEFAULT_PRICE_LIST;return Promise.resolve(current);}
 if(pending)return pending;
 pending=(async()=>{
  let next=null;
  try{const response=await fetch('/api/pricing?v=2',{cache:'no-store',signal:AbortSignal.timeout(10000)});if(!response.ok)throw Error();const v=await response.json();if(!Number.isSafeInteger(v.revision)||v.revision<0)throw Error();next={revision:v.revision,config:readStoredPricing(v.config)};}catch{}
  const changed=next?.revision!==current?.revision;current=next;
  if(changed)for(const listener of listeners)listener();
  return current;
 })().finally(()=>{pending=null;});
 return pending;
}
