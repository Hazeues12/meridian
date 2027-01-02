import test from 'node:test'; import assert from 'node:assert/strict'; import { calmRinging } from '../src/world/elevation.js';
const n = 64, grid = (f) => { const d = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) d[y * n + x] = f(x, y); return d; };
test('false spikes where two surveys meet go; cliffs, ridges and peaks stay exactly as they are', () => {
  const d = grid((x) => (x < 32 ? 0 : 8)); for (const [x, y, h] of [[30, 20, 920], [29, 20, 465], [31, 20, -384], [30, 21, -267]]) d[y * n + x] = h; const r = calmRinging(d, n, 80); assert.ok(Math.max(...r.out) < 12 && Math.min(...r.out) > -12); assert.equal(r.found, 4);
  for (const f of [(x) => (x < 32 ? 0 : 600), (x, y) => (Math.abs(x - y) < 2 ? 400 : 0), (x, y) => Math.max(0, 400 - 90 * Math.hypot(x - 32, y - 32)), (x, y) => 900 + 300 * Math.sin(x * 0.4) * Math.cos(y * 0.35)]) { const g = grid(f); const q = calmRinging(g, n, 80); assert.equal(q.found, 0, f + ''); }
});
