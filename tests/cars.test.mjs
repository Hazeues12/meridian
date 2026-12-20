import test from 'node:test';
import assert from 'node:assert/strict';
import { CAR_MODELS, ARMORED, buildCarGeometry, pickCar, carName } from '../src/world/cars.js';

test('every car model builds a finite mesh of roughly its real size, standing on its wheels, facing -z', () => {
  for (const m of [...CAR_MODELS, ARMORED]) {
    const g = buildCarGeometry(m); g.computeBoundingBox(); const b = g.boundingBox;
    for (const v of g.attributes.position.array) assert.ok(Number.isFinite(v), m.id);
    assert.ok(Math.abs(b.max.z - b.min.z - m.L) < 0.2, `${m.id} length ${(b.max.z - b.min.z).toFixed(2)}`);
    assert.ok(Math.abs(b.min.y) < 0.02, `${m.id} wheels touch y=0 (min ${b.min.y.toFixed(3)})`);
    assert.ok(b.max.x - b.min.x < m.w + 0.15, `${m.id} width`); // tyres stick out a few cm, as on real cars
    assert.ok(g.attributes.color && g.attributes.normal, m.id);
    assert.ok(g.attributes.position.count < 2000, `${m.id} is light enough to draw hundreds`);
  }
});

test('traffic gets a realistic mix: mostly sedans and SUVs, white/black/grey paint most common, buses only on main roads', () => {
  const n = {}, paint = {}; let busOnSide = 0;
  for (let id = 1; id <= 4000; id++) { const c = pickCar(id, 2); n[c.model.id] = (n[c.model.id] || 0) + 1; paint[c.paint] = (paint[c.paint] || 0) + 1; if (pickCar(id, 5).model.id === 'bus') busOnSide++; }
  assert.ok(n.sedan + n.suv > 2000, JSON.stringify(n));
  assert.ok(n.bus > 0 && n.bus < 200);
  assert.equal(busOnSide, 0);
  const top = Object.entries(paint).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => +k);
  assert.ok(top.includes(0xeeeeea) && top.includes(0x16181d));
  assert.deepEqual(pickCar(77, 3), pickCar(77, 3), 'deterministic per car');
});

test('all makes are invented names', () => {
  const real = /ford|chevy|chevrolet|toyota|honda|tesla|dodge|ram|jeep|nissan|bmw|audi|mercedes|kia|hyundai|subaru|gmc|cadillac|lexus|volkswagen|vw|mazda/i;
  for (const m of [...CAR_MODELS, ARMORED]) assert.ok(!real.test(carName(m)), carName(m));
});
