import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { cellOf, reader } from '../src/data/block-heights.js';
import { guessHeight } from '../src/data/tiledecode.js';
import { houseHabit, stoneTown, wallsAt } from '../src/data/walls.js';
const at = (lat, lon) => reader(zlib.inflateSync(fs.readFileSync(`public/heights/${cellOf(lat, lon).key}.bin`)))(lon, lat);
test('measured block heights read right at streets that are well known', () => {
  assert.ok(at(41.026, 28.974) > 11 && at(41.026, 28.974) < 26, 'Galata'); assert.ok(at(40.7625, -73.974) > 50, 'Midtown'); assert.ok(at(23.1375, -82.355) > 7 && at(23.1375, -82.355) < 16, 'old Havana'); assert.equal(at(31.08, -3.97), 0, 'open Sahara');
  assert.equal(JSON.parse(fs.readFileSync('public/heights/index.json')).length, fs.readdirSync('public/heights').length - 1);
});
test('a guessed height is whole floors about the block mean, and low or unknown blocks keep the old guess', () => {
  assert.equal(guessHeight(0, 200, 5), 0); assert.equal(guessHeight(3.5, 200, 5), 0); let s = 0; for (let i = 0; i < 400; i++) { const h = guessHeight(17.5, 200, i * 97); assert.ok(h > 12 && h < 26); s += h; } assert.ok(Math.abs(s / 400 - 18) < 2, `mean ${s / 400}`); assert.ok(guessHeight(17.5, 30, 9) < 14);
});
test('house habits and old towns: neighbours in one map cell do not share a look by accident', () => {
  assert.equal(houseHabit(43.6, -72.5), 1); assert.equal(houseHabit(33.5, -112), 2); assert.equal(houseHabit(48.8, 2.3), 0); assert.equal(stoneTown(-33.92, 18.414), 2);
  assert.notDeepEqual(wallsAt(29.96, -90.065), wallsAt(29.99, -90.20)); assert.deepEqual(wallsAt(29.96, -90.065), wallsAt(29.955, -90.07));
});
test('a building keeps its paint between visits, wherever its slot in memory lands', async () => {
  const { placeId } = await import('../src/world/citygeo.js'); const { Frame } = await import('../src/core/geo.js');
  const id = (la, lo, i) => { const f = new Frame(la, lo), p = f.toLocal(52.37012, 4.88513), bb = new Float32Array(4 * (i + 1)); bb.set([p.x - 5, p.z - 5, p.x + 5, p.z + 5], 4 * i); return placeId({ bb }, i, f); };
  assert.equal(id(52.37, 4.885, 0), id(52.375, 4.89, 7));
});
test('a building beside the player is placed; one that would trap them is not', async () => {
  const { pickDetails } = await import('../src/data/detail-pick.js');
  const tile = { keys: ['a'], arrays: { b_n: new Uint16Array([4]), b_anchor: new Int32Array([0, 0]), b_v: new Int16Array([0, 0, 200, 0, 0, 200, -200, 0]), b_h: new Uint16Array([90]), b_minh: new Uint16Array([0]), b_col: new Uint32Array([0]) } };
  assert.equal(pickDetails(tile, -4, 10, 9).keys.length, 1); assert.equal(pickDetails(tile, 10, 10, 9).keys.length, 0); assert.equal(pickDetails(tile, -1, 10, 9).keys.length, 0);
});
test('nothing decides what is on screen, or what the weather is, by height above the sea', () => {
  const city = fs.readFileSync('src/world/city.js', 'utf8'), rain = fs.readFileSync('src/world/rain.js', 'utf8'); assert.doesNotMatch(city, /Sphere\(new THREE\.Vector3\(0, 150, 0\)/); assert.match(rain, /cam\.y - land/);
});
