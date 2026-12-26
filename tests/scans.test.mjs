import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SCANS } from '../src/data/scan-list.js';
import { LAYER, SCAN_GLSL } from '../src/world/scans.js';
import { stoneTown, wallsAt } from '../src/data/walls.js';
import { FarCrowd } from '../src/world/crowd-far.js';
test('every scan has its colour and relief at both sizes, a real size and a usable mean', () => {
  assert.equal(SCANS.length, 21); SCANS.forEach(([name, , metres, mean], i) => { assert.ok(metres >= 0.5 && metres < 6, name); assert.ok(mean.every((v) => v > 0.01 && v < 0.7), name); for (const px of [512, 1024]) for (const k of ['a', 'n']) assert.ok(fs.statSync(`public/scan/${px}/${i}${k}.webp`).size > 900); });
  assert.equal(LAYER.asphalt, 11); assert.equal(LAYER.rock, 18); assert.ok(SCAN_GLSL.includes(`SCM[${SCANS.length}]`));
});
test('towns known for their stone or render have it', () => { assert.equal(stoneTown(51.759, -1.833), 1); assert.equal(stoneTown(41.8986, 12.473), 2); assert.equal(stoneTown(40.7, -74), 0); assert.equal(wallsAt(51.759, -1.833).length, 8); });
