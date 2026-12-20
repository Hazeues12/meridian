import test from 'node:test';
import assert from 'node:assert/strict';
import { applyDamage, buildingHp, heatDose, thresholds, DamageModel } from '../src/sim/damage.js';

test('applyDamage never goes below 0 and armor 1 blocks everything', () => {
  assert.equal(applyDamage(10, 999), 0);
  assert.equal(applyDamage(10, 5, 1), 10);
  assert.equal(applyDamage(10, -50), 10);
  assert.equal(applyDamage(10, NaN), 10);
  assert.equal(applyDamage(10, 4, 0.5), 8);
});
test('buildingHp grows with height and footprint', () => {
  assert.ok(buildingHp(8, 120) < buildingHp(40, 120));
  assert.ok(buildingHp(40, 120) < buildingHp(40, 2000));
  assert.ok(buildingHp(NaN, NaN) > 0);
});
test('heatDose decreases with distance and scales with time', () => {
  assert.ok(heatDose(0, 1) > heatDose(5, 1));
  assert.ok(heatDose(5, 1) > heatDose(50, 1));
  assert.equal(heatDose(3, 0), 0);
  assert.ok(Math.abs(heatDose(3, 2) - 2 * heatDose(3, 1)) < 1e-9);
});
test('DamageModel: ok -> burning -> collapsed exactly once', () => {
  const index = { vo: Uint32Array.from([0]), vn: Uint16Array.from([4]), xz: Float32Array.from([0, 0, 10, 0, 10, 10, 0, 10]), base: Float32Array.from([0]), top: Float32Array.from([20]), bb: Float32Array.from([0, 0, 10, 10]), alive: Uint8Array.from([1]) };
  const hits = [];
  const m = new DamageModel(index, (info) => { hits.push(info); index.alive[info.id] = 0; });
  const max = m.maxHp(0);
  assert.equal(m.damage(0, max * 0.2), 'ok');
  assert.equal(m.damage(0, max * 0.4), 'burning');
  assert.equal(m.damage(0, max), 'collapsed');
  assert.equal(m.damage(0, max), 'gone');
  assert.equal(hits.length, 1);
  assert.equal(hits[0].area, 100);
  assert.equal(thresholds.collapsed, 0);
});
