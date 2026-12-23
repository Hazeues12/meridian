import test from 'node:test'; import assert from 'node:assert/strict';
import { buildTunnels, locate, confine, groundCuts, approach, TUBE } from '../src/sim/tunnel.js';
const straight = (x0, x1, n = 10, z = 0) => ({ x: Array.from({ length: n + 1 }, (_, i) => x0 + ((x1 - x0) * i) / n), z: Array(n + 1).fill(z) });
const road = (x0, x1, z = 0, cls = 2) => ({ ...straight(x0, x1, 4, z), cls, flag: 0 });
const river = { ground: (x) => (x > 200 && x < 800 ? 0 : 6), bed: (x) => (x > 200 && x < 800 ? -14 : null) };
test('a river tunnel goes down one ramp, under the bed, and up the other', () => {
  const [t] = buildTunnels([{ ...straight(0, 500), cls: 2, dir: 1, name: 'River' }, { ...straight(500, 1000), cls: 2, dir: 1 }], [road(-300, 0), road(1000, 1300)], river);
  assert.ok(t); assert.equal(t.way, 1); assert.deepEqual(t.ends, [true, true]); assert.ok(t.s0 > 60 && t.s0 < 80);
  const mid = locate(t, 500, 0); assert.ok(mid.y + TUBE.H < -14, `roof at ${mid.y + TUBE.H}`); assert.ok(mid.under);
  for (let i = 1; i < t.y.length; i++) assert.ok(Math.abs(t.y[i] - t.y[i - 1]) / (t.s[i] - t.s[i - 1]) < 0.125, 'gentle grade');
  assert.ok(Math.abs(t.y[0] - 6) < 0.05, 'the open cut starts at road level'); assert.ok(6 - t.y[t.from] > 5);
});
test('through a hill the road stays level', () => { const g = (x) => 6 + 80 * Math.exp(-(((x - 500) / 200) ** 2)), [t] = buildTunnels([{ ...straight(0, 1000), cls: 1, dir: 0 }], [road(-200, 0, 0, 1), road(1000, 1200, 0, 1)], { ground: g, bed: () => null }); assert.ok(locate(t, 500, 0).y > -8); });
test('an underpass too short to get under is left alone', () => assert.equal(buildTunnels([{ ...straight(0, 41, 4), cls: 5, dir: 0 }], [road(-3, 0), road(41, 44)], { ground: () => 5, bed: () => null }).length, 0));
test('the open cut stops before a crossing street', () => { const c = approach([road(0, -100), { x: [-40, -40], z: [-50, 50], cls: 4, flag: 0 }], { x: 0, z: 0 }, -1, 0); const far = Math.min(...c.map((p) => p.x)); assert.ok(far > -34 && far < -30, String(far)); });
test('walls, roof, mouths and unloaded ends', () => {
  const [t] = buildTunnels([{ ...straight(0, 1000), cls: 2, dir: 1 }], [road(-300, 0)], river); assert.deepEqual(t.ends, [true, false]); const f = locate(t, 500, 0).y;
  const o = { x: 500, y: f + 9, z: 30, vx: 5, vy: 8, vz: 20 }; const r = confine(t, o, 0.6); assert.equal(r.state, 'in'); assert.ok(Math.abs(o.z) <= t.hw - 0.59 && o.y < f + TUBE.H && o.vz === 0 && o.vy === 0 && o.vx === 5);
  const e = { x: 1010, y: f + 1, z: 0, vx: 50, vy: 0, vz: 0 }; assert.equal(confine(t, e).state, 'end'); assert.ok(e.x <= 1000.1 && Math.abs(e.vx) < 1e-6);
  assert.equal(confine(t, { x: -90, y: 7, z: 0 }).state, 'out'); assert.equal(confine(t, { x: -20, y: 30, z: 0 }).state, 'out');
});
test('the ground is only cut where the tube breaks it', () => { const [t] = buildTunnels([{ ...straight(0, 1000), cls: 2, dir: 1 }], [road(-300, 0), road(1000, 1300)], river), c = groundCuts(t); assert.ok(c.length >= 2 && c.length <= 6, String(c.length)); assert.ok(c.every(([x]) => x < 60 || x > 940)); });
