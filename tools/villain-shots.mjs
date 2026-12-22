// Pictures of villains mid-fight: node tools/villain-shots.mjs [dist/meridian.html] [out dir] [ids...]
import { resolve } from 'node:path'; import { pathToFileURL } from 'node:url'; import fs from 'node:fs'; import puppeteer from 'puppeteer-core';
const [target = 'dist/meridian.html', out = '/tmp/villains', ...ids] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', protocolTimeout: 900000, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage(); page.on('pageerror', (e) => console.log('ERR', e.message)); await page.setViewport({ width: 560, height: 380 });
await page.goto(pathToFileURL(resolve(target)).href); await page.waitForFunction('window.__meridian?.ui && window.__meridian.buildings.count > 0', { timeout: 120000 });
await page.evaluate(async () => { const g = window.__meridian; cancelAnimationFrame(g._raf); g.skipRender = true; g.director.nextSpawn = 1e9; document.getElementById('mhud')?.classList.add('off'); g.kits.apply({ archetype: 'paragon', created: true }); g.teleport(-33.8653, 151.2167, 1.2); for (let k = 0; k < 60; k++) { g.step(1 / 30); await new Promise((q) => setTimeout(q, 20)); } });
for (const id of ids.length ? ids : ['basalt', 'halcyon', 'mire', 'vesper']) {
  await page.evaluate(async (id) => { const g = window.__meridian, H = g.heroics;
    for (const i of g.director.active().filter((x) => x.type.startsWith('v_'))) { const rt = g.director.rt.get(i.id); if (rt?.boss) rt.boss.hp = 0; } for (let k = 0; k < 20; k++) g.step(1 / 30); H.villains.s.alert = null;
    H.startVillain(id, true); for (let k = 0; k < 40; k++) g.step(1 / 30);
    const inc = g.director.active().filter((i) => i.type === `v_${id}`).pop(), rt = g.director.rt.get(inc.id), b = rt.boss;
    if (id === 'halcyon') { rt.sat = 0.01; } for (let k = 0; k < 60; k++) g.step(1 / 30);
    const far = id === 'basalt' ? 110 : 36; let sat = (rt.minions || []).find((o) => o.mk === 'satellite'); if (sat) { sat.x = b.x + 15; sat.z = b.z; sat.y = b.y + 30; }
    for (let k = 0; k < 6; k++) { const dx = g.fs.x - b.x, dz = g.fs.z - b.z, d = Math.hypot(dx, dz) || 1; g.fs.x = b.x + dx / d * far; g.fs.z = b.z + dz / d * far; g.fs.y = b.y + (id === 'basalt' ? 45 : 18); g.fs.mode = 'fly'; g.fs.vx = g.fs.vy = g.fs.vz = 0;
      const yaw = Math.atan2(b.x - g.fs.x, -(b.z - g.fs.z)); g.aim.yaw = yaw; g.fs.yaw = yaw; g.aim.pitch = Math.atan2(b.y - g.fs.y + (id === 'halcyon' ? 10 : 0), far) ; g.skipRender = k < 5; g.step(1 / 30); await new Promise((q) => setTimeout(q, 40)); }
    g.skipRender = true; }, id);
  await page.screenshot({ path: `${out}/${id}.png` }); console.log(id);
}
await browser.close();
