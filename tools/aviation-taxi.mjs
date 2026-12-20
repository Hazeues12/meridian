import airportData from '../src/data/airports.json' with {type:'json'};
import fs from 'node:fs';
import {distance,lerp} from '../src/sim/aviation-path.js';

function graph(lines){
 const points=[],edges=[],bins=new Map();
 function id(q){
  const x=Math.floor(q[0]/2),z=Math.floor(q[1]/2);
  for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++)for(const i of bins.get((x+dx)+':'+(z+dz))??[])if(distance(points[i],q)<1.75)return i;
  const k=x+':'+z,i=points.push(q)-1;edges.push([]);if(!bins.has(k))bins.set(k,[]);bins.get(k).push(i);return i;
 }
 for(const line of lines){
  let prior=-1;
  for(const q of line){const i=id(q);if(prior>=0&&prior!==i){const d=distance(points[prior],q);edges[prior].push([i,d]);edges[i].push([prior,d]);}prior=i;}
 }
 return {points,edges};
}
function select(a){
 const {points,edges}=graph(a.taxi),gate=a.gates.find(g=>g[0]===a.gateRef).slice(1),runway=a.runways[a.active];
 // Sample near a public gate point; the final pushback offset is a game stand, not a published maneuver.
 const candidate=points.map((q,i)=>[i,distance(q,gate)]).sort((a,b)=>a[1]-b[1]).slice(0,80);
 const [A,B]=[runway.a,runway.b], L=distance(A,B),D=[(B[0]-A[0])/L,(B[1]-A[1])/L];
 let best=null;
 for(const [start,gateGap] of candidate){
   if(gateGap>220)break;
   const dist=new Float64Array(points.length).fill(Infinity), prev=new Int32Array(points.length).fill(-1),used=new Set();
   dist[start]=0;
   for(;;){
     let v=-1,cost=Infinity;for(let j=0;j<points.length;j++)if(!used.has(j)&&dist[j]<cost){cost=dist[j];v=j;}
     if(v<0)break;used.add(v);
     for(const [p,w] of edges[v])if(cost+w<dist[p]){dist[p]=cost+w;prev[p]=v;}
   }
   const dep=points.map((q,i)=>[i,distance(q,A)]).filter(p=>p[1]<170&&Number.isFinite(dist[p[0]])).sort((a,b)=>a[1]-b[1])[0];
   if(!dep)continue;
   let arr=null;
   for(let i=0;i<points.length;i++){
     if(!Number.isFinite(dist[i]))continue;
     const p=points[i], along=(p[0]-A[0])*D[0]+(p[1]-A[1])*D[1], tip=lerp(A,B,along/L),off=distance(tip,p);
     if(along<1520||along>Math.min(2780,L-80)||off>42)continue;
     const score=off*5+Math.abs(1950-along)*.14+dist[i]*.018;
     if(!arr||score<arr.score)arr={i,along,tip,off,score};
   }
   if(!arr)continue;
   const score=gateGap*2+dep[1]+arr.score;
   if(best&&score>=best.score)continue;
   const route=i=>{const result=[];for(;i>=0;i=prev[i])result.push(points[i]);return result.reverse();};
   const spot=lerp(gate,points[start],.38), pedestrian=lerp(gate,spot,.10);
   if(distance(spot,points[start])<14)continue;
   const clean=p=>p.map(v=>Math.round(v*100)/100);
   best={score,stand:clean(spot),door:clean(pedestrian),push:points[start],out:[...route(dep[0]),A],in:[clean(arr.tip),...route(arr.i).reverse(),clean(spot)],exit:Math.round(arr.along),gateGap,depGap:dep[1],arrGap:arr.off};
 }
 if(!best)throw Error(a.id+' map lacks a connected taxi path at gate '+a.gateRef);
 return {...a,ops:best};
}

const result=airportData.map(select);
for(const a of result)console.log(a.id,a.ops.gateGap,a.ops.depGap,a.ops.arrGap,a.ops.exit,a.ops.out.length,a.ops.in.length);
fs.writeFileSync(new URL('../src/data/airport-ops.json',import.meta.url),JSON.stringify(Object.fromEntries(result.map(a=>[a.id,a.ops])))+'\n');
