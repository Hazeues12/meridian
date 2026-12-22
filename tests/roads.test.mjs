import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {clipRoad,roadAccess,driveAccess,walkAccess,mapOnlyRoad} from '../src/data/road-rules.js';
import {decodeTile} from '../src/data/tiledecode.js';
import {Traffic} from '../src/sim/traffic.js';
import {tileBounds} from '../src/core/tiles.js';
import {Frame} from '../src/core/geo.js';
import {mergeRoads} from '../src/world/stream.js';

test('clipping stitches a mapped road without copying a seam-aligned line twice',()=>{
 const W={west:0,east:1,south:0,north:1},E={...W,west:1,east:2};
 assert.deepEqual(clipRoad([.5,.2],[1.5,.8],W),[[.5,.2],[1,.5]]);
 assert.deepEqual(clipRoad([.5,.2],[1.5,.8],E),[[1,.5],[1.5,.8]]);
 assert.equal(clipRoad([1,.1],[1,.9],W),null);
 assert.deepEqual(clipRoad([1,.1],[1,.9],E),[[1,.1],[1,.9]]);
 assert.equal(clipRoad([-.1,.2],[-.2,.8],W),null);
});
test('ramp direction, rural tracks, and private access are taken from geometry tags',()=>{
 assert.deepEqual(roadAccess({class:'motorway_link',oneway:'yes',brunnel:'bridge'}),{cls:1,bridge:1,dir:1});
 assert.equal(roadAccess({class:'track'}).cls,7);
 assert.equal(roadAccess({class:'track',access:'private'}).cls,7);assert.equal(driveAccess({access:'private'},7),false);
 assert.equal(driveAccess({access:false},5),false);assert.equal(walkAccess({access:false},5),0);
 for(const service of ['driveway','parking_aisle','alley'])assert.equal(roadAccess({class:'service',service}).cls,6);
 assert.equal(mapOnlyRoad({class:'primary',brunnel:'tunnel'}),1);assert.equal(mapOnlyRoad({class:'busway'}),3);
 assert.equal(roadAccess({class:'primary_construction'}),null);
 assert.equal(roadAccess({class:'primary',brunnel:'tunnel'}),null);
 assert.equal(roadAccess({class:'secondary',oneway:-1}).dir,-1);
});
const traffic=(dir,heights)=>new Traffic({
 r_vstart:Uint32Array.from([0,2,4]),r_v:Float32Array.from([0,0,10,0,10.35,0,20,0]),
 r_class:Uint8Array.of(1,1),r_dir:Int8Array.from(dir),r_tile:Uint16Array.of(1,2),r_seam:Uint8Array.of(0,2,1,0)
},{roadY:Float32Array.from(heights),rng:()=>.5});
test('cars continue over a tile seam, but not onto a higher or wrong-way road',()=>{
 for(const [dir,y,expected] of [[[1,1],[0,0,0,0],2],[[1,1],[0,0,6,6],0],[[1,-1],[0,0,0,0],0]]){
  const t=traffic(dir,y),a=t.spawn('car',0);t._place(a,0,.9,1);t._advance(a,3);
  assert.equal(a.v,expected);
  assert.equal(a.dir,1);
 }
});
test('adjacent real Chicago tiles preserve shared drivable road seams',()=>{
 const x=4203,y=6089,z=14,origin={lat:41.88,lon:-87.63};
 const data=x=>fs.readFileSync(new URL(`../data/starter-map/vector/14/${x}/${y}.pbf`,import.meta.url));
 const west=decodeTile(data(x),x,y,z,origin),east=decodeTile(data(x+1),x+1,y,z,origin);
 const B=tileBounds(x,y,z), edge=new Frame(origin.lat,origin.lon).toLocal(origin.lat,B.east).x;
 const endpoints=t=>{
  const a=t.arrays,r=[];
  for(let i=0;i<a.r_class.length;i++){
   if(a.r_class[i]>5 && a.r_class[i]!==7)continue;
   for(const j of [a.r_vstart[i],a.r_vstart[i+1]-1])if(Math.abs(a.r_v[2*j]-edge)<.1)r.push(a.r_v[2*j+1]);
  }
  return r;
 };
 const other=endpoints(east), shared=endpoints(west).filter(z=>other.some(e=>Math.abs(e-z)<1.35));
 assert.ok(shared.length>=5,`${shared.length} mapped connections`);
 const merged=mergeRoads([west,east].map(tile=>({tile})),()=>null).arrays;
 assert.equal(merged.r_dir.length,west.arrays.r_dir.length+east.arrays.r_dir.length);
});

