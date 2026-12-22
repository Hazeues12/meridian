// A long phone-sized session that watches for memory that only ever grows: geometries and textures on the GPU,
// the JavaScript heap, scene objects, physics bodies. node tools/leak-hunt.mjs [dist/meridian.html] [rounds]
import { resolve } from 'node:path'; import { pathToFileURL } from 'node:url'; import puppeteer from 'puppeteer-core';
const rounds = +(process.argv[3] || 6);
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', protocolTimeout: 1800000, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--js-flags=--expose-gc'] });
const page = await browser.newPage(); page.on('pageerror', (e) => console.log('ERR', e.message));
await page.emulate({ viewport: { width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true }, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });
await page.goto(pathToFileURL(resolve(process.argv[2] || 'dist/meridian.html')).href);
await page.waitForFunction('window.__meridian?.ui && window.__meridian.buildings.count > 0', { timeout: 180000 });
const sample = () => page.evaluate(() => { const g = window.__meridian; window.gc?.(); let n = 0; g.scene.traverse(() => n++); const m = g.renderer.info.memory; return { geo: m.geometries, tex: m.textures, heapMB: Math.round((performance.memory?.usedJSHeapSize || 0) / 1048576), objs: n, bodies: g.physics.bodies.length, programs: g.renderer.info.programs?.length || 0 }; });
await page.evaluate((ns) => { window.__noSpace = ns; const g = window.__meridian; cancelAnimationFrame(g._raf); g.skipRender = true; window.__inp = {}; const snap = g.input.snapshot.bind(g.input); g.input.snapshot = (dt) => Object.assign(snap(dt), window.__inp); }, !!process.env.MANY);
const route = process.env.MANY ? [[40.7580, -73.9855], [39.9526, -75.1652], [38.9072, -77.0369], [42.3601, -71.0589], [25.7617, -80.1918], [41.8781, -87.6298], [29.7604, -95.3698], [33.749, -84.388], [47.6062, -122.3321], [34.0522, -118.2437], [39.7392, -104.9903], [36.1627, -86.7816], [44.9778, -93.265], [32.7767, -96.797], [45.5152, -122.6784], [35.2271, -80.8431]] : [[40.7580, -73.9855], [39.9526, -75.1652], [38.9072, -77.0369], [42.3601, -71.0589], [25.7617, -80.1918], [41.8781, -87.6298]];
const heroes = ['paragon', 'velocity', 'kaida', 'wildform', 'bastion', 'umbra', 'echo', 'minim'];
const out = [await sample()]; console.log('start', JSON.stringify(out[0]));
for (let r = 0; r < rounds; r++) {
  await page.evaluate(async (r, route, heroes) => { const g = window.__meridian; const [lat, lon] = route[r % route.length];
    g.kits.apply({ archetype: heroes[r % heroes.length], created: true }); g.teleport(lat, lon, 200);
    for (let k = 0; k < 240; k++) { window.__inp = { throttle: 1, fire1: k % 30 < 5, fire2: k % 60 === 0 }; g.aim.yaw += 0.01; g.skipRender = k % 6 !== 0; g.step(1 / 30); if (k % 10 === 0) await new Promise((q) => setTimeout(q, 5)); }
    window.__inp = {}; if (r % 2 === 0 && !window.__noSpace) { g.kits.apply({ archetype: 'paragon', created: true }); g.space.enter(); for (let k = 0; k < 60; k++) { g.skipRender = k % 6 !== 0; g.step(1 / 30); if (k % 10 === 0) await new Promise((q) => setTimeout(q, 5)); } g.space.goTo?.('jupiter', true); for (let k = 0; k < 60; k++) { g.skipRender = k % 6 !== 0; g.step(1 / 30); if (k % 10 === 0) await new Promise((q) => setTimeout(q, 5)); } g.space.exit(); }
    g.skipRender = true; for (let k = 0; k < 60; k++) { g.step(1 / 30); if (k % 10 === 0) await new Promise((q) => setTimeout(q, 5)); } }, r, route, heroes);
  const s = await sample(); s.big = await page.evaluate(() => { const g = window.__meridian, o = {}; const sz = (x) => { let n = 0; try { if (!x) return 0; if (x instanceof Map || x instanceof Set) return x.size; if (Array.isArray(x)) return x.length; return Object.keys(x).length; } catch { return 0; } }; for (const k of ['tiles', 'stream', 'terrain', 'city', 'buildings', 'loader', 'tileLoader', 'drape']) { const v = g[k]; if (!v) continue; for (const kk of Object.keys(v)) { const n = sz(v[kk]); if (n > 200) o[k + '.' + kk] = n; } } return o; }); out.push(s); console.log('round', r + 1, JSON.stringify(s));
}
await browser.close();
