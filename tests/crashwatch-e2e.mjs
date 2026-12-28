// Build first. An unexpected close is noticed on the next start: a message, lighter mode, and a crash note to copy.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';
const target = process.argv[2] || 'dist/meridian.html';
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  const url = pathToFileURL(resolve(target)).href;
  await page.goto(url); await page.waitForFunction('window.__meridian?.ui', { timeout: 120000 });
  // pretend the tab was killed mid-flight: an unclean session note, the second in a row
  await page.evaluate(() => { localStorage.removeItem('meridian.light'); localStorage.removeItem('meridian.crashes'); localStorage.setItem('meridian.session', JSON.stringify({ t: Date.now() - 5000, clean: false, alive: 120, streak: 1, lat: '40.700', lon: '-74.000' })); });
  await page.evaluate(() => { Storage.prototype.setItem = function () {}; }); // this first tab stops writing: as if it had been killed
  const page2 = await browser.newPage(); page2.on('pageerror', (e) => errors.push(e.message)); await page2.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await page2.goto(url); await page2.waitForFunction('window.__meridian?.ui', { timeout: 120000 }); await new Promise((r) => setTimeout(r, 3500));
  const r = await page2.evaluate(() => ({ toast: window.__meridian.ui.toastEl.textContent, light: localStorage.getItem('meridian.light'), log: JSON.parse(localStorage.getItem('meridian.crashes') || '[]').length, crash: !!window.__meridian.crashWatch.crash }));
  assert.ok(r.crash && /closed unexpectedly/.test(r.toast) && r.light === '1' && r.log === 1, JSON.stringify(r));
  console.log('  ✓ unexpected close noticed: message shown, lighter mode on, crash note kept');
  assert.deepEqual(errors, []); console.log('crashwatch e2e passed');
} finally { await browser.close(); }
