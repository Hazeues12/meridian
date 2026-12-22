import { resolve } from 'node:path'; import { pathToFileURL } from 'node:url'; import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage(); page.on('pageerror', (e) => console.log('ERR', e.message)); await page.setViewport({ width: 900, height: 600 });
await page.goto(pathToFileURL(resolve('dist/meridian.html')).href + '?nocreator'); await page.waitForFunction('window.__meridian?.ui && window.__meridian.buildings.count > 0', { timeout: 120000 });
const r = await page.evaluate(() => {
  const g = window.__meridian; cancelAnimationFrame(g._raf); g.skipRender = true; g.director.nextSpawn = 1e9;
  const T = {}; const wrap = (obj, name, label) => { const f = obj?.[name]; if (typeof f !== 'function') return; obj[name] = function (...a) { const t = performance.now(); try { return f.apply(this, a); } finally { const d = performance.now() - t; const s = (T[label] ||= { n: 0, sum: 0, max: 0 }); s.n++; s.sum += d; s.max = Math.max(s.max, d); } }; };
  wrap(g, '_applyFrame', 'applyFrame'); wrap(g, '_reanchor', 'reanchor'); wrap(g.terrain, 'update', 'terrain.update'); wrap(g.city, 'update', 'city.update'); wrap(g.stream, 'update', 'stream.update'); wrap(g.traffic, 'update', 'traffic.update'); wrap(g.farCity, 'update', 'farCity.update'); wrap(g.landmarks, 'update', 'landmarks'); wrap(g, '_drive', 'drive'); wrap(g.heroics, 'update', 'heroics'); wrap(g.director, 'update', 'director'); wrap(g.crowd, 'update', 'crowd'); wrap(g.debris, 'update', 'debris'); wrap(g.physics, 'step', 'physics');
  window.__inp = { throttle: 1 }; const snap = g.input.snapshot.bind(g.input); g.input.snapshot = (dt) => Object.assign(snap(dt), window.__inp); Object.assign(g.fs, { y: 60000, mode: 'fly', tier: 4 }); g.aim.yaw = 1.0;
  let worst = []; for (let k = 0; k < 900; k++) { const a = performance.now(); g.step(1 / 30); worst.push(performance.now() - a); }
  worst.sort((a, b) => b - a);
  return { sp: Math.round(Math.hypot(g.fs.vx, g.fs.vz)), worst5: worst.slice(0, 5).map(Math.round), avg: +(worst.reduce((a, b) => a + b, 0) / 900).toFixed(1), T: Object.fromEntries(Object.entries(T).map(([k, v]) => [k, { n: v.n, avg: +(v.sum / v.n).toFixed(1), max: Math.round(v.max) }])) };
});
console.log(JSON.stringify(r, null, 1)); await browser.close();
