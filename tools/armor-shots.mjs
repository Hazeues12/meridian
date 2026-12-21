// Armor column: spawn, burn a side with heat vision, ram one, commandeer a bailed-out one, fire its gun.
import puppeteer from 'puppeteer-core';
import path from 'node:path';
const [, , html, prefix] = process.argv;
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 }); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto('file://' + path.resolve(html)); await p.waitForFunction('window.__meridian && window.__meridian.city', { timeout: 180000 });
const run = (fn, ...a) => p.evaluate(fn, ...a);
console.log('spawn', JSON.stringify(await run(async () => {
  const g = window.__meridian; cancelAnimationFrame(g._raf); g.skipRender = true; g.weather.useLive = false;
  g.teleport(40.7484, -73.9857, 80); g.clock.lon = -74; g.clock.setLocalHour(13);
  for (let i = 0; i < 200; i++) { g.fs.vx = g.fs.vy = g.fs.vz = 0; g.step(1 / 30); await new Promise((r) => setTimeout(r, 15)); }
  const inc = g.director.spawn('tanks', 40.7465, -73.9880); window.__inc = inc;
  for (let i = 0; i < 90; i++) { g.step(1 / 30); }
  return { inc: inc?.type, units: g.armor.units.map((u) => [u.kind, u.state, Math.round(u.x), Math.round(u.z)]), shells: g.armor.shells.length, hazard: inc && Math.round(inc.hazard) };
})));
// put the hero beside the first unit and burn its side with heat vision for 3 s
console.log('heat side', JSON.stringify(await run(() => {
  const g = window.__meridian, u = g.armor.units[0], side = u.yaw + Math.PI / 2;
  const snap = g.input.snapshot.bind(g.input); g.input.snapshot = (dt) => Object.assign(snap(dt), { fire1: true });
  for (let i = 0; i < 90; i++) { g.fs.mode = 'fly'; g.fs.x = u.x + Math.sin(side) * 25; g.fs.z = u.z - Math.cos(side) * 25; g.fs.y = u.y + 3; g.fs.vx = g.fs.vy = g.fs.vz = 0; const dx = u.x - g.fs.x, dz = u.z - g.fs.z; g.aim.yaw = Math.atan2(dx, -dz); g.aim.pitch = Math.atan2(u.y + 1.8 - (g.fs.y + 0.55), Math.hypot(dx, dz)); g.state.hero.energy = 100; g.step(1 / 30); }
  g.input.snapshot = snap; return { state: u.state, hp: u.v.hp, crew: u.v.crew, last: u.lastHit };
})));
await run(() => { const g = window.__meridian, u = g.armor.units[0], c = g.camera; c.position.set(u.x + 22, u.y + 12, u.z + 18); c.lookAt(u.x, u.y + 1.5, u.z); c.updateMatrixWorld(); g.gfx.render(g.sky.uniforms.uNight.value); });
await p.screenshot({ path: `${prefix}_column.png` });
console.log('ram', JSON.stringify(await run(() => {
  const g = window.__meridian, u = g.armor.units[1], before = JSON.stringify(u.v.hp);
  g.fs.mode = 'fly'; g.fs.x = u.x - 30; g.fs.z = u.z; g.fs.y = u.y + 1.8; g.fs.vx = 140; g.fs.vy = 0; g.fs.vz = 0; for (let i = 0; i < 30; i++) { g.fs.vx = 140; g.fs.vy = 0; g.fs.y = u.y + 1.8; g.step(1 / 60); }
  return { before, after: JSON.stringify(u.v.hp), state: u.state, last: u.lastHit };
})));
console.log('commandeer', JSON.stringify(await run(() => {
  const g = window.__meridian, u = g.armor.units[2]; u.v.crew = 0; u.state = "knocked out"; for (let a = 0; a < 16; a++) { const y = a * Math.PI / 8, nx = u.x + Math.sin(y) * 30, nz = u.z - Math.cos(y) * 30; if (g.buildings.containsAt(nx, g.terrain.groundAt(nx, nz) + 1.5, nz) < 0 && g.buildings.containsAt(u.x + Math.sin(y) * 12, g.terrain.groundAt(nx, nz) + 1.5, u.z - Math.cos(y) * 12) < 0) { u.yaw = y; g.aim.yaw = y; break; } } const x0 = u.x, z0 = u.z;
  g.fs.mode = 'ground'; g.fs.x = u.x + 3; g.fs.z = u.z; g.fs.y = u.y + 1; g.fs.vx = g.fs.vy = g.fs.vz = 0;
  const snap = g.input.snapshot.bind(g.input); let k = 0; g.input.snapshot = (dt) => Object.assign(snap(dt), k++ === 0 ? { interact: true } : { throttle: 1, fire1: k > 40 });
  for (let i = 0; i < 90; i++) g.step(1 / 30); g.input.snapshot = snap;
  return { driving: g.armor.driving === u, moved: Math.round(Math.hypot(u.x - x0, u.z - z0)), speed: u.speed.toFixed(1), shellsFlying: g.armor.shells.length, others: g.armor.units.map((q) => q.state) };
})));
await run(() => { const g = window.__meridian; g.gfx.render(g.sky.uniforms.uNight.value); });
await p.screenshot({ path: `${prefix}_drive.png` });
console.log(errs.length ? 'ERRORS ' + errs.slice(0, 3).join(' | ') : 'no page errors'); await b.close();
