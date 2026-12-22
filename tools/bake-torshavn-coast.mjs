// Offline sea mask for Tórshavn harbor. OpenStreetMap contributors (ODbL), via OpenFreeMap.
import {VectorTile} from '@mapbox/vector-tile';
import {PbfReader} from 'pbf';
import {writeFileSync} from 'node:fs';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {lon2tx,lat2ty} from '../src/core/tiles.js';
const run=promisify(execFile);
const north=62.038,south=61.981,west=-6.817,east=-6.741,step=.0001,z=14;
const url=process.env.MERIDIAN_VECTOR_SNAPSHOT??'https://tiles.openfreemap.org/planet/20261214_190122_pt';
const cover=new Map(), jobs=[];
for(let x=lon2tx(west,z);x<=lon2tx(east,z);x++)
 for(let y=lat2ty(north,z);y<=lat2ty(south,z);y++)jobs.push([x,y]);
await Promise.all(Array.from({length:10},async()=>{for(let job;(job=jobs.pop());){
 const [x,y]=job;
 const {stdout}=await run('curl',['-fsSL','--retry','2','--max-time','25',url+'/'+z+'/'+x+'/'+y+'.pbf'],{encoding:'buffer',maxBuffer:5e6});
 const layer=new VectorTile(new PbfReader(stdout)).layers.water, polys=[];
 for(let i=0;i<(layer?.length??0);i++){
  const f=layer.feature(i);
  if(f.properties.class!=='ocean')continue;
  const g=f.toGeoJSON(x,y,z).geometry;
  if(g.type==='Polygon')polys.push(g.coordinates);
  if(g.type==='MultiPolygon')polys.push(...g.coordinates);
 }
 cover.set(x+','+y,polys);
}}));
function inside(x,y,p){
 let yes=false;
 for(let i=0,j=p.length-1;i<p.length;j=i++){
  const [a,b]=p[i],[c,d]=p[j];
  if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)yes=!yes;
 }
 return yes;
}
const rows=[];
const width=Math.floor((east-west)/step+1e-6);
for(let j=0;j<Math.floor((north-south)/step+1e-6);j++){
 const y=north-(j+.5)*step,ty=lat2ty(y,z),row=[];
 let active=false;
 for(let i=0;i<width;i++){
  const x=west+(i+.5)*step;
  const wet=cover.get(lon2tx(x,z)+','+ty).some(p=>inside(x,y,p[0])&&!p.slice(1).some(r=>inside(x,y,r)));
  if(wet!==active){row.push(i);active=wet;}
 }
 if(active)row.push(width);
 rows.push(row);
}
writeFileSync(new URL('../src/data/torshavn-coast.json',import.meta.url),JSON.stringify({north,west,east:west+step*width,step,rows})+'\n');
console.log(rows.length,'rows',cover.size,'source tiles');
