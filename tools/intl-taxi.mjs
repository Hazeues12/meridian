// Precompute connected taxi paths from mapped runway thresholds to mapped public gate points.
import {distance, lerp} from '../src/sim/aviation-path.js';
const clean=p=>p.map(v=>Math.round(v*100)/100);
function insideRing(p,ring){
 let inside=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){
  const a=ring[i],b=ring[j];
  if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])inside=!inside;
 }return inside;
}
function mappedApronPush(gate,taxi,aprons){
 // Larger terminal concourses may have a longer stand-to-taxi connection.
 // Accept only when the inferred point and the entire push segment are inside
 // mapped apron polygons; do not invent a route across buildings or grass.
 return [.35,.45,.55,.65,.75,.85,.95].every(t=>aprons.some(r=>insideRing(lerp(gate,taxi,t),r)));
}
function graph(lines){
 const points=[],edges=[],bins=new Map();
 const id=q=>{
  const x=Math.floor(q[0]/3),z=Math.floor(q[1]/3);
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(const k of bins.get((x+i)+':'+(z+j))??[])if(distance(points[k],q)<2.8)return k;
  const k=points.push(q)-1,key=x+':'+z;edges.push([]);
  if(!bins.has(key))bins.set(key,[]);bins.get(key).push(k);return k;
 };
 for(const l of lines){let prior=-1;for(const p of l){const n=id(p);if(prior>=0&&prior!==n){const w=distance(points[prior],points[n]);edges[prior].push([n,w]);edges[n].push([prior,w]);}prior=n;}}
 return {points,edges};
}
function reach(edges,start){
 const n=edges.length,dist=new Float64Array(n).fill(Infinity),prev=new Int32Array(n).fill(-1),used=new Uint8Array(n);
 dist[start]=0;
 for(;;){
  let v=-1,d=Infinity;
  for(let i=0;i<n;i++)if(!used[i]&&dist[i]<d){v=i;d=dist[i];}
  if(v<0)break;used[v]=1;
  for(const [j,w] of edges[v])if(d+w<dist[j]){dist[j]=d+w;prev[j]=v;}
 }
 return {dist,prev};
}
export function buildInternationalOps(a){
 const {points,edges}=graph(a.taxi);
 let best=null;
 for(let j=0;j<a.runways.length;j++)for(let rev=0;rev<=1;rev++){
  const strip=a.runways[j], A=rev?strip.b:strip.a, B=rev?strip.a:strip.b, L=distance(A,B);
  if(L<2210)continue;
  const D=[(B[0]-A[0])/L,(B[1]-A[1])/L];
  const out=points.map((p,i)=>[i,distance(A,p)]).filter(k=>k[1]<140).sort((p,q)=>p[1]-q[1]).slice(0,6);
  const inbound=points.flatMap((p,i)=>{
   const d=(p[0]-A[0])*D[0]+(p[1]-A[1])*D[1], q=lerp(A,B,d/L),gap=distance(p,q);
   return d>=1450&&d<=Math.min(L-80,3400)&&gap<51?[{i,d,q,gap}]:[];
  });
  for(const [start,depGap] of out){
   const {dist,prev}=reach(edges,start);
   const exit=inbound.filter(k=>Number.isFinite(dist[k.i])).sort((p,q)=>p.gap*7+Math.abs(p.d-2000)*.07-q.gap*7-Math.abs(q.d-2000)*.07)[0];
   if(!exit)continue;
   const {dist:back,prev:arrival}=reach(edges,exit.i);
   for(const gate of a.gates){
    const gc=gate.slice(1);
    for(let i=0;i<points.length;i++){
     if(!Number.isFinite(dist[i])||!Number.isFinite(back[i])||dist[i]<180||back[i]<180)continue;
     const gateGap=distance(gc,points[i]);
     if(gateGap<24||gateGap>170||(gateGap>131&&!mappedApronPush(gc,points[i],a.apron)))continue;
     const score=gateGap*3+depGap*2+exit.gap*4+(dist[i]+back[i])*.030;
     if(best&&score>=best.score)continue;
     const trace=(prev,i)=>{const result=[];for(;i>=0;i=prev[i])result.push(points[i]);return result;};
     const stand=clean(lerp(gc,points[i],.35)), door=clean(lerp(gc,stand,.1));
     best={score,gateRef:gate[0],runway:{ref:rev?strip.ref.split('/').reverse().join('/'):strip.ref,width:strip.width,a:A,b:B},index:j,
      ops:{stand,door,push:points[i],out:[...trace(prev,i),A],in:[clean(exit.q),...trace(arrival,i).reverse(),stand],
       exit:exit.d,gateGap,depGap,arrGap:exit.gap}};
    }
   }
  }
 }
 if(!best){console.log('No qualifying connected layout:',a.id,a.gates.length,points.length);return null;}
 a.runways[best.index]=best.runway;
 console.log(a.id,a.gates.length,'gate '+best.gateRef,best.runway.ref,best.ops.depGap.toFixed(1),best.ops.arrGap.toFixed(1));
 const route=[...best.ops.out,...best.ops.in,best.runway.b];
 const ranking=lines=>lines.map(p=>[p,Math.min(...p.map(q=>Math.min(...route.map(k=>distance(q,k)))))])
  .sort((m,n)=>m[1]-n[1]);
 const keep=(lines,limit)=>ranking(lines).slice(0,limit).map(([points])=>points.map(p=>p.map(Math.round)));
 const taxi=keep(a.taxi,145), apron=keep(a.apron,16),terminal=keep(a.terminal,14);
 const gates=a.gates.filter(g=>g[0]===best.gateRef||distance(g.slice(1),best.ops.stand)<390);
 return {...a,taxi,apron,terminal,gates,active:best.index,gateRef:best.gateRef,ops:best.ops};
}
