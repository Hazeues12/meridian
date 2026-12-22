import test from 'node:test';
import assert from 'node:assert/strict';
import { CAR_MODELS, ARMORED, buildCarGeometry, pickCar, carName } from '../src/world/cars.js';

test('every car model builds a finite mesh of roughly its real size, standing on its wheels, facing -z', () => {
  for (const m of [...CAR_MODELS, ARMORED]) {
    const { body, wheels } = buildCarGeometry(m); const g = body; g.computeBoundingBox(); wheels.computeBoundingBox(); const b = g.boundingBox.clone().union(wheels.boundingBox);
    for (const v of g.attributes.position.array) assert.ok(Number.isFinite(v), m.id);
    assert.ok(Math.abs(b.max.z - b.min.z - m.L) < 0.2, `${m.id} length ${(b.max.z - b.min.z).toFixed(2)}`);
    assert.ok(Math.abs(b.min.y) < 0.02, `${m.id} wheels touch y=0 (min ${b.min.y.toFixed(3)})`);
    assert.ok(b.max.x - b.min.x < m.w + 0.4, `${m.id} width`); // mirrors and tyres stick out, as on real cars
    assert.ok(g.attributes.color && g.attributes.normal, m.id);
    assert.ok(g.attributes.position.count + wheels.attributes.position.count < 4000, `${m.id} is light enough to draw hundreds`);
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

import { buildPersonParts, lookOf, SKIN } from '../src/world/people.js';
test('people: parts are light, a person is about 1.7 m tall standing on y=0, and looks vary', () => {
  const P = buildPersonParts();
  for (const [k, g] of Object.entries(P)) if (g.attributes) { for (const v of g.attributes.position.array) assert.ok(Number.isFinite(v), k); assert.ok(g.attributes.position.count < 1500, k); }
  P.head.computeBoundingBox(); assert.ok(P.head.boundingBox.max.y > 1.65 && P.head.boundingBox.max.y < 1.8);
  P.leg.computeBoundingBox(); assert.ok(Math.abs(P.hip[1] + P.leg.boundingBox.min.y) < 0.03, 'feet reach the ground');
  const skins = new Set(), tops = new Set(); for (let id = 1; id < 400; id++) { const l = lookOf(id); skins.add(l.skin); tops.add(l.top); assert.ok(l.scale > 0.89 && l.scale < 1.09); }
  assert.equal(skins.size, SKIN.length, 'every skin tone appears'); assert.ok(tops.size >= 8);
});

import { buildPeople, buildFarPerson, VAR } from '../src/world/people.js'; import { quiet } from '../src/world/crowd-far.js';
test('people: one jointed body with a light copy; children are smaller, and every hairstyle and outfit appears', () => {
  const near = buildPeople(0), far = buildPeople(1), walker = buildFarPerson(), tris = (g) => g.index.count / 3; assert.ok(tris(near) < 3000 && tris(far) < 520 && tris(walker) < 130, [near, far, walker].map(tris).join());
  for (const g of [near, far, walker]) { g.computeBoundingBox(); assert.ok(Math.abs(g.boundingBox.min.y) < 0.01 && g.boundingBox.max.y > 1.7 && g.boundingBox.max.y < 1.85); for (const v of g.attributes.position.array) assert.ok(Number.isFinite(v)); }
  const hair = new Set(); let skirt = 0, coat = 0, pack = 0; for (let i = 0; i < 600; i++) { const l = lookOf(i); hair.add(l.flags & 7); skirt += l.flags >> 3 & 1; coat += l.flags >> 4 & 1; pack += l.flags >> 5 & 1; } for (const k of ['short', 'long', 'bun', 'curls', 'cap']) assert.ok(hair.has(VAR[k]), k); assert.ok(skirt > 30 && coat > 100 && pack > 40);
  assert.ok(lookOf(9, 6).scale < 0.75 && lookOf(9, 6).kid && lookOf(9, 80).old); assert.deepEqual(lookOf(12), lookOf(12));
});
test('distant crowds: packed downtown, quiet in the suburbs', () => { assert.ok(quiet(0.44) > 0.4); assert.ok(quiet(0.18) < 0.03); assert.equal(quiet(0), 0); });
