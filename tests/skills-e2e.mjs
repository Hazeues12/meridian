// Build first. Skill trees, each hero's energy source, and each hero's own way of rescuing, in the real game.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';
const target = process.argv[2] || 'dist/meridian.html', shots = process.env.SHOTS;
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ok = (c, m, r) => { assert.ok(c, m + ' ' + JSON.stringify(r ?? '')); console.log('  ✓', m); };
try {
  const page = await browser.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewport({ width: 1200, height: 800 });
  await page.goto(pathToFileURL(resolve(target)).href);
  await page.waitForFunction('window.__meridian?.ui && window.__meridian.buildings.count > 0 && window.__meridian.traffic.peds.length > 20', { timeout: 120000 });
  await page.evaluate(() => { const g = window.__meridian; cancelAnimationFrame(g._raf); g.skipRender = true; g.director.nextSpawn = 1e9; window.__inp = {}; const snap = g.input.snapshot.bind(g.input); g.input.snapshot = (dt) => Object.assign(snap(dt), window.__inp); });
  const step = (n, dt = 1 / 30) => page.evaluate((n, dt) => { for (let k = 0; k < n; k++) window.__meridian.step(dt); }, n, dt);

  // energy sources
  const regen = (id, where, n = 60) => page.evaluate(async (id, where, n) => {
    const g = window.__meridian; g.kits.apply({ archetype: id, created: true }); window.__inp = {};
    const ll = where === 'water' ? [40.69, -74.03] : [40.7812, -73.9665], p = g.frame.toLocal(...ll);
    Object.assign(g.fs, { x: p.x, z: p.z, y: where === 'water' ? -3 : g.env.groundAt(p.x, p.z) + (where === 'air' ? 30 : 1.2), vx: 0, vy: 0, vz: 0, mode: where === 'ground' ? 'ground' : 'fly', grounded: where === 'ground' });
    g.state.hero.energy = 20; for (let k = 0; k < n; k++) g.step(1 / 30); return g.state.hero.energy - 20;
  }, id, where, n);
  const tWater = await regen('tidecaller', 'water'), tLand = await regen('tidecaller', 'ground');
  ok(tWater > tLand * 3 && tWater > 5, `Tidecaller refills in water (+${tWater.toFixed(1)}) far faster than on land (+${tLand.toFixed(1)})`);
  const aStill = await regen('arcanist', 'air'), bGround = await regen('blink', 'ground'), bAir = await regen('blink', 'air');
  ok(aStill > 5, `Arcanist meditating in the air regains mana (+${aStill.toFixed(1)})`); ok(bGround > bAir * 2, `Blink recovers stamina faster on foot (+${bGround.toFixed(1)} vs +${bAir.toFixed(1)})`);
  const vStill = await regen('velocity', 'ground');
  await page.evaluate(() => { const g = window.__meridian; g.fs.tier = 2; g.state.hero.energy = 20; window.__inp = { throttle: 1 }; for (let k = 0; k < 90; k++) g.step(1 / 30); window.__e = g.state.hero.energy; });
  const vRun = await page.evaluate(() => window.__e - 20); ok(vRun > vStill + 3, `Velocity builds momentum by running (+${vRun.toFixed(1)} vs ${vStill.toFixed(1)} standing)`);

  // skills change the power
  const range = await page.evaluate(() => { const g = window.__meridian; g.kits.apply({ archetype: 'velocity', created: true }); const before = g.kits.skill('p1Cd'); const bk = g.kits.skills; bk.of('velocity').points = 5; g.kits.learn('va1'); const r1 = g.kits.skill('p1Cd'); const blocked = bk.blocked('velocity', 'va2'); bk.use('velocity', 0, 20); const l2 = g.kits.learn('va2'); return { before, r1, blocked, l2, reach: g.kits.skill('p1Range') }; });
  ok(range.before === 1 && range.r1 === 0.7 && /Use/.test(range.blocked) && range.l2 && range.reach === 1.6, 'Velocity learns Quick hands, then Long dash after enough practice', range);
  const xp = await page.evaluate(() => { const g = window.__meridian, s = g.kits.skills.of('velocity'), before = s.xp + s.level * 1e4; g.bus.emit('hero:bind', { kind: 'suspect' }); g.bus.emit('incident:rescued', {}); return (s.xp + s.level * 1e4) - before; });
  ok(xp > 0, 'catches and rescues give experience');
  const sep = await page.evaluate(() => window.__meridian.kits.skills.effect('paragon', 'p1Cd')); ok(sep === 1, 'each hero has its own skill book');

  // rescues: reach and speed differ per hero
  const rescue = (id) => page.evaluate((id) => { const g = window.__meridian; g.kits.apply({ archetype: id, created: true }); const r = g.fs.kit.rescue; return r; }, id);
  const rw = await rescue('weaver'), rv = await rescue('velocity'), rc = await rescue('colossus'), rp = await rescue('paragon');
  ok(rw.range > rp.range * 2 && rw.alt > 40, 'Weaver lowers people on a line from far above', rw);
  ok(rv.secs < rp.secs / 3, 'Velocity runs people out in a fraction of the time', rv);
  ok(rc.batch >= 3, 'Colossus carries several at once', rc);
  const grab = await page.evaluate(() => { const g = window.__meridian, out = {}; for (const id of ['kinetic', 'velocity', 'weaver', 'colossus']) { g.kits.apply({ archetype: id, created: true }); out[id] = [g.powers.kit.grabRange, g.powers.kit.throwMul]; } return out; });
  ok(grab.kinetic[0] >= 200 && grab.velocity[0] < 15 && grab.velocity[1] > 2 && grab.weaver[0] > 80, 'grab reach and throw differ by hero', grab);

  // the Skills tab
  await page.evaluate(() => { const g = window.__meridian; g.kits.apply({ archetype: 'colossus', created: true }); g.kits.skills.of('colossus').points = 2; g.ui.tab = 'skills'; g.ui.setOpen('menu'); });
  const tab = await page.evaluate(() => ({ text: document.querySelector('.mov')?.innerText || '', btns: [...document.querySelectorAll('.mov button')].filter((b) => b.textContent.startsWith('Learn')).length }));
  ok(/Heavy fists/.test(tab.text) && /Rage/.test(tab.text) && tab.btns >= 3, 'Skills tab lists the Colossus tree with learnable skills', { btns: tab.btns });
  if (shots) await page.screenshot({ path: `${shots}/skills-tab.png` });
  await page.evaluate(() => [...document.querySelectorAll('.mov button')].find((b) => b.textContent.startsWith('Learn')).click());
  const learned = await page.evaluate(() => window.__meridian.kits.skills.of('colossus').have.length); ok(learned === 1, 'clicking Learn spends a point');
  assert.deepEqual(errors, []); console.log('skills e2e passed');
} finally { await browser.close(); }
