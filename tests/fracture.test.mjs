import test from 'node:test';
import assert from 'node:assert/strict';
import { voronoiCells, polyVolume, boxFaces, clipConvex, fragmentCount } from '../src/sim/fracture.js';

const rng = (s => () => ((s = (s * 16807) % 2147483647) / 2147483647))(42);

test('a box is a closed solid of the right volume, and clipping it in half halves it', () => {
  assert.ok(Math.abs(polyVolume(boxFaces([2, 1, 3])) - 48) < 1e-9);
  const half = clipConvex(boxFaces([2, 1, 3]), [1, 0, 0], 0);
  assert.ok(Math.abs(polyVolume(half) - 24) < 1e-6);
  assert.equal(half.filter((f) => !f.outer).length, 1, 'the cut adds one new broken face');
});

test('Voronoi cells fill the box exactly, with no gaps or overlaps', () => {
  const h = [9, 1.7, 7], cells = voronoiCells(h, 10, [8, 0, 0], rng);
  assert.ok(cells.length >= 8);
  const total = cells.reduce((s, c) => s + c.volume, 0), box = 8 * h[0] * h[1] * h[2];
  assert.ok(Math.abs(total - box) / box < 1e-6, `cells ${total.toFixed(2)} vs box ${box.toFixed(2)}`);
  for (const c of cells) { assert.ok(c.faces.some((f) => !f.outer), 'every piece has a broken face'); for (let k = 0; k < 3; k++) assert.ok(c.half[k] <= h[k] + 1e-9); }
});

test('pieces are smaller near the impact point', () => {
  const h = [10, 2, 10]; let near = 0, far = 0, nn = 0, nf = 0;
  for (let t = 0; t < 20; t++) for (const c of voronoiCells(h, 12, [9, 0, 9], rng)) { const d = Math.hypot(c.centre[0] - 9, c.centre[2] - 9); if (d < 8) { near += c.volume; nn++; } else if (d > 14) { far += c.volume; nf++; } }
  assert.ok(near / nn < far / nf, `near ${(near / nn).toFixed(1)} m3, far ${(far / nf).toFixed(1)} m3`);
});

test('fragment count grows with the blow and is capped', () => {
  assert.equal(fragmentCount(1e3, 1e5, 60), 3);
  assert.ok(fragmentCount(6e7, 1e5, 60) > fragmentCount(1e7, 1e5, 60));
  assert.equal(fragmentCount(1e15, 1e3, 60), 14);
});

test('duplicate seeds in a tiny fragment cannot crash the physics tick', () => {
  const h = [.08, .09, .07], hit = [.2, .4, .4];
  // Clamped corner and repeated random numbers exhaust the retry budget.
  assert.deepEqual(voronoiCells(h, 14, null, () => .5), []);
  const cells = voronoiCells(h, 14, hit, () => .5);
  assert.equal(cells.length, 2, 'split on the two actual seeds, not fourteen requested seeds');
  assert.ok(cells.every(c => c.volume > 0 && c.centre.every(Number.isFinite)));
  assert.ok(Math.abs(cells.reduce((sum, c) => sum + c.volume, 0) - 8 * h[0] * h[1] * h[2]) < 1e-9);
});

test('a hit beyond the corner still splits with an ordinary random generator', () => {
  const h = [.14, .18, .16];
  const cells = voronoiCells(h, 14, [1, 1, 1], rng);
  assert.ok(cells.length >= 5);
  assert.ok(Math.abs(cells.reduce((sum, c) => sum + c.volume, 0) - 8 * h[0] * h[1] * h[2]) < 1e-9);
});
