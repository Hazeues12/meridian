// Low coast check: node tools/coast-shot.mjs [html] [out.png] [lat] [lon] — the user's Miami view from ~270 m up.
import { resolve } from 'node:path'; import { pathToFileURL } from 'node:url'; import puppeteer from 'puppeteer-core';
const [html = 'dist/meridian.html', out = '/tmp/coast.png', lat = '25.7781', lon = '-80.1860'] = process.argv.slice(2);
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage(); page.on('pageerror', (e) => console.log('ERR', e.message)); await page.setViewport({ width: 900, height: 900 });
  await page.goto(pathToFileURL(resolve(html)).href);
  await page.waitForFunction('window.__meridian?.ui', { timeout: 120000 });
  await page.evaluate((lat, lon) => { const g = window.__meridian; cancelAnimationFrame(g._raf); g.skipRender = true; g.director.ladder = null; g.director.nextSpawn = 1e9; g.clock.setLocalHour(10.5); g.teleport(lat, lon, 270); }, +lat, +lon);
  for (let k = 0; k < 90; k++) { await page.evaluate(() => { const g = window.__meridian; for (let i = 0; i < 4; i++) g.step(0.05); }); await new Promise((r) => setTimeout(r, 400)); }
  const info = await page.evaluate(() => { const g = window.__meridian; g.fs.vx = g.fs.vy = g.fs.vz = 0; g.aim.pitch = -0.32; for (let i = 0; i < 20; i++) g.step(0.05); g.skipRender = false; g.step(0.016); return { stats: g.stream.stats, buildings: g.buildings.count, ok: g.net?.ok, drape: g.terrain.drape?.aerialState }; });
  console.log(JSON.stringify(info)); await page.screenshot({ path: out });
} finally { await browser.close(); }
