import test from 'node:test';
import assert from 'node:assert/strict';
import { satTone } from '../src/data/drape.js';
const one = (r, g, b) => [...satTone(new Uint8ClampedArray([r, g, b, 255]))].slice(0, 3);
test('burnt-out desert gets a sand colour, snow stays white, dark ground is lifted', () => {
  const s = one(255, 255, 213); assert.ok(s[0] < 215 && s[0] > s[1] && s[1] > s[2] + 20, String(s));
  const w = one(250, 252, 255); assert.ok(Math.min(...w) > 245, String(w));
  const d = one(60, 70, 60); assert.ok(d[1] > 85 && d[1] < 100, String(d));
});
test('the tone curve has no jumps', () => { let last = one(0, 0, 0); for (let v = 1; v < 256; v++) { const n = one(v, v * .97, v * .85); for (let k = 0; k < 3; k++) assert.ok(Math.abs(n[k] - last[k]) < 6, v + ' ' + n); last = n; } });

import { flattenRoofs } from '../src/world/elevation.js';
const field = (f) => { const n = 104, g = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) g[y * n + x] = f(x, y); return flattenRoofs(g, n, 20, 33, () => 1).out; };
test('a block of hotels is taken out of flat city ground, a real hill stays', () => {
  const flat = field((x, y) => 20 + (Math.hypot(x - 52, y - 52) < 3 ? 28 : 0)); assert.ok(flat[32 * 64 + 32] < 24, 'hotel hill ' + flat[32 * 64 + 32]);
  const hill = field((x, y) => 20 + 80 * Math.exp(-((x - 52) ** 2 + (y - 52) ** 2) / 400)); assert.ok(hill[32 * 64 + 32] > 92, 'real hill ' + hill[32 * 64 + 32]);
});
