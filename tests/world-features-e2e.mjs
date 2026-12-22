// Build first. The Blink's long jump (scar, jump-anywhere list, global jump), a secret place, and real sea state.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';
const target = process.argv[2] || 'dist/meridian.html', shots = process.env.SHOTS;
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ok = (c, m, r) => { assert.ok(c, m + ' ' + JSON.stringify(r ?? '')); console.log('  ✓', m); };
try {
  const page = await browser.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewport({ width: 1100, height: 700 });
  await page.goto(pathToFileURL(resolve(target)).href);
  await page.waitForFunction('window.__meridian?.ui && window.__meridian.buildings.count > 0', { timeout: 120000 });
  await page.evaluate(() => { const g = window.__meridian; cancelAnimationFrame(g._raf); g.skipRender = true; g.director.nextSpawn = 1e9; window.__inp = {}; const snap = g.input.snapshot.bind(g.input); g.input.snapshot = (dt) => Object.assign(snap(dt), window.__inp); g.kits.apply({ archetype: 'blink', created: true }); g.state.hero.energy = 100; g.state.secrets = {}; });
  const step = (n) => page.evaluate((n) => { for (let k = 0; k < n; k++) window.__meridian.step(1 / 30); }, n);
  // tap Shift: 3 km jump with a scar left behind
  const tap = await page.evaluate(() => { const g = window.__meridian, x0 = g.fs.x, z0 = g.fs.z; g.aim.pitch = 0.05; window.__inp = { boost: true }; g.step(1 / 30); window.__inp = {}; g.step(1 / 30); return { d: Math.hypot(g.fs.x - x0, g.fs.z - z0), scars: g.kits.scars.list.length }; });
  ok(tap.d > 500 && tap.scars === 1, `tapping Shift jumps ${Math.round(tap.d)} m and leaves a jump scar behind`, tap);
  if (shots) { await page.evaluate(() => { const g = window.__meridian, s = g.kits.scars.list[0]; Object.assign(g.fs, { x: s.p[0], z: s.p[2] + 12, y: s.p[1] + 1 }); g.aim.yaw = 0; g.aim.pitch = 0; g.skipRender = false; g.step(1 / 30); g.skipRender = true; }); await page.screenshot({ path: `${shots}/scar.png` }); }
  await step(200); ok(await page.evaluate(() => window.__meridian.kits.scars.list.length === 0), 'the scar closes after a few seconds');
  // hold Shift: the jump-anywhere list opens; search and jump to Paris
  await page.evaluate(() => { const g = window.__meridian; g.state.hero.energy = 100; window.__inp = { boost: true }; for (let k = 0; k < 15; k++) g.step(1 / 30); window.__inp = {}; g.step(1 / 30); });
  ok(await page.evaluate(() => window.__meridian.kits.jp?.style.display === 'block'), 'holding Shift opens the jump-anywhere list');
  await page.type('#mjq', 'Paris'); await new Promise((r) => setTimeout(r, 200));
  const hit = await page.evaluate(() => [...document.querySelectorAll('[data-lat]')].find((b) => /France/.test(b.textContent))?.dataset.name);
  ok(/Paris/.test(hit || ''), 'searching finds Paris, France', hit);
  await page.evaluate(() => [...document.querySelectorAll('[data-lat]')].find((b) => /France/.test(b.textContent)).click());
  await step(5);
  const at = await page.evaluate(() => { const g = window.__meridian, ll = g.frame.toLL(g.fs.x, g.fs.z); return { lat: ll.lat, lon: ll.lon, e: g.state.hero.energy }; });
  ok(Math.abs(at.lat - 48.86) < 0.1 && Math.abs(at.lon - 2.35) < 0.15 && at.e < 100, 'jumped across the Atlantic to Paris, paying stamina', at);
  // stopping there remembers the place for cheap jumps back
  await page.evaluate(async () => { const g = window.__meridian; for (let k = 0; k < 40; k++) { g.step(0.3); } });
  ok(await page.evaluate(() => (window.__meridian.state.jumpPlaces || []).some((p) => Math.abs(p.lat - 48.86) < 0.2)), 'Paris is remembered as a place you have been');
  // a secret: stand on top of Everest
  await page.evaluate(() => { const g = window.__meridian; g.kits.apply({ archetype: 'paragon', created: true }); g.teleport(27.9881, 86.925, 2); });
  for (let i = 0; i < 20 && !(await page.evaluate(() => window.__meridian.state.secrets.everest)); i++) await page.evaluate(() => { const g = window.__meridian; Object.assign(g.fs, { y: Math.max(8600, g.env.groundAt(g.fs.x, g.fs.z) + 1.2), vx: 0, vy: 0, vz: 0, mode: 'ground', grounded: true }); for (let k = 0; k < 20; k++) g.step(1 / 30); });
  ok(await page.evaluate(() => !!window.__meridian.state.secrets.everest), 'standing on the summit of Everest finds its secret');
  // real sea state makes the water rougher than the wind alone
  const sea = await page.evaluate(() => { const g = window.__meridian, before = g.water.roughness; g.seaState.now = { hs: 5.5, dir: 290, period: 12 }; g.step(1 / 30); return { before, after: g.water.roughness, words: g.seaState.words() }; });
  ok(sea.after > 2 && /5\.5 m from W/.test(sea.words), 'a 5.5 m North Atlantic sea makes the water storm-rough', sea);
  assert.deepEqual(errors, []); console.log('world features e2e passed');
} finally { await browser.close(); }
