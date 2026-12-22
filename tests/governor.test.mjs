import test from 'node:test';
import assert from 'node:assert/strict';
import { Governor, STEPS } from '../src/core/governor.js';
test('slow frames lower the resolution a step at a time, steady headroom raises it again', () => {
  let s = 1; const g = new Governor((v) => { s = v; }, { target: 16.7, window: 30 });
  for (let i = 0; i < 400; i++) g.frame(30); // 33 fps on a 60 fps target
  assert.ok(s < 1 && s >= STEPS.at(-1));
  const low = s; for (let i = 0; i < 1200; i++) g.frame(8); // plenty of headroom for ~10 s
  assert.ok(s > low);
});
test('tab-switch hitches and a few spikes do not change anything', () => {
  let n = 0; const g = new Governor(() => n++, { window: 30 });
  for (let i = 0; i < 300; i++) g.frame(i % 40 === 0 ? 120 : 12); g.frame(5000);
  assert.equal(n, 0);
});
