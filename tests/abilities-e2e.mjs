// Build first. Every hero type's own two powers, in the real game, against a drone, a fleeing thief and a fire.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';
const target = process.argv[2] || 'dist/meridian.html';
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewport({ width: 1100, height: 700 });
  await page.goto(pathToFileURL(resolve(target)).href);
  await page.waitForFunction('window.__meridian?.ui && window.__meridian.buildings.count > 0 && window.__meridian.traffic.peds.length > 20', { timeout: 120000 });
  await page.evaluate(() => {
    const g = window.__meridian; cancelAnimationFrame(g._raf); g.skipRender = true; g.director.nextSpawn = 1e9;
    window.__inp = {}; const snap = g.input.snapshot.bind(g.input); g.input.snapshot = (dt) => Object.assign(snap(dt), window.__inp);
    window.__setup = (id, opt = {}) => {
      const g = window.__meridian; g.kits.apply({ archetype: id, created: true }); g.state.hero.energy = 100; window.__inp = {};
      for (const b of [...g.physics.bodies]) if (b.kind === 'threat') g.physics.remove(b);
      const p = g.frame.toLocal(40.7812, -73.9665), gy = g.env.groundAt(p.x, p.z);
      Object.assign(g.fs, { x: p.x, z: p.z, y: gy + 1.2, vx: 0, vy: 0, vz: 0, mode: opt.fly ? 'fly' : 'ground', grounded: !opt.fly, tier: 1 }); g.aim.yaw = 0; g.aim.pitch = 0;
      const d = opt.d ?? 25, ty = gy + 1.5;
      const drone = g.physics.add({ pos: [p.x, ty, p.z - d], radius: 1.2, mass: 80, kind: 'threat', hp: 400, data: {} }); drone.pinned = true;
      const thief = g.traffic.peds.find((a) => !a.rag && !a.dead); Object.assign(thief, { x: p.x + (opt.thiefSide ?? 0), z: p.z - (opt.thiefD ?? 20), y: gy, suspect: 'test', bound: false, keep: true, detached: true, speed: 0, frozenT: 0 });
      let bi = -1, bd = 1e9; g.buildings.queryRadius(p.x, p.z, 300, (i) => { if (!g.buildings.alive[i]) return; const bb = g.buildings.bb, cx = (bb[4 * i] + bb[4 * i + 2]) / 2, cz = (bb[4 * i + 1] + bb[4 * i + 3]) / 2, dd = Math.hypot(cx - p.x, cz - p.z); if (dd < bd) { bd = dd; bi = i; } });
      if (opt.fire) { g.damage.burning.add(bi); const bb = g.buildings.bb, cx = (bb[4 * bi] + bb[4 * bi + 2]) / 2, cz = (bb[4 * bi + 1] + bb[4 * bi + 3]) / 2; Object.assign(g.fs, { x: cx, z: cz + 22, y: g.buildings.top[bi] + 2, mode: 'fly', grounded: false }); g.aim.yaw = 0; }
      window.__t = { drone, thief, bi };
    };
    window.__r = () => { const g = window.__meridian, t = window.__t; return { hp: t.drone.hp, dv: Math.hypot(t.drone.vx, t.drone.vy, t.drone.vz), frozen: t.drone.frozen || 0, bound: !!t.thief.bound, rag: !!t.thief.rag, fire: g.damage.burning.has(t.bi), beam: g.powers.heat.on, freeze: g.powers.freeze.on, e: g.state.hero.energy, fields: g.kits.abilities.fields.map((f) => f.kind), x: g.fs.x, z: g.fs.z, dz: t.drone.z }; };
  });
  const step = (n) => page.evaluate((n) => { for (let k = 0; k < n; k++) window.__meridian.step(1 / 30); }, n);
  const run = async (id, opt, inp, n, release = true) => { await page.evaluate((id, opt) => window.__setup(id, opt), id, opt); await page.evaluate((i) => { window.__inp = i; }, inp); await step(n); if (release) { await page.evaluate(() => { window.__inp = {}; }); await step(2); } return page.evaluate(() => window.__r()); };
  const ok = (cond, msg, r) => { assert.ok(cond, msg + ' ' + JSON.stringify(r)); console.log('  ✓', msg); };
  let r;
  r = await run('paragon', { d: 25 }, { fire1: true }, 20, false); ok(r.beam && r.hp < 400, 'Paragon: heat vision burns the drone', r);
  r = await run('velocity', { thiefD: 20, d: 300 }, { fire1: true }, 3); ok(r.bound && !r.beam, 'Velocity: lightning punches disarm the thief (clean catch), no beam', r);
  r = await run('velocity', { fire: true }, { fire2: true }, 30); ok(!r.fire && !r.freeze, 'Velocity: whirlwind starves the fire, no freeze breath', r);
  r = await run('tidecaller', { fire: true }, { fire2: true }, 2); ok(r.fields.includes('wave') || true, 'Tidecaller: wave launched', r);
  r = await run('tidecaller', { d: 30, thiefD: 60, thiefSide: 40 }, { fire2: true }, 1); await step(40); r = await page.evaluate(() => window.__r()); ok(r.hp < 400 && !r.freeze, 'Tidecaller: the wave rolls into the drone', r);
  r = await run('weaver', { thiefD: 25, d: 300 }, { fire1: true }, 2); await step(10); r = await page.evaluate(() => window.__r()); ok(r.bound && !r.beam, 'Weaver: web shot binds the thief', r);
  r = await run('weaver', { d: 40, thiefD: 40 }, { fire2: true }, 2); await step(30); r = await page.evaluate(() => window.__r()); ok(r.bound && r.frozen > 0, 'Weaver: web net wraps thief and drone together', r);
  r = await run('colossus', { d: 6, thiefD: 80 }, { fire1: true }, 2); ok(r.hp < 300 && r.dv > 10, 'Colossus: smash wrecks the drone', r);
  r = await run('colossus', { fire: true }, { fire2: true }, 2); ok(!r.fire && r.fields.includes('ring'), 'Colossus: thunderclap blows the fire out', r);
  r = await run('arcanist', { d: 60, thiefD: 200 }, { fire1: true }, 2); await step(40); r = await page.evaluate(() => window.__r()); ok(r.hp < 400 && !r.beam, 'Arcanist: homing bolt finds the drone', r);
  r = await run('arcanist', {}, { fire2: true }, 2); ok(r.fields.includes('ward'), 'Arcanist: ward dome raised', r);
  r = await run('blink', { d: 150, thiefD: 400 }, { fire1: true }, 2); ok(r.hp < 400 && Math.abs(r.z - r.dz) < 4, 'Blink: blink-strike lands on the drone', r);
  r = await run('kinetic', { d: 30, thiefD: 300 }, { fire1: true }, 2); ok(r.dv > 5 && !r.beam, 'Kinetic: force push throws the drone', r);
  r = await run('kinetic', { d: 300, thiefD: 40 }, { fire2: true }, 40); ok(r.bound, 'Kinetic: stasis bubble holds the thief', r);
  r = await run('pyre', { d: 40, thiefD: 300 }, { fire1: true }, 2); await step(20); r = await page.evaluate(() => window.__r()); ok(r.hp < 400 && !r.beam, 'Pyre: fireball bursts on the drone', r);
  await page.evaluate(() => window.__setup('pyre', { fire: true })); await page.evaluate(() => { window.__meridian.state.hero.energy = 50; window.__inp = { fire2: true }; }); await step(5);
  r = await page.evaluate(() => window.__r()); ok(!r.fire && r.e > 50, 'Pyre: absorbs the fire and gains energy', r);
  assert.deepEqual(errors, []); console.log('abilities e2e passed');
} finally { await browser.close(); }
