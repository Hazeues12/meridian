// Build first. Training, Blink jumping a drone away, who can reach space, key remapping, creator body options, save code.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ok = (c, m, r) => { assert.ok(c, m + ' ' + JSON.stringify(r ?? '')); console.log('  ✓', m); };
try {
  const page = await browser.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewport({ width: 1100, height: 700 });
  await page.goto(pathToFileURL(resolve(process.argv[2] || 'dist/meridian.html')).href);
  await page.waitForFunction('window.__meridian?.ui && window.__meridian.buildings.count > 0', { timeout: 120000 });
  await page.evaluate(() => { const g = window.__meridian; cancelAnimationFrame(g._raf); g.skipRender = true; g.director.nextSpawn = 1e9; window.__inp = {}; const snap = g.input.snapshot.bind(g.input); g.input.snapshot = (dt) => Object.assign(snap(dt), window.__inp); g.state.training = {}; });
  // training: Velocity's first steps
  const tr = await page.evaluate(() => { const g = window.__meridian; g.kits.apply({ archetype: 'velocity', created: true }); g.state.hero.energy = 100; const p = g.frame.toLocal(40.7812, -73.9665); Object.assign(g.fs, { x: p.x, z: p.z, y: g.env.groundAt(p.x, p.z) + 1.2, mode: 'ground', tier: 2 }); window.__inp = { throttle: 1 }; for (let k = 0; k < 150; k++) g.step(1 / 30); const s1 = g.state.training.velocity.step; window.__inp = {}; g.step(1 / 30); for (let k = 0; k < 3; k++) { window.__inp = { fire1: true }; g.step(1 / 30); window.__inp = {}; for (let j = 0; j < 6; j++) g.step(1 / 30); } return { s1, s2: g.state.training.velocity.step, title: g.ui.objTitle.textContent }; });
  ok(tr.s1 >= 1 && tr.s2 >= 2 && /Training · Velocity/.test(tr.title), 'Velocity training: run 400 m, then use punches, shown in the objective box', tr);
  // Blink jumps a drone away
  const bj = await page.evaluate(() => { const g = window.__meridian; g.kits.apply({ archetype: 'blink', created: true }); g.state.hero.energy = 100; const f = g.fs; const d = g.physics.add({ pos: [f.x, f.y + 0.5, f.z - 40], radius: 1.2, mass: 80, kind: 'threat', hp: 400, data: {} }); d.pinned = true; g.aim.yaw = 0; g.aim.pitch = 0; window.__inp = { fire2: true }; g.step(1 / 30); window.__inp = {}; g.step(1 / 30); return { dy: d.y - f.y, hp: d.hp, pinned: d.pinned }; });
  ok(bj.dy > 100 && bj.hp < 400 && !bj.pinned, 'Blink, aimed at a drone, jumps it 150 m up and drops it', bj);
  // space: Velocity cannot, Kinetic can, Blink pays for orbit
  const sp = await page.evaluate(() => { const g = window.__meridian, out = {}; g.kits.apply({ archetype: 'velocity', created: true }); Object.assign(g.fs, { y: 1001000, vy: 100, mode: 'fly' }); out.velocity = g.space.shouldEnter(g.fs); g.kits.apply({ archetype: 'kinetic', created: true }); Object.assign(g.fs, { y: 1001000, vy: 100, mode: 'fly' }); out.kinetic = g.space.shouldEnter(g.fs); g.kits.apply({ archetype: 'blink', created: true }); g.state.hero.energy = 30; out.blinkPoor = g.space.portalUp(); g.state.hero.energy = 100; g.space.portalUp(); out.blink = g.space.active; out.left = g.state.hero.energy; g.space.exit(); return out; });
  ok(!sp.velocity && sp.kinetic && sp.blinkPoor === false && sp.blink && sp.left <= 40, 'space: Velocity cannot go, Kinetic can, Blink can for 60 stamina', sp);
  // key remap: Fly/walk moved to G
  const km = await page.evaluate(() => { const g = window.__meridian; g.state.flags.keys = { KeyF: 'KeyG', KeyG: 'KeyF' }; g.input.setBinds(g.state.flags.keys); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyG' })); const s = g.input.snapshot(0); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyG' })); g.input.setBinds({}); return s.toggleFly; });
  ok(km === true, 'pressing G does Fly / walk after moving it there in Options');
  // creator body options reach the model
  const cr = await page.evaluate(() => { const g = window.__meridian; g.kits.apply({ archetype: 'paragon', created: true, build: 'heavy', height: 1.1, skin: 0x6e4428 }); return { w: g.avatar.bank.scale.x, s: g.avatar.kitScale }; });
  ok(cr.w > 1.1 && Math.abs(cr.s - 1.1) < 1e-9, 'heavy build and 207 cm height show on the hero', cr);
  // Options shows keys, larger text and the save code
  const op = await page.evaluate(() => { const g = window.__meridian; g.ui.tab = 'options'; g.ui.setOpen('menu'); const t = document.querySelector('.mov')?.innerText || ''; g.ui.setOpen(null); return { keys: /Keys/.test(t) && /Fly \/ walk/.test(t), save: /Copy save code/.test(t), big: /Larger text/.test(t) }; });
  ok(op.keys && op.save && op.big, 'Options has key remapping, larger text and the save code', op);
  assert.deepEqual(errors, []); console.log('gaps e2e passed');
} finally { await browser.close(); }
