import test from 'node:test';
import assert from 'node:assert/strict';
import { ElevationStream, decodeTerrarium } from '../src/world/elevation.js';
import { lon2tx, lat2ty } from '../src/core/tiles.js';

const flat = (v) => new Float32Array(65536).fill(v);
const settle = () => new Promise((r) => setTimeout(r, 0));

test('Terrarium pixels decode to metres', () => {
  const px = Uint8Array.from([128, 0, 0, 255, 134, 73, 128, 255, 127, 255, 0, 255]); // 0 m, 1609.5 m (Denver), -1 m
  assert.deepEqual([...decodeTerrarium(px)].map((v) => Math.round(v * 10) / 10), [0, 1609.5, -1]);
});

test('sample prefers the finest loaded zoom and falls back to coarser ones', async () => {
  const e = new ElevationStream({ loader: async (z) => flat(z === 12 ? 1600 : z === 9 ? 1500 : 1000) });
  assert.equal(e.sample(39.74, -104.99), null);
  e.update(39.74, -104.99); for (let i = 0; i < 20; i++) { await settle(); e.update(39.74, -104.99); }
  assert.equal(Math.round(e.sample(39.74, -104.99)), 1600);
  assert.equal(Math.round(e.sample(39.74, -104.70)), 1500, '25 km away only the z9 tile is loaded');
});

test('a fine-tile bump over open water (Cook Inlet artifact) is replaced by the coarse sea level', async () => {
  const e = new ElevationStream({ loader: async (z) => flat(z === 12 ? 158 : z === 9 ? 0 : 40) });
  for (let i = 0; i < 30; i++) { e.update(61.22, -149.94); await settle(); }
  assert.equal(Math.round(e.sample(61.222, -149.938)), 0);
});

test('real mountains are kept: fine detail above coarse terrain is not filtered', async () => {
  const e = new ElevationStream({ loader: async (z) => flat(z === 12 ? 2900 : z === 9 ? 2600 : 2000) });
  for (let i = 0; i < 30; i++) { e.update(39.6, -105.9); await settle(); }
  assert.equal(Math.round(e.sample(39.6, -105.9)), 2900);
});

test('offline: failed loads leave sample null, mark offline, and ready() still resolves', async () => {
  const e = new ElevationStream({ loader: async () => { throw new Error('blocked'); } });
  e.update(40, -100); await settle(); await settle();
  assert.equal(e.sample(40, -100), null);
  assert.equal(e.offline, true);
  const t0 = Date.now();
  await e.ready({ north: 40.01, south: 39.99, west: -100.01, east: -99.99 }, 300);
  assert.ok(Date.now() - t0 < 1000);
});

test('the finest level is requested first', async () => {
  const order = [];
  const e = new ElevationStream({ loader: (z) => { order.push(z); return new Promise(() => {}); } });
  e.update(41.88, -87.63);
  assert.ok(order.slice(0, 4).every((z) => z === 12), order.join(','));
  void lon2tx; void lat2ty;
});

test('terrain shares the bilinear height at an east-west seam and across the date line', () => {
  const e = new ElevationStream();
  const z = 12, y = lat2ty(12, z);
  for (const [a,b,lon] of [[2047,2048,0],[4095,0,-180]]) {
    e.tiles.clear();
    e.tiles.set(z+'/'+a+'/'+y,{data:flat(100)});
    const west = lon === -180 ? 179.99999999 : lon - 1e-8;
    assert.equal(e.sample(12,west),100,'missing neighbor extends edge');
    e.tiles.set(z+'/'+b+'/'+y,{data:flat(120)});
    assert.ok(Math.abs(e.sample(12,west)-110)<0.01);
    assert.ok(Math.abs(e.sample(12,lon+1e-8)-110)<0.01);
  }
});

test('fast travel frees old terrain slots and preserves valid ready terrain',async()=>{
 const calls=[],e=new ElevationStream({loader:(z,x,y,signal)=>new Promise((res,rej)=>{calls.push({z,x,y,signal,res});})});
 e.update(0,-80);assert.equal(e.inflight,6);e.cancelPending();
 assert.equal(e.inflight,0);assert.ok(calls.every(c=>c.signal.aborted));
 e.update(35.68,139.76);assert.equal(e.inflight,6);
 for(const c of calls.slice(0,6))c.res(flat(1));
 for(const c of calls.slice(6))c.res(flat(40));
 await settle();assert.equal(e.inflight,0);
 assert.equal(Math.round(e.sample(35.68,139.76)),40);
 assert.equal(e.sample(0,-80),null);
 e.cancelPending();assert.equal(Math.round(e.sample(35.68,139.76)),40);
});
