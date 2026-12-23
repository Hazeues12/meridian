import test from 'node:test';
import assert from 'node:assert/strict';
import { segSeg, BridgeWires, LOSE } from '../src/world/bridge-wires.js';
import { Voice, LINES } from '../src/game/voice.js';
import { ARCHETYPES } from '../src/hero/archetypes.js';
import { summary } from '../src/core/speed-test.js';
import { LiveWeather, fromMet } from '../src/sim/liveweather.js';
import { Trains } from '../src/world/trains.js';
import { RigidWorld } from '../src/sim/rigid.js';
const game = (fs, W) => ({ fs: { vx: 0, vy: 0, vz: 0, ...fs }, city: { recs: new Map([['a', { cell: { wires: W, works: [{ r: { x: 0, z: 0, len: 500 } }], worksMesh: { geometry: { index: { array: new Uint32Array(200).fill(7) } } } } }]]) }, buildings: { alive: [1] } });
test('distance between a flight path and a cable', () => { const W = [-10, 5, 0, 10, 5, 0]; assert.ok(Math.abs(segSeg([0, 5, -3], [0, 5, 4], W, 0)[0]) < 1e-9); assert.ok(Math.abs(segSeg([0, 9, -3], [0, 9, 4], W, 0)[0] - 4) < 1e-9); assert.ok(Math.abs(segSeg([14, 5, 0], [14, 5, 0], W, 0)[0] - 4) < 1e-9); });
test('a main cable stops a fast hero on the side he came from', () => { const g = game({ x: 0, y: 5, z: -20, vz: 600 }, [-50, 5, 0, 50, 5, 0, 0.5, 0]), w = new BridgeWires(g); w.update(); g.fs.z = 20; assert.ok(w.update()); assert.ok(g.fs.z < -0.9 && g.fs.z > -1.1, 'z ' + g.fs.z); assert.ok(g.fs.vz <= 0); });
test('hangers part at speed, hold a slow hero, and too many bring the deck down', () => {
  const W = []; for (let i = 0; i < LOSE; i++) W.push(i * 5, 0, 0, i * 5, 30, 0, 0.08, 0); let g = game({ x: 0, y: 5, z: -2, vz: 20 }, W.slice()), w = new BridgeWires(g); w.update(); g.fs.z = 1; assert.ok(w.update()); assert.ok(g.fs.z < 0);
  g = game({ x: 0, y: 5, z: -2, vz: 300 }, W.slice()); let down = 0; g.bridges = { broken: () => false, els: new Map([[1, { role: 'deck', i: 0, x: 0, y: 0, z: 0, ux: 1, uz: 0, len: 20, w: 6, s: 0 }]]), _fail: (z) => { down = z.hl; } }; w = new BridgeWires(g);
  for (let i = 0; i < LOSE; i++) { w.was = [i * 5, 5, -2]; g.fs.x = i * 5; g.fs.z = 2; assert.equal(w.update(), null); } assert.ok(down >= 32); assert.equal(g.city.recs.get('a').cell.wires[6], 0); assert.equal(g.city.recs.get('a').cell.worksMesh.geometry.index.array[3], 0);
});
test('every hero type has its own voice and no two share a line', () => { const all = []; for (const a of ARCHETYPES) { const L = LINES[a.id]; assert.ok(L, a.id); assert.equal(L.length, 7); all.push(...L.slice(1).flat()); } assert.equal(new Set(all).size, all.length); });
test('the hero speaks once, not over himself', () => { const said = [], g = { bus: { on() {} }, state: { flags: {}, character: { archetype: 'rime', name: 'Frost' } }, avatar: { speak: (s, m) => said.push(m) }, ui: { caption: (w, t) => said.push(w + t) } }, v = new Voice(g, null); assert.ok(LINES.rime[2].includes(v.say('start', 1e6))); assert.equal(v.say('start', 1e6 + 500), null); assert.deepEqual(said[0], 'stern'); assert.ok(said[1].startsWith('Frost')); });
test('speed summary', () => { const s = summary([...Array(99).fill(20), 200]); assert.equal(s.worst, 200); assert.equal(s.hitches, 1); assert.equal(Math.round(s.low), 5); assert.ok(s.fps > 45 && s.fps < 47); });
test('weather falls back to Norway and leaves a spent service alone', async () => {
  const now = Date.parse('2026-12-23T20:20:00Z'), met = { properties: { timeseries: [['2026-12-23T19:00:00Z', 1], ['2026-12-23T20:00:00Z', 4], ['2026-12-23T21:00:00Z', 9]].map(([time, t]) => ({ time, data: { instant: { details: { air_temperature: t, cloud_area_fraction: 100, wind_speed: 5, wind_from_direction: 90 } }, next_1_hours: { summary: { symbol_code: 'lightrain' }, details: { precipitation_amount: 1.2 } } } })) } };
  const r = fromMet(met, now); assert.equal(r.temp, 4); assert.equal(r.kind, 'rain'); assert.ok(Math.abs(r.rain - 0.45) < 1e-9); assert.equal(fromMet({}), null);
  const calls = [], w = new LiveWeather(async (u) => { calls.push(new URL(u).host); if (u.includes('open-meteo')) throw new Error('429'); return met; }); await w.want(48.85, 2.35, now); assert.equal(w.reading.source, 'MET Norway'); await w.want(35, 139, now + 20e3); assert.deepEqual(calls, ['api.open-meteo.com', 'api.met.no', 'api.met.no']);
});
test('a train hit hard enough leaves the rails and comes to rest', () => {
  const T = Object.create(Trains.prototype), line = { kind: 1, x: [-500, 500], y: [0, 0], z: [0, 0], s: [0, 1000], L: 1000 }, t = { kind: 1, n: 3, line, s: 500, dir: 1, v: 30, livery: 1 }, ev = []; const W = new RigidWorld({ groundAt: () => 0 }); T.g = { fs: { x: 0, y: 2, z: 0 }, debris: { world: W }, bus: { emit: (n) => ev.push(n) } }; T.wrecks = []; T.riding = null; T.c = { setHex() {}, r: 1, g: 1, b: 1 }; T.rail = { trains: [t], car: (_, i, at) => { at[0] = -12 - i * 24; at[1] = 0; at[2] = 0; at[3] = 0; at[4] = 0; return at; } };
  assert.equal(T.derail(t, 1, [0, 0, 200]), 3); assert.equal(T.rail.trains.length, 0); assert.deepEqual(ev, ['train:derailed', 'collateral']); for (let i = 0; i < 1200; i++) W.step(1 / 60);
  const hit = T.wrecks[1].box; assert.ok(hit.p[2] > 5, 'thrown aside ' + hit.p[2]); for (const w of T.wrecks) { assert.ok(w.box.p[1] > 0.8 && w.box.p[1] < 13 && Number.isFinite(w.box.p[0]), 'lies on the ground ' + w.box.p); assert.ok(Math.hypot(...w.box.v) < 1.5, 'at rest ' + w.box.v); }
});

import { onSign } from '../src/world/facade-kit.js';
test('balconies keep off the shop signs', () => { const q = [{ x: 0, y: 5, z: 0, w: 4, h: 1, ux: 1, uz: 0, nx: 0, nz: 1 }]; assert.ok(onSign(q, 1, 5.8, 0.5, 2, 0.1)); assert.ok(!onSign(q, 1, 8.5, 0.5, 2, 0.1)); assert.ok(!onSign(q, 4, 5, 0.5, 2, 0.1)); assert.ok(!onSign(q, 0, 5, 9, 2, 0.1)); });
