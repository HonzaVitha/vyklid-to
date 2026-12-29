const version='clearance-v5';
const sizes={item:[1,2.5,4,8],flat:[7,10,15,20,26,34],house:[15,24,36,48],cellar:[3,6,12,20],clean:[30,60,90,150],garden:[50,150,300,600],green:[1,3,6,12],rubble:[.5,1,2,4]};
const rates={item:[1200,590],flat:[1200,590],house:[1200,590],cellar:[1200,590],clean:[800,55],garden:[1200,22],green:[1200,650],rubble:[1800,2200]};
function fail(message){throw new Error(message)}
// Central defaults for the room-based moving calculator; the admin tariff can replace these.
export const MOVING_ROOM_RATES=Object.freeze({
 hoursPerRoom:1,crewSize:2,crewHourly:1200,baseFee:1000,minimum:2500,
 noLiftPerFloor:.20,passengerLiftPerFloor:.10,largeLiftPerFloor:0,
 roomVolume:8,vanCapacity:18,largeCapacity:44,vanKm:18,largeKm:28,
 lowerFactor:.9,upperFactor:1.3
});
export function roomMovingEstimate(x,r=MOVING_ROOM_RATES){
 if(!Number.isInteger(x.rooms)||x.rooms<1||x.rooms>20||!['van','large'].includes(x.vehicle)||
    (x.km!==null&&(!Number.isFinite(x.km)||x.km<0||x.km>1500)))fail('Neplatný rozsah nebo vzdálenost');
 const surcharge=a=>{
  if(!a||!Number.isInteger(a.floor)||a.floor< -2||a.floor>10||![0,1,2].includes(a.lift))fail('Neplatný přístup');
  return Math.abs(a.floor)*[r.noLiftPerFloor,r.passengerLiftPerFloor,r.largeLiftPerFloor][a.lift];
 };
 const fromSurcharge=surcharge(x.from),toSurcharge=surcharge(x.to);
 // One hour for a two-person crew covers both loading and unloading; each address
 // changes only its half of the crew time, not the travel or fixed fee.
 const laborHours=x.rooms*r.hoursPerRoom*(1+(fromSurcharge+toSurcharge)/2);
 const labor=laborHours*r.crewHourly;
 const large=x.vehicle==='large',trips=Math.ceil(x.rooms*r.roomVolume/(large?r.largeCapacity:r.vanCapacity));
 const transport=x.km===null?0:x.km*2*trips*(large?r.largeKm:r.vanKm);
 const base=r.baseFee+labor+transport;
 const round=n=>Math.ceil(n/100)*100;
 return {min_czk:round(Math.max(r.minimum,base*r.lowerFactor)),max_czk:round(Math.max(r.minimum,base*r.upperFactor)),currency:'CZK',pricing_version:'moving-rooms-v2',binding:false,vat_status:'unconfirmed',availability:'unverified',...(x.km===null?{transport_excluded:true}:{})};
}
// Historical payloads stay compatible during rollout; stored estimates are never rewritten.
function movingEstimate(x){const volumes=[2,8,14,22,32,40,16],fill=[.55,1,1.5];if(!Number.isInteger(x.size)||!volumes[x.size]||!Number.isInteger(x.fill)||!fill[x.fill]||!Number.isFinite(x.km)||x.km<0||x.km>1500)throw Error('Neplatný rozsah nebo vzdálenost');const volume=volumes[x.size]*fill[x.fill];const vanCapacity=14,largeCapacity=32;const trips=Math.ceil(volume/(volume<=vanCapacity?vanCapacity:largeCapacity));const vehicle=volume<=vanCapacity?'dodávka':'větší stěhovací vůz';const access=a=>{if(!Number.isInteger(a.floor)||a.floor< -2||a.floor>10||![0,1,2].includes(a.lift))throw Error('Neplatný přístup');return a.floor===0?1:a.lift===2?1.05:a.lift===1?1.2:1+.2*Math.abs(a.floor)};const labor=Math.max(2,volume/5)*((access(x.from)+access(x.to))/2);const transport=15*2*x.km*trips;const base=1000+transport+labor*850;return {min:Math.ceil(Math.max(2500,base*.9)/100)*100,max:Math.ceil(Math.max(2500,base*1.3)/100)*100,vehicle,trips};}
export function estimate(x){
 if(x?.service==='moving'){if(Object.hasOwn(x,'rooms'))return roomMovingEstimate(x);if(!x.from||!x.to)fail('Invalid moving scope');if(x.km===null){const q=movingEstimate({...x,km:0});return {min_czk:q.min,max_czk:q.max,currency:'CZK',pricing_version:'moving-v1',binding:false,transport_excluded:true,vat_status:'unconfirmed',availability:'unverified'};}const q=movingEstimate(x);return {min_czk:q.min,max_czk:q.max,currency:'CZK',pricing_version:'moving-v1',binding:false,vat_status:'unconfirmed',availability:'unverified'};}
 if(!x||!Object.hasOwn(sizes,x.service)||!sizes[x.service].includes(x.size))fail('Invalid service or size');
 const t=x.service,fillTypes=['flat','house','cellar'],moving=['item','flat','house','cellar','green','rubble'];
 const fill=fillTypes.includes(t)?x.fill:1;
 if(![.35,.65,1,1.5,2].includes(fill))fail('Invalid furnishing level');
 if(!Number.isInteger(x.floor)||x.floor< -2||x.floor>10||!['none','small','large'].includes(x.elevator)||!(t==='green'?[0,1,2,3].includes(x.carry):[0,1,2,3].includes(x.carry)))fail('Invalid access');
 const q=x.size*fill,[base,rate]=rates[t],carry=1+[0,.10,.25,.50][x.carry],stairs=x.floor===0?1:x.elevator==='large'?1.05:x.elevator==='small'?1.20:1+.25*Math.abs(x.floor);
 const total=base+q*rate+(moving.includes(t)?q*rate*.5*((t==='green'?carry:stairs*carry)-1):0);
 const min=['item','flat','house','cellar'].includes(t)?2000:0;
 const round=n=>Math.round(n/100)*100;
 return {min_czk:round(Math.max(min,total*.9)),max_czk:round(Math.max(min,total*1.25)),currency:'CZK',pricing_version:version,binding:false,vat_status:'unconfirmed',availability:'unverified',additional_services_excluded:true};
}

// Convert an approximate photographed volume to the standard pricing inputs.
// The customer must confirm (and may edit) the proposed scope; never let a model set money.
export function suggestPhotoScope(service,volume){
 if(!Number.isFinite(volume)||volume<=0)return null;
 const volumes=service==='moving'?[2,8,14,22,32,40,16]:sizes[service];
 if(!['moving','item','flat','house','cellar'].includes(service)||!volumes)return null;
 const levels=service==='moving'?[.55,1,1.5]:service==='item'?[1]:[.35,.65,1,1.5,2];
 const options=volumes.flatMap((size,i)=>levels.map((fill,j)=>({size:service==='moving'?i:size,fill:service==='moving'?j:fill,volume_m3:Math.round(size*fill*100)/100})));
 const byVolume=options.sort((a,b)=>a.volume_m3-b.volume_m3);
 return byVolume.find(x=>x.volume_m3>=volume)||null;
}

