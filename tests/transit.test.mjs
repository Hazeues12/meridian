import test from 'node:test'; import assert from 'node:assert/strict';
import { Traffic } from '../src/sim/traffic.js'; import { planStops, busLimit, rush, routeOf } from '../src/sim/transit.js'; import { Citizens } from '../src/sim/citizens.js'; import { near, footing } from '../src/ui/street-sound.js';
const net = (dir = 0) => new Traffic({ r_class: new Uint8Array([3]), r_dir: new Int8Array([dir]), r_flag: new Uint8Array(1), r_walk: new Uint8Array([1]), r_drive: new Uint8Array([1]), r_vstart: new Uint32Array([0, 2]), r_v: new Float32Array([-300, 0, 300, 0]) }, { maxCars: 0, maxPeds: 0 });
test('stops stand on the kerb their buses use', () => {
  const T = net(), s = planStops(T, [{ name: 'Mill Street', x: 20, z: 7 }, { name: 'Mill Street', x: 40, z: -7 }], 0, 0, { side: 1 }); assert.equal(s.length, 2); for (const q of s) assert.equal(Math.sign(q.z), Math.sign(q.hx)); assert.ok(planStops(T, [{ name: 'A', x: 20, z: 7 }], 0, 0, { side: -1 })[0].hx < 0, 'left-hand traffic runs the other way');
  assert.equal(planStops(net(1), [{ name: 'A', x: 20, z: -7 }], 0, 0, { side: 1 })[0].hx, 1, 'one-way: always with the traffic'); assert.ok(planStops(T, [], 0, 0, { urban: true }).length > 0); assert.equal(planStops(T, [], 0, 0, { urban: false }).length, 0);
});
test('a bus slows, stops once, and goes on', () => {
  const T = net(), stops = planStops(T, [{ name: 'A', x: 0, z: 7 }], 0, 0, { side: 1 }), b = { id: 3, x: -60, z: 2.2, hx: 1, hz: 0, speed: 9 }; let told = 0, minGap = 99;
  for (let i = 0; i < 1200; i++) { if (b.stopT > 0) { b.stopT -= 1 / 30; b.speed = 0; continue; } const v = Math.min(10, busLimit(stops, b, () => told++)); b.speed += (v - b.speed) * (1 - Math.exp(-(v < b.speed ? 4 : 1.5) / 30)); b.x += b.speed / 30; if (b.stopT > 0) minGap = Math.abs(b.x - stops[0].kx); }
  assert.equal(told, 1); assert.ok(minGap < 3, String(minGap)); assert.ok(b.x > 60);
  const other = { id: 4, x: -20, z: -2, hx: -1, hz: 0, speed: 9 }; assert.equal(busLimit(stops, other), Infinity);
});
test('rush hours are busy, nights are not', () => { assert.ok(rush(8) > 0.8 && rush(18) > 0.8 && rush(3) < 0.1 && rush(13) > 0.35); assert.equal(routeOf('Broadway', 1), routeOf('Broadway', 9)); });
const town = (transit) => { const C = new Citizens({ max: 1500 }), homes = Array.from({ length: 90 }, (_, i) => ({ x: (i % 10) * 30, z: Math.floor(i / 10) * 30, key: 'h' + i, floors: 4, area: 200 })), jobs = Array.from({ length: 30 }, (_, i) => ({ x: i * 10, z: 150, cat: ['cafe', 'office', 'school', 'shop'][i % 4], name: 'Place ' + i })); C.settle(homes, jobs, 840, 12000, transit); return C; };
test('in a big town many people ride to work, and turn up at the stop', () => {
  const st = [{ x: 0, z: 0, name: 'Mill Street', kind: 'metro' }], C = town(st), r = C.people.filter((p) => p.via); assert.ok(r.length > C.people.length * 0.1); assert.equal(town([]).people.filter((p) => p.via).length, 0);
  const p = r[0], w = C.plan(p, (p.from - 0.05 + 24) % 24); assert.equal(w.st, 'out'); assert.equal(w.to, st[0]); assert.equal(w.why, 'ride'); assert.equal(C.plan(p, (p.from + 1) % 24).st, 'work'); assert.match(C.role(p), /across town, takes the metro/);
});
test('families are families from both sides', () => {
  const C = town([]); let couples = 0, kids = 0; for (const p of C.people) for (const k of C.kin(p)) { const back = C.kin(k.p).find((o) => o.p === p); if (k.rel === 'friend') { assert.notEqual(k.p.of, p.of); continue; } assert.ok(back, k.rel); if (k.rel === 'child') { kids++; assert.ok(['parent'].includes(back.rel), back.rel); } if (k.rel === 'sibling') assert.equal(back.rel, 'sibling'); if (k.rel === 'partner') couples++; } assert.ok(couples > 20 && kids > 20, `${couples} ${kids}`);
});
test('life goes on while you are away, the same way every time', () => {
  const C = town([]), D = town([]); let n = 0; for (let i = 0; i < 200; i++) { const a = C.life(C.people[i], 0, 120), b = D.life(D.people[i], 0, 120); assert.deepEqual(a, b); n += a.length; assert.equal(C.life(C.people[i], 5, 5).length, 0); } assert.ok(n > 200);
  const met = {}, p = C.people.find((q) => C.life(q, 0, 60).length), first = C.chat(p, 12, 0, met); assert.ok(!first.again); const later = C.chat(p, 12, 60, met); assert.ok(later.again && later.news); assert.deepEqual(met[C.key(p)], [60, 2]);
  for (const q of C.people) C.chat(q, 12, 61, met); assert.ok(Object.keys(met).length <= 301);
});
test('sound falls off with distance and knows the ground', () => { assert.ok(near(0, 9) === 1 && near(30, 9) < 0.1); assert.equal(footing({ road: true }), 'hard'); assert.equal(footing({}), 'grass'); assert.equal(footing({ snow: 1, road: true }), 'snow'); });
