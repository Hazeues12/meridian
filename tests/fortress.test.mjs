import test from 'node:test';
import assert from 'node:assert/strict';
import { Fortress } from '../src/sim/fortress.js';

const fresh = () => ({ built: false, resources: 0, parts: [], companion: { bond: 0, mood: 'curious' } });

test('founding needs fit ground and real coordinates, and can move', () => {
  const F = fresh(), f = new Fortress(F);
  assert.equal(f.found(40.7, -74.05, false), false); assert.equal(F.site, undefined);
  assert.equal(f.found(NaN, 1), false);
  assert.ok(f.found(40.7, -74.05)); assert.deepEqual(F.site, { lat: 40.7, lon: -74.05 });
  assert.ok(f.found(44.27, -71.3)); assert.equal(F.site.lat, 44.27);
});

test('each part gives its bonus', () => {
  const F = fresh(), f = new Fortress(F); F.resources = 1000;
  assert.deepEqual(f.bonuses(), { regen: 1, cost: 1, resources: 1, archive: false });
  for (const id of ['gym', 'lab', 'vault', 'archive']) assert.ok(f.build(id).ok);
  const b = f.bonuses(); assert.equal(b.regen, 1.3); assert.equal(b.cost, 0.85); assert.equal(b.resources, 1.25); assert.ok(b.archive);
  const r0 = F.resources; f.gather(8); assert.equal(F.resources - r0, 10);
  f.record({ type: 'fire', saved: 3 }); assert.equal(F.log.length, 1);
});

test('without an archive nothing is recorded', () => { const F = fresh(), f = new Fortress(F); f.record({ type: 'fire' }); assert.equal(F.log, undefined); });
