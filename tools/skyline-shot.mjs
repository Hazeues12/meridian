// The far skyline from across the river: node tools/skyline-shot.mjs dist/meridian.html /tmp/shots/sky
import puppeteer from 'puppeteer-core';
import path from 'node:path';
const [, , html, prefix] = process.argv;
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 }); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto('file://' + path.resolve(html)); await p.waitForFunction('window.__meridian && window.__meridian.city', { timeout: 180000 });
for (const [name, hour] of [['day', 15], ['night', 21]]) {
  const r = await p.evaluate(async (hour, first) => {
    const g = window.__meridian; cancelAnimationFrame(g._raf); g.skipRender = true; g.weather.useLive = false;
    if (first) { g.teleport(40.66, -74.12, 600); for (let i = 0; i < 500; i++) { g.fs.vx = g.fs.vy = g.fs.vz = 0; g.aim.yaw = 0.75; g.aim.pitch = -0.08; g.step(1 / 30); await new Promise((r) => setTimeout(r, 20)); } }
    g.clock.lon = -74; g.clock.setLocalHour(hour); for (let i = 0; i < 20; i++) { g.fs.vx = g.fs.vy = g.fs.vz = 0; g.aim.yaw = 0.75; g.aim.pitch = -0.08; g.step(1 / 30); }
    g.gfx.render(g.sky.uniforms.uNight.value); return { far: g.farCity.count ?? g.farCity.stats ?? null };
  }, hour, name === 'day');
  console.log(name, JSON.stringify(r)); await p.screenshot({ path: `${prefix}_${name}.png` });
}
console.log(errs.length ? 'ERRORS ' + errs[0] : 'no page errors'); await b.close();
