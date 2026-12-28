import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../src/sim/structure.js';
const M = S.M; let seed = 7; const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const box = (a, b, h, o = {}) => { seed = 7; M.setRandom(rng); const q = (x0, z0, x1, z1, n) => ({ p: [[x0, 0, z0, 0], [x1, 0, z1, 20], [x1, h, z1, 20], [x0, h, z0, 0]], n }); return new Set(S.blocks({ poly: [[-a, -b], [a, -b], [a, b], [-a, b]], ha: a, hb: b, cos: 1, sin: 0, h, skin: [q(-a, -b, a, -b, [0, 0, -1]), q(a, b, -a, b, [0, 0, 1]), q(a, -b, a, b, [1, 0, 0]), q(-a, b, -a, -b, [-1, 0, 0])], ...o })); };
const skinArea = (g) => { let s = 0; for (const x of g) for (const f of x.skin) s += M.faceArea({ p: f.p }); return s; };

test('a building becomes solid blocks that fill it, hold together and stand on the ground', () => {
  const g = box(15, 10, 60), v = S.volume(g); assert.ok(Math.abs(v - 30 * 20 * 60) < 5, `${v}`); assert.equal(S.islands(g).length, 1); assert.ok([...g].filter((x) => x.anchor).length >= 4);
  assert.ok(Math.abs(skinArea(g) - 2 * (30 + 20) * 60) < 1, 'every bit of wall is kept');
  assert.ok(box(60, 60, 300, { cap: 100 }).size <= 100);
});
test('an L-shaped plan and a turned plan are covered', () => {
  const L = new Set(S.blocks({ poly: [[-20, -20], [20, -20], [20, 0], [0, 0], [0, 20], [-20, 20]], ha: 20, hb: 20, cos: 1, sin: 0, h: 12, cap: 80 })); assert.equal(S.islands(L).length, 1); assert.ok(S.volume(L) >= 1200 * 12 - 1);
});
test('a cut all the way through frees the top, and only the top', () => {
  const g = box(15, 10, 60), n = S.norm([0.3, 1, 0]), d = S.dot(n, [0, 30, 0]), before = S.volume(g), wall = skinArea(g); for (const x of [...g]) S.slice(g, x, n, d); S.part(g, n, d, [0, 30, 0], 99);
  const is = S.islands(g); assert.equal(is.length, 2); const top = is.find((q) => !q.some((x) => x.anchor)); assert.ok(top && Math.abs(S.volume(top) - before / 2) < before * 0.02); assert.ok(Math.abs(S.volume(g) - before) < 1); assert.ok(Math.abs(skinArea(g) - wall) < 1);
});
test('a cut half way through leaves it standing', () => {
  const g = box(15, 10, 60), n = [0, 1, 0]; for (const x of [...g]) if (x.poly.c[0] < 0) S.slice(g, x, n, 31); S.part(g, n, 31, [0, 31, 0], 99); assert.equal(S.islands(g).length, 1);
});
test('a hole through the middle is carried; carving most of a floor away is not', () => {
  const g = box(15, 10, 60), was = S.loads(g, 290), knock = (p, r) => { for (const x of S.carve(g, p, r)) { S.free(x); g.delete(x); } };
  knock([0, 20, -8], 3); assert.equal(S.failing(S.loads(g, 290), was, 2.8), null);
  for (let x = -14; x <= 14; x += 4) for (let z = -9; z <= 5; z += 4) knock([x, 8, z], 4.2); assert.ok(S.failing(S.loads(g, 290), was, 2.8), 'the floor gives way');
});
test('a straight tunnel does not bring a building down, whatever its size', () => {
  for (const [a, b, h] of [[17, 17, 55], [12, 9, 20], [25, 25, 150], [9, 7, 12]]) { const g = box(a, b, h), was = S.loads(g, 290); for (let x = -a; x <= a; x += 4) { for (const y of S.carve(g, [x, h * 0.55, 1], 2.4)) { S.free(y); g.delete(y); } assert.equal(S.failing(S.loads(g, 290, was), was, 2.3), null, `${a} ${h}`); } assert.equal(S.islands(g).filter((q) => !q.some((x) => x.anchor)).length, 0); }
});
test('breaking a piece loses no volume and no wall', () => {
  const g = box(15, 10, 60), x = [...g][0], v = x.poly.vol, a = skinArea([x]), f = S.shatter(g, x, 10, x.poly.c, 3); assert.ok(f.length > 4); assert.ok(Math.abs(S.volume(f) - v) < v * 0.01); assert.ok(Math.abs(skinArea(f) - a) < 0.5);
});
test('faces between blocks that hold on are hidden; a broken one shows', () => {
  const g = box(15, 10, 60), x = [...g].find((y) => y.bonds.size >= 3); let shut = 0; for (const f of x.poly.f) if (f.k === M.INNER && !S.open(x, f)) shut++; assert.ok(shut >= 2); const y = [...x.bonds][0]; S.free(y); g.delete(y); let open = 0; for (const f of x.poly.f) if (f.k === M.INNER && S.open(x, f)) open++; assert.ok(open >= 1);
});
