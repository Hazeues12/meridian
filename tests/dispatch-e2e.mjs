// Build first; run with CHROME=/usr/bin/chromium node tests/dispatch-e2e.mjs [HTML path or URL].
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';

const target = process.argv[2] || 'dist/meridian.html';
const url = /^https?:/.test(target) ? target : pathToFileURL(resolve(target)).href;
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
try {
  for (const touch of [false, true]) {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    if (touch) await page.emulate({
      viewport: { width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true },
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
    });
    await page.goto(url);
    await page.waitForFunction('window.__meridian?.ui && window.__meridian.buildings.count > 0', { timeout: 90000 });
    await page.evaluate(() => {
      const g = window.__meridian;
      cancelAnimationFrame(g._raf);
      g.skipRender = true;
      g.director.nextSpawn = 9999;
    });
    const step = (n) => page.evaluate((n) => { for (let k = 0; k < n; k++) window.__meridian.step(.1); }, n);
    const menu = async () => {
      if (!touch) await page.keyboard.press('Tab');
      else await page.tap('#mtouch .side b:first-child');
      await step(1);
    };
    await menu();
    assert.equal(await page.evaluate(() => window.__meridian.ui.open), 'menu');
    const request = page.locator('#request-rescue');
    if (touch) await page.tap('#request-rescue'); else await request.click();
    await step(3);
    const tracked = await page.evaluate(() => {
      const g = window.__meridian, i = g.director.active().find((i) => i.id === g.ui.trackedRescue);
      return { id: i?.id, type: i?.type, title: g.ui.objTitle.textContent, open: g.ui.open, beacon: g.markers.pool.some((m) => m.visible) };
    });
    assert.ok(tracked.id && tracked.open === null && tracked.beacon, JSON.stringify(tracked));
    assert.equal(tracked.type, 'collapse');
    assert.match(tracked.title, /Structural collapse/);
    await menu();
    const resume = page.locator(`button[data-track-call="${tracked.id}"]`);
    if (touch) await page.tap('button[data-track-call]'); else await resume.click();

    // Put the player within the beacon's reach to exercise the shipped hold control and full outcome.
    const setAltitude = (height) => page.evaluate((height, id) => {
      const g = window.__meridian, s = g.director.siteOf(id)?.access;
      if (!s) return false;
      Object.assign(g.fs, { x: s.x, z: s.z, y: s.y + height, vx: 0, vy: 0, vz: 0, mode: 'fly' }); return true;
    }, height, tracked.id);
    await setAltitude(80);
    await step(3);
    assert.match(await page.evaluate(() => window.__meridian.ui.objGoal.textContent), /Descend/);
    await setAltitude(5);
    const before = await page.evaluate(() => window.__meridian.state.stats.saved);
    if (touch) {
      const rescue = await page.locator('#mtouch .pad b:nth-child(6)').waitHandle();
      const r = await rescue.boundingBox();
      assert.ok(r);
      await page.touchscreen.touchStart(r.x + r.width / 2, r.y + r.height / 2);
    } else await page.keyboard.down('e');
    for (let k = 0; k < 30; k++) {
      const open = await page.evaluate(id=>window.__meridian.director.active().some(i=>i.id===id&&i.status==='open'),tracked.id);
      if (!open) break;
      assert.ok(await setAltitude(5), 'open call still has a rescue access point');
      await step(10);
    }
    if (touch) await page.touchscreen.touchEnd(); else await page.keyboard.up('e');
    const outcome = await page.evaluate((id) => {
      const g = window.__meridian;
      return { saved: g.state.stats.saved, incident: [...g.director.active(), ...g.state.incidents.history].find((i) => i.id === id) };
    }, tracked.id);
    assert.equal(outcome.incident.status, 'success', JSON.stringify(outcome));
    assert.ok(outcome.saved > before);
    await step(1);
    assert.notEqual(await page.evaluate(()=>window.__meridian.ui.trackedRescue),tracked.id,'completed call stops being tracked');
    assert.deepEqual(errors, []);
    console.log(`PASS ${touch ? 'phone touch (emulated)' : 'desktop keyboard'}: request → beacon → descend → hold → ${outcome.saved - before} saved`);
    await page.close();
  }
} finally {
  await browser.close();
}
