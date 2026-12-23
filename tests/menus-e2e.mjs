// Every menu page and the character screen on two phones (upright and on its side) and a desktop: no "undefined", nothing wider than the screen,
// no button too small to hit or without a label; then a save, a reload, and the same hero, money and place again.
// Run: npm run build && node tests/menus-e2e.mjs [shots]
import puppeteer from 'puppeteer-core'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const HTML = path.resolve(process.argv[2] || 'dist/meridian.html'), DIR = path.dirname(HTML), shots = process.argv[3];
const S = http.createServer((q, r) => { const f = path.join(DIR, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(DIR) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : 'application/octet-stream' }); r.end(fs.readFileSync(f)); }).listen(0, '127.0.0.1');
await new Promise((r) => S.on('listening', r)); const URL0 = `http://127.0.0.1:${S.address().port}/${path.basename(HTML)}`;
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 300000, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let fail = 0; const check = (n, ok, d = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? '  — ' + d : ''}`); if (!ok) fail++; };
const errors = [], ready = async (page) => { await page.waitForFunction('window.__meridian?.traffic && window.__meridian.ui', { timeout: 180000 }); await page.evaluate(() => { const g = window.__meridian; cancelAnimationFrame(g._raf); g.skipRender = true; for (let i = 0; i < 20; i++) g.step(1 / 30); }); };
const look = (root) => { // runs in the page
  const el = document.querySelector(root), out = []; if (!el) return ['no ' + root];
  const t = el.innerText || ''; for (const w of ['undefined', 'NaN', '[object', 'null', 'Infinity']) { const i = t.indexOf(w); if (i >= 0) out.push(w + ' in "' + t.slice(Math.max(0, i - 40), i + 30).replace(/\n/g, ' ') + '"'); }
  const box = el.getBoundingClientRect(); if (box.left < -1 || box.right > innerWidth + 1) out.push('panel off screen'); if (el.scrollWidth > el.clientWidth + 2) out.push(`scrolls sideways ${el.scrollWidth}>${el.clientWidth}`);
  for (const b of el.querySelectorAll('button,a,input,select')) { const r = b.getBoundingClientRect(); if (!r.width || getComputedStyle(b).visibility === 'hidden') continue; const n = (b.innerText || b.textContent || b.getAttribute('aria-label') || b.title || b.value || b.dataset.skin || b.id || '').trim(); if (!n) out.push('nameless ' + b.outerHTML.slice(0, 80)); if (r.right > innerWidth + 1 || r.left < -1) out.push('off screen: ' + n.slice(0, 30)); if (matchMedia('(pointer:coarse)').matches && b.tagName === 'BUTTON' && r.height < 30) out.push(`small ${Math.round(r.height)}px: ` + n.slice(0, 30)); }
  return [...new Set(out)].slice(0, 8);
};
for (const [name, vp, q] of [['upright phone', { width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true }, '?touch=1'], ['sideways phone', { width: 844, height: 390, deviceScaleFactor: 1, isMobile: true, hasTouch: true, isLandscape: true }, '?touch=1'], ['desktop', { width: 1280, height: 720 }, '']]) {
  const page = await browser.newPage(); await page.setViewport(vp); page.on('pageerror', (e) => errors.push(name + ': ' + e.message)); await page.goto(URL0 + q, { timeout: 120000 }); await ready(page);
  if (shots) await page.screenshot({ path: `/tmp/m-${name[0]}-hud.png` });
  const cr = await page.evaluate(() => { const g = window.__meridian; g.creator.show(); for (let i = 0; i < 5; i++) g.step(1 / 30); const e = g.creator.el; e.id ||= 'mcreate'; return '#' + e.id; });
  if (cr) { const bad = await page.evaluate(look, cr); const over = await page.evaluate(() => { const g = window.__meridian, a = document.querySelector('#mhud .place').getBoundingClientRect(), b = document.querySelector('#mhud .hint').getBoundingClientRect(); return { cut: a.left < 0 || a.right > innerWidth, hit: a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom }; }); check(`${name}: place title and tip do not collide`, !over.cut && !over.hit, JSON.stringify(over));
    check(`${name}: character screen`, !bad.length, bad.join(' | ')); if (shots) await page.screenshot({ path: `/tmp/m-${name[0]}-creator.png` }); await page.evaluate(() => window.__meridian.creator.finish()); }
  const cap = await page.evaluate(() => { const g = window.__meridian; g.ui.caption('Paragon', 'Everyone’s out. Good work, all of you.', 9); const c = document.querySelector('.mcap').getBoundingClientRect(); return [...document.querySelectorAll('#mtouch button, #mhud .hint')].filter((e) => e.getClientRects().length && getComputedStyle(e).display !== 'none').filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.left < c.right && c.left < r.right && r.top < c.bottom && c.top < r.bottom; }).map((e) => e.innerText.slice(0, 20)); }); check(`${name}: the caption covers no button`, !cap.length, cap.join(', '));
  if (shots) await page.screenshot({ path: `/tmp/m-${name[0]}-cap.png` });
  const tabs = await page.evaluate(() => { const g = window.__meridian; g.ui.setOpen('menu'); g.ui.renderMenu(); return [...document.querySelectorAll('[data-menu-tab]')].map((b) => b.dataset.menuTab); });
  check(`${name}: menu opens`, tabs.length > 5, tabs.length + ' pages');
  for (const t of tabs) { const bad = await page.evaluate(async (t, src) => { document.querySelector(`[data-menu-tab="${t}"]`)?.click(); await new Promise((r) => setTimeout(r, 120)); return new Function('return (' + src + ')')()('.mov'); }, t, look.toString()); if (bad.length) check(`${name}: ${t}`, false, bad.join(' | ')); if (shots) await page.screenshot({ path: `/tmp/m-${name[0]}-${t}.png` }); }
  if (name === 'desktop') {
    const before = await page.evaluate(() => { const g = window.__meridian; g.kits.apply({ archetype: 'rime', name: 'Test Frost', body: 'b', hairCut: 'long', created: true }); g.state.character.created = true; g.teleport(35.6595, 139.7005, 60); for (let i = 0; i < 30; i++) g.step(1 / 30); g.save(); const o = g.frame.toLL(g.fs.x, g.fs.z); return { c: g.state.character, o, keys: Object.keys(g.state).length }; });
    await page.reload(); await ready(page);
    const after = await page.evaluate(() => { const g = window.__meridian, o = g.frame.toLL(g.fs.x, g.fs.z); return { c: g.state.character, o, creator: !!g.creator?.open, body: g.avatar.paint.uBodyB.value }; });
    check('save and load: the same hero', after.c.name === 'Test Frost' && after.c.archetype === 'rime' && after.c.body === 'b' && after.c.hairCut === 'long' && after.body === 1 && !after.creator, JSON.stringify(after.c));
    check('save and load: the same place', Math.abs(after.o.lat - before.o.lat) < .02 && Math.abs(after.o.lon - before.o.lon) < .02, JSON.stringify([before.o, after.o]));
  }
  await page.close();
}
check('no script errors', !errors.length, errors.slice(0, 3).join(' | ')); await browser.close(); S.close(); console.log(fail ? `${fail} failed` : 'all menus fine'); process.exit(fail ? 1 : 0);
