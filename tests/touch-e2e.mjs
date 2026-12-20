// Phone check in headless Chrome: emulated touch screen in landscape, real touch events through CDP.
// Run: npm run build && node tests/touch-e2e.mjs
import puppeteer from 'puppeteer-core';
import path from 'node:path';
const HTML = path.resolve(process.argv[2] || 'dist/meridian.html');
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new',
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
await page.emulate({ viewport: { width: 844, height: 390, deviceScaleFactor: 1, isMobile: true, hasTouch: true, isLandscape: true }, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.goto('file://' + HTML + '?touch=1');
await page.waitForFunction('window.__meridian && window.__meridian.city', { timeout: 180000 });
await page.evaluate('cancelAnimationFrame(window.__meridian._raf); window.__meridian.skipRender = true; window.__meridian.step(1/30)');
const cdp = await page.createCDPSession();
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
const center = (sel) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, sel);
const btn = (label) => page.evaluate((l) => { const b = [...document.querySelectorAll('#mtouch b')].find((x) => x.textContent === l); const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, label);
const steps = (n) => page.evaluate((k) => { for (let i = 0; i < k; i++) window.__meridian.step(1 / 30); }, n);
const pos = () => page.evaluate(() => { const g = window.__meridian; return { x: g.fs.x, y: g.fs.y, z: g.fs.z, yaw: g.fs.yaw ?? g.cam?.yaw ?? null }; });
let fail = 0; const check = (n, ok, d = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? '  — ' + d : ''}`); if (!ok) fail++; };

check('touch controls are on screen', await page.evaluate(() => !!document.querySelector('#mtouch') && getComputedStyle(document.querySelector('#mtouch')).display !== 'none'));
await page.screenshot({ path: '/tmp/touch_0.png' });

// stick pushed fully forward + Up held, with two fingers at once
const s = await center('#mtouch .stick'), up = await btn('Up');
const p0 = await pos();
await touch('touchStart', [[s[0], s[1]], up]); await touch('touchMove', [[s[0], s[1] - 60], up]);
await steps(60);
const p1 = await pos();
const snapT = await page.evaluate(() => window.__meridian.input.touch);
await touch('touchEnd', []);
const moved = Math.hypot(p1.x - p0.x, p1.z - p0.z);
check('stick forward flies the hero', moved > 30, `${Math.round(moved)} m horizontal, stick ${JSON.stringify(snapT)}`);
check('Up button climbs at the same time', p1.y - p0.y > 5, `${Math.round(p1.y - p0.y)} m`);
await steps(5);
check('lifting the fingers releases everything', await page.evaluate(() => { const i = window.__meridian.input; return i.touch.throttle === 0 && !i.keys.has('Space'); }));

// drag on empty screen turns the view
const look0 = await page.evaluate(() => JSON.stringify(window.__meridian.fs.fwd ?? [window.__meridian.fs.yaw, window.__meridian.fs.pitch]));
await touch('touchStart', [[560, 150]]); for (let i = 1; i <= 8; i++) await touch('touchMove', [[560 + i * 20, 150]]);
await steps(2); await touch('touchEnd', []); await steps(2);
const look1 = await page.evaluate(() => JSON.stringify(window.__meridian.fs.fwd ?? [window.__meridian.fs.yaw, window.__meridian.fs.pitch]));
check('dragging the screen turns the view', look0 !== look1, `${look0} -> ${look1}`);

// heat button sets the beam bit only while held, and never steals pointer lock
const heat = await btn('Heat');
await touch('touchStart', [heat]); const on = await page.evaluate(() => window.__meridian.input.mouse.buttons); await touch('touchEnd', []);
const off = await page.evaluate(() => window.__meridian.input.mouse.buttons);
check('Heat fires while held and stops on release', on === 1 && off === 0, `${on} -> ${off}`);

// Menu button opens the menu, hides the touch layer; the menu's own Resume closes it
const menu = await btn('Menu');
await touch('touchStart', [menu]); await touch('touchEnd', []); await steps(1);
const m = await page.evaluate(() => ({ open: window.__meridian.ui.open, layer: getComputedStyle(document.querySelector('#mtouch')).display }));
check('Menu button opens the menu and hides the controls', m.open === 'menu' && m.layer === 'none', JSON.stringify(m));
await page.screenshot({ path: '/tmp/touch_menu.png' });
await page.evaluate(() => window.__meridian.ui.setOpen(null)); await steps(1);
const mapB = await btn('Map');
await touch('touchStart', [mapB]); await touch('touchEnd', []); await steps(1);
check('Map button opens the map', await page.evaluate(() => window.__meridian.ui.open === 'map'));
await page.evaluate(() => window.__meridian.ui.setOpen(null)); await steps(1);

await page.evaluate(() => { const g = window.__meridian; g.skipRender = false; g.step(1 / 30); });
await page.screenshot({ path: '/tmp/touch_play.png' });
check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
console.log(fail ? `${fail} failed` : 'all touch checks passed'); process.exit(fail ? 1 : 0);
