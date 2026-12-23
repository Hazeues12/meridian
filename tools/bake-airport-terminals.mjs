// OpenFreeMap OSM building polygons matched to mapped gate locations.
// The building layer doesn't retain the terminal tag; classify these as
// gate-adjacent footprint candidates, not verified terminal identities.
import fs from 'node:fs/promises';
import {VectorTile} from '@mapbox/vector-tile';
import {PbfReader} from 'pbf';
import {AIRPORTS} from '../src/sim/aviation.js';
import {lon2tx,lat2ty,tileBounds} from '../src/core/tiles.js';
import earcut,{deviation} from 'earcut';
const dir=process.argv[2];if(!dir)throw Error('usage: node tools/bake-airport-terminals.mjs cache-directory');
const snapshot='20261214_190122_pt';
const base='https://tiles.openfreemap.org/planet/'+snapshot+'/14/';
await fs.mkdir(dir,{recursive:true});
const isFinitePair=a=>a.length>=2&&Number.isFinite(a[0])&&Number.isFinite(a[1]);
const dist=(p,a,b)=>{const dx=b[0]-a[0],dz=b[1]-a[1],den=dx*dx+dz*dz,t=den?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/den)):0;return Math.hypot(p[0]-a[0]-dx*t,p[1]-a[1]-dz*t)};
function polygonDistance(p,ring){
 let inside=false,min=Infinity;
 for(let i=0,j=ring.length-1;i<ring.length;j=i++){
  const a=ring[i],b=ring[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])inside=!inside;
  min=Math.min(min,dist(p,a,b));
 }return inside?0:min;
}
const area=ring=>Math.abs(ring.reduce((s,p,i)=>{const q=ring[(i+1)%ring.length];return s+p[0]*q[1]-q[0]*p[1]},0)/2);
const cleanRing=r=>{const q=[];for(const p of r)if(isFinitePair(p)&&(!q.length||Math.hypot(p[0]-q.at(-1)[0],p[1]-q.at(-1)[1])>.05))q.push(p.map(v=>Math.round(v*10)/10));if(q.length>2&&Math.hypot(q[0][0]-q.at(-1)[0],q[0][1]-q.at(-1)[1])<.1)q.pop();return q;};
const tasks=new Map(),gatesByAirport=new Map();
for(const a of AIRPORTS){
 const gates=a.gates.filter(g=>g.length>=3).map(g=>({ref:String(g[0]),pos:g.slice(1)}));
 const selected=gates.filter(g=>Math.hypot(g.pos[0]-a.ops.door[0],g.pos[1]-a.ops.door[1])<2200);
 if(!selected.length)selected.push({ref:a.gateRef??'Gate',pos:a.ops.door});
 gatesByAirport.set(a.id,selected);
 const keys=new Set();
 for(const {pos:[x,z]} of selected){
  const nw=a.frame.toLL(x-330,z-330),se=a.frame.toLL(x+330,z+330);
  for(let tx=lon2tx(nw.lon,14);tx<=lon2tx(se.lon,14);tx++)for(let ty=lat2ty(nw.lat,14);ty<=lat2ty(se.lat,14);ty++)keys.add(tx+':'+ty);
 }
 tasks.set(a.id,[...keys]);
}
const tiles=[...new Set([...tasks.values()].flat())];
await Promise.all(Array.from({length:8},async()=>{
 for(let k;(k=tiles.pop());){
  const [x,y]=k.split(':'),file=dir+'/'+x+'-'+y+'.pbf';
  if(await fs.stat(file).catch(()=>null))continue;
  try{const r=await fetch(base+x+'/'+y+'.pbf',{signal:AbortSignal.timeout(25000)});if(!r.ok)throw Error('HTTP '+r.status);await fs.writeFile(file,Buffer.from(await r.arrayBuffer()));}
  catch(e){console.error('tile unavailable',k,e.message);}
 }
}));
const result={source:'OpenFreeMap '+snapshot+' · © OpenStreetMap contributors, ODbL (https://www.openstreetmap.org/copyright)',classification:'Building footprints selected by proximity to mapped gates; identity and façades are not surveyed. Height from render_height if available; otherwise estimated.',airports:{}};
for(const a of AIRPORTS){
 const candidates=[];
 for(const k of tasks.get(a.id)){
  const [x,y]=k.split(':').map(Number),file=dir+'/'+x+'-'+y+'.pbf',bytes=await fs.readFile(file).catch(()=>null);if(!bytes)continue;
  const layer=new VectorTile(new PbfReader(bytes)).layers.building;if(!layer)continue;
  const bounds=tileBounds(x,y,14);
  for(let i=0;i<layer.length;i++){
   const f=layer.feature(i),g=f.toGeoJSON(x,y,14).geometry,p=f.properties;if(p.hide_3d)continue;
   for(const [outer,...holes] of (g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[])){
    const centroid=outer.reduce((p,q)=>[p[0]+q[0]/outer.length,p[1]+q[1]/outer.length],[0,0]);
    if(!(centroid[0]>=bounds.west&&centroid[0]<bounds.east&&centroid[1]<=bounds.north&&centroid[1]>bounds.south))continue;
    const ring=cleanRing(outer.map(([lon,lat])=>{const P=a.frame.toLocal(lat,lon);return [P.x,P.z]}));
    if(ring.length<3||area(ring)<1200)continue;
    const height=Number(p.render_height??p.height), h=Number.isFinite(height)&&height>3&&height!==5?Math.max(5,Math.min(55,height)):12;
    const allHoles=holes.map(r=>cleanRing(r.map(([lon,lat])=>{const P=a.frame.toLocal(lat,lon);return [P.x,P.z]}))).filter(r=>r.length>=3);
    const valid=rs=>{const flat=ring.flat(),off=[];for(const r of rs){off.push(flat.length/2);flat.push(...r.flat());}const ix=earcut(flat,off,2);return ix.length>0&&deviation(flat,off,2,ix)<.02;};
    if(!valid([]))continue;
    const safeHoles=[];for(const hole of allHoles)if(valid([...safeHoles,hole]))safeHoles.push(hole);
    candidates.push({sourceId:f.id!=null?String(f.id):null,owner:ring,holes:safeHoles,ring,height:Math.round(h*10)/10,heightSource:Number.isFinite(height)&&height>3&&height!==5?'map render height':'estimated',area:area(ring),tile:k,centroid:centroid.map(v=>Math.round(v*1e6)/1e6)});
   }
  }
 }
 const matched=new Set(), selected=new Set();
 for(const gate of gatesByAirport.get(a.id)){
  const closest=candidates.map((p,i)=>({i,d:polygonDistance(gate.pos,p.ring),a:p.area})).filter(p=>p.d<=105)
    .sort((p,q)=>(p.d+Math.max(0,3500-p.a)/1500)-(q.d+Math.max(0,3500-q.a)/1500))[0];
  if(closest){selected.add(closest.i);matched.add(gate.ref);}
 }
 // Include neighboring clipped fragments of the same OSM building ID.
 const ids=new Set([...selected].map(i=>candidates[i].sourceId).filter(Boolean));
 for(let i=0;i<candidates.length;i++)if(ids.has(candidates[i].sourceId)&&gatesByAirport.get(a.id).some(g=>polygonDistance(g.pos,candidates[i].ring)<230))selected.add(i);
 const footprints=[...selected].slice(0,48).map(i=>{const {ring,area,...p}=candidates[i];return p});
 result.airports[a.id]={footprints,matchedGates:[...matched],gateCount:gatesByAirport.get(a.id).length};
 console.log(a.id,'candidates',candidates.length,'matched gates',matched.size,'mapped fragments',footprints.length);
}
await fs.writeFile(new URL('../src/data/airport-terminals.json',import.meta.url),JSON.stringify(result)+'\n');
