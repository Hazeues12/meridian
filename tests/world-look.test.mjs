import test from 'node:test'; import assert from 'node:assert/strict';
import { ORTHO, orthoFor, orthoAt, orthoResult, NAIP_URL, merc } from '../src/data/ortho-sources.js';
import { canopyOf, crownsOf, canopyAt, treeChance, plantCrown } from '../src/data/canopy.js';
import { wallsAt, roofsAt, wallOf } from '../src/data/walls.js';
import { hazeOf } from '../src/data/aerial-batch.js';
import { wallColour } from '../src/world/citygeo.js';
import { NearPhoto, NEAR_BOX } from '../src/world/near-photo.js';

test('every aerial photo service has a credit, an outline and secure addresses', () => {
  assert.ok(ORTHO.length >= 30); assert.equal(new Set(ORTHO.map((s) => s.id)).size, ORTHO.length);
  for (const s of ORTHO) { assert.ok(s.credit.length > 4, s.id); assert.ok(s.rings.length, s.id + ' outline'); assert.match(s.url(17, 1000, 1000), /^https:\/\//, s.id); assert.doesNotMatch(s.url(17, 1000, 1000), /undefined|NaN|\{|api_?key|googleapis|google\.com/i, s.id); assert.ok(s.max >= 17 && s.gain > 0.5 && s.gain < 1.5); }
});
test('each country gets its own photos and places without open photos get none', () => {
  for (const [id, la, lo] of [['fr', 48.858, 2.294], ['jp', 35.66, 139.7], ['nl', 52.37, 4.9], ['ch', 47.377, 8.54], ['es', 40.4, -3.7], ['at', 48.2, 16.37], ['de-by', 48.137, 11.575], ['de-be', 52.516, 13.377], ['be-br', 50.847, 4.353], ['br-rio', -22.95, -43.2], ['au-nsw', -33.87, 151.2], ['uy', -34.9, -56.17], ['pt', 38.72, -9.14], ['fr', -20.88, 55.45]]) assert.equal(orthoAt(la, lo)?.id, id, `${la},${lo}`);
  for (const [la, lo] of [[51.5, -0.12], [40.7, -74], [37.56, 126.98], [30.05, 31.24], [22.28, 114.16], [0, -30]]) assert.equal(orthoAt(la, lo), null);
});
test('at a border both countries are asked, each cut to its outline; a dead service is rested', () => {
  const B = { north: 47.62, south: 47.53, west: 7.5, east: 7.66 }, q = orthoFor(B, 0).map((o) => o.source.id); assert.ok(['ch', 'fr', 'de-bw'].every((k) => q.includes(k)), q.join()); assert.ok(orthoFor(B, 0).every((o) => o.rings === null || o.rings.length));
  const P = { north: 48.87, south: 48.85, west: 2.33, east: 2.36 }; for (let i = 0; i < 3; i++) orthoResult('fr', false, 1000); assert.equal(orthoFor(P, 2000).length, 0); assert.equal(orthoFor(P, 400000)[0].source.id, 'fr'); orthoResult('fr', true);
});
test('map servers are asked for the right square of the world', () => {
  const u = ORTHO.find((s) => s.id === 'de-be').url(1, 1, 0), b = u.match(/BBOX=([^&]+)/)[1].split(',').map(Number); assert.ok(Math.abs(b[0]) < 1 && Math.abs(b[1]) < 1 && b[2] > 2.003e7 && b[3] > 2.003e7);
  const [x, y] = merc(25.77, -80.19); assert.ok(Math.abs(x + 8926711) < 60 && Math.abs(y - 2970000) < 5000); assert.match(NAIP_URL(0, 0, 1, 1, 8, 8), /size=8,8/);
});
const picture = (px, f) => { const d = new Uint8ClampedArray(px * px * 4); for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) { const c = f(x, y), o = (y * px + x) * 4; d.set([...c, 255], o); } return d; };
test('trees are found where a photo shows rough dark green, not on lawns, roofs or water', () => {
  const px = 120, d = picture(px, (x, y) => { const n = ((x * 7 + y * 13) % 11) * 4; if (x < 40) return [38 + n, 62 + n, 34 + n]; if (x < 80) return [118, 150, 88]; if (y < 60) return [172, 168, 160]; return [30, 50, 70]; });
  const c = canopyOf(d, px, 2); let wood = 0, rest = 0; for (let j = 2; j < 58; j++) for (let i = 2; i < 58; i++) { const v = c.a[j * c.n + i] > 110; if (i < 18) wood += v; else if (i > 22) rest += v; } assert.ok(wood > 700, 'wood ' + wood); assert.ok(rest < 40, 'rest ' + rest);
  const k = crownsOf(c); assert.ok(k.length / 3 > 40); for (let i = 0; i < k.length; i += 3) assert.ok(k[i] < 0.37); const g = { ...c, x0: 100, z0: 200, S: 480 }; assert.ok(canopyAt(g, 170, 400) > 0.42); assert.equal(canopyAt(g, 0, 0), -1);
});
test('the photo decides about trees, but bare winter woods stay woods', () => { assert.equal(treeChance(0.14, 5, -1), 0.14); assert.ok(treeChance(0, 7, 0.8) >= 0.9); assert.ok(treeChance(0.14, 5, 0.02) < 0.03); assert.equal(treeChance(0.92, 1, 0.02), 0.92); });
test('a crown over a street gets its trunk beside the street, or no tree', () => { const t = plantCrown(0, 0, 9, (x) => x > 2); assert.ok(t.x > 2 && t.h === 9); assert.equal(plantCrown(0, 0, 9, () => false), null); });
test('walls and roofs look like the place', () => {
  const mean = (p) => p.reduce((a, c) => a.map((v, i) => v + c[i] / p.length), [0, 0, 0]), warm = (p) => { const m = mean(p); return m[0] / (m[2] + 1); }, light = (p) => mean(p).reduce((a, b) => a + b) / 3;
  assert.ok(warm(wallsAt(51.5, -0.12)) > 1.4, 'London brick'); assert.ok(light(wallsAt(36.42, 25.43)) > light(wallsAt(51.5, -0.12)) * 1.6, 'Santorini is white'); assert.ok(warm(wallsAt(31.63, -7.99)) > 2, 'Marrakech is red'); assert.ok(light(wallsAt(25.77, -80.2)) > light(wallsAt(52.37, 4.9)), 'Miami is paler than Amsterdam');
  for (let la = -60; la <= 75; la += 7) for (let lo = -180; lo < 180; lo += 13) { const w = wallsAt(la, lo); assert.equal(w.length, 8); assert.ok(w.flat().every((v) => v >= 0 && v <= 255)); const r = roofsAt(la, lo); assert.ok(r === null || r.length === 8); assert.ok(wallOf(w, 0.99, 0.99).every((v) => v <= 235)); }
});
test('a building keeps its own mapped colour before any palette', () => { const I = { col: [0xff0000, 0] }, red = wallColour(I, 0, 5, 10, null, null, 1, wallsAt(51.5, 0)); assert.ok(red[0] > red[1] * 4); assert.deepEqual(wallColour(I, 1, 5, 10, null, null, 1, wallsAt(51.5, 0)), wallColour(I, 1, 5, 10, null, null, 1, wallsAt(51.5, 0))); });
test('haze is measured on hazy photos only', () => { const clear = picture(20, (x) => [x * 10, x * 10, x * 10]), hazy = picture(20, (x) => [60 + x * 8, 90 + x * 7, 110 + x * 6]); assert.equal(hazeOf(clear), null); const h = hazeOf(hazy); assert.ok(h[2] > h[0] && h[0] > 20); });
test('the near photo follows the hero, waits while he is fast or high, and clears on a new frame', async () => {
  const asked = []; const n = new NearPhoto(async (j) => { asked.push(j); throw Error('none'); }, () => 'us'); n.update(0.1, 0, 0, 2000, 0); n.update(0.1, 0, 0, 10, 300); assert.equal(asked.length, 0); n.update(0.1, 0, 0, 10, 0); assert.equal(asked.length, 1); assert.equal(asked[0].x0, -256); await new Promise((r) => setTimeout(r, 0)); n.update(0.1, 0, 0, 10, 0); assert.equal(asked.length, 1, 'waits after a failure'); n.clear(); assert.equal(NEAR_BOX.value.w, 0);
});

test('a rebuilt block keeps its roof photo, one arriving late goes to the new block, and a dropped block frees it', async () => {
  const { City } = await import('../src/world/city.js'); const shut = [], mk = (n) => ({ n, bMesh: { material: 'plain' }, detail: 0, group: { traverse() {}, children: [] } }), photo = (n) => ({ width: 8, close: () => shut.push(n) });
  const f = { group: { add() {}, remove() {} }, stats: { cells: 0 }, renderVersion: 0, falling: [], index: { alive: {} }, matB: 'plain', _wearRoof(m, roof) { m.material = roof; } }; for (const k of ['_publishCell', '_dropCell', '_putRoof', '_roofPhoto']) f[k] = City.prototype[k]; f.matB = { dispose() {} };
  let give; f.roofJob = () => new Promise((r) => (give = r)); const rec = { b: { x0: 0, z0: 0, x1: 10, z1: 10 }, cell: null }, a = mk('a'), b = mk('b'), c = mk('c'); for (const q of [a, b, c]) q.bMesh.material = f.matB; f._wearRoof = (m, roof) => { m.roof = roof; };
  f._publishCell(rec, a); f._roofPhoto(rec); f._publishCell(rec, b); give(photo('one')); await new Promise((r) => setTimeout(r, 0)); assert.ok(b.roofTex, 'the new block got the late photo'); assert.equal(f.roofBusy, 0);
  f._publishCell(rec, c); assert.equal(c.roofTex, b.roofTex ?? c.roofTex); assert.ok(c.bMesh.roof); assert.deepEqual(shut, []); f._dropCell(rec); assert.deepEqual(shut, ['one']);
});
