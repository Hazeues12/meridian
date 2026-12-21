// Walk into a building: enter, look around, take the stairs, rescue someone in a fire. node tools/interior-shots.mjs dist/meridian.html /tmp/shots/in
import puppeteer from 'puppeteer-core';
import path from 'node:path';
const [, , html, prefix] = process.argv;
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 }); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto('file://' + path.resolve(html)); await p.waitForFunction('window.__meridian && window.__meridian.city', { timeout: 180000 });
const step = (inp, n) => p.evaluate((inp, n) => { const g = window.__meridian; const snap = g.input.snapshot.bind(g.input); g.input.snapshot = (dt) => Object.assign(snap(dt), inp); for (let k = 0; k < n; k++) g.step(1 / 30); g.input.snapshot = snap; return { label: g.interior.label, active: g.interior.active, storey: g.interior.L?.storey, pos: g.interior.pos && [Math.round(g.interior.pos.x), Math.round(g.interior.pos.z)] }; }, inp, n);
const shot = async (name) => { await p.evaluate(() => { const g = window.__meridian; g.gfx.render(g.sky.uniforms.uNight.value); }); await p.screenshot({ path: `${prefix}_${name}.png` }); };
const setup = await p.evaluate(async () => {
  const g = window.__meridian; cancelAnimationFrame(g._raf); g.skipRender = true; g.weather.useLive = false;
  g.teleport(40.7527, -73.9772, 60); g.clock.lon = -74; g.clock.setLocalHour(14);
  for (let i = 0; i < 200; i++) { g.fs.vx = g.fs.vy = g.fs.vz = 0; g.step(1 / 30); await new Promise((r) => setTimeout(r, 15)); }
  const inc = g.director.spawn('fire', 40.7527, -73.9772); const bi = g.director.rt.get(inc.id)?.buildingId;
  // stand on the street beside the burning building, facing it
  const B = g.buildings, k = 4 * bi, cx = (B.bb[k] + B.bb[k + 2]) / 2, cz = (B.bb[k + 1] + B.bb[k + 3]) / 2;
  let sx = cx, sz = cz; for (let r = 2; r < 200; r++) { const px = cx + r, gy = g.terrain.groundAt(px, cz); if (B.containsAt(px, gy + 1, cz) < 0) { sx = px + 1.5; sz = cz; break; } }
  g.fs.mode = 'ground'; g.fs.x = sx; g.fs.z = sz; g.fs.y = g.terrain.groundAt(sx, sz) + 1; g.aim.yaw = -Math.PI / 2; g.aim.pitch = 0;
  return { bi, civ: inc.civilians, h: B.top[bi] - B.base[bi] };
});
console.log('setup', JSON.stringify(setup));
console.log('enter', JSON.stringify(await step({ interact: true }, 1)));
await shot('enter');
console.log('walk', JSON.stringify(await step({ throttle: 1 }, 60)));
await shot('walk');
const look = await p.evaluate(() => { const g = window.__meridian, I = g.interior, S = I.L.stair, [x, z] = I.L.toW((S.u0 + S.u1) / 2, (S.v0 + S.v1) / 2); I.pos.x = x; I.pos.z = z; return 'at stairs'; });
console.log('up', JSON.stringify(await step({ lift: 1 }, 2)));
await shot('upstairs');
const res = await p.evaluate(() => { const g = window.__meridian, I = g.interior; const t = I.trapped[0]; if (t) { I.pos.x = t.x + 0.8; I.pos.z = t.z; } return { trapped: I.trapped.length }; });
const before = await p.evaluate(() => window.__meridian.director.active().find((i) => i.type === 'fire')?.saved);
console.log('rescue', JSON.stringify(res), JSON.stringify(await step({ interactHeld: true }, 45)), 'saved', before, '->', await p.evaluate(() => window.__meridian.director.active().find((i) => i.type === 'fire')?.saved));
console.log('fly out', JSON.stringify(await step({ toggleFly: true }, 1)), JSON.stringify(await step({}, 30)));
console.log(errs.length ? 'ERRORS ' + errs.slice(0, 3).join(' | ') : 'no page errors'); await b.close();
