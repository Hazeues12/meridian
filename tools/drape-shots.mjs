// Screenshots of the painted real map at several heights. node tools/drape-shots.mjs <html> <outPrefix> lat lon alt1,alt2,...
import puppeteer from 'puppeteer-core';
import path from 'node:path';
const [, , html, prefix, lat, lon, alts = '300,3000,20000', pitch = '-0.55'] = process.argv;
const args = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--window-size=1280,720'];
const proxy = process.env.PROXY || (process.env.HTTPS_PROXY || '').replace(/\/$/, ''); if (proxy) args.push(`--proxy-server=${proxy}`);
const HOUR = process.env.HOUR;
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args });
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 }); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
if (HOUR) await p.evaluateOnNewDocument((h) => { window.__HOUR = +h; }, HOUR);
if (process.env.WX) await p.evaluateOnNewDocument((w) => { window.__WX = w; }, process.env.WX);
await p.goto('file://' + path.resolve(html)); await p.waitForFunction('window.__meridian && window.__meridian.city', { timeout: 180000 });
await p.evaluate('cancelAnimationFrame(window.__meridian._raf); window.__meridian.skipRender = true;');
for (const [i, alt] of alts.split(',').map(Number).entries()) {
  const r = await p.evaluate(async (la, lo, al, pi) => {
    const g = window.__meridian, t = () => new Promise((r) => setTimeout(r, 60));
    g.teleport(la, lo, al); g.clock.lon = lo; g.clock.setLocalHour(window.__HOUR ?? 13);
    let last = -1, still = 0;
    for (let k = 0; k < 600; k++) {
      if (window.__WX) { const w = g.weather; w.useLive = false; w.force(window.__WX, 9999); if (k === 0) { w.cloud = 1; w.snow = window.__WX === 'storm' ? 0.9 : 0; w.wet = 0; g._snowAcc = 0.9; } }
      g.aim.pitch = pi; g.fs.vx = g.fs.vy = g.fs.vz = 0; g.step(1 / 30); await t();
      const n = g.terrain.stats.drapes + (g.farCity?.stats.tiles || 0) * 1000; if (n === last && g.terrain.drapeInflight === 0 && !(g.farCity?.inflight)) still++; else still = 0; last = n;
      if (still > 25 && k > 90) break;
    }
    g.skipRender = false; g.step(1 / 30); g.skipRender = true;
    return { drapes: g.terrain.stats.drapes, failed: g.terrain.stats.drapeFailed, farTiles: g.farCity?.stats.tiles, farShown: g.farCity?.shown(), nearTiles: [...g.stream.recs.values()].filter((r) => r.state === 'ready').length };
  }, +lat, +lon, alt, +pitch);
  console.log(alt, JSON.stringify(r));
  await p.screenshot({ path: `${prefix}_${i}.png` });
}
console.log(errs.length ? 'ERRORS ' + errs.slice(0, 3).join(' | ') : 'no page errors');
await b.close();
