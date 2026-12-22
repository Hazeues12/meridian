// Transform official LINZ GeoJSON to a compact, tile-keyed copy. This does
// not retouch photos or invent footprints. See docs/world-photo-audit.md.
import {readFileSync,writeFileSync} from 'node:fs';
import {lon2tx,lat2ty} from '../src/core/tiles.js';
const input=process.argv[2],out=process.argv[3]??'src/data/local/linz-murchison.json';
if(!input)throw Error('Usage: node tools/prepare-linz-murchison.mjs <LINZ GeoJSON>');
const {features}=JSON.parse(readFileSync(input,'utf8')), tiles={};
for(const f of features.sort((a,b)=>a.properties.building_id-b.properties.building_id)){
 if(f.properties.town_city!=='Murchison'||f.properties.territorial_authority!=='Tasman District')continue;
 const geom=f.geometry;
 if(geom?.type!=='Polygon'||geom.coordinates.length!==1)continue; // no invented courtyard fills or multi-part joins
 const ring=geom.coordinates[0].slice(0,-1);
 if(ring.length<3||ring.length>100||ring.some(([x,y])=>x<172.31||x>172.345||y< -41.819||y> -41.792))continue;
 let x=0,y=0;for(const [a,b] of ring){x+=a/ring.length;y+=b/ring.length;}
 let px=172*1e7,py=-42*1e7;
 const coords=[];
 for(const [a,b] of ring){const nx=Math.round(a*1e7),ny=Math.round(b*1e7);coords.push(nx-px,ny-py);px=nx;py=ny;}
 (tiles[lon2tx(x,14)+'/'+lat2ty(y,14)]??=[]).push([f.properties.building_id,coords]);
}
writeFileSync(out,JSON.stringify(tiles)+'\n');
console.log(Object.entries(tiles).map(([k,v])=>[k,v.length]));
