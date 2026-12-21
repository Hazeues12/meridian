// Build first. Each hero type's own on-screen UI: touch buttons, hint, chips, controls, mission wording.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';
const target = process.argv[2] || 'dist/meridian.html', shots = process.env.SHOTS;
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  for (const phone of [true, false]) {
    const page = await browser.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
    await page.setViewport(phone ? { width: 844, height: 390, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { width: 1280, height: 800 });
    await page.goto(pathToFileURL(resolve(target)).href);
    await page.waitForFunction('window.__meridian?.ui && window.__meridian.buildings.count > 0', { timeout: 120000 });
    await page.evaluate(() => { const g = window.__meridian; cancelAnimationFrame(g._raf); g.skipRender = true; });
    for (const id of ['paragon', 'velocity', 'weaver', 'blink', 'pyre']) {
      const r = await page.evaluate((id) => {
        const g = window.__meridian; g.kits.apply({ archetype: id, created: true }); g.step(0.02);
        const pad = [...document.querySelectorAll('#mtouch .pad b')].map((b) => b.textContent), side = [...document.querySelectorAll('#mtouch .side b')].map((b) => b.textContent);
        g.ui.toast('Put the fire out with freeze breath (right mouse), then hold E.');
        return { pad, side, hint: g.ui.hintEl.textContent, toast: g.ui.toastEl.textContent, a: g.kits.a.labels };
      }, id);
      if (phone) {
        assert.ok(r.pad.includes(r.a.primary) && r.pad.includes(r.a.secondary), JSON.stringify(r));
        if (id !== 'paragon') assert.ok(!r.pad.includes('Heat') && !r.side.includes('X-ray'), JSON.stringify(r));
        else assert.ok(r.side.includes('X-ray'));
      }
      if (id !== 'paragon') assert.ok(!/freeze breath/i.test(r.toast) && r.toast.toLowerCase().includes(r.a.secondary.toLowerCase()), r.toast);
      assert.ok(r.hint.includes(r.a.primary) || r.hint.includes(r.a.primary.toLowerCase()) || !phone, r.hint);
      console.log(`  ✓ ${phone ? 'phone' : 'desktop'} ${id}: ${phone ? r.pad.join(' | ') : r.hint.slice(0, 90)}`);
      if (shots) { await page.evaluate(() => { const g = window.__meridian; g.skipRender = false; g.step(0.016); g.skipRender = true; }); await page.screenshot({ path: `${shots}/ui-${phone ? 'phone' : 'desk'}-${id}.png` }); }
    }
    assert.deepEqual(errors, []); await page.close();
  }
  console.log('kit UI e2e passed');
} finally { await browser.close(); }
