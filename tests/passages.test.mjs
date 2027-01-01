import test from 'node:test'; import assert from 'node:assert/strict';
import { openPassages, inside } from '../src/world/passages.js'; import { BuildingIndex } from '../src/sim/buildings.js'; import { snapshotBuildings } from '../src/world/city-mesh-client.js'; import { placeId } from '../src/world/citygeo.js'; import { Frame } from '../src/core/geo.js';
const box = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
function tile(houses, roads) { const A = [], h = [], m = [], n = [], v = [], keys = []; for (const [r, H, M = 0] of houses) { let [x, z] = r[0]; A.push(x * 10, z * 10); for (const q of r) { v.push((q[0] - x) * 10, (q[1] - z) * 10); [x, z] = q; } n.push(r.length); h.push(H * 10); m.push(M * 10); keys.push(`1.0,2.0,${H * 10},${M * 10}`); } const vs = [0], rv = []; for (const [pts] of roads) { rv.push(...pts.flat()); vs.push(rv.length / 2); }
  return { keys, stats: { buildings: n.length }, arrays: { b_anchor: Int32Array.from(A), b_h: Uint16Array.from(h), b_minh: Uint16Array.from(m), b_col: Uint32Array.from(n.map((_, i) => i + 7)), b_n: Uint8Array.from(n), b_v: Int16Array.from(v), r_class: Uint8Array.from(roads.map((r) => r[1] ?? 5)), r_flag: Uint8Array.from(roads.map((r) => r[2] ?? 0)), r_vstart: Uint32Array.from(vs), r_v: Float32Array.from(rv) } }; }
const index = (t) => new BuildingIndex(t, () => 0), through = [[-40, 0], [40, 0]];
test('a street through a tall block becomes a gateway: open below, storeys above, walls either side', () => {
  const t = tile([[box(-10, -30, 10, 30), 40]], [[through]]), o = openPassages(t, null), I = index(o); assert.equal(I.containsAt(0, 1.5, 0), -1); assert.ok(I.containsAt(0, 12, 0) >= 0); assert.ok(I.containsAt(0, 1.5, 20) >= 0); assert.ok(I.containsAt(0, 1.5, -20) >= 0); assert.equal(o.keys[0], t.keys[0]); assert.equal(new Set(o.keys).size, o.keys.length); assert.equal(index(t).containsAt(0, 1.5, 0), 0, 'the source is untouched');
  const f = new Frame(40, -74); const ids = [0, 1, 2]; assert.equal(new Set(ids.map((i) => placeId(I, i, f))).size, 1, 'painted as one building'); const s = snapshotBuildings(I, [...I.blocks][0], ids); assert.equal(new Set(s.ids.map((i) => placeId(s.index, i, f))).size, 1); assert.equal(I.col[2], I.col[0]);
});
test('a raised road opens the block at its own height and what stands under it stays', () => {
  const o = openPassages(tile([[box(-10, -30, 10, 30), 40]], [[through, 1, 1]]), Float32Array.of(9, 9)), I = index(o); assert.equal(I.containsAt(0, 10.5, 0), -1); assert.ok(I.containsAt(0, 3, 0) >= 0); assert.ok(I.containsAt(0, 25, 0) >= 0);
});
test('left alone: tunnels, railways, roads over the roof or under a raised part, garage ramps, streets beside a wall', () => {
  const b = [[box(-10, -30, 10, 30), 12]]; for (const [h, r, y] of [[b, [through, 5, 2]], [b, [through, 8, 0]], [b, [through, 1, 1], Float32Array.of(20, 20)], [[[box(-10, -30, 10, 30), 40, 8]], [through]], [b, [[[-40, 0], [0, 0]]]], [b, [[[-40, 31], [40, 31]]]]]) { const t = tile(h, [r]); assert.equal(openPassages(t, y ?? null), t); }
});
test('a hall wholly under a bridge is lowered to fit beneath the ramp, never through it', () => {
  const o = openPassages(tile([[box(-30, -5, 30, 5), 9]], [[[[-60, 0], [-30, 0], [0, 0], [30, 0], [60, 0]], 1, 1]]), Float32Array.of(4, 6, 8, 10, 12)), I = index(o); for (let x = -29; x < 30; x += 3) assert.equal(I.containsAt(x, 6 + (x + 30) / 15 + 0.2, 0), -1); assert.ok(I.containsAt(20, 3, 0) >= 0);
});
test('a road over the corner of a house trims it without leaving anything in the air', () => {
  const o = openPassages(tile([[box(-10, -2, 10, 30), 30]], [[through]]), null), I = index(o); assert.equal(o.keys.length, 1); assert.equal(I.containsAt(0, 20, 0), -1); assert.ok(I.containsAt(0, 20, 20) >= 0);
});
test('two streets that meet inside a block both get out', () => {
  const o = openPassages(tile([[box(-20, -20, 20, 20), 40]], [[[[-40, 0], [0, 0]]], [[[0, 0], [0, 40]]]]), null), I = index(o); assert.equal(I.containsAt(-10, 1, 0), -1); assert.equal(I.containsAt(0, 1, 10), -1); assert.ok(I.containsAt(12, 1, -12) >= 0);
});
test('where a line runs inside a wall is exact, holes excluded', () => { assert.deepEqual(inside([0, 0, 10, 0, 10, 10, 0, 10], [], -10, 5, 30, 5).map((q) => q.map(Number)), [[0.25, 0.5, 1, 1]]); assert.equal(inside([0, 0, 10, 0, 10, 10, 0, 10], [[4, 4, 6, 4, 6, 6, 4, 6]], -10, 5, 30, 5).length, 2); });
