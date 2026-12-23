// Bake airport scenery from a saved OpenFreeMap z14 snapshot + selected OurAirports runways.
// node tools/bake-aviation.mjs /path/to/{JFK,BOS}-x-y.pbf directory
import fs from 'node:fs';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { clipRoad } from '../src/data/road-rules.js';
import { tileBounds } from '../src/core/tiles.js';
import { Frame } from '../src/core/geo.js';
import intlSpecs from './intl-airport-specs.json' with {type:'json'};
import { buildInternationalOps } from './intl-taxi.mjs';
const directory=process.argv[2];
if(!directory)throw Error('Pass a directory of airport-x-y.pbf tiles');
const specs=[
 {id:'JFK',name:'John F. Kennedy International',lat:40.639447,lon:-73.779317,gateRef:'B55',
  runways:[['04L/22R',61,40.622002,-73.785599,40.650509,-73.763322],['04R/22L',61,40.62540054,-73.77030182,40.64519882,-73.75489807],['13L/31R',61,40.657799,-73.790199,40.6437,-73.7593],['13R/31L',61,40.648399,-73.816704,40.627899,-73.771599]], active:0},
 {id:'BOS',name:'Boston Logan International',lat:42.36197,lon:-71.0079,gateRef:'C21',
  runways:[['04L/22R',46,42.357997,-71.014344,42.378322,-71.004511],['04R/22L',46,42.351064,-71.011801,42.376923,-70.999288],['09/27',46,42.35580063,-71.01290131,42.36019897,-70.98770142],['14/32',30,42.356601715,-71.02330017,42.34859848,-71.0082016],['15L/33R',30,42.373195,-71.008612,42.368216,-71.001945],['15R/33L',46,42.3742981,-71.01789856,42.354599,-70.99160004]],active:1},
];
const clean=(n)=>Math.round(n*100)/100;
const toLines=g=>g.type==='LineString'?[g.coordinates]:g.type==='MultiLineString'?g.coordinates:[];
const toPoly=g=>g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[];
function build(spec){
 const {id,lat,lon}=spec, frame=new Frame(lat,lon), taxi=[], apron=[], gates=[], terminal=[];
 const local=(lon,lat)=>{const p=frame.toLocal(lat,lon);return [clean(p.x),clean(p.z)];};
 for(const name of fs.readdirSync(directory).filter(x=>x.startsWith(id+'-')&&x.endsWith('.pbf')).sort()){
  const [,x,y]=name.slice(0,-4).split('-').map(Number), b=tileBounds(x,y,14), layers=new VectorTile(new PbfReader(fs.readFileSync(directory+'/'+name))).layers;
  for(const [layer,count] of [[layers.aeroway,layers.aeroway?.length??0],[layers.building,layers.building?.length??0]])for(let k=0;k<count;k++){
   const f=layer.feature(k),p=f.properties;
   if(layer===layers.building){if(p.class!=='terminal'&&p.subclass!=='terminal')continue;}
   else if(!['taxiway','apron','gate'].includes(p.class))continue;
   const g=f.toGeoJSON(x,y,14).geometry;
   if(p.class==='gate'&&g.type==='Point'){
     const [a,o]=g.coordinates;
     if(a>=b.west&&a<b.east&&o<=b.north&&o>b.south&&p.ref) gates.push([p.ref,...local(a,o)]);
   }
   if(p.class==='taxiway')for(const line of toLines(g)){
    let section=[];
    for(let i=0;i+1<line.length;i++){
     const cut=clipRoad(line[i],line[i+1],b);if(!cut)continue;
     const [a,d]=cut.map(q=>local(...q));
     if(section.length&&Math.hypot(section.at(-1)[0]-a[0],section.at(-1)[1]-a[1])>.15){if(section.length>1)taxi.push(section);section=[];}
     if(!section.length)section.push(a);section.push(d);
    }
    if(section.length>1)taxi.push(section);
   }
   if(p.class==='apron'||layer===layers.building)for(const [outer] of toPoly(g)){
    // OpenMapTiles buffers polygon edges; clamp to the owner cell to avoid repeated apron slabs.
    const ring=outer.map(([a,o])=>local(Math.max(b.west,Math.min(b.east,a)),Math.max(b.south,Math.min(b.north,o))));
    if(ring.length>3)(p.class==='apron'?apron:terminal).push(ring);
   }
  }
 }
 const runways=spec.runways.map(([ref,width,a,b,c,d])=>({ref,width,a:local(b,a),b:local(d,c)}));
 const data={...spec,runways,taxi,apron,gates,terminal};
 return data;
}
if(process.argv.includes('--international')){
 const chosen=process.argv.find(a=>a.startsWith('--ids='))?.slice(6).split(',');
 const intl=intlSpecs.filter(a=>!chosen||chosen.includes(a.id)).map(build).map(a=>buildInternationalOps(a)).filter(Boolean);
 const out=new URL('../src/data/intl-airports.json',import.meta.url);
 // A targeted refresh never deletes unrelated airports or overwrites them with empty data.
 const existing=chosen?JSON.parse(fs.readFileSync(out,'utf8')):[];
 const replacements=new Map(intl.map(a=>[a.id,a]));
 const result=existing.map(a=>replacements.get(a.id)??a);
 const known=new Set(existing.map(a=>a.id));
 for(const a of intl)if(!known.has(a.id))result.push(a);
 fs.writeFileSync(out,JSON.stringify(result)+'\n');
}else fs.writeFileSync(new URL('../src/data/airports.json',import.meta.url), JSON.stringify(specs.map(build))+'\n');
