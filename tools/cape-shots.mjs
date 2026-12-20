// The cape standing, walking, flying slow and flying fast. node tools/cape-shots.mjs <html> <outPrefix>
import puppeteer from 'puppeteer-core';
import path from 'node:path';
const [, , html, prefix] = process.argv;
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--window-size=1280,720'] });
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 }); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto('file://' + path.resolve(html)); await p.waitForFunction('window.__meridian && window.__meridian.city', { timeout: 180000 });
for (const [k, mode, sp] of [[0, 'walk', 0], [1, 'walk', 4], [2, 'fly', 30], [3, 'fly', 300]]) {
  const r = await p.evaluate(async (mode, sp) => {
    const g = window.__meridian; cancelAnimationFrame(g._raf); g.skipRender = true; g.weather.useLive = false;
    g.teleport(40.7812, -73.9665, mode === 'walk' ? 2 : 120); g.clock.lon = -73.97; g.clock.setLocalHour(14); // Central Park: open ground
    const fs = g.fs; fs.mode = mode; g.avatar.reset();
    let maxStretch = 0;
    for (let i = 0; i < 120; i++) {
      fs.vx = 0; fs.vz = -sp; fs.vy = 0; fs.yaw = 0; fs.pitch = mode === 'fly' ? 0 : 0; fs.hSpeed = sp; fs.z += -sp / 30; fs.grounded = mode === 'walk';
      if (mode === 'walk') fs.y = g.terrain.groundAt(fs.x, fs.z) + 1.0;
      g.avatar.update(1 / 30, fs);
      const C = g.avatar.cape; for (const [a, c, len] of C.links) { const d = Math.hypot(C.p[3 * a] - C.p[3 * c], C.p[3 * a + 1] - C.p[3 * c + 1], C.p[3 * a + 2] - C.p[3 * c + 2]); maxStretch = Math.max(maxStretch, d / len); }
    }
    const C = g.avatar.cape, n = C.ROWS * C.COLS, hem = C.p.subarray(3 * (n - C.COLS), 3 * n);
    let hy = 0, hz = 0; for (let c = 0; c < C.COLS; c++) { hy += hem[3 * c + 1]; hz += hem[3 * c + 2]; } hy /= C.COLS; hz /= C.COLS;
    let nan = false; for (const v of C.p) if (!Number.isFinite(v)) nan = true;
    // camera to the side and a little behind
    const cam = g.camera; cam.position.set(fs.x + 3.2, fs.y + 0.6, fs.z + 2.2); cam.lookAt(fs.x, fs.y - 0.1, fs.z + 0.6); cam.fov = 45; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    g.gfx.render(0);
    return { mode, sp, hemBelowShoulder: +(fs.y + 0.55 - hy).toFixed(2), hemBehind: +(hz - fs.z).toFixed(2), maxStretch: +maxStretch.toFixed(2), nan };
  }, mode, sp);
  console.log(JSON.stringify(r)); await p.screenshot({ path: `${prefix}_${k}.png` });
}
console.log(errs.length ? 'ERRORS ' + errs.slice(0, 3).join(' | ') : 'no page errors'); await b.close();
