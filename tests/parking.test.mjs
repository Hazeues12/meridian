import test from 'node:test'; import assert from 'node:assert/strict';
import { Traffic } from '../src/sim/traffic.js'; import { kerbSpaces, lotSpaces, kerbShare, lotShare } from '../src/sim/parking.js'; import { laneTurns, arrowRects } from '../src/world/crosswalks.js';
const net = () => new Traffic({ r_class: new Uint8Array([5, 5]), r_dir: new Int8Array([0, 1]), r_flag: new Uint8Array(2), r_walk: new Uint8Array([1, 1]), r_drive: new Uint8Array([1, 1]), r_vstart: new Uint32Array([0, 2, 4]), r_v: new Float32Array([-100, 0, 100, 0, 0, -90, 0, 90]) }, { maxCars: 0, maxPeds: 0 });
test('parked cars line both kerbs, face the traffic and never move', () => {
  const T = net(), a = kerbSpaces(T, 0, 0, 200, 1), b = kerbSpaces(T, 40, 5, 200, 1); assert.ok(a.length > 40, String(a.length));
  for (const q of a.filter((q) => Math.abs(q.hx) > 0.5)) assert.equal(Math.sign(q.z), Math.sign(q.hx), 'right-hand traffic: eastbound cars stand on the south kerb'); assert.ok(a.filter((q) => Math.abs(q.hz) > 0.5).every((q) => q.hz === 1), 'one-way: all face the same way');
  const seeds = new Set(a.map((q) => q.seed)); assert.ok(b.every((q) => seeds.has(q.seed) || Math.hypot(q.x, q.z) > 90)); assert.ok(kerbSpaces(T, 0, 0, 200, 0.3).length < a.length * 0.6);
});
test('car park rows are clear of each other and of the aisle', () => {
  const { spaces, lines } = lotSpaces([[{ x: 0, z: 0 }, { x: 60, z: 0 }], [{ x: 0, z: 11 }, { x: 60, z: 11 }]], 30, 5, 100, 1); assert.ok(spaces.length > 40 && lines.length >= spaces.length);
  for (let i = 0; i < spaces.length; i++) { assert.ok(Math.abs(spaces[i].z) > 4 && Math.abs(spaces[i].z - 11) > 4); for (let k = 0; k < i; k++) assert.ok(Math.hypot(spaces[i].x - spaces[k].x, spaces[i].z - spaces[k].z) > 2.4); }
});
test('habits: Tokyo kerbs are empty, Brooklyn ones are full, car parks empty at night', () => { assert.ok(kerbShare(15000, 392, 20) < 0.03 && kerbShare(15000, 840, 20) > 0.8); assert.ok(lotShare(3) < 0.15 && lotShare(13) > 0.6); });
test('lane arrows only point where a road goes', () => {
  const arm = (x, z, o = {}) => ({ x, z, c: 3, half: 6.9, paintHalf: 6.9, lanes: 4, inbound: true, oneway: false, ox: 0, oz: 0, length: 80, ...o }), S = arm(0, 1), N = arm(0, -1), E = arm(1, 0), j = { x: 0, z: 0, r: 9, arms: [S, N, E] };
  assert.deepEqual(laneTurns(j, S, { side: 1 }), ['S', 'SR']); assert.deepEqual(laneTurns(j, N, { side: 1 }), ['LS', 'S']); assert.deepEqual(laneTurns({ ...j, arms: [S, E] }, S, { side: 1 }), ['R', 'R']); assert.deepEqual(laneTurns({ ...j, arms: [S, N, { ...E, oneway: true, inbound: true }] }, S, {}), ['S', 'S']);
  const r = arrowRects(j, S, { side: 1 }).flat(); assert.ok(r.every(([x, z]) => x > 0 && x < 7 && z > 10 && z < 25), 'on the driving side, before the line'); assert.ok(arrowRects(j, S, { side: -1 }).flat().every(([x]) => x < 0));
});

test('parking footprints preserve the whole travel lane and the pedestrian path', async()=>{
  const {parkingPoints,parkingOverlap}=await import('../src/sim/parking.js');
  const T=net(), cars=kerbSpaces(T,0,0,200,1);
  for(const q of cars.filter(q=>Math.abs(q.hx)>.5)){
    for(const [x,z] of parkingPoints(q,6,2.7))assert.ok(Math.abs(z)>=3+2.1);
  }
  assert.ok(cars.every((q,i)=>cars.slice(0,i).every(p=>!parkingOverlap(p,q))));
  const rejected=kerbSpaces(T,0,0,200,1,1,400,(x,z,q)=>parkingPoints(q).every(([a,b])=>a>30));
  assert.ok(rejected.length>0&&rejected.every(q=>parkingPoints(q).every(([a])=>a>30)));
});
test('empty lots have a fixed cap and unique paint boundaries; diagonal overlapping bays are rejected',async()=>{
  const {parkingOverlap}=await import('../src/sim/parking.js');
  const aisles=[[{x:0,z:0},{x:120,z:0}],[{x:0,z:11},{x:120,z:11}]];
  const empty=lotSpaces(aisles,40,0,200,0,()=>true,20),full=lotSpaces(aisles,40,0,200,1,()=>true,20);
  assert.equal(empty.bays.length,20);assert.equal(empty.spaces.length,0);
  assert.deepEqual(empty.lines,full.lines);assert.ok(full.bays.every((q,i)=>full.bays.slice(0,i).every(p=>!parkingOverlap(q,p))));
  const keys=full.lines.map(l=>[l.slice(0,2).map(v=>Math.round(v*10)).join(','),l.slice(2).map(v=>Math.round(v*10)).join(',')].sort().join('|'));
  assert.equal(new Set(keys).size,keys.length);
  assert.ok(parkingOverlap({x:0,z:0,hx:1,hz:0},{x:2.9,z:2,hx:0,hz:1}));
});
