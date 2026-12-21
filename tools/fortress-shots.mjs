// The fortress in the world, fully built, by day and night. node tools/fortress-shots.mjs dist/meridian.html /tmp/shots/fort [lat lon]
import puppeteer from 'puppeteer-core';
import path from 'node:path';
const [, , html, prefix, lat = '40.7028', lon = '-74.0570'] = process.argv;
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 }); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto('file://' + path.resolve(html)); await p.waitForFunction('window.__meridian && window.__meridian.city', { timeout: 180000 });
const r = await p.evaluate(async (lat, lon) => {
  const g = window.__meridian; cancelAnimationFrame(g._raf); g.skipRender = true; g.weather.useLive = false;
  g.teleport(lat, lon, 150); g.clock.lon = lon; g.clock.setLocalHour(16);
  for (let i = 0; i < 200; i++) { g.fs.vx = g.fs.vy = g.fs.vz = 0; g.step(1 / 30); await new Promise((r) => setTimeout(r, 15)); }
  let crowded = false; g.buildings.queryRadius(g.fs.x, g.fs.z, 70, () => { crowded = true; });
  const gy = g.terrain.groundAt(g.fs.x, g.fs.z), here = g.frame.toLL(g.fs.x, g.fs.z);
  const founded = g.fortress.found(here.lat, here.lon, gy > 0.5 && !crowded);
  g.state.fortress.resources = 300; for (const id of ['gym', 'archive', 'lab', 'vault']) g.fortress.build(id);
  const e0 = (g.state.hero.energy = 20);
  g.fs.y = gy + 30; for (let i = 0; i < 60; i++) { g.fs.vx = g.fs.vy = g.fs.vz = 0; g.step(1 / 30); }
  return { fit: gy > 0.5 && !crowded, gy, founded, parts: g.state.fortress.parts, energyAfter2s: Math.round(g.state.hero.energy), bonuses: g.fortress.bonuses(), regenMul: g.powers.regenMul, costMul: g.powers.costMul, toast: document.querySelector('#mhud .toast')?.textContent };
}, +lat, +lon);
console.log(JSON.stringify(r));
for (const [name, hour, d, up] of [['day', 16, 190, 90], ['night', 21.5, 220, 110]]) {
  await p.evaluate((hour, d, up) => { const g = window.__meridian, s = g.fortressView.local; g.clock.setLocalHour(hour); for (let i = 0; i < 10; i++) g.step(1 / 30); const c = g.camera; c.position.set(s.x + d, s.y + up, s.z + d * 0.7); c.lookAt(s.x, s.y + 25, s.z); c.updateMatrixWorld(); g.gfx.render(g.sky.uniforms.uNight.value); }, hour, d, up);
  await p.screenshot({ path: `${prefix}_${name}.png` });
}
console.log(errs.length ? 'ERRORS ' + errs[0] : 'no page errors'); await b.close();
