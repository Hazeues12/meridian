import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultState, exportCode, importCode } from '../src/core/save.js';
test('a save code carries progress to another device', async () => {
  const s = defaultState(); s.character.name = 'Ember'; s.character.archetype = 'pyre'; s.secrets = { everest: 1 }; s.skills = { pyre: { xp: 10, level: 3, points: 1, uses: [5, 0, 0], have: ['fa1'] } };
  const code = await exportCode(s); assert.match(code, /^M1Z?:/);
  const back = await importCode(code); assert.equal(back.character.name, 'Ember'); assert.equal(back.skills.pyre.level, 3); assert.equal(back.secrets.everest, 1);
  await assert.rejects(importCode('hello'), /not a Meridian save code/);
});
