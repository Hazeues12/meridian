// Read the verified raw OpenFreeMap source tiles (Dec. 20 2026 snapshot).
// Keep exact local footprint rings; no photographed artwork or mesh is copied.
import fs from 'node:fs';import {VectorTile} from '@mapbox/vector-tile';import {PbfReader} from 'pbf';import {Frame} from '../src/core/geo.js';import {lon2tx,lat2ty} from '../src/core/tiles.js';
const out={},cache=process.env.MERIDIAN_WORLD_TILE_CACHE??'/tmp/world-audit-tiles';
for(const [name,lat,lon,ids]of [['kicc',-1.2886873993662107,36.82311952114105,[1234149282,13962709122,1234149302]],['colpatria',4.610999838493711,-74.07024800777435,[7673527392,11752486942]],['salvo',-34.906764150522406,-56.19835674762726,[160994320,4632970402,4632970412]]]){
 const x=lon2tx(lon,14),y=lat2ty(lat,14),frame=new Frame(lat,lon),l=new VectorTile(new PbfReader(fs.readFileSync(cache+'/vector-14-'+x+'-'+y+'.pbf'))).layers.building,rows={};
 for(let i=0;i<l.length;i++){const ft=l.feature(i);if(ft.properties.hide_3d||!ids.includes(Number(ft.id)))continue;const g=ft.toGeoJSON(x,y,14).geometry;for(const poly of g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[]){const ring=poly[0].slice(0,-1).map(([lon,lat])=>{const q=frame.toLocal(lat,lon);return [+q.x.toFixed(2),+q.z.toFixed(2)];});const c=[ring.reduce((s,p)=>s+p[0],0)/ring.length,ring.reduce((s,p)=>s+p[1],0)/ring.length],d=Math.hypot(...c);if(!rows[ft.id]||rows[ft.id].d>d)rows[ft.id]={d,ring,c,h:ft.properties.render_height,mh:ft.properties.render_min_height};}}
 if(Object.keys(rows).length!==ids.length)throw Error('Incomplete landmark '+name);out[name]={lat,lon,rows};
}
fs.writeFileSync('src/data/local/landmark-source-footprints.json',JSON.stringify(out)+'\n');
