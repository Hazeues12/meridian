import test from 'node:test'; import assert from 'node:assert/strict'; import zlib from 'node:zlib';
import { VectorTile } from '@mapbox/vector-tile'; import { PbfReader } from 'pbf';
import { writeTile } from '../src/data/mvt-write.js'; import { synthTile, zoomIn, fillHouses } from '../src/data/synth-tile.js'; import { heights, readIndex } from '../src/data/localmap.js';
import { decodeTile } from '../src/data/tiledecode.js'; import { coverClass } from '../src/data/local-cover.js'; import { COVER } from '../src/data/suburb-tile.js';
import { labelReach, pickLabels } from '../src/ui/placelabels.js'; import { slim } from '../tools/slim-tile.mjs';
const open = (b) => new VectorTile(new PbfReader(b)).layers, at = { lat: 40, lon: -74.5 }, z = 9, X = 150, Y = 192;
const coarse = writeTile({ transportation: [{ type: 2, props: { class: 'motorway', oneway: 1 }, geom: [[{ x: 0, y: 2048 }, { x: 4096, y: 2048 }]] }], water: [{ type: 3, props: { class: 'lake' }, geom: [[{ x: 1000, y: 1900 }, { x: 1040, y: 1900 }, { x: 1040, y: 2030 }, { x: 1000, y: 2030 }]] }], place: [{ type: 1, props: { class: 'town', name: 'Testham', rank: 9 }, geom: [[{ x: 1030, y: 2050 }]] }] });
const from = { z, x: X, y: Y, bytes: coarse }, tx = X * 32 + 8, ty = Y * 32 + 16; // the motorway runs along the top edge of row 16
test('vector tiles survive a write and a read', () => {
  const L = open(coarse); assert.equal(L.transportation.feature(0).properties.class, 'motorway'); assert.equal(L.transportation.feature(0).properties.oneway, 1); assert.deepEqual(L.transportation.feature(0).loadGeometry()[0].map((p) => [p.x, p.y]), [[0, 2048], [4096, 2048]]); assert.equal(L.water.feature(0).loadGeometry()[0].length, 5); assert.equal(writeTile({ a: [] }), null);
});
test('zooming in keeps real features in their true place', () => {
  const o = zoomIn(coarse, from, 14, tx, ty); assert.ok(o.transportation[0].geom[0].every((p) => p.y === 0)); assert.equal(o.place[0].props.name, 'Testham'); assert.deepEqual(o.place[0].geom[0][0], { x: (1030 - 1024) * 32, y: 64 });
});
test('a town of real density gets streets and houses, an empty desert nothing, and it is the same every time', () => {
  const town = synthTile(from, 14, tx, ty, () => 2400), again = synthTile(from, 14, tx, ty, () => 2400); assert.deepEqual(town, again);
  const T = decodeTile(town, tx, ty, 14, at); assert.ok(T.keys.length > 500 && T.keys.length <= 3600, `${T.keys.length} buildings`); assert.ok(T.arrays.r_class.length > 30);
  const country = decodeTile(synthTile(from, 14, tx, ty, () => 30), tx, ty, 14, at); assert.ok(country.keys.length < T.keys.length / 8); assert.equal(synthTile(null, 14, tx, ty, () => 0), null);
  const city = decodeTile(synthTile(from, 14, tx, ty, () => 20000), tx, ty, 14, at), mean = (a) => a.reduce((s, v) => s + v, 0) / a.length; assert.ok(mean(city.arrays.b_h) > mean(T.arrays.b_h) * 2, 'dense cities stand taller');
});
test('no estimated house stands in water or on a road', () => {
  const o = open(synthTile(from, 14, X * 32 + 7, Y * 32 + 15, () => 3000)), rings = []; for (let i = 0; i < o.water.length; i++) rings.push(...o.water.feature(i).loadGeometry());
  const inside = (x, y) => { let c = false; for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i].y > y) !== (r[j].y > y) && x < (r[j].x - r[i].x) * (y - r[i].y) / (r[j].y - r[i].y) + r[i].x) c = !c; return c; };
  let n = 0; for (let i = 0; i < o.building.length; i++) { const r = o.building.feature(i).loadGeometry()[0], cx = (r[0].x + r[2].x) / 2, cy = (r[0].y + r[2].y) / 2; if (inside(cx, cy)) n++; } assert.equal(n, 0);
});
test('streets join across the edge of two tiles', () => {
  const ends = (b, edge) => { const L = open(b).transportation, out = []; for (let i = 0; i < L.length; i++) if (L.feature(i).properties.class === 'minor') for (const r of L.feature(i).loadGeometry()) for (let k = 1; k < r.length; k++) if ((r[k - 1].x - edge) * (r[k].x - edge) <= 0 && r[k].x !== r[k - 1].x) out.push(r[k - 1].y + (edge - r[k - 1].x) / (r[k].x - r[k - 1].x) * (r[k].y - r[k - 1].y)); return out.filter((y) => y > 100 && y < 3990).sort((a, b) => a - b); };
  const a = ends(synthTile(null, 14, tx, ty, () => 2400), 4096), b = ends(synthTile(null, 14, tx + 1, ty, () => 2400), 0); assert.ok(a.length > 4); assert.equal(a.length, b.length); a.forEach((y, i) => assert.ok(Math.abs(y - b[i]) < 6, `${y} ${b[i]}`));
});
test('packed heights: one-metre steps by the sea, coarser on mountains', async () => {
  const want = new Int32Array(65536); for (let i = 0; i < 65536; i++) want[i] = i < 256 ? 3 : 24 + 10; const d = new Int32Array(65536); for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const v = (a, b) => (a < 0 || b < 0 ? 0 : want[b * 256 + a]); d[y * 256 + x] = v(x, y) - v(x - 1, y) - v(x, y - 1) + v(x - 1, y - 1); }
  const b = new Uint8Array(131072); d.forEach((v, i) => { const q = (v << 1) ^ (v >> 31); b[i] = q & 255; b[65536 + i] = q >> 8; }); const h = await heights(new Uint8Array([6, ...zlib.deflateSync(b)])); assert.equal(h[10], 3); assert.equal(h[5000], 84);
});
test('the index finds tiles and their place in a pack', () => {
  const u = Buffer.alloc(2 + 6 + 20); u.writeUInt16LE(1, 0); u[2] = 3; u[3] = 9; u.writeUInt32LE(2, 4); [[150, 192, 7, 500], [151, 192, 7, 90]].forEach(([x, y, p, n], i) => { const o = 8 + i * 10; u.writeUInt16LE(x, o); u.writeUInt16LE(y, o + 2); u.writeUInt16LE(p, o + 4); u.writeUInt32LE(n, o + 6); });
  const I = readIndex(new Uint8Array(u)); assert.deepEqual(I.get('vector/9').get(192 * 512 + 151), [7, 504, 90]);
});
test('ground cover from colour and population', () => { assert.equal(coverClass(30, 45, 28, 5), COVER.forest); assert.equal(coverClass(30, 45, 28, 5000), COVER.urban); assert.equal(coverClass(12, 25, 45, 0), COVER.none); assert.equal(coverClass(240, 244, 250, 0), COVER.snow); });
test('place names: none at street level, only cities from space, never on top of each other', () => {
  assert.equal(labelReach(100), null); assert.equal(labelReach(97000).rank, 0); assert.ok(labelReach(1600).rank >= 3);
  const p = pickLabels([{ x: 100, y: 100, rank: 1, pop: 0, d: 5, w: 60 }, { x: 120, y: 105, rank: 0, pop: 1, d: 9, w: 60 }, { x: 300, y: 100, rank: 3, pop: 0, d: 1, w: 60 }], 5); assert.deepEqual(p.map((q) => q.rank), [0, 3]);
});
test('the slimmer keeps roads and drops translations', () => { const b = writeTile({ transportation: [{ type: 2, props: { class: 'primary', 'name:de': 'x', layer: 1 }, geom: [[{ x: 0, y: 0 }, { x: 50, y: 50 }]] }], housenumber: [{ type: 1, props: { housenumber: '1' }, geom: [[{ x: 1, y: 1 }]] }] }), L = open(slim(b, 14)); assert.deepEqual(Object.keys(L), ['transportation']); assert.deepEqual({ ...L.transportation.feature(0).properties }, { class: 'primary', layer: 1 }); });
test('real streets without mapped houses get estimated ones, a mapped town is left alone', () => {
  const street = [], homes = []; for (let k = 1; k < 20; k++) { street.push([{ x: 0, y: k * 200 }, { x: 4096, y: k * 200 }]); for (let i = 1; i < 60; i++) homes.push({ type: 3, props: { render_height: 6 }, geom: [[{ x: i * 66, y: k * 200 + 50 }, { x: i * 66 + 24, y: k * 200 + 50 }, { x: i * 66 + 24, y: k * 200 + 74 }, { x: i * 66, y: k * 200 + 74 }]] }); }
  const bare = writeTile({ transportation: [{ type: 2, props: { class: 'minor' }, geom: street }] }), full = writeTile({ transportation: [{ type: 2, props: { class: 'minor' }, geom: street }], building: homes });
  const T = decodeTile(fillHouses(bare, 14, tx, ty, () => 2000), tx, ty, 14, at); assert.ok(T.keys.length > 900, `${T.keys.length}`); assert.equal(T.arrays.r_class.length, 19); assert.ok(fillHouses(full, 14, tx, ty, () => 800) === full); assert.ok(fillHouses(bare, 14, tx, ty, () => 0) === bare);
});