test('date-line map patches only request their two adjacent longitude columns',async()=>{
 const {wrapTileX,unwrapNear}=await import('../src/core/tiles.js');
 const {tilesFor}=await import('../src/data/drape.js');
 assert.equal(wrapTileX(-1,14),16383);
 assert.equal(wrapTileX(16384,14),0);
 const west=unwrapNear(179.999,180),east=unwrapNear(-179.999,180);
 const tiles=tilesFor(14,{west,east,north:-16,south:-16.0001});
 assert.deepEqual(tiles.map(t=>t.x),[16383,0]);
});

test('a mapped junction can be inside 1.35 m but two rounded buckets away',()=>{
 const t=new Traffic({
  r_vstart:Uint32Array.of(0,2,4), r_v:Float32Array.of(0,0,10.45,0,11.58,0,20,0),
  r_class:Uint8Array.of(1,1), r_dir:Int8Array.of(1,1),r_tile:Uint16Array.of(1,2),r_seam:Uint8Array.of(0,2,1,0)
 },{roadY:Float32Array.of(0,0,0,0),rng:()=>.5});
 const car=t.spawn('car',0);t._place(car,0,.95,1);
 t._advance(car,2);
 assert.equal(car.v,2);
});

test('traffic stays on a hill crest or on its elevated bridge deck, respectively',()=>{
 for(const bridge of [0,1]){
  const t=new Traffic({
   r_vstart:Uint32Array.of(0,2),r_v:Float32Array.of(0,0,20,0),
   r_class:Uint8Array.of(3),r_flag:Uint8Array.of(bridge)
  },{roadY:Float32Array.of(104.22,104.22),groundAt:x=>x===10?109:100,rng:()=>.5});
  const a=t.spawn('car',0);t._place(a,0,.5,1);
  assert.ok(Math.abs(a.y-(bridge?104.97:109.97))<0.001);
 }
});

test('nearby roads cannot invent a turn or jump off an overpass',()=>{
 const arrays={r_vstart:Uint32Array.of(0,3,5,8),
  r_v:Float32Array.of(-10,0,0,0,10,0, 10,1,20,1, 0,-10,0,0,0,10),
  r_class:Uint8Array.of(2,2,2),r_dir:Int8Array.of(1,1,1),r_layer:Int8Array.of(1,1,0),r_flag:Uint8Array.of(1,1,0)};
 const t=new Traffic(arrays,{roadY:Float32Array.of(2,2,2,2,2,1,1,1)});
 assert.deepEqual(t.junctionOptions(2,0),[]);
 assert.deepEqual(t.junctionOptions(1,0),[]);
});

test('a mapped shared surface intersection or exact bridge approach stays connected',()=>{
 for(const bridge of [0,1]){
  const t=new Traffic({r_vstart:Uint32Array.of(0,2,4),r_v:Float32Array.of(-10,0,0,0,0,0,10,0),
   r_class:Uint8Array.of(2,2),r_dir:Int8Array.of(1,1),r_layer:Int8Array.of(bridge,0),r_flag:Uint8Array.of(bridge,0)},
   {roadY:Float32Array.of(1,0,0,0)});
  assert.equal(t.junctionOptions(1,0)[0].v,2);
 }
});

test('real Chicago tile supplies route names and paint for mapped arterials',async()=>{
 const {buildRibbons}=await import('../src/world/citygeo.js');
 const x=4203,y=6089,z=14,origin={lat:41.88,lon:-87.63};
 const tile=decodeTile(fs.readFileSync(new URL(`../data/starter-map/vector/14/${x}/${y}.pbf`,import.meta.url)),x,y,z,origin);
 assert.ok(tile.roadNames.some(n=>/^West .+(Street|Avenue|Boulevard)/.test(n)),JSON.stringify(tile.roadNames.filter(Boolean).slice(0,18)));
 const v=tile.arrays.r_vstart, segments=[];
 for(let p=0;p<tile.arrays.r_class.length;p++)for(let i=v[p];i<v[p+1]-1;i++)segments.push(i);
 const g=buildRibbons(tile.arrays,segments,{cx:0,cz:0,groundAt:()=>0,yellowCenter:true,surfaceStep:15});
 assert.equal(g.roadPaint.length/4,g.pos.length/3);
 assert.ok(g.roadPaint.some((n,i)=>i%4===2&&n>=1&&n<2));
 assert.ok(g.roadPaint.some((n,i)=>i%4===2&&n>=3));
});

