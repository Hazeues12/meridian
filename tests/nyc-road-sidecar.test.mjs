import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {deflateSync} from 'node:zlib';
import {decodeRoadTile} from '../src/data/road-tile.js';
import {BakedTiles} from '../src/data/bakedtiles.js';
import {readPack} from '../src/data/pack.js';
import {WorldStream,mergeRoads} from '../src/world/stream.js';
import {TileClient} from '../src/data/tileclient.js';
import {setInlineStarterMap} from '../src/data/starter-map.js';
import {Traffic} from '../src/sim/traffic.js';
import {roadYFor} from '../src/world/citygeo.js';
import {Frame} from '../src/core/geo.js';
import {atlasLines,atlasDescription} from '../src/ui/road-atlas.js';
const root=new URL('../data/starter-map/',import.meta.url);
const manifest=JSON.parse(fs.readFileSync(new URL('manifest.json',root)));
const origin={lat:40.758,lon:-73.9855};
const items=manifest.nycRoadProof.tiles.map(row=>{
 const [,z,x,y]=row.key.split('/').map(Number),data=fs.readFileSync(new URL(row.key+'.pbf',root));
 return {row,x,y,z,data,tile:decodeRoadTile(data,x,y,z,origin)};
});
const recs=items.map(({x,y,tile})=>({key:x+'/'+y,tile}));
const packed=new BakedTiles(readPack(fs.readFileSync(new URL('../data/nyc.pack',import.meta.url))));
const setup=(records)=>mergeRoads(records,r=>roadYFor(r.tile.arrays,()=>0));
test('three actual licensed sidecars match recorded source hashes and preserve names, one-way, grade and access',()=>{
 assert.equal(items.length,3);assert.equal(items.reduce((n,r)=>n+r.data.length,0),1196539);
 for(const {row,data,tile} of items){
  assert.equal(createHash('sha256').update(data).digest('hex'),row.sha256);assert.equal(data.length,row.bytes);
  assert.ok(manifest.roadOnlyEntries.includes(row.key));assert.ok(!manifest.entries.includes(row.key));
  assert.equal(tile.roadNames.length,tile.arrays.r_class.length);assert.equal(tile.roadGuide.length,tile.arrays.r_class.length);
  assert.equal(tile.arrays.r_dir.length,tile.arrays.r_class.length);
 }
 const old=setup(items.map(({x,y})=>({key:x+'/'+y,tile:packed.get(x,y,origin)}))),rich=setup(recs);
 assert.equal(old.roadNames.filter(Boolean).length,0);
 assert.equal(rich.roadNames.filter(Boolean).length,1081);
 assert.equal(rich.arrays.r_class.length,4140);assert.equal([...rich.arrays.r_dir].filter(Boolean).length,1243);
 assert.equal([...rich.arrays.r_layer].filter(Boolean).length,237);
 assert.equal(items.reduce((n,r)=>n+r.tile.stats.restrictedRoads,0),95);
 assert.equal(items.reduce((n,r)=>n+r.tile.stats.mapOnlyRoads,0),260);
 assert.ok(rich.roadNames.includes('Lincoln Tunnel Expressway · 495'));
 assert.ok(rich.roadNames.includes('12th Avenue · 9A'));
 // This provider snapshot has no explicit lane or destination tags. Don't invent them.
 assert.equal([...rich.arrays.r_lanes].filter(Boolean).length,0);assert.equal(rich.roadGuide.filter(Boolean).length,0);
});
test('source road-only offline loader enriches existing baked NYC tile and preserves buildings',async()=>{
 const start=items[0];const inline=Object.fromEntries(items.map(({row,data})=>[row.key,deflateSync(data).toString('base64')]));
 setInlineStarterMap(inline);
 try{
  const net=new TileClient(0),tile=packed.get(start.x,start.y,origin),original=tile.arrays.b_anchor,keys=tile.keys;
  let replaced=0,changed=0;
  const s=new WorldStream({frame:new Frame(origin.lat,origin.lon),net,index:{},city:{replaceRoads(){replaced++;}},onRoadDetail(){changed++;}});
  const key='launch',rec={key,x:start.x,y:start.y,state:'ready',tile,b:{cx:0,cz:0,x0:-1000,x1:1000,z0:-1000,z1:1000}};s.recs.set(key,rec);
  s._nearbyBakedRoads(key,0,0);for(let retries=0;retries<50&&s.roadJob;retries++)await new Promise(r=>setTimeout(r,10));
  assert.ok(rec.roadDetail);assert.equal(tile.arrays.b_anchor,original);assert.equal(tile.keys,keys);assert.equal(tile.roadNames.filter(Boolean).length,623);
  assert.equal(replaced,1);assert.equal(changed,1);
  const line=atlasLines([rec],0,0,2500).find(r=>r.name==='West 53rd Street');
  assert.ok(line);assert.match(atlasDescription(line),/West 53rd Street/);
 }finally{setInlineStarterMap(null);}
});
test('actual West 53rd Street directed graph follows mapped road across launch-to-north tile seam',()=>{
 const d=setup(recs),T=new Traffic(d.arrays,{roadY:d.roadY,roadNames:d.roadNames,maxCars:0,maxPeds:0});
 const name='West 53rd Street',nodes=[];
 for(let p=0;p<T.cls.length;p++)if(T.names[p]===name&&T._canDrive(p))for(let v=T.vs[p];v<T.vs[p+1]-1;v++){
  const length=Math.hypot(T.rv[2*v+2]-T.rv[2*v],T.rv[2*v+3]-T.rv[2*v+1]);if(length<.045)continue;
  for(const dir of [-1,1])if(!T.dir[p]||T.dir[p]===dir)nodes.push({p,v,dir});
 }
 assert.ok(nodes.length>=5);assert.ok(nodes.every(n=>T.dir[n.p]===1&&n.dir===1));
 const steps=q=>{
  const end=q.dir===1?q.v+1:q.v,cont=q.v+q.dir,result=[];
  if(cont>=T.vs[q.p]&&cont<T.vs[q.p+1]-1)result.push({...q,v:cont});
  for(const o of T.junctionOptions(end,q.p))if(T.names[o.p]===name)result.push({p:o.p,v:o.v,dir:o.dir});
  return result;
 };
 let found=null;
 for(const start of nodes.filter(q=>T.tile[q.p]===1)){
  const todo=[{q:start,path:[start]}],seen=new Set([start.v+':'+start.dir]);
  while(todo.length){const {q,path}=todo.shift();if(T.tile[q.p]===2&&path.length>=4){const metres=path.reduce((n,r)=>n+Math.hypot(T.rv[2*r.v+2]-T.rv[2*r.v],T.rv[2*r.v+3]-T.rv[2*r.v+1]),0);if(metres>800){found={path,metres};break;}}
   for(const r of steps(q)){const key=r.v+':'+r.dir;if(!seen.has(key)){seen.add(key);todo.push({q:r,path:[...path,r]});}}
  }if(found)break;
 }
 assert.ok(found,'mapped named route must cross the actual tile seam');assert.ok(found.metres<900);
 assert.ok(found.path.every(q=>T.dir[q.p]===q.dir));
 const idx=found.path.findIndex(q=>T.tile[q.p]===2),a=found.path[idx-1],b=found.path[idx];
 assert.ok(T.junctionOptions(a.v+1,a.p).some(q=>q.p===b.p&&q.v===b.v&&q.dir===1));
 assert.ok(!T.junctionOptions(b.v,b.p).some(q=>q.p===a.p&&q.dir===-1),'no reverse travel on mapped one-way');
});
