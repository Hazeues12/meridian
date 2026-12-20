import {lon2tx,lat2ty} from '../src/core/tiles.js';
import {VectorTile} from '@mapbox/vector-tile';
import {PbfReader} from 'pbf';
import fs from 'node:fs';
const boxes=[[33.765,33.690,-118.245,-118.124],[21.330,21.272,-157.925,-157.850],[20.916,20.885,-156.485,-156.453]];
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
export async function prepare(){const pending=new Set();for(const [N,S,W,E] of boxes)for(let x=lon2tx(W,14);x<=lon2tx(E,14);x++)for(let y=lat2ty(N,14);y<=lat2ty(S,14);y++)pending.add(x+','+y);await Promise.all([...pending].map(s=>load(...s.split(',').map(Number))));}
export const covers=(lat,lon)=>files.get(lon2tx(lon,14)+','+lat2ty(lat,14));
export const water=(lat,lon)=>covers(lat,lon)?.some(p=>inside(lon,lat,p[0])&&!p.slice(1).some(k=>inside(lon,lat,k)));
if(process.argv.includes('--bake-mask')){
 await prepare();
 // Meter-scale land/elevation corrections around the three harbor approaches only.
 const step=.000125;
 const clips=[[33.761,33.719,-118.242,-118.164],[21.323,21.285,-157.902,-157.854],[20.911,20.887,-156.482,-156.452]];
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

if(!process.argv.includes('--draw')&&!process.argv.includes('--bake-mask')){
 const {Shipping}=await import('../src/sim/shipping.js');await prepare();
 for(const route of new Shipping().routes){
  let passes=0;
  for(const leg of route.legs)for(const step of leg.steps){
   const [lat,lon]=step.p;
   if(!covers(lat,lon)?.length)continue; // no assertion outside the downloaded harbor footprint
   if(!water(lat,lon))throw Error(route.id+' is outside mapped water at '+lat+', '+lon);
   passes++;
  }
  if(passes<400)throw Error('Insufficient coastal samples for '+route.id);
  console.log(route.id+': '+passes+' sampled points in downloaded water polygons');
 }
}
