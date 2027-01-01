import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readPack } from '../src/data/pack.js';
import { Frame } from '../src/core/geo.js';
import { tileKey,lon2tx,lat2ty } from '../src/core/tiles.js';
import { BakedTiles } from '../src/data/bakedtiles.js';
import { decodeTile } from '../src/data/tiledecode.js';
import { BuildingIndex } from '../src/sim/buildings.js';
import { WorldStream, mergeRoads } from '../src/world/stream.js';

const nyc = readPack(fs.readFileSync(new URL('../data/nyc.pack', import.meta.url)));
const baked = new BakedTiles(nyc);
const settle = () => new Promise((r) => setTimeout(r, 0));
async function run(s, lat, lon, frame, steps = 40) { for (let k = 0; k < steps; k++) { const p = frame.toLocal(lat, lon); s.update(lat, lon, p.x, p.z, 0); await settle(); } }
const fakeCity = () => ({ tiles: new Map(), addTile(k, t) { this.tiles.set(k, t); }, removeTile(k) { this.tiles.delete(k); } });

test('offline over Manhattan: baked tiles stream in around the hero with real towers', async () => {
  const frame = new Frame(nyc.header.origin.lat, nyc.header.origin.lon), index = new BuildingIndex(), city = fakeCity();
  const s = new WorldStream({ frame, index, city, groundAt: () => 0, baked, net: null, elev: null });
  await run(s, 40.7484, -73.9857, frame); // Empire State Building
  assert.ok(city.tiles.size >= 9, `${city.tiles.size} tiles`);
  const esb = frame.toLocal(40.74844, -73.98566);
  assert.ok(index.topAt(esb.x, esb.z) >= 380);
  assert.equal(s.stats.net, 0);
});

test('far from any data and offline: tiles fail quietly and the game keeps going', async () => {
  const frame = new Frame(39.74, -104.99), index = new BuildingIndex(), city = fakeCity();
  const s = new WorldStream({ frame, index, city, groundAt: () => 0, baked, net: null, elev: null });
  await run(s, 39.74, -104.99, frame, 10);
  assert.equal(city.tiles.size, 0);
  assert.ok(s.stats.failed > 0);
  assert.equal(index.topAt(0, 0), -Infinity);
});

test('network tiles (real Denver data through a fake client) load, and flying away unloads them', async () => {
  const frame = new Frame(39.7392, -104.9903), index = new BuildingIndex(), city = fakeCity();
  const pbf = fs.readFileSync(new URL('./fixtures/14_3413_6218.pbf', import.meta.url));
  const net = { ok: true, get: async (x, y, z, origin) => decodeTile(x === 3413 && y === 6218 ? pbf : new Uint8Array(0), x, y, z, origin) };
  const s = new WorldStream({ frame, index, city, groundAt: () => 1600, baked, net, elev: null });
  await run(s, 39.7392, -104.9903, frame);
  assert.ok(city.tiles.has('14/3413/6218'));
  assert.ok(s.stats.buildings > 2000);
  const p = frame.toLocal(39.7392, -104.9903);
  let n = 0; index.queryRadius(p.x, p.z, 300, () => n++); assert.ok(n > 50, `${n} buildings near the Civic Center`);
  await run(s, 39.7392 + 0.5, -104.9903, frame, 5); // 55 km north
  assert.equal(city.tiles.has('14/3413/6218'), false);
  n = 0; index.queryRadius(p.x, p.z, 300, () => n++); assert.equal(n, 0);
});

test('destroyed buildings stay destroyed when their tile loads again, by location key', async () => {
  const frame = new Frame(nyc.header.origin.lat, nyc.header.origin.lon), index = new BuildingIndex(), city = fakeCity();
  const esbKey = (() => { const s0 = new WorldStream({ frame, index: new BuildingIndex(), city: fakeCity(), groundAt: () => 0, baked, net: null }); return s0; })();
  const s = new WorldStream({ frame, index, city, groundAt: () => 0, baked, net: null, destroyed: new Set() });
  await run(s, 40.7484, -73.9857, frame);
  const esb = frame.toLocal(40.74844, -73.98566), id = index.containsAt(esb.x, 100, esb.z);
  assert.ok(id >= 0);
  const key = s.keyOf(id); assert.match(key, /^40\.7\d{4},-73\.98\d{3},\d+,\d+$/);
  const s2 = new WorldStream({ frame, index: new BuildingIndex(), city: fakeCity(), groundAt: () => 0, baked, net: null, destroyed: new Set([key]) });
  await run(s2, 40.7484, -73.9857, frame);
  const again = s2.index.containsAt(esb.x, 100, esb.z);
  assert.ok(again < 0 || s2.keyOf(again) !== key, 'that building part is still gone after reloading');
  let killed = 0; for (let i = 0; i < s2.index.count; i++) if (s2.index.valid[i] && !s2.index.alive[i]) killed++;
  assert.equal(killed, 1);
  void esbKey;
});

test('mergeRoads concatenates tiles into one valid road network', async () => {
  const frame = new Frame(nyc.header.origin.lat, nyc.header.origin.lon), index = new BuildingIndex(), city = fakeCity();
  const s = new WorldStream({ frame, index, city, groundAt: () => 0, baked, net: null });
  await run(s, 40.7484, -73.9857, frame);
  const recs = s.near(0, 0, 3000), { arrays, roadY } = mergeRoads(recs, () => null);
  assert.equal(arrays.r_vstart.length, arrays.r_class.length + 1);
  assert.equal(arrays.r_vstart[arrays.r_class.length], arrays.r_v.length / 2);
  assert.equal(roadY.length, arrays.r_v.length / 2);
  for (let p = 0; p < arrays.r_class.length; p++) assert.ok(arrays.r_vstart[p + 1] - arrays.r_vstart[p] >= 2);
});

