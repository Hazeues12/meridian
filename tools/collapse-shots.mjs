// Topple a real building in Midtown and photograph the fall. node tools/collapse-shots.mjs <html> <outPrefix>
import puppeteer from 'puppeteer-core';
import path from 'node:path';
const [, , html, prefix] = process.argv;
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--window-size=1280,720'] });
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 }); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto('file://' + path.resolve(html)); await p.waitForFunction('window.__meridian && window.__meridian.city', { timeout: 180000 });
const setup = await p.evaluate(async () => {
  const g = window.__meridian; cancelAnimationFrame(g._raf); g.skipRender = true; g.weather.useLive = false;
  g.teleport(40.7527, -73.9800, 260); g.clock.lon = -73.98; g.clock.setLocalHour(15);
  for (let i = 0; i < 60; i++) { g.step(1 / 30); await new Promise((r) => setTimeout(r, 30)); }
  const I = g.buildings, bb = I.bb, cand = [];
  I.queryRadius(g.fs.x, g.fs.z, 1500, (i) => { const h = I.top[i] - I.base[i]; if (I.alive[i] && h > 70 && h < 170 && I.bot[i] < g.terrain.groundAt(bb[4 * i], bb[4 * i + 1]) + 3) cand.push(i); });
  let best = -1, cx = 0, cz = 0, bh = 0, cam = null;
  for (const i of cand) {
    const x = (bb[4 * i] + bb[4 * i + 2]) / 2, z = (bb[4 * i + 1] + bb[4 * i + 3]) / 2, h = I.top[i] - I.base[i];
    for (let a = 0; a < 12 && !cam; a++) {
      const ang = (a / 12) * Math.PI * 2, px = x + Math.cos(ang) * 300, pz = z + Math.sin(ang) * 300, py = I.base[i] + h + 90;
      const hit = I.raycast(px, py, pz, x, I.base[i] + h * 0.5, z);
      if (hit && hit.i === i) cam = [px, py, pz];
    }
    if (cam) { best = i; cx = x; cz = z; bh = h; break; }
  }
  window.__T = { i: best, cx, cz, h: bh };
  g.fs.x = cam[0]; g.fs.z = cam[2]; g.fs.y = cam[1]; g.aim.yaw = g.fs.yaw = Math.atan2(-(cx - g.fs.x), -(cz - g.fs.z)); g.aim.pitch = -0.3; g.chase.reset?.(); g.fs.mode = 'fly'; g.fs.vx = g.fs.vy = g.fs.vz = 0;
  for (let i = 0; i < 20; i++) g.step(1 / 30);
  const toward = [cx - cam[0], 0, cz - cam[2]], tl = Math.hypot(...toward);
  g.damage.collapse(best, [cx, I.base[best] + bh * 0.45, cz], [-toward[2] / tl * 45, 0, toward[0] / tl * 45]); // pushed sideways across the view // a hard blow from the south side, partway up
  return { i: best, h: Math.round(bh), blocks: g.debris.pieces.length, top: Math.max(...g.debris.pieces.map((q) => q.box.p[1])).toFixed(0) };
});
console.log('collapse', JSON.stringify(setup));
let t = 0;
for (const [k, until] of [[0, 0.15], [1, 2.5], [2, 5], [3, 10]].entries()) {
  const r = await p.evaluate(async (until, t0) => {
    const g = window.__meridian; const t1 = performance.now(); let n = 0;
    const hold = [g.fs.x, g.fs.y, g.fs.z]; for (let t = t0; t < until; t += 1 / 30) { g.fs.vx = g.fs.vy = g.fs.vz = 0; [g.fs.x, g.fs.y, g.fs.z] = hold; g.aim.pitch = -0.3; g.step(1 / 30); n++; }
    const ms = (performance.now() - t1) / n;
    g.step(1 / 60); g.camera.position.set(g.fs.x, g.fs.y + 30, g.fs.z); g.camera.lookAt(window.__T.cx, window.__T.h * 0.35, window.__T.cz); g.camera.updateMatrixWorld(); g.gfx.render(g.sky.uniforms.uNight.value);
    const cam = g.camera, v = cam.position.clone(), inView = g.debris.pieces.filter((q) => { const P = v.clone().set(...q.box.p).project(cam); return Math.abs(P.x) < 1 && Math.abs(P.y) < 1 && P.z < 1; }).length;
    const occl = g.debris.pieces.filter((q) => { const h = g.buildings.raycast(cam.position.x, cam.position.y, cam.position.z, ...q.box.p); return !!h; }).length;
    return { inView, occl, cam: [cam.position.x, cam.position.y, cam.position.z].map(Math.round), tgt: [window.__T.cx, window.__T.cz].map(Math.round), hidden: g.city._recOf(window.__T.i)?.cell?.slot?.get(window.__T.i) === undefined ? 'noslot' : 'slot', t: until, blocks: g.debris.pieces.length, awake: g.debris.world.awake(), chain: g.debris.stats.chain, msPerStep: ms.toFixed(1), shattered: g.debris.stats.shattered || 0, glass: g.debris.shards.length, gravel: g.physics.bodies.filter((q) => q.kind === 'debris').length, baked: g.debris.baked.length, top: Math.max(...g.debris.pieces.filter((q) => q.bid === window.__T.i).map((q) => q.box.p[1])).toFixed(0), spread: Math.max(...g.debris.pieces.filter((q) => q.bid === window.__T.i).map((q) => Math.hypot(q.box.p[0] - window.__T.cx, q.box.p[2] - window.__T.cz))).toFixed(0) };
  }, until[1], t);
  t = until[1];
  console.log(JSON.stringify(r)); await p.screenshot({ path: `${prefix}_${k}.png` });
}
// close-up of the debris field
await p.evaluate(() => { const g = window.__meridian, T = window.__T, P = g.debris.pieces.filter((q) => q.bid === T.i); let cx = 0, cy = 0, cz = 0; for (const q of P) { cx += q.box.p[0]; cy += q.box.p[1]; cz += q.box.p[2]; } cx /= P.length || 1; cy /= P.length || 1; cz /= P.length || 1;
  const gy = g.terrain.groundAt(cx, cz); g.camera.position.set(cx + 38, Math.max(cy, gy) + 26, cz + 38); g.camera.lookAt(cx, Math.max(gy + 4, cy - 6), cz); g.camera.updateMatrixWorld(); g.gfx.render(0); });
