// A picture of each hero type using its powers: node tools/hero-shots.mjs [dist/meridian.html] [out dir] [ids...]
import { resolve } from 'node:path'; import { pathToFileURL } from 'node:url'; import fs from 'node:fs'; import puppeteer from 'puppeteer-core';
const [target = 'dist/meridian.html', out = '/tmp/heroes', ...ids] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', protocolTimeout: 900000, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage(); page.on('pageerror', (e) => console.log('ERR', e.message)); await page.setViewport({ width: 640, height: 400 });
await page.goto(pathToFileURL(resolve(target)).href); await page.waitForFunction('window.__meridian?.ui && window.__meridian.buildings.count > 0', { timeout: 120000 });
await page.evaluate(() => { const g = window.__meridian; cancelAnimationFrame(g._raf); g.skipRender = true; g.director.nextSpawn = 1e9; window.__inp = {}; const snap = g.input.snapshot.bind(g.input); g.input.snapshot = (dt) => Object.assign(snap(dt), window.__inp); document.getElementById('mhud')?.classList.add('off'); });
for (const id of ids.length ? ids : ['bastion', 'fulcrum', 'rime', 'arclight']) {
  await page.evaluate(async (id) => { const g = window.__meridian; for (const b of [...g.physics.bodies]) if (b.kind === 'threat') g.physics.remove(b);
    g.kits.apply({ archetype: id, created: true }); g.state.hero.energy = 100; const p = g.frame.toLocal(40.7812, -73.9665); const air = ['bastion', 'fulcrum'].includes(id);
    Object.assign(g.fs, { x: p.x, z: p.z, y: g.env.groundAt(p.x, p.z) + (air ? 25 : 1.2), vx: 0, vy: 0, vz: 0, mode: air ? 'fly' : 'ground', tier: 2 }); g.aim.yaw = 0.5; g.aim.pitch = air ? -0.15 : 0;
    const f = g.fs; for (let k = 0; k < 3; k++) { const d = g.physics.add({ pos: [f.x + Math.sin(0.5) * (40 + k * 8), f.y + (k - 1) * 3, f.z - Math.cos(0.5) * (40 + k * 8)], radius: 1.2, mass: 80, kind: 'threat', hp: 4000, data: {} }); d.pinned = true; }
    const key = { bastion: 'fire2', fulcrum: 'fire1', rime: 'fire2', arclight: 'fire1' }[id];
    if (id === 'rime') { window.__inp = { throttle: 1 }; for (let k = 0; k < 40; k++) g.step(1 / 30); window.__inp = {}; g.fs.vx *= 0.2; g.fs.vz *= 0.2; }
    for (let k = 0; k < 14; k++) { window.__inp = k < 2 || (id === 'arclight' && k % 4 === 0) ? { [key]: true } : {}; g.skipRender = k < 13; g.step(1 / 30); await new Promise((q) => setTimeout(q, 20)); }
    g.skipRender = true; }, id);
  await page.screenshot({ path: `${out}/${id}.png` }); console.log(id);
}
await browser.close();
