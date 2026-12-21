// Build first. Each hero type in the real game: movement, its powers, and the creator screen.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';
const target = process.argv[2] || 'dist/meridian.html', shots = process.env.SHOTS;
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const log = (...a) => console.log('  ✓', ...a);
try {
  const page = await browser.newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewport({ width: 1280, height: 800 });
  await page.goto(pathToFileURL(resolve(target)).href + '?creator');
  await page.waitForFunction('window.__meridian?.ui && window.__meridian.buildings.count > 0 && window.__meridian.traffic.peds.length > 20', { timeout: 120000 });
  assert.ok(await page.evaluate(() => window.__meridian.creator.open), 'creator opens with ?creator');
  const shot = async (name, vw) => { if (!shots) return; if (vw) await page.setViewport(vw); await page.evaluate(() => { const g = window.__meridian; g.skipRender = false; g.step(0.016); g.skipRender = true; }); await page.screenshot({ path: `${shots}/${name}.png` }); };
  await page.evaluate(() => { const g = window.__meridian; cancelAnimationFrame(g._raf); g.skipRender = true; });
  for (const id of ['paragon', 'velocity', 'colossus', 'weaver', 'pyre']) { await page.click(`#mcreate .card[data-id="${id}"]`); await shot('creator-' + id); }
  assert.equal(await page.evaluate(() => window.__meridian.state.character.archetype), 'pyre');
  await page.$eval('#mcname', (e) => { e.value = ''; }); await page.type('#mcname', 'Ember');
  await page.click('#mcreate .go');
  const st = await page.evaluate(() => ({ open: window.__meridian.creator.open, c: window.__meridian.state.character }));
  assert.ok(!st.open && st.c.created && st.c.name === 'Ember', JSON.stringify(st)); log('creator: pick, name, start');

  await page.evaluate(() => {
    const g = window.__meridian; g.director.ladder = null; g.director.nextSpawn = 1e9;
    window.__inp = {}; const snap = g.input.snapshot.bind(g.input); g.input.snapshot = (dt) => Object.assign(snap(dt), window.__inp);
    window.__as = (id) => { g.kits.apply({ archetype: id, created: true }); g.state.hero.energy = 100; window.__inp = {}; };
    window.__flat = () => { // a clear stretch: the middle of Central Park's Great Lawn
      const p = g.frame.toLocal(40.7812, -73.9665); Object.assign(g.fs, { x: p.x, z: p.z, y: g.env.groundAt(p.x, p.z) + 1.2, vx: 0, vy: 0, vz: 0, mode: 'ground', grounded: true, tier: 1 }); g.aim.yaw = 0; g.aim.pitch = 0; };
  });
  const step = (n, dt = 1 / 30) => page.evaluate((n, dt) => { for (let k = 0; k < n; k++) window.__meridian.step(dt); }, n, dt);
  const fs = () => page.evaluate(() => { const f = window.__meridian.fs; return { x: f.x, y: f.y, z: f.z, mode: f.mode, h: f.hSpeed, g: f.grounded }; });

  // speedster
  await page.evaluate(() => { window.__as('velocity'); window.__flat(); window.__meridian.fs.tier = 2; window.__inp = { throttle: 1, toggleFly: true }; });
  await step(60);; let f = await fs(); assert.equal(f.mode, 'ground'); assert.ok(f.h > 80, 'run speed ' + f.h);
  const t0 = await page.evaluate(() => window.__meridian.clock.t); await page.evaluate(() => { window.__inp = { throttle: 1, boost: true }; }); await step(30);
  const dtw = (await page.evaluate(() => window.__meridian.clock.t)) - t0; assert.ok(dtw < 0.5 * 1 * 60, 'bullet time world advanced ' + dtw); // clock runs 60× game time
  log(`speedster runs ${Math.round(f.h)} m/s at tier 3, bullet time slows the world`);

  // giant leap
  await page.evaluate(() => { window.__as('colossus'); window.__flat(); window.__inp = { throttle: 1 }; }); await step(3);
  await page.evaluate(() => { window.__inp = { throttle: 1, jump: true, run: true }; }); await step(1);
  await page.evaluate(() => { window.__inp = { throttle: 1 }; }); let peak = 0; for (let i = 0; i < 20; i++) { await step(5); peak = Math.max(peak, (await fs()).y); }
  assert.ok(peak > 600, 'leap peak ' + peak); log(`giant super-leap peaks ${Math.round(peak)} m`);

  // blink
  await page.evaluate(() => { window.__as('blink'); window.__flat(); window.__meridian.aim.pitch = 0.03; });
  let a = await fs(); await page.evaluate(() => { window.__inp = { fire1: true }; }); await step(1); await page.evaluate(() => { window.__inp = {}; }); await step(1);
  let b = await fs(); const d = Math.hypot(b.x - a.x, b.z - a.z); assert.ok(d > 60 && d <= 301, 'blink ' + d);
  assert.ok(await page.evaluate(() => !window.__meridian.powers.heat.on), 'blink fires no beam'); log(`blink jumps ${Math.round(d)} m`);

  // weaver swing
  await page.evaluate(() => { window.__as('weaver'); const g = window.__meridian, p = g.frame.toLocal(40.7536, -73.9832); Object.assign(g.fs, { x: p.x, z: p.z, y: 60, vx: 0, vy: 0, vz: -20, mode: 'ground', grounded: false }); g.aim.yaw = 0; g.aim.pitch = 0.3; window.__inp = { boost: true, throttle: 1 }; });
  await step(20); const sw = await page.evaluate(() => !!window.__meridian.kits.swing); assert.ok(sw, 'swing line'); log('weaver swings from a line');

  // tidecaller swims fast
  await page.evaluate(() => { window.__as('tidecaller'); const g = window.__meridian, p = g.frame.toLocal(40.70, -74.03); Object.assign(g.fs, { x: p.x, z: p.z, y: -5, vx: 0, vy: 0, vz: 0, mode: 'fly', tier: 4 }); g.aim.yaw = 0; g.aim.pitch = 0; window.__inp = { throttle: 1 }; });
  await step(90); f = await fs(); assert.ok(f.h > 200, 'swim ' + f.h); log(`tidecaller swims ${Math.round(f.h)} m/s`);

  // paragon unchanged
  await page.evaluate(() => { window.__as('paragon'); window.__flat(); window.__inp = { toggleFly: true }; }); await step(1); await page.evaluate(() => { window.__inp = { throttle: 1 }; }); await step(30);
  f = await fs(); assert.equal(f.mode, 'fly'); log('paragon still flies');
  await page.evaluate(() => { window.__as('arcanist'); window.__meridian.aim.pitch = 0; window.__inp = { fire1: true }; }); await step(3);
  assert.ok(await page.evaluate(() => !window.__meridian.powers.heat.on && window.__meridian.kits.abilities.shots.some((s) => s.kind === 'bolt'))); log('arcanist casts a bolt (not a beam)');
  if (shots) { await page.evaluate(() => { window.__as('colossus'); window.__flat(); }); await step(5); await shot('colossus-world'); }
  if (shots) { // the creator on a phone
    const p2 = await browser.newPage(); await p2.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await p2.goto(pathToFileURL(resolve(target)).href + '?creator'); await p2.waitForFunction('window.__meridian?.creator?.open && window.__meridian.buildings.count > 0', { timeout: 120000 });
    await new Promise((r) => setTimeout(r, 4000)); await p2.screenshot({ path: `${shots}/creator-phone.png` });
  }
  assert.deepEqual(errors, []); console.log('kits e2e: all passed');
} finally { await browser.close(); }
