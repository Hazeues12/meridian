// Real traffic counts in headless Chrome: loads FHWA HPMS data for several East Coast cities, compares noon with 3 a.m.
// Run: npm run build && node tests/traffic-data-e2e.mjs   (needs internet; PROXY=... if the machine uses one)
import puppeteer from 'puppeteer-core';
import path from 'node:path';
const args = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const proxy = process.env.PROXY || (process.env.HTTPS_PROXY || '').replace(/\/$/, ''); if (proxy) args.push(`--proxy-server=${proxy}`);
const b = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', args });
const p = await b.newPage(); const errors = []; p.on('pageerror', (e) => errors.push(e.message));
await p.goto('file://' + path.resolve(process.argv[2] || 'dist/meridian.html')); await p.waitForFunction('window.__meridian && window.__meridian.city', { timeout: 180000 });
await p.evaluate('cancelAnimationFrame(window.__meridian._raf); window.__meridian.skipRender = true;');
let fail = 0;
for (const [name, lat, lon] of [['Manhattan NY', 40.7549, -73.984], ['Philadelphia PA', 39.9526, -75.1652], ['Boston MA', 42.3555, -71.0605], ['Washington DC', 38.9, -77.03], ['Atlanta GA', 33.755, -84.39], ['Miami FL', 25.7743, -80.1937]]) {
  const r = await p.evaluate(async (la, lo) => {
    const g = window.__meridian, t = () => new Promise((r) => setTimeout(r, 40));
    g.teleport(la, lo, 120); g.clock.lon = lo; g.clock.setLocalHour(12.25);
    for (let i = 0; i < 400; i++) { g.step(1 / 30); await t(); if (i > 60 && g.traffic.dataInfo && g.traffic.cars.length >= g.traffic.carTarget * 0.9) break; }
    const di = g.traffic.dataInfo || {}, noon = { cars: g.traffic.cars.length, target: g.traffic.carTarget, peds: g.traffic.pedTarget, trucks: g.traffic.cars.filter((c) => c.truck).length };
    g.clock.setLocalHour(3.25); g.traffic.cand.t = -1e9; g.step(1 / 30);
    return { matched: di.matched, total: di.total, states: di.states, years: di.years, noon, night: { target: g.traffic.carTarget, peds: g.traffic.pedTarget } };
  }, lat, lon);
  const ok = r.matched > 50 && r.noon.target > r.night.target * 2 && r.noon.peds > r.night.peds;
  if (!ok) fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: real counts on ${r.matched}/${r.total} segments (${(r.states || []).join(',')} ${(r.years || []).join(',')}); noon ${r.noon.target} cars (${r.noon.trucks} trucks), ${r.noon.peds} people; 3 a.m. ${r.night.target} cars, ${r.night.peds} people`);
}
console.log(errors.length ? 'PAGE ERRORS ' + errors.slice(0, 2).join(' | ') : 'no page errors');
await b.close(); process.exit(fail || errors.length ? 1 : 0);
