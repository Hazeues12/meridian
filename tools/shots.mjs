// node tools/shots.mjs <html> <outPrefix> <script1> [script2 ...]  → <outPrefix>_0.png ...
import puppeteer from 'puppeteer-core';
import path from 'node:path';
const [, , html, prefix, ...scripts] = process.argv;
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome', headless: 'new',
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--window-size=1280,720'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720 });
const logs = [];
page.on('console', (m) => { const t = m.text(); if (!/GPU stall/.test(t)) logs.push(m.type() + ': ' + t); });
page.on('pageerror', (e) => logs.push('PAGEERROR: ' + e.message));
await page.goto('file://' + path.resolve(html));
await page.waitForFunction('window.__meridian && window.__meridian.city', { timeout: 120000 });
await page.evaluate('cancelAnimationFrame(window.__meridian._raf)');
for (let i = 0; i < scripts.length; i++) {
  const r = await page.evaluate(scripts[i]);
  if (r !== undefined) console.log(i, JSON.stringify(r));
  await page.screenshot({ path: `${prefix}_${i}.png` });
}
if (logs.length) console.log(logs.slice(0, 20).join('\n'));
await browser.close();
