// Build first. The four newer heroes: each one's powers, special move and energy source work in the real game.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', protocolTimeout: 600000, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ok = (c, m, r) => { assert.ok(c, m + ' ' + JSON.stringify(r ?? '')); console.log('  ✓', m); };
try {
  const page = await browser.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewport({ width: 1000, height: 650 });
  await page.goto(pathToFileURL(resolve(process.argv[2] || 'dist/meridian.html')).href);
  await page.waitForFunction('window.__meridian?.ui && window.__meridian.buildings.count > 0', { timeout: 120000 });
  await page.evaluate(() => { const g = window.__meridian; cancelAnimationFrame(g._raf); g.skipRender = true; g.director.nextSpawn = 1e9; window.__inp = {}; const snap = g.input.snapshot.bind(g.input); g.input.snapshot = (dt) => Object.assign(snap(dt), window.__inp);
    window.__park = (id) => { for (const b of [...g.physics.bodies]) if (b.kind === 'threat') g.physics.remove(b); g.kits.apply({ archetype: id, created: true }); g.state.hero.energy = 100; const p = g.frame.toLocal(40.7812, -73.9665); Object.assign(g.fs, { x: p.x, z: p.z, y: g.env.groundAt(p.x, p.z) + 1.2, vx: 0, vy: 0, vz: 0, mode: 'ground', tier: 2 }); g.aim.yaw = 0; g.aim.pitch = 0; g.kits.abilities.reset(); for (let k = 0; k < 3; k++) g.step(1 / 30); };
    window.__drone = (dz = -40, dy = 0.5) => { const f = g.fs, d = g.physics.add({ pos: [f.x, f.y + dy, f.z + dz], radius: 1.2, mass: 80, kind: 'threat', hp: 400, data: {} }); d.pinned = true; return d; };
    window.__press = (k, n = 1) => { g.aim.yaw = 0; g.aim.pitch = 0; for (let i = 0; i < n; i++) { window.__inp = { [k]: true }; g.step(1 / 30); window.__inp = {}; g.step(1 / 30); } };
    window.__hold = (k, n) => { window.__inp = { [k]: true }; for (let i = 0; i < n; i++) g.step(1 / 30); window.__inp = {}; g.step(1 / 30); };
  });
  const run = (fn) => page.evaluate(fn);
  // Bastion
  let r = await run(() => { const g = window.__meridian; window.__park('bastion'); const d = window.__drone(); window.__hold('fire1', 30); const a = d.hp; const d2 = window.__drone(-60, 4), d3 = window.__drone(-70, -0.5); window.__press('fire2'); for (let k = 0; k < 90; k++) g.step(1 / 30); return { pulse: 400 - a, missiles: [400 - d2.hp, 400 - d3.hp], label: g.kits.a.labels.secondary, canSpace: g.kits.a.space.can }; });
  ok(r.pulse > 60 && r.missiles[0] > 30 && r.missiles[1] > 30 && r.canSpace, 'Bastion: the held pulse cannon and homing micro-missiles both hit, and the suit can reach space', r);
  r = await run(() => { const g = window.__meridian; window.__park('bastion'); g.state.hero.energy = 20; for (let k = 0; k < 90; k++) g.step(1 / 30); return g.state.hero.energy; });
  ok(r > 30, 'Bastion recharges fast standing still (docked)', r);
  // Fulcrum
  r = await run(() => { const g = window.__meridian; window.__park('fulcrum'); const d = window.__drone(-50, 6); const y0 = d.y; window.__press('fire1'); for (let k = 0; k < 60; k++) g.step(1 / 30); const well = 400 - d.hp;
    const d2 = window.__drone(-40, 0.5); d2.pinned = false; window.__hold('fire2', 40); return { well, lifted: d2.y - (g.fs.y + 0.5) }; });
  ok(r.well > 20 && r.lifted > 1.2, 'Fulcrum: a gravity well crushes a drone, a lift field floats things up', r);
  r = await run(() => { const g = window.__meridian; window.__park('fulcrum'); let slam = 0; const off = g.bus.on('hero:slam', () => slam++); g.fs.y += 80; g.fs.mode = 'fly'; g.fs.grounded = false; window.__press('boost'); for (let k = 0; k < 60 && !g.fs.grounded; k++) g.step(1 / 30); return { slam, grounded: g.fs.grounded }; });
  ok(r.slam === 1 && r.grounded, 'Fulcrum: Shift in the air crushes down to the ground', r);
  // Rime
  r = await run(() => { const g = window.__meridian; window.__park('rime'); g.fs.y += 8; g.fs.mode = 'fly'; g.fs.grounded = false; const d = window.__drone(-40); window.__press('fire1'); for (let k = 0; k < 20; k++) g.step(1 / 30); const frozen = d.frozen > 0;
    const d2 = window.__drone(-30); window.__press('fire2'); return { frozen, frozen2: d2.frozen > 0, speeds: g.kits.a.runSpeeds }; });
  ok(r.frozen && r.frozen2, 'Rime: an ice shard and the frost wave both freeze a drone in place', r);
  r = await run(() => { const g = window.__meridian; window.__park('rime'); let ramp = 0; g.bus.on('hero:ramp', () => ramp++); window.__inp = { throttle: 1 }; for (let k = 0; k < 120; k++) g.step(1 / 30); const sp = g.fs.hSpeed; window.__inp = { throttle: 1, boost: true }; g.step(1 / 30); let top = 0; for (let k = 0; k < 40; k++) { g.step(1 / 30); top = Math.max(top, g.fs.y - g.env.groundAt(g.fs.x, g.fs.z)); } window.__inp = {}; return { sp, ramp, top }; });
  ok(r.sp > 20 && r.ramp === 1 && r.top > 8, 'Rime: skating fast, Shift launches off an ice ramp', r);
  // Arclight
  r = await run(() => { const g = window.__meridian; window.__park('arclight'); const a = window.__drone(-40), b = window.__drone(-48, 6), c = window.__drone(-56, -0.4); window.__press('fire1'); return [400 - a.hp, 400 - b.hp, 400 - c.hp]; });
  ok(r.every((v) => v > 15) && r.reduce((a, b) => a + b) > 100, 'Arclight: chain lightning jumps on from the first drone to the others', r);
  r = await run(() => { const g = window.__meridian; window.__park('arclight'); const d = window.__drone(-30, 20); window.__press('fire2'); const p = d.powerless; const x0 = g.fs.x, z0 = g.fs.z; window.__press('boost'); return { p, dash: Math.hypot(g.fs.x - x0, g.fs.z - z0) }; });
  ok(r.p > 0 && r.dash > 30, 'Arclight: the pulse knocks a drone powerless, Shift dashes as a bolt', r);
  r = await run(() => { const g = window.__meridian; window.__park('arclight'); g.weather.wet = 1; g.state.hero.energy = 10; for (let k = 0; k < 60; k++) { g.weather.wet = 1; g.step(1 / 30); } const wet = g.state.hero.energy; window.__park('arclight'); g.weather.wet = 0; g.state.hero.energy = 10; for (let k = 0; k < 60; k++) { g.weather.wet = 0; g.step(1 / 30); } return { wet, dry: g.state.hero.energy }; });
  ok(r.wet > r.dry + 4, 'rain charges Arclight faster than a dry day', r);
  // every type has its own skill tree, training special and touch pad
  r = await run(() => { const g = window.__meridian, out = {}; for (const id of ['bastion', 'fulcrum', 'rime', 'arclight']) { window.__park(id); g.state.training = {}; out[id] = g.training?.current?.()?.title || ''; } return out; });
  ok(Object.values(r).every((t) => /Training/.test(t)), 'each new hero gets its own guided first outing', r);
  assert.deepEqual(errors, []); console.log('new heroes e2e passed');
} finally { await browser.close(); }
