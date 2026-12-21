// How the planet looks from high up: node tools/altitude-shots.mjs [html] [outdir]
import { resolve } from 'node:path'; import { mkdirSync } from 'node:fs'; import { pathToFileURL } from 'node:url'; import puppeteer from 'puppeteer-core';
const [html = 'dist/meridian.html', out = '/tmp/alt'] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const SHOTS = [['nyc-1km', 40.75, -73.99, 1200, -0.35], ['nyc-20km', 40.70, -74.02, 20000, -0.5], ['nyc-83km', 40.70, -74.02, 83000, -0.9], ['nyc-150km', 40.70, -74.02, 150000, -0.7], ['orbit-400km', 40.70, -74.02, 400000, -0.35], ['alps-30km', 46.0, 7.9, 30000, -0.45], ['grandcanyon-25km', 36.1, -112.1, 25000, -0.45]];
try {
  const page = await browser.newPage(); page.on('pageerror', (e) => console.log('ERR', e.message)); await page.setViewport({ width: 700, height: 900 });
  await page.goto(pathToFileURL(resolve(html)).href);
  await page.waitForFunction('window.__meridian?.ui', { timeout: 120000 });
  for (const [name, lat, lon, alt, pitch] of SHOTS) {
    await page.evaluate((lat, lon, alt) => { const g = window.__meridian; cancelAnimationFrame(g._raf); g.skipRender = true; g.director.ladder = null; g.teleport(lat, lon, alt); g.clock.setLocalHour(12); }, lat, lon, alt);
    for (let k = 0; k < 70; k++) { await page.evaluate((alt, pitch) => { const g = window.__meridian; for (let i = 0; i < 3; i++) { Object.assign(g.fs, { y: alt, vx: 0, vy: 0, vz: 0 }); g.aim.pitch = pitch; g.step(0.05); } }, alt, pitch); await new Promise((r) => setTimeout(r, 400)); }
    const info = await page.evaluate(() => { const g = window.__meridian; g.ui.setHud?.(false); g.skipRender = false; g.step(0.016); g.skipRender = true; const d = [...g.terrain.drapes.values()]; return { drapes: d.length, photo: d.filter((x) => x.aerial === 'ok' || x.aerial === 'partial').length, globe: g.heroics.globe.photo }; });
    await page.screenshot({ path: `${out}/${name}.png` }); console.log(name, JSON.stringify(info));
  }
} finally { await browser.close(); }
