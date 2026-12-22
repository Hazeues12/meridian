import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadPopulationDensity, pedestrianWeight, populationPoint } from '../src/data/crowd-population.js';
import { Traffic } from '../src/sim/traffic.js';
import { walkAccess } from '../src/data/road-rules.js';
import { mulberry32 } from '../src/core/rng.js';

const grid = JSON.parse(readFileSync(new URL('../data/crowd-population.json', import.meta.url), 'utf8'));
test('the bundled global population field distinguishes cities, rural basins and oceans', async () => {
  const density = await loadPopulationDensity(grid);
  for (const point of [[40.758,-73.9855],[35.681,139.767],[-1.286,36.817],[-23.55,-46.633],[51.507,-.128],[-33.869,151.209]]) {
    assert.ok(density(...point) > 400, `${point.join(', ')}: ${density(...point)} people/km²`);
  }
  assert.ok(density(38.087,-106.142) < 60);
  assert.equal(density(0,-140),0);
  assert.equal(density(NaN,10),0);
  assert.deepEqual(populationPoint(0,-180), populationPoint(0,180));
  assert.ok(grid.data.length < 700000, 'keep the offline asset compact');
});

test('walk access separates real footways from highways, private paths and cycleways', () => {
  assert.equal(walkAccess({class:'motorway'},1),0);
  assert.equal(walkAccess({class:'path',subclass:'pedestrian'},9),2);
  assert.equal(walkAccess({class:'path',subclass:'cycleway'},9),0);
  assert.equal(walkAccess({class:'path',subclass:'footway',access:'private'},9),0);
  assert.equal(walkAccess({class:'minor',foot:'no'},5),0);
  assert.equal(walkAccess({class:'minor'},5),1);
  assert.ok(pedestrianWeight(2,30000,2000) > pedestrianWeight(1,30000,2000));
  assert.ok(pedestrianWeight(1,30000,2000) > 4 * pedestrianWeight(1,30000,0));
});

test('a connected walking path spawns people and stays unavailable to cars', () => {
  const t = new Traffic({
    r_class: [1,5,9,9], r_walk: [0,1,2,0], r_vstart: [0,2,4,6,8],
    r_v: [-230,40, 250,40, -200,0, 160,0, 160,0, 390,0, 20,20, 300,20],
  },{rng:mulberry32(71), maxCars:30, maxPeds:60});
  t.walk = Float32Array.from([0,0,.08,0,.24,0,0,0]);
  const hero = {x:30,y:0,z:0};
  for (let i=0;i<180;i++) t.update(.04,hero);
  assert.ok(t.peds.some(a=>t.segPoly[a.v]===2));
  assert.ok(t.peds.every(a=>[1,2].includes(t.segPoly[a.v])));
  assert.ok(t.cars.every(a=>[0,1].includes(t.segPoly[a.v])));
  assert.ok(t.junctionOptions(3,1,'ped').some(a=>a.p===2));
  assert.ok(!t.junctionOptions(3,1,'car').some(a=>a.p===2));
  const day=t.pedTarget;
  t.hour=3; t.cand.t=-1e9; t.update(.04,hero);
  assert.ok(t.pedTarget < day / 3);
});

test('new map tiles preserve the same walkers on matching streets', () => {
  const make = (a) => new Traffic(a, { rng: mulberry32(61) });
  const first = make({r_class:[9], r_walk:[2], r_vstart:[0,2], r_v:[0,0, 100,0]});
  const old = first.spawn('ped',0); first.peds.push(old);
  const previous = {x:old.x,z:old.z,id:old.id};
  const next = make({r_class:[1,9], r_walk:[0,2], r_vstart:[0,2,4], r_v:[0,150, 100,150, 100,0, 0,0]});
  next.carryPedestrians(first);
  assert.deepEqual(next.peds,[old]);
  assert.equal(old.id,previous.id);
  assert.ok(Math.hypot(old.x-previous.x,old.z-previous.z)<.01);
  assert.equal(old.v,2);
  assert.ok(next.spawn('ped',2).id>old.id);
});

test('dense rural street geometry cannot override the population budget',()=>{
  const t = new Traffic({r_class:[5],r_walk:[2],r_vstart:[0,2],r_v:[-200,0,200,0]}, {maxPeds:480,rng:mulberry32(9)});
  t.walk=Float32Array.from([1.5,0]);
  t.pedAreaLimit=()=>38;
  t._targets([], [0]);
  assert.equal(t.pedTarget,38);
  t.hour=3;t._targets([], [0]);
  assert.ok(t.pedTarget<5);
});
