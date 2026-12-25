import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readNY, inNewYork } from '../src/data/ny-lots.js';
import { rowPlan, rowSeed, bays, wallsOf, glassTower, materialOf } from '../src/world/row-plan.js';
import { frontParts } from '../src/world/ny-front.js';
import { GameClock as Clock } from '../src/core/clock.js';
const file = (k) => { const b = fs.readFileSync(`public/street/ny/${k}.bin`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
test('the Greenwich Village file holds real lots and street trees inside its own tile', () => {
  const k = fs.readdirSync('public/street/ny').map((f) => f.slice(0, -4)).find((k) => { const [x, y] = k.split('-').map(Number), n = 2 ** 14; return x === Math.floor((-74.0042 + 180) / 360 * n) && y === Math.floor((1 - Math.asinh(Math.tan(40.7356 * Math.PI / 180)) / Math.PI) / 2 * n); });
  assert.ok(k); const [x, y] = k.split('-').map(Number), d = readNY(file(k), x, y); assert.ok(d.lots.length / 2 > 900 && d.trees.length / 2 > 1000);
  for (let i = 0; i < d.lots.length; i += 2) assert.ok(inNewYork(d.lots[i], d.lots[i + 1])); for (let i = 0; i < d.info.length; i += 5) assert.ok(d.info[i] <= 6 && d.info[i + 2] <= 7);
});
test('a row house plan fits its height and keeps one code for the wall and the built details', () => {
  for (let s = 0; s < 256; s += 5) for (const H of [6, 9.5, 14, 33, 90]) for (const kind of [0, 1, 2, 3, 4]) { const p = rowPlan({ kind, shop: s % 2, mat: 0, age: 1 + s % 5, floors: s % 9 }, H, s); assert.ok(Math.abs(p.low + p.n * p.fh + p.top - H) < 1e-6 && p.fh > 1); assert.ok(p.code < 65536 && p.look < 65536 && (p.code >> 7 & 127) === p.n && p.code >> 14 === p.stoop); assert.equal(materialOf({ kind, mat: 3 }, 0.5), 3); }
  assert.ok(rowSeed(40.7356, -74.0042) < 256); assert.equal(rowSeed(40.7356, -74.0042), rowSeed(40.7356, -74.0042));
});
test('old towers are masonry, new ones glass', () => { assert.ok(!glassTower({ kind: 4, age: 5 }, 200)); assert.ok(glassTower({ kind: 4, age: 7 }, 200)); assert.ok(!glassTower({ kind: 2, age: 6 }, 70)); assert.ok(!glassTower({ kind: 4, age: 7 }, 30)); });
test('a surveyed wall that steps down is one wall with two heights', () => {
  const q = (u0, u1, h) => [u0, 0, 0, u1, h, 0, u1, 0, 0, u0, 0, 0, u0, h, 0, u1, h, 0], { walls, of } = wallsOf(Float32Array.from([...q(0, 6, 12), ...q(6, 12, 4)])); assert.equal(walls.length, 1); assert.ok(of.every((v) => v === 0)); assert.ok(Math.abs(walls[0].L - 12) < 1e-6); const a = walls[0].topAt(2), b = walls[0].topAt(10); assert.deepEqual([a, b].map(Math.round).sort((x, y) => x - y), [4, 12]);
});
test('no cornice, sill or fire escape hangs where the wall is lower', () => {
  const p = rowPlan({ kind: 1, shop: 0, mat: 1, age: 4, floors: 5 }, 17, 40), out = [], e = { x: 0, z: 0, ux: 1, uz: 0, nx: 0, nz: -1, L: 11, y: 0, tall: 17, topAt: (u) => (u < 6 ? 17 : 6) }; frontParts(p, e, 17, 5, (k, x, y) => out.push([k, x, y])); assert.ok(out.length > 20);
  for (const [k, x, y] of out) if (k === 'box' && x > 6.5) assert.ok(y < 7, `${k} at ${x}, ${y}`); assert.ok(bays(p, 11).n >= 5);
});
test('a chosen season changes trees, not the weather, and the tropics stay green', () => { const c = Object.create(Clock.prototype); Object.defineProperty(c, 'dayOfYear', { value: 355 }); assert.ok(c.winter(41) > 0.95); c.season = 'autumn'; assert.ok(Math.abs(c.winter(41) - 0.44) < 0.01); assert.ok(c.winter(41, true) > 0.95); assert.equal(c.winter(5), 0); });
