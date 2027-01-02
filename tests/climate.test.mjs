import test from 'node:test'; import assert from 'node:assert/strict';
import { meanTemp, snowLying, snowLine, waterIce, skyOdds } from '../src/sim/climate.js';
import { iceSheet, ellipsoidLift } from '../src/world/elevation.js';
import { BRINKS, offBrink, cutFalls } from '../src/world/fall-lines.js';
import { Weather } from '../src/sim/weather.js';
const JAN = 1, JUL = 200, near = (a, b, d, m) => assert.ok(Math.abs(a - b) <= d, `${m ?? ''} ${a} is not near ${b}`);
test('usual temperatures are close to the record', () => {
  near(meanTemp(55.75, 37.6, 150, JAN), -7, 4, 'Moscow'); near(meanTemp(62, 129.7, 100, JAN), -38, 7, 'Yakutsk'); near(meanTemp(1.3, 103.8, 10, JAN), 27, 2.5, 'Singapore'); near(meanTemp(55.75, 37.6, 150, JUL), 19, 4, 'Moscow in July'); assert.ok(meanTemp(-3.07, 37.35, 5800, JAN) < 0, 'the top of Kilimanjaro freezes');
});
test('snow lies where and when it should', () => {
  assert.ok(snowLying(55.75, 37.6, 150, JAN) > .7); assert.ok(snowLying(55.75, 37.6, 150, JUL) < .05); assert.ok(snowLying(25.8, -80.2, 2, JAN) < .02); assert.ok(snowLying(24.5, 9, 1000, JAN) < .05); assert.ok(snowLying(-89, 0, 2800, JAN) === 1);
  const alps = snowLine(46.5, 8, JAN); assert.ok(alps > 300 && alps < 1900, `Alpine snow line ${alps}`); assert.ok(snowLine(-3.07, 37.35, JAN) > 4300);
});
test('rivers freeze in Yakutsk, not in London; the sea freezes only in the far north', () => { assert.equal(waterIce(62, 129.7, 90, JAN)[1], 1); assert.equal(waterIce(51.5, 0, 5, JAN)[1], 0); assert.equal(waterIce(60, 5, 0, JAN)[0], 0); assert.ok(waterIce(80, 170, 0, 40)[0] > .8); });
test('deserts are dry and the monsoon is wet', () => assert.ok(skyOdds(24.5, 9, JUL).wet < .05 && skyOdds(19, 73, JUL).wet > .25));
test('weather is already there on arrival', () => { const w = new Weather(() => .99); w.useLive = false; w.update(.1, { x: 0, z: 0 }, { lat: 55.75, lon: 37.6, elev: 150, day: JAN, hour: 12 }); assert.ok(w.cover > .7, String(w.cover)); w.update(.1, { x: 0, z: 0 }, { lat: 25.8, lon: -80.2, elev: 2, day: JAN, hour: 12 }); assert.ok(w.cover < .05); });
test('ice sheets have their height, and only they', () => { near(iceSheet(72, -40), 3148, 60); near(iceSheet(-89.99, 0), 2835, 60); assert.equal(iceSheet(46.5, 8), null); assert.equal(iceSheet(64.1, -21.9), null); });
test('a lift of the whole fine tile is found, a rough coast is not one', () => { const f = new Float32Array(65536).map((_, i) => 20 + (i % 7)); assert.equal(ellipsoidLift(f, () => 22) < 1, true); const g = f.map((v) => v + 66); near(ellipsoidLift(g, () => 23), 66, 4); });
test('the brinks are cliffs', () => { const v = BRINKS[0]; assert.equal(v.of, 'Victoria Falls'); const [la, lo] = v.p[30]; assert.ok(cutFalls(la + .0004, lo, 886) > 880); assert.ok(cutFalls(la - .0005, lo, 886) < 800); assert.equal(cutFalls(51.5, 0, 12), 12); assert.ok(offBrink(v, la - .0005, lo) > 0); });
