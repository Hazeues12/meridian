// Inputs: Overture monthly buildings PMTiles and OpenFreeMap vector pairs,
// already downloaded by the caller. Outputs compact ODbL-derived metadata
// matched to exact nearby OSM footprints, never the full large Overture tiles.
import fs from 'node:fs';import {encodeArchitecture,decodeArchitecture} from '../src/data/architecture-codec.js';import assert from 'node:assert/strict';import {VectorTile} from '@mapbox/vector-tile';import {PbfReader} from 'pbf';import {overtureFootprints} from '../src/data/tiledecode.js';import {lon2tx,lat2ty} from '../src/core/tiles.js';
const root=process.env.MERIDIAN_ARCH_CACHE??'/tmp/arch-data',vectors=process.env.MERIDIAN_WORLD_TILE_CACHE??'/tmp/world-audit-tiles';
const cities=[['Vienna',48.210874,16.357069],['Paris',48.861311,2.340566],['Barcelona',41.388669,2.167979],['Tokyo',35.6762,139.6503],['Nairobi',-1.2864,36.8172],['Sydney',-33.8688,151.2093],['Sao_Paulo',-23.55,-46.63],['New_York',40.758,-73.9855],['Tokyo_Marunouchi',35.6812,139.7671],['Hong_Kong',22.281389,114.158231]];
const result={},summary=[];
for(const [name,lat,lon]of cities){
 const x=lon2tx(lon,14),y=lat2ty(lat,14),ov=overtureFootprints(fs.readFileSync(root+'/'+name+'.pbf'),x,y,14);
 const l=new VectorTile(new PbfReader(fs.readFileSync(vectors+'/vector-14-'+x+'-'+y+'.pbf'))).layers.building;
 const rows={};for(let i=0;i<l.length;i++){
  const f=l.feature(i),p=f.properties;if(p.hide_3d||!f.id)continue;
  const g=f.toGeoJSON(x,y,14).geometry,ps=g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[];
  for(const poly of ps){const ring=poly[0],cx=ring.reduce((s,q)=>s+q[0],0)/ring.length,cy=ring.reduce((s,q)=>s+q[1],0)/ring.length,m=ov.match(ring,Number(p.render_height),Number(p.render_min_height)||0);if(m?.arch)rows[Number(f.id)+'|'+cy.toFixed(5)+','+cx.toFixed(5)]=m.arch;}
 }
 result[x+'/'+y]=rows;summary.push({name,sourceBuildings:ov.list.length,matched:Object.keys(rows).length,roofShapes:Object.values(rows).filter(v=>v[0]).length,facadeColors:Object.values(rows).filter(v=>v[3]).length});
}
const save=(name,data,nyc=false)=>{const enc=encodeArchitecture(data,nyc);assert.deepEqual(decodeArchitecture(enc,nyc),data);fs.writeFileSync('src/data/local/'+name+'.js',"// ODbL source-matched architectural attributes: see docs/world-photo-audit.md.\nimport {decodeArchitecture} from '../architecture-codec.js';\nexport default decodeArchitecture('"+enc+"',"+nyc+");\n");};save('architecture-spots',result);console.log(JSON.stringify(summary,null,2));

// Preserve the existing offline NYC pack IDs and height data; only add metadata
// to precisely matched baked footprint keys. Same Overture source tile.
const {readPack}=await import('../src/data/pack.js'),{BakedTiles}=await import('../src/data/bakedtiles.js');
const pack=readPack(fs.readFileSync('data/nyc.pack')),B=new BakedTiles(pack),I=pack.arrays,frame=B.frame;
const ids=B.bTiles.get('14/4824/6157')??[],ov=overtureFootprints(fs.readFileSync(root+'/New_York.pbf'),4824,6157,14),baked={};
for(const i of ids){let x=I.b_anchor[2*i]/10,z=I.b_anchor[2*i+1]/10;const r=[];for(let k=B.vStart[i];k<B.vStart[i+1];k++){x+=I.b_v[k*2]/10;z+=I.b_v[k*2+1]/10;const q=frame.toLL(x,z);r.push([q.lon,q.lat]);}const m=ov.match(r,I.b_h[i]/10,I.b_minh[i]/10);if(m?.arch)baked[B.keys[i]]=m.arch;}
save('architecture-nyc',baked,true);console.log('Baked NYC matches:',Object.keys(baked).length);
