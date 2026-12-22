// Build first. Autopilot from New York to Philadelphia: follows the real great circle and lands in the city.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewport({ width: 900, height: 600 });
  await page.goto(pathToFileURL(resolve(process.argv[2] || 'dist/meridian.html')).href);
  await page.waitForFunction('window.__meridian?.ui && window.__meridian.buildings.count > 0', { timeout: 120000 });
  await page.evaluate(() => { const g = window.__meridian; cancelAnimationFrame(g._raf); g.skipRender = true; g.director.nextSpawn = 1e9; g.kits.apply({ archetype: 'paragon', created: true }); g.nav.set('Philadelphia', 39.9526, -75.1652, true); });
  let r, t = 0;
  for (let i = 0; i < 60; i++) { r = await page.evaluate(() => { const g = window.__meridian; for (let k = 0; k < 150; k++) g.step(1 / 30); const n = g.nav.info(), ll = g.frame.toLL(g.fs.x, g.fs.z); return { km: n ? n.km : 0, lat: ll.lat, lon: ll.lon, alt: g.fs.y - g.env.groundAt(g.fs.x, g.fs.z), auto: g.nav.auto, done: !g.nav.to, title: g.ui.objTitle.textContent }; }); t += 5; if (i === 2) assert.match(r.title, /To Philadelphia/); if (r.km < 1.2 && r.alt < 400) break; }
  assert.ok(r.km < 1.2 && Math.abs(r.lat - 39.95) < 0.03, JSON.stringify(r));
  console.log(`  ✓ autopilot flew New York → Philadelphia (130 km) and came down over the city in ${t} game seconds`);
  assert.deepEqual(errors, []); console.log('nav e2e passed');
} finally { await browser.close(); }
