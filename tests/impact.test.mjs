import test from 'node:test';
import assert from 'node:assert/strict';
import { breach, impactDamage, wallResistance, BREACH_SPEED } from '../src/sim/impact.js';
import { buildingHp } from '../src/sim/damage.js';

const house = { h: 8, area: 120 }, office = { h: 40, area: 1500 }, tower = { h: 380, area: 4000 };
const pass = (b, v) => { // entry wall + exit wall, as the hero flies straight through
  const r = wallResistance(b.h, b.area), a = breach(v, r); if (!a.through) return { through: false, dmg: impactDamage(v, a.absorbed) };
  const e = breach(a.vAfter, r); return { through: e.through, vOut: e.vAfter, dmg: impactDamage(v, a.absorbed) + impactDamage(a.vAfter, e.absorbed) };
};
const share = (b, v) => pass(b, v).dmg / buildingHp(b.h, b.area);

test('slow bumps bounce off and do no damage', () => {
  assert.equal(breach(20, wallResistance(8, 120)).through, false);
  assert.equal(impactDamage(20, 0), 0);
  assert.equal(breach(BREACH_SPEED - 1, 1).through, false);
});

test('flying through a house at about 220 km/h goes through and damages it, but does not bring it down', () => {
  const r = pass(house, 62);
  assert.equal(r.through, true);
  assert.ok(r.vOut < 62 && r.vOut > 20, `came out at ${r.vOut} m/s`);
  const s = share(house, 62); assert.ok(s > 0.15 && s < 0.9, `house lost ${(s * 100).toFixed(0)}%`);
});

test('the same pass through an office block barely marks it', () => {
  assert.ok(share(office, 62) < 0.05);
});

test('supersonic flight levels a house and badly hurts an office block, but a skyscraper stands', () => {
  assert.ok(share(house, 400) >= 1, 'house');
  const o = share(office, 400); assert.ok(o > 0.3 && o < 1, `office ${(o * 100).toFixed(0)}%`);
  assert.ok(share(tower, 400) < 0.25, 'tower');
});

test('Mach 3 brings down an office block; a skyscraper needs more than one pass', () => {
  assert.ok(share(office, 1000) >= 1);
  const t = share(tower, 1000); assert.ok(t > 0.1 && t < 1, `tower ${(t * 100).toFixed(0)}%`);
});

test('heavier buildings bleed more speed, and fast passes lose relatively little', () => {
  assert.ok(pass(tower, 120).vOut < pass(house, 120).vOut);
  assert.ok(pass(office, 1000).vOut > 990);
});

test('junk input is safe', () => {
  for (const v of [NaN, -5, Infinity * 0, undefined]) { assert.equal(breach(v, 1000).through, false); assert.equal(impactDamage(v, NaN), 0); }
  assert.ok(Number.isFinite(wallResistance(NaN, undefined)));
});
