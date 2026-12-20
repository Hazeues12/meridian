import {lon2tx,lat2ty} from '../src/core/tiles.js';
import {VectorTile} from '@mapbox/vector-tile';
import {PbfReader} from 'pbf';
import fs from 'node:fs';
const boxes=[[33.765,33.690,-118.245,-118.124],[21.330,21.272,-157.925,-157.850],[20.916,20.885,-156.485,-156.453],
 [51.141,51.093,1.312,1.373],[50.990,50.945,1.804,1.900],[22.299,22.283,114.149,114.179],
 [-33.795,-33.916,18.348,18.452],[-33.790,-33.874,151.199,151.303],[-41.786,-41.845,-73.534,-73.444]];
const files=new Map();
async function load(x,y){
 let f='/tmp/harbor-pbf-'+x+'-'+y; if(!fs.existsSync(f)){
 const r=await fetch('https://tiles.openfreemap.org/planet/20261214_190122_pt/14/'+x+'/'+y+'.pbf'); if(!r.ok) throw Error(''+r.status);
 fs.writeFileSync(f,Buffer.from(await r.arrayBuffer()));}
 const l=new VectorTile(new PbfReader(fs.readFileSync(f))).layers.water, p=[];
 for(let i=0;i<(l?.length||0);i++){const g=l.feature(i).toGeoJSON(x,y,14).geometry;if(g.type==='Polygon')p.push(g.coordinates);if(g.type==='MultiPolygon')p.push(...g.coordinates);}
 files.set(x+','+y,p);
}
const inside=(x,y,p)=>{let ok=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const [a,b]=p[i],[c,d]=p[j];if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)ok=!ok;}return ok;};
export async function prepare(){const pending=new Set();for(const [N,S,W,E] of boxes)for(let x=lon2tx(W,14);x<=lon2tx(E,14);x++)for(let y=lat2ty(N,14);y<=lat2ty(S,14);y++)pending.add(x+','+y);const todo=[...pending];await Promise.all(Array.from({length:10},async()=>{for(let key;(key=todo.pop());)await load(...key.split(',').map(Number));}));}
export const covers=(lat,lon)=>files.get(lon2tx(lon,14)+','+lat2ty(lat,14));
export const water=(lat,lon)=>covers(lat,lon)?.some(p=>inside(lon,lat,p[0])&&!p.slice(1).some(k=>inside(lon,lat,k)));
if(process.argv.includes('--bake-mask')){
 await prepare();
 // Meter-scale land/elevation corrections around the three harbor approaches only.
 const step=.000125;
 const clips=[[33.761,33.719,-118.242,-118.164],[21.323,21.285,-157.902,-157.854],[20.911,20.887,-156.482,-156.452],
 [51.137,51.118,1.310,1.344],[50.974,50.951,1.823,1.878],[22.297,22.283,114.155,114.176],
 [-33.895,-33.914,18.409,18.435],[-33.798,-33.816,18.372,18.396],[-33.850,-33.868,151.202,151.224],[-33.792,-33.812,151.271,151.291],[-41.789,-41.808,-73.474,-73.448],[-41.818,-41.838,-73.523,-73.499]];
 const data=clips.map(([north,south,west,east])=>{
  const rows=[];
  for(let j=0;north-(j+.5)*step>=south;j++){
   const r=[];let active=false;
   for(let i=0;west+(i+.5)*step<=east;i++){
    const inside=!!water(north-(j+.5)*step,west+(i+.5)*step);
    if(inside!==active){r.push(i);active=inside;}
   }
   if(active)r.push(Math.floor((east-west)/step+.5));
   rows.push(r);
  }
  return {north,west,east,step,rows};
 });
 fs.writeFileSync(new URL('../src/data/harbor-water.json',import.meta.url),JSON.stringify(data)+'\n');
}
if(process.argv.includes('--draw')){await prepare();for(const [N,S,W,E] of boxes){let step=.001;console.log('west',W,'east',E);for(let lat=N;lat>=S-.0001;lat-=step){let line='';for(let lon=W;lon<=E+.0001;lon+=step)line+=water(lat,lon)?'.':'#';console.log(lat.toFixed(3),line);}}}

if(!process.argv.includes('--draw')&&!process.argv.includes('--bake-mask')&&!process.argv.includes('--inspect')){
 const {Shipping}=await import('../src/sim/shipping.js');await prepare();
 for(const route of new Shipping().routes){
  let passes=0;
  for(const leg of route.legs)for(const step of leg.steps){
   const [lat,lon]=step.p;
   if(!covers(lat,lon)?.length)continue; // no assertion outside the downloaded harbor footprint
   if(!water(lat,lon))throw Error(route.id+' is outside mapped water at '+lat+', '+lon);
   passes++;
  }
  if(passes<(route.kind==='ferry'?50:400))throw Error('Insufficient coastal samples for '+route.id);
  console.log(route.id+': '+passes+' sampled points in downloaded water polygons');
 }
}
