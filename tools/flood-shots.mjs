// Burst-main and storm-surge water: flowing, half frozen, frozen. node tools/flood-shots.mjs dist/meridian.html /tmp/shots/flood
import puppeteer from 'puppeteer-core';
import path from 'node:path';
const [, , html, prefix] = process.argv;
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 }); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto('file://' + path.resolve(html)); await p.waitForFunction('window.__meridian && window.__meridian.city', { timeout: 180000 });
for (const [kind, lat, lon, dist, up] of [['flood', 40.7306, -73.9866, 70, 35], ['storm', 40.7033, -74.0170, 420, 160]]) {
  await p.evaluate(async (kind, lat, lon) => {
    const g = window.__meridian; cancelAnimationFrame(g._raf); g.skipRender = true; g.weather.useLive = false;
    for (const i of g.director.active()) i.status = 'resolved';
    g.teleport(lat, lon, 120); g.clock.lon = lon; g.clock.setLocalHour(15);
    for (let i = 0; i < 90; i++) { g.step(1 / 30); await new Promise((r) => setTimeout(r, 15)); }
    window.__inc = g.director.spawn(kind, lat, lon);
  }, kind, lat, lon);
  for (const [t, hz, name] of [[25, 100, 'flowing'], [5, 45, 'freezing'], [8, 0, 'frozen']]) {
    const st = await p.evaluate((t, hz, dist, up) => {
      const g = window.__meridian, inc = window.__inc, site = g.director.rt.get(inc.id).site;
      for (let k = 0; k < t * 30; k++) { inc.hazard = hz; g.fs.vx = g.fs.vy = g.fs.vz = 0; g.step(1 / 30); }
      const gy = g.terrain.groundAt(site.x, site.z), c = g.camera; c.position.set(site.x + dist, gy + up, site.z + dist * 0.6); c.lookAt(site.x, gy, site.z); c.updateMatrixWorld();
      g.gfx.render(g.sky.uniforms.uNight.value);
      return { state: g.floodView.items.get(inc.id)?.state || null, goal: g.ui.objGoal.textContent.slice(0, 90) };
    }, t, hz, dist, up);
    console.log(kind, name, JSON.stringify(st)); await p.screenshot({ path: `${prefix}_${kind}_${name}.png` });
  }
  await p.evaluate(() => { window.__inc.status = 'resolved'; });
}
console.log(errs.length ? 'ERRORS ' + errs[0] : 'no page errors'); await b.close();
