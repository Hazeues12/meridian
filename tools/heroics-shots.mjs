// Pictures of the heroics layer for checking by eye: node tools/heroics-shots.mjs [html] [outdir]
import { resolve } from 'node:path';
import { mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';

const target = process.argv[2] || 'dist/meridian.html', out = process.argv[3] || '/tmp/heroics-shots';
mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage(); page.on('pageerror', (e) => console.log('ERR', e.message));
  await page.setViewport({ width: 1280, height: 760 });
  await page.goto(pathToFileURL(resolve(target)).href);
  await page.waitForFunction('window.__meridian?.ui && window.__meridian.buildings.count > 0 && window.__meridian.traffic.peds.length > 20', { timeout: 120000 });
  await page.evaluate(() => { const g = window.__meridian; cancelAnimationFrame(g._raf); g.skipRender = true; g.director.ladder = null; g.director.nextSpawn = 1e9; for (const i of [...g.director.active()]) g.director.abandon(i.id); g.clock.setLocalHour(15); });
  const shot = async (name, setup) => {
    await page.evaluate(setup);
    await page.evaluate(() => { const g = window.__meridian; g.skipRender = false; g.step(0.016); g.skipRender = true; });
    await page.screenshot({ path: `${out}/${name}.png` }); console.log('saved', name);
  };
  await shot('villain', () => { const g = window.__meridian; g.heroics.rehearse(5); for (let k = 0; k < 30; k++) g.step(0.1); const i = g.director.active().find((q) => q.type.startsWith('v_')), b = g.director.rt.get(i.id).boss; Object.assign(g.fs, { x: b.x - 14, y: b.y + 1, z: b.z + 14, vx: 0, vy: 0, vz: 0, mode: 'fly' }); g.aim.yaw = Math.atan2(b.x - g.fs.x, -(b.z - g.fs.z)); g.aim.pitch = 0; for (let k = 0; k < 10; k++) g.step(0.05); });
  await shot('alert', () => { const g = window.__meridian; for (const i of [...g.director.active()]) g.director.abandon(i.id); g.heroics.startVillain('lodestar'); g.step(0.3); });
  await shot('asteroid', () => { const g = window.__meridian; g.heroics.villains.s.alert = null; g.heroics.startCatastrophe('asteroid', true); const C = g.heroics.cat; C.active.t = 30; const alt = C.asteroidAlt(); Object.assign(g.fs, { y: alt - 2500, vx: 0, vy: 0, vz: 0 }); g.aim.pitch = 1.2; for (let k = 0; k < 6; k++) g.step(0.02); });
  await shot('orbit', () => { const g = window.__meridian; g.heroics.cat.abort(); g.clock.setLocalHour(10); Object.assign(g.fs, { y: 420000, vx: 0, vy: 0, vz: 0 }); g.aim.pitch = -0.6; for (let k = 0; k < 8; k++) g.step(0.05); });
  await shot('sunshade', () => { const g = window.__meridian; g.heroics.startCatastrophe('sunshade', true); Object.assign(g.fs, { y: 1100000, vx: 0, vy: 0, vz: 0 }); g.aim.pitch = 1.3; for (let k = 0; k < 8; k++) g.step(0.05); });
  await shot('boom', () => { const g = window.__meridian; g.heroics.cat.abort(); g.clock.setLocalHour(15); const gy = g.env.groundAt(g.fs.x, g.fs.z); Object.assign(g.fs, { y: gy + 120, vx: 330, vy: 0, vz: 0, tier: 3 }); g.aim.yaw = Math.PI / 2; g.aim.pitch = -0.1; g.step(0.03); Object.assign(g.fs, { vx: 520 }); g.step(0.03); g.step(0.03); });
  await shot('thief', () => { const g = window.__meridian; for (let r = 300; r < 1200; r += 200) { const ll = g.frame.toLL(g.fs.x + r, g.fs.z), i = g.director.spawn('mugging', ll.lat, ll.lon); if (i) { window.__m = i.id; break; } } for (let k = 0; k < 5; k++) g.step(0.1); const a = g.director.rt.get(window.__m).thief; Object.assign(g.fs, { x: a.x + 9, y: (a.y || 0) + 4, z: a.z + 9, vx: 0, vy: 0, vz: 0 }); g.aim.yaw = Math.atan2(a.x - g.fs.x, -(a.z - g.fs.z)); g.aim.pitch = -0.25; g.step(0.05); });
  await shot('threats-tab', () => { const g = window.__meridian; g.ui.tab = 'threats'; g.ui.setOpen('menu'); });
  await shot('phone-tab', () => { const g = window.__meridian; g.heroics.story.react('villainDown', { villain: 'Lodestar' }, { force: true }); g.ui.tab = 'phone'; g.ui.renderMenu(); });
} finally { await browser.close(); }
