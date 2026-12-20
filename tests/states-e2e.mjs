// Streams real cities in several US states through the network in headless Chrome and screenshots each.
// Run: npm run build && node tests/states-e2e.mjs [html]    Set PROXY=http://host:port when the machine needs a proxy.
import puppeteer from 'puppeteer-core';
import path from 'node:path';
const HTML = /^https?:/.test(process.argv[2] || '') ? '' : path.resolve(process.argv[2] || 'dist/meridian.html'); // a file, or a URL (web build behind a server)
const args = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--window-size=1280,720'];
const proxy = process.env.PROXY || (process.env.HTTPS_PROXY || '').replace(/\/$/, '');
if (proxy) args.push(`--proxy-server=${proxy}`);
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', args });
const page = await browser.newPage(); await page.setViewport({ width: 1280, height: 720 });
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.goto(/^https?:/.test(process.argv[2] || '') ? process.argv[2] : 'file://' + HTML);
await page.waitForFunction('window.__meridian && window.__meridian.city', { timeout: 180000 });
await page.evaluate('cancelAnimationFrame(window.__meridian._raf); window.__meridian.skipRender = true;');
const STOPS = (process.env.STOPS || 'Chicago IL,41.8789,-87.6359;Denver CO,39.7445,-104.9875;Phoenix AZ,33.4484,-112.074;Miami FL,25.7743,-80.1937;Seattle WA,47.6062,-122.3321;Boise ID,43.615,-116.2023')
  .split(';').map((s) => { const [n, a, b] = s.split(','); return [n, +a, +b]; });
let fail = 0;
for (const [name, lat, lon] of STOPS) {
  await page.evaluate((la, lo) => { const g = window.__meridian; g.teleport(la - 0.012, lo, 700); g.aim.yaw = 0; g.aim.pitch = -0.42; }, lat, lon);
  const t0 = Date.now();
  let st;
  for (;;) { // step the game in real time until tiles near the hero are in and drawn
    st = await page.evaluate(async () => {
      const g = window.__meridian; for (let i = 0; i < 6; i++) g.step(1 / 30); await new Promise((r) => setTimeout(r, 120));
      const near = g.stream.near(g.fs.x, g.fs.z, 0).length, cells = [...g.city.recs.values()].filter((r) => r.cell).length;
      return { near, cells, buildings: g.stream.stats.buildings, net: g.stream.stats.net, failed: g.stream.stats.failed, pending: g.stream.pending(), elev: g.elev.stats, ground: Math.round(g.env.groundAt(g.fs.x, g.fs.z)), place: g.ui._placeName(), cars: g.traffic.cars.length, err: g.stream.lastNetError };
    });
    if ((st.cells >= 6 && st.pending === 0 && st.cars > 0) || Date.now() - t0 > 70000) break;
  }
  const tall = await page.evaluate(() => { const g = window.__meridian, I = g.buildings; let m = 0; I.queryRadius(g.fs.x, g.fs.z, 1500, (i) => { m = Math.max(m, I.top[i] - I.base[i]); }); return Math.round(m); });
  await page.evaluate(() => { const g = window.__meridian; g.skipRender = false; g.step(1 / 30); g.skipRender = true; });
  const file = `/tmp/state_${name.replace(/\W+/g, '_')}.png`;
  await page.screenshot({ path: file });
  const ok = st.cells >= 6 && st.buildings > 500;
  if (!ok) fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${st.cells} cells, ${st.buildings} buildings, tallest ${tall} m, ground ${st.ground} m, ${st.cars} cars, place "${st.place}", elev ${st.elev.loaded}/${st.elev.failed} tiles, ${((Date.now() - t0) / 1000).toFixed(0)} s${st.err ? ', last error ' + st.err : ''}`);
}
console.log(errors.length ? 'PAGE ERRORS: ' + errors.slice(0, 3).join(' | ') : 'no page errors');
await browser.close(); process.exit(fail || errors.length ? 1 : 0);
