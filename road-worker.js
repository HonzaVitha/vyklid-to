// Czech road network © OpenStreetMap contributors, ODbL 1.0, Geofabrik 2026-12-28.
// Simplified car travel times. No live traffic, turn restrictions or HGV routing.
export function reader(bytes){
 let pos=0;
 function read(){
  let v=0,b,s=0;
  do{if(pos>=bytes.length||s>28)throw Error('Road data');b=bytes[pos++];v|=(b&127)<<s;s+=7}while(b&128);
  return v;
 }
 function signed(){const n=read();return (n>>>1)^-(n&1)}
 return {read,signed,offset:()=>pos};
}

class NeedMoreRoads extends Error {}
export function network(bytes,range){
 const {read,signed,offset}=reader(bytes);
 const n=range?.n??read(),m=range?.m??read();
 if(n<(range?1:100)||n>3000000||m>7000000)throw Error('Graph size');
 const arr=k=>new Int32Array(k),x=arr(n),y=arr(n),local=new Uint8Array(n),first=arr(n).fill(-1),next=arr(m),to=arr(m),len=arr(m),speed=new Uint8Array(m);
 let e=0,a=range?.prevX??0,b=range?.prevY??0,arcs=0;
 function edge(i,j,d,f){
  arcs++;
  if(i<0||j<0||i>=n||j>=n){
   if(!range)throw Error('Missing road vertex');
   return;
  }
  next[e]=first[i];first[i]=e;to[e]=j;len[e]=d;speed[e++]=f>>2;
  if(!(f&2))local[i]=local[j]=1;
 }
 for(let i=0;i<n;i++){
  x[i]=a+=signed();y[i]=b+=signed();
  for(let k=read();k;k--){
   const j=i+signed(),d=read(),f=read();edge(i,j,d,f);if(!(f&1))edge(j,i,d,f);
  }
 }
 if(offset()!==bytes.length||arcs!==m)throw Error('Incomplete graph');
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
   // A cut edge can only affect the boundary strip. If Dijkstra reaches
   // it before finishing, fetch more of the original graph and try again.
   // Otherwise every settled node, distance and tie break is unchanged.
   if(range&&(x[i]<range.lo||x[i]>=range.hi))throw new NeedMoreRoads();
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
const path='/assets/roads-261228-v1/';
async function asset(name){
 const response=await fetch(path+name,{referrerPolicy:'no-referrer',credentials:'omit',cache:'force-cache',redirect:'error'});
 if(!response.ok)throw Error('Road download');
 return response;
}
async function loadBand(i){
 const response=await asset(i+'.bin');
 const data=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 return new Uint8Array(data);
}
// Stripe IDs only. Coordinates, street names and intermediate stops never leave
// the worker. A longer route reuses downloaded stripes, including on retries.
export function roadRouter({parts,margin},load=loadBand){
 const cache=new Map();
 function band(i){
  if(!cache.has(i))cache.set(i,load(i).catch(e=>{cache.delete(i);throw e}));
  return cache.get(i);
 }
 let route,left,right;
 const position=x=>Math.max(0,parts.findLastIndex(p=>p.left<=x));
 return async points=>{
  const xs=points.map(p=>p[0]);
  const min=Math.min(...xs),max=Math.max(...xs);
  // Include all snap candidates (200 cells) and their incident roads, plus
  // a corridor for detours. The latter is a download hint, never a route limit.
  const longest=Math.max(...points.slice(1).map(([x,y],i)=>Math.hypot(x-points[i][0],y-points[i][1])));
  const pad=margin+200+Math.round(longest*0.8);
  let a=position(min-pad),b=position(max+pad);
  for(let attempt=0;;attempt++){
   if(!route||a<left||b>right){
    const first=parts[a],wanted=parts.slice(a,b+1);
    const blocks=await Promise.all(wanted.map((_,i)=>band(a+i)));
    const bytes=new Uint8Array(wanted.reduce((sum,p)=>sum+p.size,0));
    let n=0,m=0,offset=0;
    for(const [i,p] of wanted.entries()){
     if(blocks[i].length!==p.size)throw Error('Incomplete road band');
     bytes.set(blocks[i],offset);offset+=p.size;n+=p.n;m+=p.m;
    }
    const lo=a?first.left+margin:-Infinity;
    const hi=b+1<parts.length?parts[b+1].left-margin:Infinity;
    route=network(bytes,{n,m,prevX:first.prevX,prevY:first.prevY,lo,hi});
    left=a;right=b;
   }
   try{return route(points)}
   catch(error){
    if(!(error instanceof NeedMoreRoads)||attempt>=2)throw error;
    const extra=attempt===0?2:parts.length;
    a=Math.max(0,left-extra);b=Math.min(parts.length-1,right+extra);
   }
  }
 };
}
if(typeof self!=='undefined'&&typeof document==='undefined'){
 let ready;
 self.onmessage=async({data:{id,points}})=>{
  try{
   ready??=asset('manifest.json').then(r=>r.json()).then(data=>roadRouter(data));
   const route=await ready;self.postMessage({id,...await route(points)});
  }catch{ready=null;self.postMessage({id,failed:true})}
 };
}
