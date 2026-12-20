import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readPack } from '../src/data/pack.js';
import { HeightField } from '../src/world/heightfield.js';

const world = readPack(fs.readFileSync(new URL('../data/world.pack', import.meta.url)));
const nyc = readPack(fs.readFileSync(new URL('../data/nyc.pack', import.meta.url)));
const hf = new HeightField(world, nyc);

test('Himalaya relief and Mariana depth', () => {
  let best = -1e9, worst = 1e9;
  for (let la = 27; la <= 29; la += 0.2) for (let lo = 86; lo <= 88; lo += 0.2) best = Math.max(best, hf.heightAt(la, lo));
  for (let la = 10.5; la <= 12.5; la += 0.2) for (let lo = 141.5; lo <= 143.5; lo += 0.2) worst = Math.min(worst, hf.heightAt(la, lo));
  assert.ok(best > 5000, String(best));
  assert.ok(worst < -4000, String(worst));
});
test('ocean is not above sea level; mid-Atlantic is not land', () => {
  assert.ok(hf.heightAt(0, -30) <= 0);
  assert.equal(hf.isLand(0, -30), false);
});
test('Manhattan midtown is land at modest elevation; Hudson is below zero', () => {
  const h = hf.heightAt(40.7549, -73.984);
  assert.ok(h > 0 && h < 40, String(h));
  assert.ok(hf.heightAt(40.76, -74.01) < 0);
  assert.equal(hf.isLand(40.7549, -73.984), true);
  assert.equal(hf.isLand(40.76, -74.01), false);
});
test('poles and antimeridian are finite and continuous', () => {
  for (const [la, lo] of [[89.99, 179.99], [-89.99, -179.99], [90, 0], [-90, 0], [0, 180], [0, -180], [45, 540]]) {
    assert.ok(Number.isFinite(hf.heightAt(la, lo)), `${la},${lo}`);
  }
  assert.ok(Math.abs(hf.heightAt(0, 180) - hf.heightAt(0, -180)) < 1);
  assert.ok(Math.abs(hf.heightAt(10, 179.99) - hf.heightAt(10, -179.99)) < 30);
});
test('nycBlend: 1 inside, 0 outside, partial near the edge', () => {
  assert.equal(hf.nycBlend(40.758, -73.9855), 1);
  assert.equal(hf.nycBlend(51.5, -0.12), 0);
  const edge = hf.nycBlend(40.7, -74.0495);
  assert.ok(edge > 0 && edge < 1, String(edge));
});
test('no cliff at the NYC edge (blend seam under 40 m)', () => {
  let maxStep = 0;
  for (let lo = -74.07; lo < -74.03; lo += 0.001) maxStep = Math.max(maxStep, Math.abs(hf.heightAt(40.75, lo + 0.001) - hf.heightAt(40.75, lo)));
  assert.ok(maxStep < 40, String(maxStep));
});
