// Czech road network © OpenStreetMap contributors, ODbL 1.0, Geofabrik 2026-12-28.
// Simplified car travel times. No live traffic, turn restrictions or HGV routing.
export function network(bytes){
 let pos=0;
 function read(){
  let v=0,b,s=0;
  do{if(pos>=bytes.length||s>28)throw Error('Road data');b=bytes[pos++];v|=(b&127)<<s;s+=7}while(b&128);
  return v;
 }
 function signed(){const n=read();return (n>>>1)^-(n&1)}
 const n=read(),m=read();
 if(n<100||n>3000000||m>7000000)throw Error('Graph size');
 const arr=k=>new Int32Array(k),x=arr(n),y=arr(n),local=new Uint8Array(n),first=arr(n).fill(-1),next=arr(m),to=arr(m),len=arr(m),speed=new Uint8Array(m);
 let e=0,a=0,b=0;
 function edge(i,j,d,f){
  next[e]=first[i];first[i]=e;to[e]=j;len[e]=d;speed[e++]=f>>2;
  if(!(f&2))local[i]=local[j]=1;
 }
 for(let i=0;i<n;i++){
  x[i]=a+=signed();y[i]=b+=signed();
  for(let k=read();k;k--){
   const j=i+signed(),d=read(),f=read();edge(i,j,d,f);if(!(f&1))edge(j,i,d,f);
  }
 }
 if(pos!==bytes.length||e!==m)throw Error('Incomplete graph');
 function snap([a,b]){
  let best=200**2,id=-1;
  for(let i=0;i<n;i++){
   const dx=x[i]-a;if(dx>200||dx< -200||!local[i]||first[i]<0)continue;
   const d=dx*dx+(y[i]-b)**2;
   if(d<best){best=d;id=i}
  }
  if(id<0)throw Error('Too far from network');
  return {id,offset:5*Math.sqrt(best),a,b};
 }
 const time=new Float64Array(n),meters=arr(n),heap=arr(n),index=arr(n);
 function leg(start,end){
  const u=start.id,v=end.id;
  if(u===v){const distance=Math.hypot(start.a-end.a,start.b-end.b)*5;return {distance,hours:distance/20000}}
  time.fill(Infinity);index.fill(-1);meters[u]=time[u]=0;
  let size=0;
  function set(k,i){heap[k]=i;index[i]=k}
  function push(i){
   let k=index[i]<0?size++:index[i];
   while(k){const parent=(k-1)>>1;if(time[heap[parent]]<=time[i])break;set(k,heap[parent]);k=parent}
   set(k,i);
  }
  push(u);
  while(size){
   const i=heap[0],last=heap[--size];index[i]=-1;
   if(i===v){
    const access=start.offset+end.offset;
    return {distance:meters[v]+access,hours:time[v]/1000+access/20000};
   }
   if(size){
    let k=0;
    while(2*k+1<size){
     let j=2*k+1;if(j+1<size&&time[heap[j+1]]<time[heap[j]])j++;
     if(time[last]<=time[heap[j]])break;
     set(k,heap[j]);k=j;
    }
    set(k,last);
   }
   for(let z=first[i];z>=0;z=next[z]){
    const j=to[z],t=time[i]+len[z]/speed[z];
    if(t<time[j]){time[j]=t;meters[j]=meters[i]+len[z];push(j)}
   }
  }
  throw Error('No connection');
 }
 return coords=>{
  const points=coords.map(snap),segments=points.slice(1).map((p,i)=>leg(points[i],p));
  const legs=segments.map(s=>s.distance);
  const minutes=Math.ceil(60*segments.reduce((sum,s)=>sum+s.hours,0));
  const km=Math.ceil(legs.reduce((s,d)=>s+d,0)/1000);
  if(km>1500)throw Error('Outside pricing range');
  return {km,legs,minutes};
 };
}
async function load(){
 const r=await fetch('/assets/cz-261228.bin',{referrerPolicy:'no-referrer'});
 if(!r.ok)throw Error();
 const data=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 return network(new Uint8Array(data));
}
if(typeof self!=='undefined'&&typeof document==='undefined'){
 let ready;
 self.onmessage=async({data:{id,points}})=>{
  try{ready??=load();const route=await ready;self.postMessage({id,...route(points)})}
  catch{ready=null;self.postMessage({id,failed:true})}
 };
}
