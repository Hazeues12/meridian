// Pictures of worlds in the space view: node tools/space-shots.mjs [dist/meridian.html] [out dir] [ids...]
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';
const [target = 'dist/meridian.html', out = '/tmp/space', ...ids] = process.argv.slice(2);
const list = ids.length ? ids : ['jupiter', 'io', 'saturn', 'titan', 'iapetus', 'mars', 'pluto', 'charon', 'triton', 'europa', 'uranus', 'neptune'];
fs.mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--allow-file-access-from-files'] });
const page = await browser.newPage(); page.on('pageerror', (e) => console.log('ERR', e.message));
await page.setViewport({ width: 900, height: 560 });
await page.goto(/^http/.test(target) ? target : pathToFileURL(resolve(target)).href);
await page.waitForFunction('window.__meridian?.ui && window.__meridian.buildings.count > 0', { timeout: 120000 });
await page.evaluate(() => { const g = window.__meridian; cancelAnimationFrame(g._raf); g.skipRender = true; g.kits.apply({ archetype: 'paragon', created: true }); g.space.enter(); });
if (process.env.NIGHT) await page.evaluate(() => { window.__night = true; });
for (const id of list) {
  const info = await page.evaluate(async (id) => {
    const g = window.__meridian, S = g.space; S.target = null; S.grounded = null; g.fs.tier = 0; S.vel = [0, 0, 0];
    const at = () => S._pos(S.jd())[id], rad = { saturn: 4.2, uranus: 3.4 }[id] || 3;
    for (let n = 0; n < 50; n++) { // sit sunward-and-aside of the world, look at it, let its maps load
      const P = S._pos(S.jd()), b = at(), sun = P.sun, toS = sun.map((v, k) => v - b[k]), ls = Math.hypot(...toS), u = toS.map((v) => (v / ls) * (window.__night ? -1 : 1));
      const side = [-u[1], u[0], 0.3], sl = Math.hypot(...side), dir = u.map((v, k) => v * 0.75 + side[k] / sl * 0.66), R = Math.max(S.meshes[id].scale.x || 0, id === 'earth' ? 6371 : 100);
      S.pos = b.map((v, k) => v + dir[k] * R * rad); S.vel = [0, 0, 0];
      const toB = b.map((v, k) => v - S.pos[k]), L = Math.hypot(...toB), loc = new (S.cam.position.constructor)(toB[0] / L, toB[1] / L, toB[2] / L).applyQuaternion(S.q);
      g.aim.yaw = Math.atan2(loc.x, -loc.z); g.aim.pitch = Math.asin(Math.max(-1, Math.min(1, loc.y)));
      g.skipRender = false; g.step(1 / 30); if (n % 5 === 0) await new Promise((q) => setTimeout(q, 80));
    }
    g.skipRender = true; return { map: S.maps.state[id] };
  }, id);
  await page.screenshot({ path: `${out}/${id}.png` }); console.log(id, JSON.stringify(info));
}
await browser.close();
