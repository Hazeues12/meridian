// Secret identity: take a job, get a real workplace, change clothes, work a shift, walk out of one.
import puppeteer from 'puppeteer-core';
import path from 'node:path';
const [, , html, prefix] = process.argv;
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 }); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto('file://' + path.resolve(html)); await p.waitForFunction('window.__meridian && window.__meridian.city', { timeout: 180000 });
const r = await p.evaluate(async () => {
  const g = window.__meridian; cancelAnimationFrame(g._raf); g.skipRender = true; g.weather.useLive = false;
  g.teleport(40.7527, -73.9772, 60); g.clock.lon = -74; g.clock.setLocalHour(10);
  for (let i = 0; i < 200; i++) { g.fs.vx = g.fs.vy = g.fs.vz = 0; g.step(1 / 30); await new Promise((r) => setTimeout(r, 15)); }
  const out = {};
  g.life.setJob('journalist'); out.work = g.findWork('journalist');
  const w = g.frame.toLocal(out.work.lat, out.work.lon);
  // stand outside the workplace on the street
  let sx = w.x, sz = w.z; for (let r = 1; r < 200; r++) { const px = w.x + r; if (g.buildings.containsAt(px, g.terrain.groundAt(px, w.z) + 1, w.z) < 0) { sx = px + 2; sz = w.z; break; } }
  g.fs.mode = 'ground'; g.fs.x = sx; g.fs.z = sz; g.fs.y = g.terrain.groundAt(sx, sz) + 1; g.fs.vx = g.fs.vy = g.fs.vz = 0;
  for (let i = 0; i < 10; i++) g.step(1 / 30);
  const heat0 = g.state.life.identityHeat; out.changed = g.toggleCivilian(); out.heatAfterChange = [heat0, g.state.life.identityHeat]; out.civilian = g.state.life.civilian;
  const snap = g.input.snapshot.bind(g.input); g.input.snapshot = (dt) => Object.assign(snap(dt), { toggleFly: true, fire1: true });
  for (let i = 0; i < 30; i++) g.step(1 / 30); out.modeWhileCivilian = g.fs.mode; out.heatBeam = g.powers.heat.on; g.input.snapshot = snap;
  const cash0 = g.state.life.cash; for (let i = 0; i < 125 * 30; i++) { g.fs.vx = g.fs.vy = g.fs.vz = 0; g.step(1 / 30); }
  out.shift = { cash: [cash0, g.state.life.cash], shifts: g.state.life.shifts, hud: document.querySelector('#mhud')?.innerText.match(/CIVILIAN[^\n]*/)?.[0] };
  for (let i = 0; i < 40 * 30; i++) { g.fs.vx = g.fs.vy = g.fs.vz = 0; g.step(1 / 30); }
  g.toggleCivilian(); for (let i = 0; i < 10; i++) g.step(1 / 30); out.missed = g.state.life.missed;
  g.toggleCivilian(); for (let i = 0; i < 5; i++) g.step(1 / 30);
  const c = g.camera; c.position.set(g.fs.x + 3, g.fs.y + 1.2, g.fs.z + 3); c.lookAt(g.fs.x, g.fs.y + 0.3, g.fs.z); c.updateMatrixWorld(); g.gfx.render(g.sky.uniforms.uNight.value);
  return out;
});
console.log(JSON.stringify(r)); await p.screenshot({ path: `${prefix}.png` });
console.log(errs.length ? 'ERRORS ' + errs.slice(0, 3).join(' | ') : 'no page errors'); await b.close();
