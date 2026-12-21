// Portrait-phone HUD screenshot with an emergency running: node tools/phone-shot.mjs dist/meridian.html /tmp/shots/phone.png
import puppeteer from 'puppeteer-core';
import path from 'node:path';
const [, , html, out] = process.argv;
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.emulate({ viewport: { width: 390, height: 680, deviceScaleFactor: 2, isMobile: true, hasTouch: true, isLandscape: false }, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });
await p.goto('file://' + path.resolve(html) + '?touch=1'); await p.waitForFunction('window.__meridian && window.__meridian.city', { timeout: 180000 });
const r = await p.evaluate(async () => {
  const g = window.__meridian; cancelAnimationFrame(g._raf); g.skipRender = true; g.weather.useLive = false;
  g.teleport(40.7484, -73.9857, 245); g.clock.lon = -74; g.clock.setLocalHour(21);
  for (let i = 0; i < 50; i++) { g.step(1 / 30); await new Promise((r) => setTimeout(r, 25)); }
  g.director.spawn('crash', 40.745, -73.99); for (let i = 0; i < 30; i++) g.step(1 / 30);
  for (let i = 0; i < 40; i++) g.step(1 / 30);
  g.skipRender = false; g.gfx.render(g.sky.uniforms.uNight.value);
  const box = (s) => { const e = document.querySelector(s); if (!e || getComputedStyle(e).display === 'none') return null; const q = e.getBoundingClientRect(); return [q.left, q.top, q.right, q.bottom].map(Math.round); };
  const els = { attr: box('#mhud .attr'), speedo: box('#mhud .speedo'), card: box('#mhud .top'), side: box('#mtouch .side'), pad: box('#mtouch .pad'), tiers: box('#mtouch .tiers'), stick: box('#mtouch .stick') };
  const hit = []; const k = Object.keys(els); for (let i = 0; i < k.length; i++) for (let j = i + 1; j < k.length; j++) { const a = els[k[i]], c = els[k[j]]; if (a && c && a[0] < c[2] && c[0] < a[2] && a[1] < c[3] && c[1] < a[3]) hit.push(k[i] + '×' + k[j]); }
  return { els, overlaps: hit, goal: g.ui.objGoal.textContent };
});
console.log(JSON.stringify(r)); await p.screenshot({ path: out }); console.log(errs.length ? 'ERRORS ' + errs[0] : 'no page errors'); await b.close();
