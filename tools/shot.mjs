// Headless-Chrome screenshot harness: node tools/shot.mjs <html> <out.png> '<json js to eval before shot>'
import puppeteer from 'puppeteer-core';
import path from 'node:path';

const [, , html = 'dist/meridian.html', out = '/tmp/shot.png', script = ''] = process.argv;
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome', headless: 'new',
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--window-size=1280,720'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720 });
const logs = [];
page.on('console', (m) => logs.push(m.type() + ': ' + m.text()));
page.on('pageerror', (e) => logs.push('PAGEERROR: ' + e.message));
await page.goto('file://' + path.resolve(html));
await page.waitForFunction('window.__meridian && window.__meridian.terrain', { timeout: 90000 });
await page.evaluate('cancelAnimationFrame(window.__meridian._raf)');
if (script) await page.evaluate(script);
await page.screenshot({ path: out });
console.log(logs.slice(0, 20).join('\n'));
await browser.close();
