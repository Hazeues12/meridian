import test from 'node:test';
import assert from 'node:assert/strict';
import { Governor, STEPS } from '../src/core/governor.js';
test('slow frames lower the resolution a step at a time, steady headroom raises it again', () => {
  let s = 1; const g = new Governor((v) => { s = v; }, { target: 16.7, window: 30 });
  for (let i = 0; i < 400; i++) g.frame(12 + 18 * s); // the picture is what costs: 33 fps on a 60 fps target
  assert.ok(s < 1 && s >= STEPS.at(-1));
  const low = s; for (let i = 0; i < 1200; i++) g.frame(8); // plenty of headroom for ~10 s
  assert.ok(s > low);
});
test('tab-switch hitches and a few spikes do not change anything', () => {
  let n = 0; const g = new Governor(() => n++, { window: 30 });
  for (let i = 0; i < 300; i++) g.frame(i % 40 === 0 ? 120 : 12); g.frame(5000);
  assert.equal(n, 0);
});
test('when fewer pixels do not help, the picture stays sharp', () => {
  let s = 1; const seen = []; const g = new Governor((v) => { s = v; seen.push(v); }, { target: 16.7, window: 30 });
  for (let i = 0; i < 700; i++) g.frame(34); // the processor is the limit
  assert.equal(s, 1); assert.deepEqual(seen, [STEPS[1], 1]);
});
test('a floor keeps phones from turning into blocks', () => {
  let s = 1; const g = new Governor((v) => { s = v; }, { target: 16.7, window: 30, floor: 0.7 });
  for (let i = 0; i < 3000; i++) g.frame(20 + 60 * s); assert.equal(s, 0.72);
});

test('desktop startup quality waits for sustained headroom and a loaded terrain',async()=>{
 const {StartupGraphics}=await import('../src/core/governor.js');
 const g=new StartupGraphics(2);
 for(let i=0;i<300;i++)assert.equal(g.frame(12,false),false);
 for(let i=0;i<150;i++)assert.equal(g.frame(60,true),false);
 for(let i=0;i<100;i++)assert.equal(g.frame(16,true),false);
 assert.equal(g.frame(80,true),false);
 for(let i=0;i<137;i++)assert.equal(g.frame(16,true),false);
 assert.equal(g.frame(16,true),true);
 assert.equal(g.frame(16,true),false);
});
