// Exercises every menu tab and button, pause, teleport (Paris, then home), mute/radio and a 10-stop world tour (poles, antimeridian, Everest, open ocean) in headless Chrome.
// Run: npm run build && npm run tour. Prints one JSON line; exits non-zero on any page error.
import puppeteer from 'puppeteer-core';
import path from 'node:path';
const html = process.argv[2] || 'dist/meridian.html';
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome', headless: 'new',
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--window-size=1280,720'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720 });
const logs = [];
page.on('console', (m) => { const t = m.text(); if (!/GPU stall/.test(t) && m.type() !== 'log') logs.push(m.type() + ': ' + t); });
page.on('pageerror', (e) => logs.push('PAGEERROR: ' + e.message));
await page.goto('file://' + path.resolve(html));
await page.waitForFunction('window.__meridian && window.__meridian.city', { timeout: 120000 });
await page.evaluate('cancelAnimationFrame(window.__meridian._raf); window.__meridian.skipRender = true;');
const out = {};

// 1. every tab renders non-empty content and every button in it can be clicked without throwing
out.tabs = await page.evaluate(() => {
  const g = window.__meridian, ui = g.ui, res = {};
  ui.setOpen('menu');
  for (const id of ['status', 'world', 'range', 'life', 'fortress', 'controls', 'options', 'about']) {
    ui.tab = id; ui.renderMenu();
    const btns = [...ui.menuIn.querySelectorAll('button')].filter((b) => !/^(Status|World|Range|Life|Fortress|Controls|Options|About|Resume)/.test(b.textContent) && !/Reset save/.test(b.textContent));
    let clicked = 0, err = null;
    for (const b of btns) { try { b.click(); clicked++; ui.renderMenu(); } catch (e) { err = String(e); break; } }
    res[id] = { chars: ui.menuIn.textContent.length, buttons: btns.length, clicked, err };
  }
  return res;
});
out.paused = await page.evaluate(() => { const g = window.__meridian; return { open: g.ui.open, paused: g.paused }; });
await page.screenshot({ path: '/tmp/ui_menu_options.png' });

// 2. gameplay state after the button mashing (life/fortress changed in a sane way, no NaN)
out.state = await page.evaluate(() => { const s = window.__meridian.state; return { cash: s.life.cash, age: s.life.age, job: s.life.job, heat: s.life.identityHeat, res: s.fortress.resources, parts: s.fortress.parts, bond: s.fortress.companion.bond, tension: s.world.tension, crises: s.world.crises.length, finite: [s.life.cash, s.life.age, s.life.identityHeat, s.fortress.resources, s.world.tension].every(Number.isFinite) }; });

// 3. resume, step, pause behaviour
out.pause = await page.evaluate(() => {
  const g = window.__meridian, ui = g.ui; ui.setOpen(null);
  const t0 = g.clock.t; for (let i = 0; i < 10; i++) g.step(1 / 30); const t1 = g.clock.t;
  ui.setOpen('map'); const tp = g.clock.t; for (let i = 0; i < 10; i++) g.step(1 / 30); const t2 = g.clock.t; ui.setOpen(null);
  return { runs: t1 > t0, pausedHoldsTime: t2 === tp, resumed: g.paused === false };
});

// 4. teleport to Paris through the map machinery, step, check world state
out.paris = await page.evaluate(() => {
  const g = window.__meridian; g.teleport(48.8566, 2.3522, 700);
  for (let i = 0; i < 60; i++) g.step(1 / 30);
  const h = g.state.hero, fs = g.fs;
  const place = g.ui.place;
  return { lat: +h.lat.toFixed(3), lon: +h.lon.toFixed(3), finite: [fs.x, fs.y, fs.z].every(Number.isFinite), alt: Math.round(fs.y), place, incidents: g.director.active().length, types: g.director.active().map((i) => i.type) };
});
out.parisShot = await page.evaluate(() => { const g = window.__meridian; g.skipRender = false; g.step(1 / 30); return 1; });
await page.screenshot({ path: '/tmp/ui_paris.png' });
await page.evaluate('window.__meridian.skipRender = true');

// 5. long run in Paris: incidents can only be 'land' types, nothing throws
out.parisRun = await page.evaluate(() => {
  const g = window.__meridian; for (let i = 0; i < 1500; i++) g.step(0.1);
  const a = g.director.active(); const hist = g.state.incidents.history.length;
  return { activeTypes: a.map((i) => i.type), history: hist, finite: Number.isFinite(g.fs.x) && Number.isFinite(g.fs.z), lat: +g.state.hero.lat.toFixed(2), lon: +g.state.hero.lon.toFixed(2) };
});

// 6. back to NYC via the Home button logic
out.home = await page.evaluate(() => {
  const g = window.__meridian; g.teleport(40.758, -73.9855, 500); for (let i = 0; i < 60; i++) g.step(1 / 30);
  return { lat: +g.state.hero.lat.toFixed(3), lon: +g.state.hero.lon.toFixed(3), nycPlace: g.ui.place, bodies: g.physics?.bodies?.length ?? null };
});

// 7. mute / radio keys
out.audio = await page.evaluate(() => {
  const g = window.__meridian, a = g.audio, m0 = a.muted; a.setMuted(!m0); const m1 = a.muted; a.setMuted(m0);
  const s0 = a.station; a.cycle(); const s1 = a.station; a.setStation(0);
  return { muteToggles: m0 !== m1, stationCycles: s0 !== s1, stationNow: a.station, hasCtx: !!a.ctx };
});

// 8. tour: 10 world cities (incl. poles-ish, antimeridian, deep ocean), 40 steps each — nothing may throw or go NaN
out.tour = await page.evaluate(() => {
  const g = window.__meridian, res = [];
  const stops = [['Tokyo', 35.68, 139.69], ['Fiji(antimeridian)', -17.7, 178.0], ['Chukotka', 66, -175], ['Mid-Pacific', 0, -150], ['Kerguelen', -49.3, 69.5], ['Svalbard', 78.2, 15.6], ['North Pole', 89.99, 0], ['South Pole', -89.9, 0], ['Everest', 27.99, 86.93], ['Dead Sea', 31.5, 35.5]];
  for (const [n, la, lo] of stops) {
    try { g.teleport(la, lo, 800); for (let i = 0; i < 40; i++) g.step(1 / 30); res.push([n, Number.isFinite(g.fs.x) && Number.isFinite(g.fs.y) && Number.isFinite(g.fs.z) && Number.isFinite(g.state.hero.lat) && Number.isFinite(g.state.hero.lon), Math.round(g.fs.y)]); }
    catch (e) { res.push([n, 'THREW ' + e.message]); }
  }
  return res;
});
console.log(JSON.stringify(out));
if (logs.length) console.log('LOGS:\n' + logs.slice(0, 25).join('\n'));
await browser.close();
process.exit(logs.some((l) => l.startsWith('PAGEERROR')) ? 1 : 0);
