import test from 'node:test';
import assert from 'node:assert/strict';
import { SECRETS, meets } from '../src/sim/secrets.js';
const at = (id) => SECRETS.find((s) => s.id === id);
test('secrets need the right place and the right condition', () => {
  const ev = at('everest'), base = { where: 'earth', lat: ev.lat, lon: ev.lon, alt: 8848, above: 2, ground: true };
  assert.equal(meets(ev, base), true);
  assert.equal(meets(ev, { ...base, ground: false }), false, 'flying over the top does not count');
  assert.equal(meets(ev, { ...base, lat: ev.lat + 0.5 }), false, 'too far away');
  const cd = at('challenger'); assert.equal(meets(cd, { where: 'earth', lat: cd.lat, lon: cd.lon, depth: 10 }), false); assert.equal(meets(cd, { where: 'earth', lat: cd.lat, lon: cd.lon, depth: 60 }), true);
  const tb = at('tranquility'); assert.equal(meets(tb, { where: 'moon', lat: 0.7, lon: 23.4, R: 1737.4, ground: true }), true); assert.equal(meets(tb, { where: 'earth', lat: 0.7, lon: 23.4, ground: true }), false);
  assert.ok(SECRETS.length >= 15 && SECRETS.every((s) => s.lore && s.hint));
});
