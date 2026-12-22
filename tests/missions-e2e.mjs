// Build first. A story mission from start to villain, boss phases, and the four new villains' fights.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', protocolTimeout: 900000, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ok = (c, m, r) => { assert.ok(c, m + ' ' + JSON.stringify(r ?? '')); console.log('  ✓', m); };
try {
  const page = await browser.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewport({ width: 1000, height: 650 });
  await page.goto(pathToFileURL(resolve(process.argv[2] || 'dist/meridian.html')).href);
  await page.waitForFunction('window.__meridian?.ui && window.__meridian.buildings.count > 0', { timeout: 120000 });
  await page.evaluate(() => { const g = window.__meridian; cancelAnimationFrame(g._raf); g.skipRender = true; g.director.nextSpawn = 1e9; g.kits.apply({ archetype: 'paragon', created: true }); });
  const yieldSteps = (n) => page.evaluate(async (n) => { const g = window.__meridian; for (let k = 0; k < n; k++) { g.step(1 / 30); if (k % 10 === 0) await new Promise((q) => setTimeout(q, 5)); } }, n);
  // 1. a mission: meet the contact, find three traces, the villain appears
  let r = await page.evaluate(async () => { const g = window.__meridian, A = g.arcs, a = (await import('/x').catch(() => null), A.list().find((x) => x.villain === 'halcyon'));
    A.start('halcyon'); const t0 = A.current().title; g.teleport(a.lat, a.lon, 2); for (let k = 0; k < 20; k++) { g.step(1 / 30); await new Promise((q) => setTimeout(q, 5)); }
    const s1 = A.s.step, nav = g.nav?.to?.name; return { t0, s1, nav, box: g.ui.objTitle.textContent }; });
  ok(/Falling Star/.test(r.t0) && r.s1 === 1 && /trace/.test(r.nav || ''), 'starting a mission and reaching the contact moves it on and points the arrow at the first trace', r);
  r = await page.evaluate(async () => { const g = window.__meridian, A = g.arcs; for (let n = 0; n < 3; n++) { const t = A._target(); if (!t) break; g.teleport(t.lat, t.lon, 2); for (let k = 0; k < 20; k++) { g.step(1 / 30); await new Promise((q) => setTimeout(q, 5)); } }
    return { step: A.s.step, found: A.s.found.length, alert: g.heroics.villains.alert?.id }; });
  ok(r.step === 2 && r.found === 3 && r.alert === 'halcyon', 'finding the three traces sets Halcyon loose', r);
  // 2. boss phases on a training fight right here
  r = await page.evaluate(async () => { const g = window.__meridian, H = g.heroics; H.villains.s.alert = null; g.arcs.abandon();
    H.startVillain('gridlock', true); for (let k = 0; k < 30; k++) { g.step(1 / 30); await new Promise((q) => setTimeout(q, 2)); }
    const inc = g.director.active().find((i) => i.type === 'v_gridlock'), rt = g.director.rt.get(inc.id), b = rt.boss, max = rt.maxThreat;
    b.hp = max * 0.6; for (let k = 0; k < 10; k++) g.step(1 / 30); const guards = (rt.minions || []).filter((o) => o.hp > 0).length, phase2 = rt.phase;
    const before = b.hp; b.hp -= 200; g.step(1 / 30); const soaked = before - b.hp; // shielded: most of it is soaked
    for (const o of rt.minions || []) o.hp = 0; g.step(1 / 30); b.hp = max * 0.3; for (let k = 0; k < 10; k++) g.step(1 / 30); const phase3 = rt.phase;
    for (let k = 0; k < 200 && !(rt.vulnerable > 0); k++) g.step(1 / 30); const opening = rt.vulnerable > 0; const b2 = b.hp; b.hp -= 100; g.step(1 / 30); const dbl = b2 - b.hp;
    return { guards, phase2, soaked: Math.round(soaked), phase3, opening, dbl: Math.round(dbl) }; });
  ok(r.phase2 === 2 && r.guards >= 3 && r.soaked < 120, 'at two thirds health the boss calls guards that shield it', r);
  ok(r.phase3 === 3 && r.opening && r.dbl > 150, 'at one third it gets desperate, and its openings take double damage', r);
  // 3. the four new villains fight their own way
  for (const id of ['mire', 'halcyon', 'basalt', 'vesper']) {
    r = await page.evaluate(async (id) => { const g = window.__meridian, H = g.heroics; for (const i of g.director.active()) g.director.resolve?.(i.id, 'success'); H.villains.s.alert = null;
      for (const i of g.director.active().filter((x) => x.type.startsWith('v_'))) { const rt = g.director.rt.get(i.id); if (rt?.boss) rt.boss.hp = 0; }
      for (let k = 0; k < 30; k++) g.step(1 / 30);
      H.startVillain(id, true); for (let k = 0; k < 60; k++) { g.step(1 / 30); if (k % 10 === 0) await new Promise((q) => setTimeout(q, 2)); }
      const inc = g.director.active().filter((i) => i.type === `v_${id}`).pop(), rt = inc && g.director.rt.get(inc.id);
      for (let k = 0; k < 900; k++) { g.step(1 / 30); if (k % 30 === 0) await new Promise((q) => setTimeout(q, 2)); }
      const kinds = {}; for (const o of rt?.minions || []) kinds[o.mk] = (kinds[o.mk] || 0) + 1;
      const shielded = id === 'vesper' ? (() => { const b = rt.boss, h0 = b.hp; b.hp -= 300; g.step(1 / 30); return h0 - b.hp; })() : null;
      return { up: !!rt?.boss, kinds, shielded, walking: id === 'basalt' ? rt.walkTo : null }; }, id);
    const want = { mire: 'crawler', halcyon: 'satellite', vesper: 'portal' }[id];
    ok(r.up && (!want || r.kinds[want] > 0) && (id !== 'vesper' || r.shielded < 10) && (id !== 'basalt' || r.walking >= 0), `${id}: fights its own way`, r);
  }
  assert.deepEqual(errors, []); console.log('missions e2e passed');
} finally { await browser.close(); }
