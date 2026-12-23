// Simulation pavement grading: match the game's constant field elevation on
// actual mapped runways, taxiways and aprons. The feather is a visual blend,
// not a survey of real slopes. Only nearby cells are queried.
import { AIRPORTS } from '../sim/aviation.js';
const CELL=160, FEATHER=115, geographic=new Map();
const clamp=x=>Math.min(1,Math.max(0,x));
const falloff=x=>{const t=clamp(x);return 1-t*t*(3-2*t)};
const key=(x,z)=>x+':'+z;
function segmentDistance(x,z,a,b){
 const dx=b[0]-a[0],dz=b[1]-a[1],d=dx*dx+dz*dz;
 const t=d?clamp(((x-a[0])*dx+(z-a[1])*dz)/d):0;
 return Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t);
}
function polygonDistance(x,z,ring){
 let inside=false,nearest=Infinity;
 for(let i=0,j=ring.length-1;i<ring.length;j=i++){
  const a=ring[i],b=ring[j];
  if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])inside=!inside;
  nearest=Math.min(nearest,segmentDistance(x,z,a,b));
 }
 return inside?0:nearest;
}
for(const airport of AIRPORTS){
 const cells=new Map();let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
 const add=(feature,points)=>{
  const pad=feature.inner+FEATHER;
  const x0=Math.min(...points.map(p=>p[0]))-pad,x1=Math.max(...points.map(p=>p[0]))+pad;
  const z0=Math.min(...points.map(p=>p[1]))-pad,z1=Math.max(...points.map(p=>p[1]))+pad;
  minX=Math.min(minX,x0);maxX=Math.max(maxX,x1);minZ=Math.min(minZ,z0);maxZ=Math.max(maxZ,z1);
  for(let x=Math.floor(x0/CELL);x<=Math.floor(x1/CELL);x++)for(let z=Math.floor(z0/CELL);z<=Math.floor(z1/CELL);z++){
   const k=key(x,z);if(!cells.has(k))cells.set(k,[]);cells.get(k).push(feature);
  }
 };
 for(const r of airport.runways)add({a:r.a,b:r.b,inner:r.width/2+26},[r.a,r.b]);
 for(const path of [...airport.taxi,airport.ops.in,airport.ops.out,[airport.ops.stand,airport.ops.push]])for(let i=0;i+1<path.length;i++){
  const a=path[i],b=path[i+1];add({a,b,inner:30},[a,b]);
 }
 for(const ring of airport.apron)if(ring.length>=3)add({ring,inner:22},ring);
 const lo=airport.frame.toLL(minX,maxZ),hi=airport.frame.toLL(maxX,minZ);
 const rec={airport,cells};
 for(let y=Math.floor(lo.lat*10);y<=Math.floor(hi.lat*10);y++)
  for(let x=Math.floor(lo.lon*10);x<=Math.floor(hi.lon*10);x++){
   const k=key(y,x);if(!geographic.has(k))geographic.set(k,[]);geographic.get(k).push(rec);
  }
}
export function airportSurfaceAt(lat,lon){
 const candidates=geographic.get(key(Math.floor(lat*10),Math.floor(lon*10)));
 if(!candidates)return null;
 let best=null;
 for(const {airport,cells} of candidates){
  const {x,z}=airport.frame.toLocal(lat,lon),features=cells.get(key(Math.floor(x/CELL),Math.floor(z/CELL)))??[];
  let weight=0;
  for(const f of features){
   const d=f.ring?polygonDistance(x,z,f.ring):segmentDistance(x,z,f.a,f.b);
   weight=Math.max(weight,falloff((d-f.inner)/FEATHER));if(weight>=1)break;
  }
  if(weight>0&&(!best||weight>best.weight))best={height:Math.max(.5,airport.fieldHeight-.08),weight,id:airport.id};
 }
 return best;
}
