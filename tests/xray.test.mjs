import test from 'node:test';
import assert from 'node:assert/strict';
import { occupancy } from '../src/world/xrayview.js';

test('offices fill by day and empty at night; homes the other way round', () => {
  assert.ok(occupancy(80, 11) > occupancy(80, 2) * 5);
  assert.ok(occupancy(9, 21) > occupancy(9, 11));
  for (const h of [3, 9, 30, 200]) for (let hr = 0; hr < 24; hr += 0.5) assert.ok(occupancy(h, hr) > 0);
});
