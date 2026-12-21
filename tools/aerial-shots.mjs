// Ground with real aerial photos: node tools/aerial-shots.mjs dist/meridian.html /tmp/shots/aerial [lat lon alt]
import puppeteer from 'puppeteer-core';
import path from 'node:path';
const [, , html, prefix, lat = '40.7484', lon = '-73.9857', alt = '350'] = process.argv;
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 }); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto('file://' + path.resolve(html)); await p.waitForFunction('window.__meridian && window.__meridian.city', { timeout: 180000 });
const r = await p.evaluate(async (lat, lon, alt) => {
  const g = window.__meridian; cancelAnimationFrame(g._raf); g.skipRender = true; g.weather.useLive = false;
  g.teleport(lat, lon, alt); g.clock.lon = lon; g.clock.setLocalHour(13);
  for (let i = 0; i < 400; i++) { g.fs.vx = g.fs.vy = g.fs.vz = 0; g.aim.pitch = -0.35; g.step(1 / 30); await new Promise((r) => setTimeout(r, 60)); if (i > 160 && g.terrain.stats.drapes > 25 && !g.terrain.drapeInflight && [...g.city.recs.values()].some((r) => r.cell?.roofTex)) break; }
  g.skipRender = false; g.gfx.render(g.sky.uniforms.uNight.value);
  for (let i = 0; i < 40; i++) g.step(1 / 30); return { roofs: [...g.city.recs.values()].filter((r) => r.cell?.roofTex).length, aerial: g.terrain.drape.aerialState, drapes: g.terrain.stats.drapes, failed: g.terrain.stats.drapeFailed };
}, +lat, +lon, +alt);
console.log(JSON.stringify(r)); await p.screenshot({ path: `${prefix}_view.png` });
await p.evaluate(() => { const g = window.__meridian, c = g.camera; c.position.set(g.fs.x, 1400, g.fs.z); c.lookAt(g.fs.x, 0, g.fs.z - 1); c.updateMatrixWorld(); g.gfx.render(g.sky.uniforms.uNight.value); });
await p.screenshot({ path: `${prefix}_top.png` });
await p.evaluate(() => { const g = window.__meridian, c = g.camera, gy = g.terrain.groundAt(g.fs.x, g.fs.z); c.position.set(g.fs.x + 150, gy + 160, g.fs.z + 150); c.lookAt(g.fs.x - 40, gy, g.fs.z - 40); c.updateMatrixWorld(); g.gfx.render(g.sky.uniforms.uNight.value); });
await p.screenshot({ path: `${prefix}_close.png` });
const st = await p.evaluate(() => { const g = window.__meridian; g.aerialStats = null; let houses = 0, gables = 0; for (const r of g.city.recs.values()) { const c = r.cell; if (!c?.bMesh || c.detail !== 0) continue; const pos = c.bMesh.geometry.attributes.position, bh = c.bMesh.geometry.attributes.aBH; let mx = 0; for (let i = 0; i < bh.count; i++) if (bh.getZ(i) > 1.5) houses++; } const gy = g.terrain.groundAt(g.fs.x, g.fs.z), c = g.camera; c.position.set(g.fs.x + 45, gy + 35, g.fs.z + 45); c.lookAt(g.fs.x, gy, g.fs.z); c.updateMatrixWorld(); g.gfx.render(g.sky.uniforms.uNight.value); return { houseVerts: houses }; });
console.log(JSON.stringify(st)); await p.screenshot({ path: `${prefix}_street.png` });
console.log(errs.length ? 'ERRORS ' + errs[0] : 'no page errors'); await b.close();