test('player car climbs the mapped deck instead of sinking or snapping onto a high overpass',async()=>{
 const {Vehicle}=await import('../src/sim/vehicle.js');
 const t=new Traffic({r_vstart:Uint32Array.of(0,3),r_v:Float32Array.of(0,0,100,0,200,0),r_class:Uint8Array.of(2),r_flag:Uint8Array.of(1)},
 {roadY:Float32Array.of(.22,7,.22)});
 const env={groundAt:()=>0,roadDeckAt:(...p)=>t.deckAt(...p)};
 const c=new Vehicle('sedan',0,.22,0,Math.PI/2); c.v=16;
 for(let i=0;i<240&&c.x<100;i++)c.update(1/30,{throttle:.08},env);
 assert.ok(c.x>=90&&c.y>=5,`${c.x}, ${c.y}`);
 assert.equal(t.deckAt(100,0,0,1,0),null);
 assert.equal(t.deckAt(100,0,7,0,1),null);
});

test('service and restricted roads retain actual geometry without letting ordinary traffic enter private access',()=>{
 const t=new Traffic({r_vstart:Uint32Array.of(0,2,4,6),r_v:Float32Array.of(-20,0,0,0,0,0,15,0,0,0,0,15),
 r_class:Uint8Array.of(5,6,6),r_drive:Uint8Array.of(1,1,0),r_walk:Uint8Array.of(1,0,0),r_dir:Int8Array.of(0,0,0)});
 const choices=t.junctionOptions(1,0);
 assert.ok(choices.some(o=>o.p===1));assert.ok(!choices.some(o=>o.p===2));
 assert.equal(t._canDrive(2),false);
});

test('real supplied tiles retain actual service roads and separately mapped tunnels',async()=>{
 const {decodeRoadTile}=await import('../src/data/road-tile.js');
 const {atlasLines,atlasSummary,nearestAtlasRoad}=await import('../src/ui/road-atlas.js');
 const x=4203,y=6089,z=14,B=tileBounds(x,y,z),origin={lat:(B.north+B.south)/2,lon:(B.east+B.west)/2};
 const t=decodeRoadTile(fs.readFileSync(new URL(`../data/starter-map/vector/14/${x}/${y}.pbf`,import.meta.url)),x,y,z,origin);
 assert.ok(t.stats.serviceRoads>0);assert.ok(t.stats.mapOnlyRoads>0);assert.ok(t.arrays.u_kind.some(k=>k===1));
 const lines=atlasLines([{tile:t}],0,0,5000),summary=atlasSummary(lines);
 assert.ok(summary.service>0&&summary.tunnels>0);
 const line=lines.find(l=>l.reason===1),i=line.start*2;
 assert.ok(nearestAtlasRoad([line],line.v[i],line.v[i+1],2));
 assert.equal(mergeRoads([{tile:t}],()=>null).arrays.r_class.length,t.arrays.r_class.length);
});

test('baked road refresh keeps building arrays and slots, updates only road geometry and ignores a stale completion',async()=>{
 const {WorldStream}=await import('../src/world/stream.js');
 let done,changed=0,replaced=0;
 const s=new WorldStream({frame:new Frame(40.758,-73.9855),index:{},city:{replaceRoads:()=>replaced++},net:{getRoads:()=>new Promise(r=>done=r)},onRoadDetail:()=>changed++});
 const tile={baked:true,arrays:{b_anchor:Int32Array.of(1,2),r_class:Uint8Array.of(5)},stats:{buildings:1,roads:1}};
 const anchor=tile.arrays.b_anchor,blk={start:42,n:1},rec={key:'current',x:4824,y:6157,tile,blk,state:'ready',b:{x0:-20,z0:-20,x1:20,z1:20,cx:0,cz:0}};
 s.recs.set(rec.key,rec);s._nearbyBakedRoads('current',0,0);
 done({arrays:{r_class:Uint8Array.of(5,6),r_drive:Uint8Array.of(1,0)},roadNames:['A','B'],hiddenRoadNames:[],stats:{roads:2}});
 await new Promise(r=>setTimeout(r,0));
 assert.equal(tile.arrays.b_anchor,anchor);assert.equal(rec.blk,blk);assert.equal(tile.stats.buildings,1);
 assert.equal(tile.stats.roads,2);assert.equal(rec.roadDetail,true);assert.equal(changed,1);assert.equal(replaced,1);
 rec.roadDetail=false;s._nearbyBakedRoads('current',0,0);s.frameId++;
 done({arrays:{r_class:Uint8Array.of(1)},stats:{roads:1}});
 await new Promise(r=>setTimeout(r,0));assert.equal(tile.stats.roads,2);assert.equal(changed,1);
});
