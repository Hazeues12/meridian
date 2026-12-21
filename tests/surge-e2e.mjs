// Build first: node tests/surge-e2e.mjs — a storm surge and Undertow flood the real New York waterfront.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage(), errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(pathToFileURL(resolve(process.argv[2] || 'dist/meridian.html')).href);
  await page.waitForFunction('window.__meridian?.ui && window.__meridian.buildings.count > 0', { timeout: 120000 });
  const run = (type) => page.evaluate((type) => {
    const g = window.__meridian; cancelAnimationFrame(g._raf); g.skipRender = true; g.director.ladder = null; g.director.nextSpawn = 1e9;
    for (const i of [...g.director.active()]) g.director.abandon(i.id); for (let k = 0; k < 30; k++) g.step(0.1);
    g.teleport(40.7033, -74.0170, 200); for (let k = 0; k < 40; k++) g.step(0.1); // the Battery, lower Manhattan
    const i = g.director.spawn(type, 40.7033, -74.0170); if (!i) return { none: true };
    for (let k = 0; k < 300; k++) g.step(0.1);
    const rt = g.director.rt.get(i.id), C = g.coastal, out = { coastal: !!rt.coastal, hold: !!C.event?.hold, wet: C.grid?.wet ?? 0, max: C.grid?.max ?? 0, sheets: g.floodView.items?.size ?? 0 };
    if (type === 'storm') { i.hazard = 0; } else rt.boss.hp = 0;
    i.timer = 0.05; for (let k = 0; k < 30; k++) g.step(0.1);
    out.released = !C.event?.hold; return out;
  }, type);
  for (const type of ['storm', 'v_undertow']) {
    const r = await run(type); console.log(type, JSON.stringify(r));
    assert.ok(r.coastal && r.hold && r.wet > 20 && r.max > 0.3 && r.released, `${type}: ${JSON.stringify(r)}`);
  }
  assert.deepEqual(errors, []); console.log('surge e2e passed');
} finally { await browser.close(); }
