// Build first. Leave Earth, see the real solar system, land on the Moon, visit Saturn, come home.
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
  await page.evaluate(() => { const g = window.__meridian; cancelAnimationFrame(g._raf); g.skipRender = true; window.__inp = {}; const snap = g.input.snapshot.bind(g.input); g.input.snapshot = (dt) => Object.assign(snap(dt), window.__inp); g.kits.apply({ archetype: 'paragon', created: true }); });
  const step = (n, dt = 1 / 30) => page.evaluate((n, dt) => { for (let k = 0; k < n; k++) window.__meridian.step(dt); }, n, dt);
  const draw = async (name, frames = 30) => { if (!shots) return; await page.evaluate(async (frames) => { const g = window.__meridian; for (let k = 0; k < frames; k++) { g.skipRender = k < frames - 1; g.step(1 / 30); } g.skipRender = true; }, frames); await page.screenshot({ path: `${shots}/space-${name}.png` }); };
  // 1. climb out of the atmosphere
  await page.evaluate(() => { const g = window.__meridian; Object.assign(g.fs, { y: 999000, vy: 9000, vx: 0, vz: 0, mode: 'fly', tier: 4 }); g.aim.pitch = 1.3; window.__inp = { throttle: 1, lift: 1 }; });
  for (let i = 0; i < 20 && !(await page.evaluate(() => window.__meridian.space.active)); i++) await step(5);
  await step(1);
  let s = await page.evaluate(() => ({ a: window.__meridian.space.active, near: window.__meridian.space.near?.id, r: Math.hypot(...window.__meridian.space.pos) }));
  ok(s.a && s.near === 'earth' && Math.abs(s.r - 6371 - 1000) < 60, 'flying past 1,000 km leaves the atmosphere for space', s);
  await page.evaluate(() => { const g = window.__meridian; window.__inp = { brake: true }; g.aim.pitch = -1.2; g.aim.yaw = 0; }); await step(30); await draw('earth', 40);
  // 2. go to the Moon (as the Arcanist would), land, and hop in low gravity
  await page.evaluate(() => { const g = window.__meridian; g.space.goTo('moon', true); window.__inp = { lift: -1, throttle: 0 }; g.aim.pitch = -0.2; g.fs.tier = 2; });
  for (let i = 0; i < 90; i++) { await step(30); if (await page.evaluate(() => !!window.__meridian.space.grounded)) break; }
  s = await page.evaluate(() => ({ g: window.__meridian.space.grounded, mode: window.__meridian.fs.mode }));
  ok(s.g === 'moon', 'lands on the Moon', s);
  await page.evaluate(() => { window.__inp = {}; }); await step(20); await draw('moon-surface', 30);
  const hop = await page.evaluate(() => { const g = window.__meridian, S = g.space; window.__inp = { jump: true }; g.step(1 / 30); window.__inp = {}; const P0 = S.P.moon, r0 = Math.hypot(S.pos[0] - P0[0], S.pos[1] - P0[1], S.pos[2] - P0[2]); let top = 0, t = 0; while (t < 20) { g.step(1 / 30); t += 1 / 30; const P = S.P.moon, r = Math.hypot(S.pos[0] - P[0], S.pos[1] - P[1], S.pos[2] - P[2]) - r0; top = Math.max(top, r); if (S.grounded && t > 0.5) break; } return { top: top * 1000, t }; });
  ok(hop.top > 8 && hop.top < 25 && hop.t > 2, `a 2.5 m Earth hop becomes ${hop.top.toFixed(1)} m and ${hop.t.toFixed(1)} s in the Moon's gravity`, hop);
  // 3. Saturn: rings and size
  await page.evaluate(() => { const g = window.__meridian; g.space.goTo('saturn', true); window.__inp = { brake: true }; }); await step(5);
  s = await page.evaluate(() => ({ near: window.__meridian.space.near.id, d: window.__meridian.space.near.d }));
  ok(s.near === 'saturn' && s.d > 140000 && s.d < 160000, 'arrives beside Saturn at a real distance', s);
  await page.evaluate(() => { const g = window.__meridian, S = g.space, P = S.P.saturn, v = [P[0] - S.pos[0], P[1] - S.pos[1], P[2] - S.pos[2]]; const THREE = null; const q = S.q, x = v[0], y = v[1], z = v[2]; const ix = q.w * x + q.y * z - q.z * y, iy = q.w * y + q.z * x - q.x * z, iz = q.w * z + q.x * y - q.y * x, iw = -q.x * x - q.y * y - q.z * z; const vx = ix * q.w + iw * -q.x + iy * -q.z - iz * -q.y, vy = iy * q.w + iw * -q.y + iz * -q.x - ix * -q.z, vz = iz * q.w + iw * -q.z + ix * -q.y - iy * -q.x; const L = Math.hypot(vx, vy, vz); g.aim.yaw = Math.atan2(vx / L, -vz / L); g.aim.pitch = Math.asin(vy / L); });
  await draw('saturn', 30);
  // 4. the map lists every world with distances
  await page.evaluate(() => window.__meridian.space.togglePanel());
  const panel = await page.evaluate(() => document.querySelector('[data-go="neptune"]') && /Neptune/.test(window.__meridian.space.panel.textContent));
  ok(panel, 'the solar system map lists every world'); await page.evaluate(() => window.__meridian.space.togglePanel());
  // 5. home: back to Earth, then down through 800 km
  await page.evaluate(() => { const g = window.__meridian, S = g.space, P = S.P || {}; S.goTo('earth', true); }); await step(2);
  await page.evaluate(() => { const g = window.__meridian, S = g.space, u = S.pos.map((v) => v / Math.hypot(...S.pos)); S.pos = u.map((v) => v * (6371 + 820)); S.vel = u.map((v) => -v * 40); window.__inp = {}; });
  await step(30);
  s = await page.evaluate(() => { const g = window.__meridian; return { a: g.space.active, y: g.fs.y, layer: g.camera.layers.mask }; });
  ok(!s.a && s.y > 500000 && s.y < 900000 && s.layer === 1, 'coming down through 800 km returns you to Earth', s);
  assert.deepEqual(errors, []); console.log('space e2e passed');
} finally { await browser.close(); }
