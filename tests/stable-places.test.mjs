import test from 'node:test'; import assert from 'node:assert/strict';
import { Frame } from '../src/core/geo.js'; import { PlantGrid, spot } from '../src/world/plant-grid.js'; import { TREE_STEP } from '../src/world/forest.js';
import { boxesOf, inferHouses } from '../src/data/suburb-tile.js'; import { writeTile } from '../src/data/mvt-write.js';

const A = new Frame(26.6, -81.9), B = new Frame(27.3, -81.2); // the game moves its origin like this during a long flight
const near = (p, q, m) => assert.ok(Math.hypot((p.lat - q.lat) * 111320, (p.lon - q.lon) * 111320 * Math.cos(p.lat * Math.PI / 180)) < m, JSON.stringify([p, q]));

test('a tree spot is the same place on Earth from every local origin', () => {
  for (const S of TREE_STEP) { const a = new PlantGrid(A, S), b = new PlantGrid(B, S), c = A.toLocal(27, -81.5), d = B.toLocal(27, -81.5), ja = a.row(c.z), ia = a.col(c.x, ja);
    assert.deepEqual([ia, ja], [b.col(d.x, b.row(d.z)), b.row(d.z)]);
    for (let j = -40; j < 40; j++) for (let i = -40; i < 40; i += 7) near(A.toLL(...a.at(ia + i, ja + j)), B.toLL(...b.at(ia + i, ja + j)), 0.02); }
});
test('spots are evenly spread, and columns stay about one step apart from the equator to the far north', () => {
  let s = 0; const n = 20000, bins = new Array(10).fill(0); for (let i = 0; i < n; i++) { const v = spot(-912345 + i, 334455, 3); s += v; bins[Math.floor(v * 10)]++; } assert.ok(Math.abs(s / n - 0.5) < 0.01); assert.ok(bins.every((b) => Math.abs(b - n / 10) < 200), bins.join());
  for (const lat of [0.1, 35, -44, 69]) { const f = new Frame(lat, 12), g = new PlantGrid(f, 10), j = g.row(0), i = g.col(0, j); let w = 0; for (let k = 0; k < 200; k++) w += g.at(i + k + 1, j)[0] - g.at(i + k, j)[0]; assert.ok(Math.abs(w / 200 - 10) < 0.3, lat + ' ' + w / 200); }
});
test('a far clump stands exactly on one of the trees it stands for', () => {
  const g = new PlantGrid(A, 12); for (const k of [3, 6]) for (let a = -9000; a < -8990; a++) { const [i, j] = g.lead(a, 777, k); assert.ok(i >= a * k && i < a * k + k && j >= 777 * k && j < 777 * k + k); }
});
test('guessed house heights, paint and thinning do not change with the origin', () => {
  const sq = (x, y, s) => [[x, y], [x + s, y], [x + s, y + s], [x, y + s], [x, y]].map(([u, v]) => ({ x: u, y: v })), feats = []; for (let i = 0; i < 400; i++) feats.push({ type: 3, props: { a: 1 }, geom: [sq(60 + (i % 20) * 190, 60 + Math.floor(i / 20) * 190, 14 + i % 9)] });
  const buf = writeTile({ building: feats }), z = 14, x = 4465, y = 6943;
  for (const cap of [9000, 150]) { const a = boxesOf(buf, x, y, z, { lat: A.lat0, lon: A.lon0 }, cap), b = boxesOf(buf, x, y, z, { lat: B.lat0, lon: B.lon0 }, cap); assert.ok(a.big.length >= 150); assert.equal(a.big.length, b.big.length); assert.deepEqual(a.tone, b.tone);
    for (let i = 0; i < a.big.length; i++) { assert.ok(Math.abs(a.box[i * 6 + 5] - b.box[i * 6 + 5]) < 1e-3); near(A.toLL(a.box[i * 6], a.box[i * 6 + 1]), B.toLL(b.box[i * 6], b.box[i * 6 + 1]), 0.6); } }
});
test('estimated homes come back the same', () => {
  const road = (F) => { const v = [[27, -81.5], [27, -81.494], [27.004, -81.494]].flatMap(([la, lo]) => { const p = F.toLocal(la, lo); return [p.x, p.z]; }); return { r_class: Uint8Array.of(4), r_flag: Uint8Array.of(0), r_vstart: Uint32Array.of(0, 3), r_v: Float64Array.from(v) }; }, yes = () => true;
  const a = inferHouses(road(A), yes, yes, 1500, [], 99), b = inferHouses(road(B), yes, yes, 1500, [], 99); assert.ok(a.keys.length > 40); assert.ok(Math.abs(a.keys.length - b.keys.length) <= 2); let same = 0; for (let i = 0; i < Math.min(a.keys.length, 30); i++) same += a.arrays.b_h[i] === b.arrays.b_h[i]; assert.equal(same, 30);
});
