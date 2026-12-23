import {VectorTile} from '@mapbox/vector-tile';
import {PbfReader} from 'pbf';
import {Frame} from '../core/geo.js';
import {tileBounds} from '../core/tiles.js';
import {roadAccess,walkAccess,driveAccess,mapOnlyRoad,clipRoad,roadClass,roadDirection,ROAD} from './road-rules.js';
import {roadMeta,createRoadLabels,mappedRef} from './road-detail.js';
import {railCode} from '../sim/rail.js';
import {prepBridges,bridgeArrays} from './bridge-prep.js';
const linesOf=g=>g.type==='LineString'?[g.coordinates]:g.type==='MultiLineString'?g.coordinates:[];
const textOf=v=>typeof v==='string'?v.trim().slice(0,100):typeof v==='number'?String(v):'';
const split=v=>textOf(v).split(';').map(x=>x.trim()).filter(Boolean).slice(0,3);
export function guideOf(p){
 const dest=split(p.destination),forward=split(p['destination:forward']),back=split(p['destination:backward']),ref=textOf(p['destination:ref']),exit=textOf(p['junction:ref']);
 return dest.length||forward.length||back.length||ref||exit?{dest,forward,back,ref,exit}:null;
}
function junctionsOf(L,B,frame,x,y,z){
 const out=[],layer=L.transportation_name;if(!layer)return out;
 for(let i=0;i<layer.length;i++){const f=layer.feature(i),p=f.properties;
  if(f.type!==1||p.subclass!=='junction')continue;
  const native=textOf(p.name||p['name:nonlatin']),latin=textOf(p['name:en']||p.name_en||p['name:latin']),ref=textOf(p.ref);
  if(!native&&!latin&&!ref)continue;
  const g=f.toGeoJSON(x,y,z).geometry,coords=g.type==='Point'?[g.coordinates]:g.coordinates;
  for(const [lon,lat] of coords){if(lon<B.west||lon>=B.east||lat<=B.south||lat>B.north)continue;
   const q=frame.toLocal(lat,lon);out.push({x:q.x,z:q.z,native,latin:latin!==native?latin:'',ref});
  }
 }return out;
}
const lineSet=()=>({cls:[],flag:[],dir:[],walk:[],drive:[],layer:[],form:[],lanes:[],surface:[],rail:[],names:[],guide:[],vstart:[0],v:[],kind:[]});
/** Places transport stops, for sim/rail.js, world/transit.js and world/parking.js: stations, bus stops and car parks the map names. */
function transitOf(L,B,frame,x,y,z){
 const o={stations:[],stops:[],lots:[]},P=L.poi;if(P)for(let i=0;i<P.length;i++){const f=P.feature(i),p=f.properties;if(f.type!==1)continue;
  const kind=p.class==='railway'&&/^(station|halt|subway|tram_stop|railway)$/.test(p.subclass)?'stations':p.subclass==='bus_stop'?'stops':p.subclass==='parking'?'lots':null;if(!kind)continue;
  const name=String(p['name:en']||p.name||'').slice(0,60);if(!name&&kind==='stations')continue;
  const c=f.toGeoJSON(x,y,z).geometry.coordinates,[lon,lat]=Array.isArray(c[0])?c[0]:c;if(lon<B.west||lon>=B.east||lat>B.north||lat<=B.south)continue;const q=frame.toLocal(lat,lon);
  o[kind].push(kind==='stations'?{name,x:q.x,z:q.z,kind:'Rail station',sub:p.subclass}:{name,x:q.x,z:q.z});}
 return o;
}
export function decodeRoadLayer(L,x,y,z,frame){
 const B=tileBounds(x,y,z);let road=lineSet();const hidden=lineSet(),labels=createRoadLabels(L.transportation_name);
 const stats={roadFeatures:0,serviceFeatures:0,mapOnlyFeatures:0,restrictedFeatures:0,otherTransportFeatures:0};
 if(L.transportation)for(let i=0;i<L.transportation.length;i++){
  const f=L.transportation.feature(i),p=f.properties;
  if(f.type!==2)continue;
  const info=roadAccess(p),reason=mapOnlyRoad(p),kind=roadClass(p.class);
  if(!info&&!reason){stats.otherTransportFeatures++;continue;}
  // Rail, piers, and roads share the existing mesh; status counts distinguish them.
  const railway=kind==='rail'||kind==='transit',code=railway?railCode(p):p.service==='parking_aisle'?128:0,roadLike=!railway&&kind!=='pier';
  if(railway&&info&&(code&7)===4)info.bridge=0; // a tram shares the road's own bridge (sim/rail.js finds its height)
  const cls=info?.cls??ROAD[kind]??6,meta=roadMeta(p,info?.bridge??0),drive=info?driveAccess(p,cls):false;
  const name=String(p.name||mappedRef(p)||(!meta.ramp?labels(f.loadGeometry(),p.class,meta.grade)||(p.brunnel==='tunnel'?labels(f.loadGeometry(),p.class,0):''):'')||'').slice(0,95);
  const set=reason?hidden:road;let emitted=false;
  for(const line of linesOf(f.toGeoJSON(x,y,z).geometry)){
   let cur=[];
   const flush=()=>{
    if(cur.length>=2){
     const pts=[];for(const q of cur){const o=frame.toLocal(q[1],q[0]),X=Math.fround(o.x),Z=Math.fround(o.z),prev=pts.at(-1);
      if(!prev||Math.hypot(X-prev[0],Z-prev[1])>=.045)pts.push([X,Z]);
     }
     // Retain a whole tiny clipped source feature for coverage accounting
     // (the renderer and traffic grid already skip its collapsed edge).
     if(pts.length<2){pts.length=0;for(const q of [cur[0],cur.at(-1)]){const o=frame.toLocal(q[1],q[0]);pts.push([Math.fround(o.x),Math.fround(o.z)]);}}
     emitted=true;set.cls.push(cls);set.names.push(name);set.kind.push(reason);set.guide.push(guideOf(p));
     if(reason)set.dir.push(roadDirection(p.oneway));else{set.flag.push(info.bridge);set.dir.push(info.dir);set.walk.push(walkAccess(p,cls));set.drive.push(drive?1:0);
      set.layer.push(meta.grade);set.form.push(meta.form);set.lanes.push(meta.lanes);set.surface.push(meta.surface);set.rail.push(code);}
     for(const q of pts)set.v.push(...q);
     set.vstart.push(set.v.length/2);
    }cur=[];
   };
   for(let k=0;k+1<line.length;k++){
    const seg=clipRoad(line[k],line[k+1],B);
    if(!seg){flush();continue;}
    const prev=cur.at(-1);
    if(prev&&(Math.abs(prev[0]-seg[0][0])>1e-9||Math.abs(prev[1]-seg[0][1])>1e-9))flush();
    if(!cur.length)cur.push(seg[0]);cur.push(seg[1]);
   }flush();
  }
  if(emitted&&roadLike){
    stats.roadFeatures++;if(kind==='service')stats.serviceFeatures++;
    if(reason)stats.mapOnlyFeatures++;else if(cls<=7&&!drive)stats.restrictedFeatures++;
  }
 }
 if(road.flag.includes(1)){ // find what each bridge crosses and set its ramps aside (bridge-prep.js)
  const line=[];
  if(L.waterway)for(let i=0;i<L.waterway.length;i++){const f=L.waterway.feature(i);if(!['river','canal','stream'].includes(f.properties.class)||f.properties.brunnel==='tunnel')continue;
   for(const l of linesOf(f.toGeoJSON(x,y,z).geometry))for(let k=1;k<l.length;k++)for(const [lon,lat] of [l[k-1],l[k]]){const q=frame.toLocal(lat,lon);line.push(q.x,q.z);}}
  road=prepBridges(road,{line});
 }
 const arrays={...(road.bank&&bridgeArrays(road)),r_class:Uint8Array.from(road.cls),r_dir:Int8Array.from(road.dir),r_flag:Uint8Array.from(road.flag),r_walk:Uint8Array.from(road.walk),r_drive:Uint8Array.from(road.drive),
  r_vstart:Uint32Array.from(road.vstart),r_v:Float32Array.from(road.v),r_layer:Int8Array.from(road.layer),r_form:Uint8Array.from(road.form),r_lanes:Uint8Array.from(road.lanes),r_surface:Uint8Array.from(road.surface),r_rail:Uint8Array.from(road.rail),
  u_class:Uint8Array.from(hidden.cls),u_kind:Uint8Array.from(hidden.kind),u_dir:Int8Array.from(hidden.dir),u_vstart:Uint32Array.from(hidden.vstart),u_v:Float32Array.from(hidden.v)};
 return {arrays,...transitOf(L,B,frame,x,y,z),roadNames:road.names,roadGuide:road.guide,roadJunctions:junctionsOf(L,B,frame,x,y,z),hiddenRoadNames:hidden.names,stats:{...stats,roads:road.cls.length,mapOnlyRoads:hidden.cls.length,serviceRoads:road.cls.filter(c=>c===6).length,restrictedRoads:road.cls.filter((c,i)=>c<=7&&!road.drive[i]).length}};
}
export function decodeRoadTile(buf,x,y,z,origin){
 return {x,y,z,origin,...decodeRoadLayer(buf?.byteLength?new VectorTile(new PbfReader(buf)).layers:{},x,y,z,new Frame(origin.lat,origin.lon))};
}
