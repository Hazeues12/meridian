// Audit every supplied z14 starter tile's road lines against the runtime decoder.
// Counts are tile-clipped features, not unique global OSM ways or survey completeness.
import fs from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {VectorTile} from '@mapbox/vector-tile';
import {PbfReader} from 'pbf';
import {tileBounds} from '../src/core/tiles.js';
import {clipRoad} from '../src/data/road-rules.js';
import {decodeRoadTile} from '../src/data/road-tile.js';
const root=process.argv[2]||'data/starter-map/vector/14';
const classes=new Set(['motorway','trunk','primary','secondary','tertiary','minor','service','track','path','pedestrian','raceway','busway','bus_guideway']);
const totals={tiles:0,sourceFeatures:0,retained:0,surfaceSections:0,serviceSections:0,mapOnlySections:0,tunnelSections:0,restrictedSections:0,missing:0};
const rows=[];
for(const dx of fs.readdirSync(root,{withFileTypes:true})){
 if(!dx.isDirectory())continue;
 for(const f of fs.readdirSync(join(root,dx.name))){
  if(!/^\d+\.pbf$/.test(f))continue;
  const x=+dx.name,y=+f.split('.')[0],z=14,B=tileBounds(x,y,z),data=fs.readFileSync(join(root,dx.name,f));
  const L=new VectorTile(new PbfReader(data)).layers.transportation;let count=0;
  if(L)for(let i=0;i<L.length;i++){
   const ft=L.feature(i),kind=String(ft.properties.class).replace(/_construction$/,'').replace(/_link$/,'');
   if(ft.type!==2||!classes.has(kind))continue;
   const geom=ft.toGeoJSON(x,y,z).geometry,lines=geom.type==='LineString'?[geom.coordinates]:geom.type==='MultiLineString'?geom.coordinates:[];
   if(lines.some(l=>l.slice(1).some((q,j)=>clipRoad(l[j],q,B))))count++;
  }
  const t=decodeRoadTile(data,x,y,z,{lat:(B.north+B.south)/2,lon:(B.east+B.west)/2}),s=t.stats;
  const row={tile:x+'/'+y,sourceFeatures:count,retained:s.roadFeatures,surfaceSections:s.roads,serviceSections:s.serviceRoads,mapOnlySections:s.mapOnlyRoads,tunnelSections:[...t.arrays.u_kind].filter(n=>n===1).length,restrictedSections:s.restrictedRoads,missing:count-s.roadFeatures};
  rows.push(row);totals.tiles++;for(const k of Object.keys(totals))if(k!=='tiles')totals[k]+=row[k];
  assert.equal(row.missing,0,'road feature omitted in '+row.tile);
 }
}
console.log(JSON.stringify({totals,rows,scope:'supplied zoom-14 transport features intersecting tile bounds; not a complete survey of Earth'},null,2));
