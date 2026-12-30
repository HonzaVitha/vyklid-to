// Derived from the same pinned Czech snapshots as the full downloads. No online API.
import {gzipSync} from 'node:zlib';
import {reader} from '../road-worker.js';

export function streetIndex(rows){
 const groups=[];
 for(const [street,city,zip] of rows){
  const prev=groups.at(-1);
  if(!prev||prev[0]!==city||prev[1]!==zip)groups.push([city,zip]);
  groups.at(-1).push(street);
 }
 return JSON.stringify(groups);
}

// roads.cpp orders nodes by 1.5 km X bins. Cut only at bin boundaries so the
// uncompressed records concatenate exactly as in the original network.
export function roadBands(bytes){
 const {read,signed,offset}=reader(bytes),vertices=read(),arcs=read();
 const width=18*300,parts=[],data=[],x=new Int32Array(vertices);
 let a=0,b=0,count=0,margin=0;
 for(let i=0;i<vertices;i++){
  const start=offset(),prevX=a,prevY=b;
  a+=signed();b+=signed();x[i]=a;
  const left=Math.floor(a/width)*width;
  if(parts.at(-1)?.left!==left){
   if(parts.length&&left<parts.at(-1).left)throw Error('Road bands not contiguous');
   parts.push({left,start,prevX,prevY,n:0,m:0});
  }
  const part=parts.at(-1);
  part.n++;
  for(let k=read();k;k--){
   const target=i+signed();
   if(target<0||target>=vertices)throw Error('Road endpoint outside graph');
   read();
   const n=(read()&1)?1:2;
   part.m+=n;count+=n;
  }
 }
 if(offset()!==bytes.length||count!==arcs)throw Error('Road structure mismatch');
 // Largest possible displacement of any one edge, including one-way roads.
 const pass=reader(bytes);
 pass.read();pass.read();
 for(let i=0;i<vertices;i++){
  pass.read();pass.read();
  for(let k=pass.read();k;k--){
   margin=Math.max(margin,Math.abs(x[i]-x[i+pass.signed()]));
   pass.read();pass.read();
  }
 }
 for(const [i,part] of parts.entries()){
  const raw=bytes.subarray(part.start,parts[i+1]?.start);
  part.size=raw.length;
  data.push(gzipSync(raw));
 }
 return {manifest:{parts,margin},data};
}
