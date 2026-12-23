import test from 'node:test';
import assert from 'node:assert/strict';
import { Trains } from '../src/world/trains.js';
const line = { kind: 1, x: [-500, 500], y: [0, 0], z: [0, 0], s: [0, 1000], L: 1000 };
const world = (fs, v = 0) => { const T = Object.create(Trains.prototype), t = { kind: 1, n: 1, line, s: 500, dir: 1, v }; T.g = { fs, bus: { emit: (n) => (T.hit = n) }, ui: {}, fx: {} }; T.near = 0; T.riding = null; T.rail = { trains: [t], car: (_, i, at) => { at[0] = 0; at[1] = 0; at[2] = 0; at[3] = 0; at[4] = 0; return true; } }; return [T, t]; };
test('flying fast into the side of a train stops you there and makes it brake', () => {
  const fs = { x: 0, y: 2, z: -12, vx: 0, vy: 0, vz: 900 }, [T, t] = world(fs); T._solid(1 / 60); fs.z += 15; T._solid(1 / 60);
  assert.ok(fs.z < -1.5 && fs.z > -3, 'stopped at the wall, z ' + fs.z); assert.ok(Math.abs(fs.vz) < 1e-6); assert.equal(T.hit, 'train:hit'); assert.ok(t.jolt > 0);
});
test('coming down on the roof you ride along', () => { const fs = { x: 0, y: 4.8, z: 0, vx: 0, vy: -3, vz: 0 }, [T] = world(fs, 20); T._solid(0.05); assert.ok(fs.y > 5 && fs.grounded && fs.vy === 0); assert.ok(Math.abs(fs.x - 1) < 1e-6); });
test('passing over or beside a train does nothing', () => { for (const [y, z] of [[9, 0], [2, 4]]) { const fs = { x: 0, y, z, vx: 5, vy: 0, vz: 0 }, [T] = world(fs); T._solid(1 / 60); assert.deepEqual([fs.x, fs.y, fs.z, fs.vx], [0, y, z, 5]); } });
