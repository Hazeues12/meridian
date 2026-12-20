// Drive a car, crash it, knock people over. node tools/drive-test.mjs <html> <outPrefix>
import puppeteer from 'puppeteer-core';
import path from 'node:path';
const [, , html, prefix] = process.argv;
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--window-size=1280,720'] });
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 }); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto('file://' + path.resolve(html)); await p.waitForFunction('window.__meridian && window.__meridian.city', { timeout: 180000 });
const r = await p.evaluate(async () => {
  const g = window.__meridian; cancelAnimationFrame(g._raf); g.skipRender = true; g.weather.useLive = false; g.clock.lon = -73.98; g.clock.setLocalHour(14);
  g.teleport(40.758, -73.9855, 30);
  for (let i = 0; i < 200 && g.traffic.cars.filter((a) => !a.detached).length < 20; i++) { g.step(1 / 30); await new Promise((r) => setTimeout(r, 20)); }
  const a = g.traffic.cars.find((c) => !c.detached && !c.dead); g.fs.x = a.x + 2; g.fs.z = a.z; g.fs.y = g.terrain.groundAt(a.x, a.z) + 1; g.fs.mode = 'walk'; g.fs.vx = g.fs.vy = g.fs.vz = 0;
  g.input.tap('KeyE'); g.step(1 / 30);
  const out = { driving: !!g.driving, model: g.driving?.veh.model };
  g.input.hold('KeyW'); const x0 = g.driving.veh.x, z0 = g.driving.veh.z, speeds = [];
  for (let i = 0; i < 150; i++) { g.step(1 / 30); if (i % 30 === 29) speeds.push(Math.round(Math.abs(g.driving.veh.v) * 3.6)); }
  out.kmh = speeds; out.moved = Math.round(Math.hypot(g.driving.veh.x - x0, g.driving.veh.z - z0)); out.hp = Math.round(g.driving.veh.hp);
  g.input.hold('ArrowRight'); const y0 = g.driving.veh.yaw; for (let i = 0; i < 30; i++) g.step(1 / 30); out.turnedDeg = Math.round(((g.driving.veh.yaw - y0) * 180) / Math.PI); g.input.release('ArrowRight', 'KeyW');
  g.input.tap('KeyZ'); g.step(1 / 30); out.cockpit = !!g.cockpit;
  g.skipRender = false; g.step(1 / 30); g.skipRender = true;
  return out;
});
console.log('drive', JSON.stringify(r)); await p.screenshot({ path: `${prefix}_0.png` });
const r2 = await p.evaluate(async () => {
  const g = window.__meridian; g.input.tap('KeyZ'); g.step(1 / 30); g.input.tap('KeyE'); g.step(1 / 30);
  const out = { outOfCar: !g.driving };
  // stand among people and slam down from the sky
  const peds = g.traffic.peds.filter((q) => !q.rag); const c = peds[0];
  g._shockwave([c.x, g.terrain.groundAt(c.x, c.z), c.z], 40, 16);
  for (let i = 0; i < 20; i++) g.step(1 / 30);
  out.ragdolls = g.traffic.peds.filter((q) => q.rag).length;
  const rg = g.traffic.peds.find((q) => q.rag); out.airborne = rg ? +(rg.rag.centre()[1] - g.terrain.groundAt(rg.x, rg.z)).toFixed(2) : null;
  for (let i = 0; i < 120; i++) g.step(1 / 30);
  out.settled = g.traffic.peds.filter((q) => q.rag && q.rag.asleep).length; out.onGround = rg ? +(rg.rag.centre()[1] - g.terrain.groundAt(rg.x, rg.z)).toFixed(2) : null;
  const bones = rg ? Math.hypot(...[0, 1, 2].map((k) => rg.rag.p[k] - rg.rag.p[6 + k])) : 0; out.headToPelvis = +bones.toFixed(2);
  const gy = rg.rag.centre()[1]; g.skipRender = false; g.step(1 / 30); g.camera.position.set(rg.x + 4, gy + 4, rg.z + 4); g.camera.lookAt(rg.x, gy, rg.z); g.camera.updateMatrixWorld(); g.gfx.render(0); g.skipRender = true;
  return out;
});
console.log('ragdoll', JSON.stringify(r2)); await p.screenshot({ path: `${prefix}_1.png` });
console.log(errs.length ? 'ERRORS ' + errs.slice(0, 3).join(' | ') : 'no page errors'); await b.close();
