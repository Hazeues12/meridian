import test from 'node:test'; import assert from 'node:assert/strict'; import * as THREE from 'three';
import { keepShaders, trimUploads } from '../src/core/gpu-thrift.js'; import { frameBegins, frameEnds, until, slice } from '../src/core/allowance.js'; import { Particles } from '../src/fx/particles.js'; import { pair, pairSteps } from '../src/sim/exact.js';

test('a compiled shader is held once, so dropping its last material never throws it away', () => {
  const P = [{ usedTimes: 1 }, { usedTimes: 3 }], r = { info: { programs: P } }; assert.equal(keepShaders(r), 2); assert.equal(keepShaders(r), 0); P.push({ usedTimes: 1 }); assert.equal(keepShaders(r), 1); assert.deepEqual(P.map((p) => p.usedTimes), [2, 4, 2]);
});
test('a batch sends only the places in use, and everything it needs when it grows', () => {
  const m = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 320), a = m.instanceMatrix, sent = () => { const r = a.updateRanges.map((q) => q.count / 16); a.clearUpdateRanges(); return r; };
  m.count = 5; trimUploads(m); assert.deepEqual(sent(), [], 'first upload carries all'); a.needsUpdate = true; trimUploads(m); assert.deepEqual(sent(), [5]); trimUploads(m); assert.deepEqual(sent(), [], 'nothing changed');
  const v = a.version; m.count = 40; trimUploads(m); assert.ok(a.version > v, 'growing alone still sends'); assert.deepEqual(sent(), [40]);
  a.needsUpdate = true; m.count = 3; trimUploads(m); m.count = 9; a.needsUpdate = true; trimUploads(m); assert.deepEqual(sent(), [9], 'a batch that was out of view catches up');
  a.needsUpdate = true; a.addUpdateRange(32, 16); trimUploads(m); assert.deepEqual(a.updateRanges.map((q) => q.start), [32], 'an owner that sends its own part is left alone');
});
test('the frame purse is shared, never starves a job, and is off outside the live loop', () => {
  frameEnds(); assert.ok(slice(4) > 3.5); frameBegins(1); const t = performance.now(); while (performance.now() - t < 2); assert.ok(slice(4, 0.3) < 0.6 && slice(4, 0.3) > 0.1); assert.ok(until(4, 1.2) - performance.now() > 0.9); frameEnds(); assert.ok(slice(4) > 3.5);
});
test('idle particles cost nothing, and only the living stretch is sent', () => {
  const p = new Particles(new THREE.Scene(), 500); p.update(0.016); assert.equal(p.points.visible, false); p.emit('smoke', [0, 0, 0], 7); p.update(0.016); assert.equal(p.points.visible, true); assert.equal(p.geoAdd.drawRange.count, 7); assert.equal(p.geoAdd.getAttribute('position').updateRanges[0].count, 21);
  for (let i = 0; i < 400; i++) p.update(0.1); assert.equal(p.alive(), 0); assert.equal(p.points.visible, false); p.emit('smoke', [1, 1, 1], 498); p.update(0.016); assert.equal(p.alive(), 498, 'round the end of the ring');
});
test('matching in steps gives the same answer as in one go', () => {
  const g = { x0: 0, z0: 0, s: 2, w: 4, d: 4, y: new Float32Array(16).fill(9) }, parts = Array.from({ length: 11 }, (_, k) => ({ x: k * 20, z: 0, h: 9, g })), at = (x) => [Math.floor(x / 20)], area = () => 64; let n = 0; const it = pairSteps(parts, at, area); let r; do { r = it.next(); n++; } while (!r.done);
  assert.ok(n > 2); assert.deepEqual([...r.value.on.keys()], [...pair(parts, at, area).on.keys()]); assert.equal(r.value.on.size, 11);
});
