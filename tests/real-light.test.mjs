import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { shoreDistance } from '../src/world/surf.js';
import { oldQuarter } from '../src/data/walls.js';
test('distance to the waterline is signed, in metres, and measured to the water’s edge itself', () => {
  const N = 21, wet = new Float32Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) wet[j * N + i] = i - 9.5; // the coast runs down the middle of a cell
  const d = shoreDistance(wet, N, 2); assert.ok(Math.abs(d[10 * N + 12] - 5) < 1e-3); assert.ok(Math.abs(d[10 * N + 5] + 9) < 1e-3); assert.ok(shoreDistance(new Float32Array(N * N).fill(1), N, 2).every((v) => v === 64), 'open sea has no shore');
});
test('old quarters are where they are and nowhere else', () => {
  assert.equal(oldQuarter(35.0037, 135.7751), 1); assert.equal(oldQuarter(37.5826, 126.985), 2); assert.equal(oldQuarter(39.94, 116.40), 3); assert.equal(oldQuarter(35.66, 139.70), 0); assert.equal(oldQuarter(40.75, -73.98), 0);
});
test('building walls and background-thread copies agree on every field the wall builder reads', () => {
  const used = new Set([...fs.readFileSync('src/world/citygeo.js', 'utf8').matchAll(/\bindex\.([a-zA-Z]+)/g)].map((m) => m[1])), copy = fs.readFileSync('src/world/city-mesh-client.js', 'utf8'); for (const k of used) assert.ok(copy.includes(k + ':') || copy.includes(k), k);
});

test('painted sky colours survive the film curve on Medium and High', async () => {
  // The shader's own lines, run as numbers: painted colour -> backwards -> AgX with this game's print -> the painted colour again.
  const { rawColour, PRINT, RAW_EXPO, INSET, OUTSET, TO2020, FROM2020 } = await import('../src/world/raw-colour.js'); const m = rawColour({ uniforms: {}, fragmentShader: 'void main() { gl_FragColor = vec4(1.); }' }), src = m.fragmentShader; assert.equal(m.uniforms.uRawX, RAW_EXPO);
  const mats = [...src.matchAll(/mat3\(([^)]*)\)/g)].map((q) => q[1].split(',').map(Number)); assert.equal(mats.length, 3); const col = (M, v) => [0, 1, 2].map((r) => M[r] * v[0] + M[3 + r] * v[1] + M[6 + r] * v[2]), row = (M, v) => [0, 1, 2].map((r) => M[3 * r] * v[0] + M[3 * r + 1] * v[1] + M[3 * r + 2] * v[2]);
  const sig = (x) => 15.5 * x ** 6 - 40.14 * x ** 5 + 31.96 * x ** 4 - 6.868 * x ** 3 + 0.4298 * x * x + 0.1191 * x - 0.00232, dsig = (x) => 93 * x ** 5 - 200.7 * x ** 4 + 127.84 * x ** 3 - 20.604 * x * x + 0.8596 * x + 0.1191, W = [0.2126, 0.7152, 0.0722], dot = (v) => v[0] * W[0] + v[1] * W[1] + v[2] * W[2];
  const back = (c) => { c = c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); c = col(mats[0], col(mats[1], c).map((v) => Math.max(0, v) ** (1 / 2.2))); const l = dot(c); c = c.map((v) => Math.min(0.985, Math.max(0.0005, l + (v - l) / PRINT[1])) ** (1 / PRINT[0])); const x = c.map((v) => { let q = 0.12 + 0.68 * v; for (let i = 0; i < 4; i++) q = Math.min(1, Math.max(0, q - (sig(q) - v) / Math.max(0.12, dsig(q)))); return q; }); return col(mats[2], x.map((v) => 2 ** (v * 16.5 - 12.47393))).map((v) => Math.max(0, v) / RAW_EXPO.value); };
  const film = (c) => { c = row(INSET, row(TO2020, c.map((v) => v * RAW_EXPO.value))).map((v) => sig(Math.min(1, Math.max(0, (Math.log2(Math.max(v, 1e-10)) + 12.47393) / 16.5)))); c = c.map((v) => Math.max(0, v) ** PRINT[0]); const l = dot(c); c = c.map((v) => l + PRINT[1] * (v - l)); return row(FROM2020, row(OUTSET, c).map((v) => Math.max(0, v) ** 2.2)).map((v) => { v = Math.min(1, Math.max(0, v)); return v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055; }); };
  for (const c of [[0.49, 0.66, 0.84], [0.88, 0.92, 0.95], [0.30, 0.45, 0.72], [0.95, 0.62, 0.40], [0.05, 0.07, 0.14], [0.5, 0.5, 0.5], [0.97, 0.97, 0.97], [0.2, 0.35, 0.12]]) { const o = film(back(c)); o.forEach((v, i) => assert.ok(Math.abs(v - c[i]) < 0.02, `${c} came out as ${o.map((q) => q.toFixed(3))}`)); }
});
