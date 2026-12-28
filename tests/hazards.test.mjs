import test from 'node:test';
import assert from 'node:assert/strict';
import { Traffic } from '../src/sim/traffic.js';
import { greenAt } from '../src/world/suburbs.js';
import { LANDMARKS, footprint } from '../src/world/landmarks.js';
import { ragged, bowl, deepOf } from '../src/world/ground-break.js';
test('a driver brakes for a crater, waits, then turns round; one beside the road is ignored', () => {
  let turned = 0; const T = { hazards: [{ x: 0, z: -20, r: 4, y: 0 }], _place: (a, v, u, d) => { turned++; a.dir = d; } }, a = { x: 0, z: 0, y: 0, hx: 0, hz: -1, speed: 10, target: 10, v: 0, u: 0, dir: 1, id: 0 };
  Traffic.prototype._minding.call(T, a, 0.1); assert.ok(a.target < 10 && a.target > 0); a.z = -12; a.speed = 0; a.target = 10; for (let i = 0; i < 40; i++) Traffic.prototype._minding.call(T, a, 0.1); assert.equal(a.target, 0); assert.equal(turned, 1);
  const b = { ...a, x: 9, z: 0, target: 10, balked: 0 }; Traffic.prototype._minding.call(T, b, 0.1); assert.equal(b.target, 10);
});
test('no filler houses inside a mapped park', () => { const g = greenAt({ p_poly: [0, 1], p_ring: [0, 4], p_v: Float32Array.from([0, 0, 100, 0, 100, 100, 0, 100]), p_cls: [0] }); assert.equal(g(50, 50), true); assert.equal(g(150, 50), false); assert.equal(greenAt({})(1, 1), false); });
test('the red steps and the statue stand where they should', () => { const S = LANDMARKS.find((l) => l.id === 'red-steps'), top = S.parts.map((p) => p.y1); for (let i = 1; i < 9; i++) assert.ok(top[i] > top[i - 1]); assert.ok(footprint(S.parts[0]).every(([x, z]) => Math.hypot(x, z) < 16)); const L = LANDMARKS.find((l) => l.id === 'liberty'); assert.ok(Math.abs(Math.max(...L.parts.map((p) => p.y1)) - 93) < 1); });
test('a crater is deepest in the middle and level at its rim', () => { const R = 6, d = deepOf(R); assert.equal(bowl(R, R, d), 0); let last = Infinity; for (let r = 0; r < R; r += 0.5) { const v = bowl(r, R, d); assert.ok(v <= last && v > 0); last = v; } for (let a = 0; a < 6.3; a += 0.1) assert.ok(Math.abs(ragged(a, 2) - 1) < 0.17); });
