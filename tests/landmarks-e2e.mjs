// Build first. Fly to Paris: the Eiffel Tower stands where it is; break a leg and the floor above comes down with it.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';
const target = process.argv[2] || 'dist/meridian.html', shots = process.env.SHOTS;
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ok = (c, m, r) => { assert.ok(c, m + ' ' + JSON.stringify(r ?? '')); console.log('  ✓', m); };
try {
  const page = await browser.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewport({ width: 1100, height: 700 });
  await page.goto(pathToFileURL(resolve(target)).href);
  await page.waitForFunction('window.__meridian?.ui && window.__meridian.buildings.count > 0', { timeout: 120000 });
  await page.evaluate(() => { const g = window.__meridian; cancelAnimationFrame(g._raf); g.skipRender = true; g.director.nextSpawn = 1e9; localStorage.removeItem('meridian.light'); g.state.landmarks = {}; g.teleport(48.8556, 2.2945, 150); g.clock.setLocalHour?.(14); });
  for (let i = 0; i < 40; i++) { await page.evaluate(() => { for (let k = 0; k < 10; k++) window.__meridian.step(1 / 30); }); await new Promise((r) => setTimeout(r, 300)); if (await page.evaluate(() => window.__meridian.landmarks.live.get('eiffel')?.blk)) break; }
  const r = await page.evaluate(() => { const g = window.__meridian, L = g.landmarks.live.get('eiffel'), I = g.buildings, first = L.blk.start; const tops = [...L.ids.keys()].map((i) => I.top[i] - I.base[i]); return { n: L.ids.size, top: Math.max(...tops), solid: I.containsAt(L.x + 50, I.base[first] + 20, L.z + 50) >= 0 }; });
  ok(r.n >= 12 && Math.abs(r.top - 330) < 1 && r.solid, 'the Eiffel Tower stands in Paris, 330 m tall, solid to fly into', r);
  if (shots) { await page.evaluate(() => { const g = window.__meridian, L = g.landmarks.live.get('eiffel'); Object.assign(g.fs, { x: L.x, z: L.z + 420, y: g.env.groundAt(L.x, L.z) + 120, mode: 'fly', vx: 0, vy: 0, vz: 0 }); g.aim.yaw = 0; g.aim.pitch = 0.12; for (let k = 0; k < 40; k++) g.step(1 / 30); g.skipRender = false; g.step(1 / 30); g.skipRender = true; }); await page.screenshot({ path: `${shots}/eiffel.png` }); }
  // break all four legs: the first platform loses its support, and the floors above follow
  const fall = await page.evaluate(async () => { const g = window.__meridian, L = g.landmarks.live.get('eiffel'), legs = [...L.ids].filter(([, k]) => k < 4).map(([i]) => i); for (const i of legs) g.damage.damage(i, 1e9, null); for (let k = 0; k < 30; k++) { g.step(1 / 30); await new Promise((r) => setTimeout(r, 5)); } const st = g.state.landmarks.eiffel; return { gone: st.gone.length, fell: !!st.fell, parts: L.L.parts.length, hidden: L.meshes.filter((m) => m && !m.visible).length }; });
  ok(fall.gone >= 6 && fall.hidden >= 6, `breaking the legs brought ${fall.gone} of ${fall.parts} parts down`, fall);
  const keep = await page.evaluate(() => { const g = window.__meridian; g.landmarks._remove('eiffel'); g.landmarks.t = 2; g.landmarks.update(0); const L = g.landmarks.live.get('eiffel'); return L ? L.ids.size : -1; });
  ok(keep >= 0 && keep <= 16 - fall.gone, 'destroyed parts stay destroyed when you come back', { keep });
  assert.deepEqual(errors, []); console.log('landmarks e2e passed');
} finally { await browser.close(); }
