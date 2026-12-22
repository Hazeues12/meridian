// Where frame time goes: wraps every system's update/render and flies a route with rendering on.
// node tools/profile-frames.mjs [dist/meridian.html]
import { resolve } from 'node:path'; import { pathToFileURL } from 'node:url'; import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', protocolTimeout: 900000, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage(); page.on('pageerror', (e) => console.log('ERR', e.message)); await page.setViewport({ width: 800, height: 500 });
await page.goto(pathToFileURL(resolve(process.argv[2] || 'dist/meridian.html')).href);
await page.waitForFunction('window.__meridian?.ui && window.__meridian.buildings.count > 0', { timeout: 120000 });
const r = await page.evaluate(async () => {
  const g = window.__meridian; cancelAnimationFrame(g._raf); g.skipRender = true; window.__inp = {}; const snap = g.input.snapshot.bind(g.input); g.input.snapshot = (dt) => Object.assign(snap(dt), window.__inp);
  g.kits.apply({ archetype: 'paragon', created: true });
  const T = {}, wrap = (o, name, label) => { const f = o?.[name]; if (typeof f !== 'function') return; o[name] = function (...a) { const t = performance.now(); try { return f.apply(this, a); } finally { const d = performance.now() - t; const e = T[label] || (T[label] = { sum: 0, max: 0, n: 0 }); e.sum += d; e.n++; if (d > e.max) e.max = d; } }; };
  for (const k of Object.keys(g)) { const o = g[k]; if (o && typeof o === 'object' && k !== 'state' && k !== 'scene') { wrap(o, 'update', k + '.update'); } }
  wrap(g.gfx, 'render', 'gfx.render'); wrap(g.renderer, 'render', 'renderer.render');
  const frames = []; const P = [[40.758, -73.9855], [40.7061, -74.0087], [40.7812, -73.9665]];
  g.teleport(P[0][0], P[0][1], 300); for (let i = 0; i < 30; i++) g.step(1 / 30);
  g.fs.mode = 'fly'; g.fs.tier = 2; g.aim.pitch = -0.05; window.__inp = { throttle: 1 };
  for (let i = 0; i < 360; i++) { if (i === 180) g.aim.yaw += 1.6; const t = performance.now(); g.step(1 / 30); frames.push(performance.now() - t); if (i % 20 === 0) await new Promise((q) => setTimeout(q, 0)); }
  frames.sort((a, b) => a - b);
  return { avg: frames.reduce((a, b) => a + b) / frames.length, p90: frames[Math.floor(frames.length * 0.9)], max: frames.at(-1), top: Object.entries(T).sort((a, b) => b[1].max - a[1].max).slice(0, 10).map(([k, v]) => `${k} avg ${(v.sum / v.n).toFixed(1)} max ${v.max.toFixed(0)}`) };
});
console.log(JSON.stringify(r, null, 1)); await browser.close();