await p.screenshot({ path: `${prefix}_close.png` });
// lift a smaller building and throw it
const lift = await p.evaluate(async () => {
  const g = window.__meridian, I = g.buildings; let best = -1;
  I.queryRadius(g.fs.x, g.fs.z, 400, (i) => { const h = I.top[i] - I.base[i]; if (best < 0 && I.alive[i] && h > 15 && h < 40) best = i; });
  const bb = I.bb, cx = (bb[4 * best] + bb[4 * best + 2]) / 2, cz = (bb[4 * best + 1] + bb[4 * best + 3]) / 2;
  const eye = [g.fs.x, g.fs.y, g.fs.z], d = [cx - eye[0], (I.base[best] + 8) - eye[1], cz - eye[2]], l = Math.hypot(...d);
  const piece = g._liftHooks.lift(eye, d.map((x) => x / l)); if (!piece) return { lifted: false };
  g.powers.heldBuilding = piece; const m = piece.box.m;
  for (let i = 0; i < 30; i++) { g.step(1 / 30); }
  g.powers._throwBuilding([Math.sin(g.aim.yaw) * -1, 0.1, -Math.cos(g.aim.yaw)], g.fs);
  for (let i = 0; i < 150; i++) { g.fs.vx = g.fs.vy = g.fs.vz = 0; g.step(1 / 30); }
  return { lifted: true, tonnes: Math.round(m / 1000), blocksAfter: g.debris.pieces.length, chain: g.debris.stats.chain };
});
console.log('lift', JSON.stringify(lift));
console.log(errs.length ? 'ERRORS ' + errs.slice(0, 3).join(' | ') : 'no page errors'); await b.close();
