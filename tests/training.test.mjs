import test from 'node:test';
import assert from 'node:assert/strict';
import { stepsFor } from '../src/sim/training.js';
import { ARCHETYPES, ensureCharacter } from '../src/hero/archetypes.js';
import { InputMap } from '../src/core/input.js';
test('every hero has a five-step first outing using its own powers', () => {
  for (const a of ARCHETYPES) { const s = stepsFor(a); assert.equal(s.length, 5); assert.match(s[1].text, new RegExp(a.labels.primary)); assert.match(s[2].text, new RegExp(a.labels.secondary)); }
});
test('the creator keeps skin, hair, build and height in range', () => {
  const c = ensureCharacter({ archetype: 'colossus', build: 'heavy', height: 5, skin: 0x6e4428 });
  assert.equal(c.build, 'heavy'); assert.equal(c.height, 1.12); assert.equal(c.skin, 0x6e4428);
  assert.equal(ensureCharacter({ build: 'blob' }).build, 'athletic');
});
test('key bindings are swaps', () => {
  const m = new InputMap(null); m.setBinds({ KeyF: 'KeyG', KeyG: 'KeyF' });
  assert.equal(m.remap.KeyG, 'KeyF'); assert.equal(m.remap.KeyF, 'KeyG');
});
test('space: some heroes can, some cannot, each with its own way', () => {
  const can = ARCHETYPES.filter((a) => a.space.can).map((a) => a.id).sort(), cant = ARCHETYPES.filter((a) => !a.space.can).map((a) => a.id).sort();
  assert.deepEqual(can, ['arcanist', 'bastion', 'blink', 'fulcrum', 'kaida', 'kinetic', 'paragon', 'pyre']); assert.deepEqual(cant, ['arclight', 'colossus', 'echo', 'minim', 'nightjar', 'rime', 'tidecaller', 'umbra', 'veil', 'velocity', 'verdant', 'weaver', 'wildform']);
  for (const a of ARCHETYPES) assert.ok(a.space.how.length > 20);
});
