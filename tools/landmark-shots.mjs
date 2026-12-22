// Screenshots of landmarks in daylight: node tools/landmark-shots.mjs dist/meridian.html outdir id1 id2 ...
import { resolve } from 'node:path'; import { pathToFileURL } from 'node:url'; import puppeteer from 'puppeteer-core';
const [file, out, ...ids] = process.argv.slice(2);
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage(); page.on('pageerror', (e) => console.log('ERR', e.message)); await page.setViewport({ width: 900, height: 600 });
await page.goto(pathToFileURL(resolve(file)).href + '?nocreator'); await page.waitForFunction('window.__meridian?.ui && window.__meridian.buildings.count > 0', { timeout: 120000 });
await page.evaluate(() => { const g = window.__meridian; cancelAnimationFrame(g._raf); g.skipRender = true; g.director.nextSpawn = 1e9; document.getElementById('mhud').style.display = 'none'; });
for (const id of ids) {
  await page.evaluate(async (id) => { const g = window.__meridian, L = g.landmarks.all().find((l) => l.id === id); g.teleport(L.lat - 0.004, L.lon, 120); g.state.landmarks = {}; }, id);
  for (let i = 0; i < 30; i++) { await page.evaluate(() => { const g = window.__meridian; g.clock.setLocalHour(11); for (let k = 0; k < 10; k++) g.step(1 / 30); }); await new Promise((r) => setTimeout(r, 250)); if (await page.evaluate((id) => !!window.__meridian.landmarks.live.get(id), id)) break; }
  await page.evaluate(async (id) => { const g = window.__meridian, r = g.landmarks.live.get(id); if (!r) return; const H = Math.max(...r.L.parts.map((p) => p.y1)), D = Math.max(r.R * 2.2, H * 1.25); Object.assign(g.fs, { x: r.x + D * 0.35, z: r.z + D, y: g.env.groundAt(r.x, r.z) + H * 0.45 + 20, vx: 0, vy: 0, vz: 0, mode: 'fly' }); const dx = r.x - g.fs.x, dz = r.z - g.fs.z; g.aim.yaw = Math.atan2(dx, -dz); g.aim.pitch = 0; g.clock.setLocalHour(11); for (let k = 0; k < 50; k++) g.step(1 / 30); await new Promise((r) => setTimeout(r, 1500)); for (let k = 0; k < 10; k++) g.step(1 / 30); g.skipRender = false; g.step(1 / 30); g.skipRender = true; }, id);
  await page.screenshot({ path: `${out}/lm-${id}.png` }); console.log('shot', id);
}
await browser.close();
