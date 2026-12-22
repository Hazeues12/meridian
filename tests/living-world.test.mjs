// Shops, signals, citizens, interiors by use, ocean ranges and hero paths.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { goofy, businessRow, CATS, CAT_IDS, CHAINS, profile, priceLevel, isOpen } from '../src/data/businesses.js';
import { Signals, phase } from '../src/sim/signals.js'; import { Traffic } from '../src/sim/traffic.js'; import { Citizens } from '../src/sim/citizens.js';
import { layoutStorey, OPEN } from '../src/world/interior.js'; import { BuildingIndex } from '../src/sim/buildings.js'; import { facadeOf } from '../src/world/signs.js';
import { recorded, speciesAt, zoneAt, bottomCover, ROWS } from '../src/world/ocean-life.js'; import { readStreetGroup } from '../src/data/street-data.js'; import { readPack } from '../src/data/pack.js';
import { inferHouses, bareSettlements, boxesOf, coverOf } from '../src/data/suburb-tile.js'; import { SkillBook, pathsOf, TREES, PATH_LEVELS } from '../src/hero/skills.js';

test('a shop never keeps its real name, and always gets the same new one', () => {
  for (const n of ["McDonald's", 'Starbucks', "Joe's Pizza", 'Blue Bottle Coffee', 'The Smith', 'Bar', 'Zara', '一蘭', '渋谷珈琲店', 'ร้านอาหาร', 'Ølhallen', 'Chez Paul', 'Hilton Garden Inn', 'A', '99', "Ray's"]) { const g = goofy(n); assert.notEqual(g.toLowerCase(), n.toLowerCase(), n); assert.equal(goofy(n), g); assert.ok(g.length > 0 && g.length <= 40); }
  assert.equal(goofy("McDonald's"), 'BlcDonalds'); assert.equal(goofy('マクドナルド'), 'BlcDonalds');
  for (const [re, to] of CHAINS) assert.ok(!re.test(to), `${to} still reads as the real chain`);
});
test('the New York pack carries renamed shops: no big chain name slips through', () => {
  const h = readPack(new Uint8Array(fs.readFileSync('data/nyc.pack'))).header, all = Object.values(h.shops).flat(); assert.ok(all.length > 20000); let bad = [];
  for (const r of all) { if (['school', 'worship', 'library', 'museum', 'theatre', 'civic', 'hospital', 'clinic', 'police', 'fire'].includes(CAT_IDS[r[2]])) continue; if (/\b(mcdonald|starbucks|walgreens|chase bank|burger king|dunkin|sephora|uniqlo|chipotle)/i.test(r[3])) bad.push(r[3]); } assert.deepEqual(bad.slice(0, 5), []);
});
test('public buildings keep their real names; places without a name get no sign', () => { assert.equal(businessRow({ class: 'library', subclass: 'library', name: 'City Library' })[1], 'City Library'); assert.equal(businessRow({ class: 'shop', subclass: 'clothes' }), null); assert.equal(businessRow({ class: 'bus', subclass: 'bus_stop', name: 'x' }), null); });
test('prices follow the country and doors keep hours', () => {
  const s = { name: 'BlcDonalds', cat: 'fastfood' }; assert.ok(profile(s, 756, 12).items[0].price > profile(s, 356, 12).items[0].price * 2); assert.ok(priceLevel(840) === 1); assert.ok(isOpen('bar', 1) && !isOpen('bar', 10) && isOpen('convenience', 4)); for (const id of CAT_IDS) assert.ok(CATS[id].lines.length && CATS[id].hours.length === 2);
});
const cross = () => { const v = [-200, 0, 0, 0, 200, 0, 0, -200, 0, 0, 0, 200]; return new Traffic({ r_class: Uint8Array.from([2, 2]), r_flag: new Uint8Array(2), r_walk: Uint8Array.from([1, 1]), r_dir: new Int8Array(2), r_layer: new Int8Array(2), r_vstart: Uint32Array.from([0, 3, 6]), r_v: Float32Array.from(v) }, { maxCars: 0, maxPeds: 0, rng: () => 0.5 }); };
test('the two streets of a junction are never green together', () => { for (let t = 0; t < 106; t += 0.25) { const p = phase(t); assert.ok(!(p[0] !== 'red' && p[1] !== 'red'), t); } });
test('cars stop at a red light and go on green', () => {
  const T = cross(), S = new Signals(); S.update(0, T, { x: 0, z: 0 }); assert.equal(S.list.length, 1); const j = S.list[0], a = { kind: 'car', x: -30, z: 1.5, hx: 1, hz: 0, speed: 12 }, g = S.group(j, 1, 0);
  let red = 0, green = 0; for (let t = 0; t < 53; t++) { S.t = t; const c = S.colours(j)[g], l = S.limit(a); if (c === 'red') { red++; assert.ok(l < 20); } if (c === 'green') { green++; assert.equal(l, Infinity); } } assert.ok(red && green);
  S.t = 0; while (S.colours(j)[g] !== 'red') S.t++; assert.equal(S.limit({ ...a, x: -j.r - 0.5 }), 0); assert.equal(S.limit({ ...a, x: 5 }), Infinity, 'inside the junction, keep going');
  const real = new Signals({ real: () => [[500, 500]] }); real.update(0, cross(), { x: 0, z: 0 }); assert.equal(real.list.length, 0, 'where signals are mapped, only mapped junctions get them');
});
test('citizens: same people every time, home at night, at work by day, children at school', () => {
  const homes = Array.from({ length: 200 }, (_, i) => ({ x: i * 12, z: 0, key: 'b' + i, area: 120, floors: 5 })), jobs = [{ x: 300, z: 40, cat: 'office', name: 'Wacme' }, { x: 500, z: 40, cat: 'cafe', name: 'Starbunks' }, { x: 100, z: 40, cat: 'school', name: 'PS 1' }];
  const A = new Citizens({ max: 3000 }), B = new Citizens({ max: 3000 }); A.settle(homes, jobs, 840, 20000); B.settle(homes, jobs, 840, 20000); assert.ok(A.people.length > 500); assert.equal(A.name(A.people[7]), B.name(B.people[7]));
  A.sweep(3, true); assert.ok(A.n.home > A.people.length * 0.9); A.sweep(11, true); assert.ok(A.n.work > A.people.length * 0.2 && A.n.school > 10, JSON.stringify(A.n));
  const J = new Citizens({ max: 3000 }); J.settle(homes, jobs, 392, 20000); const old = (C) => C.people.filter((p) => p.age >= 65).length / C.people.length; assert.ok(old(J) > old(A) + 0.05, 'Japan is older than the United States'); const w = A.talk(A.people.find((p) => p.job && p.type === 'worker'), 9); assert.ok(w.name.includes(' ') && w.role.includes(' at '));
});
const house = (w, d, h) => { const I = new BuildingIndex(null), X = w * 5, Z = d * 5, blk = I.addBlock({ b_anchor: Int32Array.from([0, 0]), b_h: Uint16Array.from([h * 10]), b_minh: new Uint16Array(1), b_col: new Uint32Array(1), b_n: Uint8Array.from([4]), b_v: Int16Array.from([-X, -Z, 2 * X, 0, 0, 2 * Z, -2 * X, 0]) }, () => 0); return [I, blk.start]; };
test('every kind of room is fitted out, with a way in and a counter', () => { const [I, i] = house(22, 16, 9); for (const room of new Set(Object.values(CATS).map((c) => c.room))) { const L = layoutStorey(I, i, 0, room, [-10, 0]); if (room === 'office') continue; assert.ok(L.furn.length > 2, room); assert.ok(L.counter, room + ' counter'); if (OPEN.has(room)) assert.equal(L.walls.length, 0, room + ' is open plan'); assert.ok(L.furn.every((f) => I._pip(i, f.at[0], f.at[1])), room + ' inside'); } });
test('a sign goes on the nearest outside wall and faces out', () => { const [I, i] = house(20, 10, 9), f = facadeOf(I, 2, 4.2); assert.equal(f.i, i); assert.ok(f.nz > 0.99); assert.equal(facadeOf(I, 80, 80), null); });
test('street data packs read back', () => { const f = fs.readdirSync('public/street').find((n) => n === '150-192.bin'), b = fs.readFileSync('public/street/' + f), G = readStreetGroup(new Uint16Array(new Uint8Array(b).buffer)); assert.ok([...G.values()].reduce((n, t) => n + t.signals.length / 2, 0) > 3000); });
test('sea animals live where they have been recorded, at depths they swim', () => {
  const k = (n) => ROWS.find((r) => r.name === n).k; assert.ok(recorded(k('Antarctic krill'), -64, -60) && !recorded(k('Antarctic krill'), 20, -60)); assert.ok(recorded(k('Humpback whale'), 21, -157)); assert.ok(!speciesAt(-64, -60, 400).some((r) => r.name === 'Whale shark')); assert.ok(speciesAt(-16.8, 146.2, 40).length > 8); assert.ok(!speciesAt(-16.8, 146.2, 40).some((r) => r.name === 'Humpback anglerfish'));
  assert.equal(zoneAt(50), 'Sunlight zone'); assert.equal(zoneAt(10900), 'Hadal trenches'); assert.equal(bottomCover(20, -17), 'reef'); assert.equal(bottomCover(15, 36), 'kelp'); assert.equal(bottomCover(4000, 0), 'abyss');
});
test('towns nobody mapped get houses along their streets, never on known buildings or outside built-up ground', () => {
  const a = { r_class: Uint8Array.from([5, 1]), r_flag: new Uint8Array(2), r_vstart: Uint32Array.from([0, 2, 4]), r_v: Float32Array.from([0, 0, 400, 0, 0, 300, 400, 300]) }, T = inferHouses(a, (x) => x < 200, (x, z) => !(x < 60 && z > 0)); assert.ok(T.keys.length > 8);
  const I = new BuildingIndex(null), blk = I.addBlock(T.arrays, () => 0); for (let i = blk.start; i < blk.start + blk.n; i++) { const x = (I.bb[4 * i] + I.bb[4 * i + 2]) / 2, z = (I.bb[4 * i + 1] + I.bb[4 * i + 3]) / 2; assert.ok(x < 206 && Math.abs(z) > 7 && Math.abs(z) < 25, `${x},${z}`); assert.ok(!(x < 55 && z > 0)); }
  assert.equal(inferHouses(a, () => false, () => true), null); const V = inferHouses({ ...a, r_class: new Uint8Array(0), r_vstart: Uint32Array.of(0) }, () => false, () => true, 500, bareSettlements([{ cls: 'village', x: 50, z: 50 }, { cls: 'suburb', x: 0, z: 0 }], () => 0)); assert.ok(V.keys.length >= 40 && V.keys.length <= 60);
  assert.equal(bareSettlements([{ cls: 'town', x: 0, z: 0 }], () => 900).length, 0);
});
test('empty map squares decode to nothing', () => { assert.equal(boxesOf(null, 1, 1, 14, { lat: 0, lon: 0 }).big.length, 0); assert.ok(coverOf(null).every((v) => v === 0)); });
test('hero paths: one at a time, levels needed, points come back', () => {
  const names = new Set(); for (const id of Object.keys(TREES)) for (const p of pathsOf(id)) { assert.ok(!/ of the /.test(p.title), id + ' has its own titles'); names.add(p.title); assert.equal(p.steps.length, PATH_LEVELS.length); } assert.equal(names.size, Object.keys(TREES).length * 3);
  const B = new SkillBook({}), s = B.of('paragon'); assert.match(B.pathBlocked('paragon', 1), /level 6/); s.level = 20; s.points = 9; s.have = ['pa1', 'pa2', 'pa3']; const before = B.effect('paragon', 'p1'); assert.ok(B.walk('paragon', 1)); assert.ok(B.effect('paragon', 'p1') > before); assert.equal(B.walk('paragon', 0), false); assert.ok(B.leavePath('paragon')); assert.equal(s.points, 9); assert.equal(B.effect('paragon', 'p1'), before);
});