test('old saves that stored baked building ids map to location keys', () => {
  assert.match(baked.keyOfId(0), /^\d+\.\d{5},-\d+\.\d{5},\d+,\d+$/);
  assert.equal(baked.keyOfId(-1), null); assert.equal(baked.keyOfId(1e9), null); assert.equal(baked.keyOfId('x'), null);
});
test('the current tile reports mapped, open land, overview or loading on its own merits',()=>{
 const s=new WorldStream({});
 const lat=40.75,lon=-73.98;
 const actual=tileKey(14,lon2tx(lon,14),lat2ty(lat,14));
 assert.equal(s.coverageAt(lat,lon).mode,'loading');
 s.recs.set(actual,{state:'failed'});
 assert.equal(s.coverageAt(lat,lon).mode,'overview');
 s.recs.set(actual,{state:'ready',tile:{arrays:{r_class:[],p_poly:[0,1]}},blk:{n:0}});
 assert.equal(s.coverageAt(lat,lon).mode,'open');
 s.recs.set(actual,{state:'ready',tile:{arrays:{r_class:[3,4]}},blk:{n:10}});
 assert.deepEqual(s.coverageAt(lat,lon),{mode:'mapped',roads:2,buildings:10});
});

test('travel starts at the destination tile without waiting for the old map frame',async()=>{
 const a=new Frame(3,-80),b=new Frame(35.68,139.76),calls=[],completed=[];
 let finishOld;
 const p=new Promise(r=>finishOld=r);
 const net={ok:true,get:(x,y,z,o)=>{calls.push([x,y,z,o]);return o.lat===a.lat0?p:Promise.resolve(decodeTile(new Uint8Array(0),x,y,z,o))}};
 const s=new WorldStream({frame:a,net,index:new BuildingIndex(),city:fakeCity(),groundAt:()=>0,elev:{ready:async bounds=>completed.push(bounds)}});
 s.update(a.lat0,a.lon0,0,0);assert.equal(s.inflight,4);s.reset(b);
 s.update(b.lat0,b.lon0,0,0);
 assert.deepEqual(calls[4].slice(0,3),[lon2tx(b.lon0,14),lat2ty(b.lat0,14),14]);
 assert.equal(s.inflight,4);await settle();
 assert.ok(s.tileAt(b.lat0,b.lon0).length);
 finishOld(decodeTile(new Uint8Array(0),0,0,14,{lat:a.lat0,lon:a.lon0}));await settle();
 assert.equal(s.inflight,0);assert.equal(completed.length,4);
});

test('late baked New York immediately replaces stale stalled startup requests without duplicate geometry',async()=>{
 const frame=new Frame(nyc.header.origin.lat,nyc.header.origin.lon),index=new BuildingIndex(),city=fakeCity(),lat=40.7484,lon=-73.9857,hero=frame.toLocal(lat,lon);
 let finish;const stalled=new Promise(r=>finish=r),net={ok:true,get:()=>stalled};
 const s=new WorldStream({frame,index,city,groundAt:()=>0,baked:null,net,elev:null,radius:2600});
 s.update(lat,lon,hero.x,hero.z);const key=tileKey(14,lon2tx(lon,14),lat2ty(lat,14)),prior=s.recs.get(key);
 assert.equal(prior.state,'loading');assert.equal(s.inflight,4);
 s.installBaked(baked);
 assert.ok(prior.superseded);assert.notEqual(s.recs.get(key),prior);
 s.update(lat,lon,hero.x,hero.z);await settle();
 const loaded=s.recs.get(key);assert.equal(loaded.state,'ready');assert.ok(loaded.blk.n>100);
 finish(decodeTile(new Uint8Array(0),0,0,14,{lat:frame.lat0,lon:frame.lon0}));await settle();
 assert.equal(s.recs.get(key),loaded);assert.ok(s.inflight>=0);
 assert.equal(city.tiles.get(key),loaded.tile);
});

test('exact launch tile unblocks starting Manhattan without waiting for the full city; late bake keeps it intact',async()=>{
 const frame=new Frame(nyc.header.origin.lat,nyc.header.origin.lon),index=new BuildingIndex(),city=fakeCity();
 const {lat,lon}=nyc.header.origin,p=frame.toLocal(lat,lon),x=lon2tx(lon,14),y=lat2ty(lat,14),key=tileKey(14,x,y);
 const s=new WorldStream({frame,index,city,groundAt:()=>0,baked:null,bakedBox:nyc.header.bbox,net:null,elev:null,radius:2800});
 s.update(lat,lon,p.x,p.z);assert.equal(s.recs.get(key).state,'idle');
 const tile=baked.get(x,y,nyc.header.origin);s.installLaunch(tile);s.update(lat,lon,p.x,p.z);await settle();
 const rec=s.recs.get(key);assert.equal(rec.state,'ready');assert.deepEqual(rec.tile.keys.slice(0,tile.keys.length),tile.keys);assert.ok(rec.blk.n>4000);
 s.installBaked(baked);s.update(lat,lon,p.x,p.z);await settle();
 assert.equal(s.recs.get(key),rec);assert.equal(city.tiles.get(key),tile);assert.equal(s.launchTile,null);
});
