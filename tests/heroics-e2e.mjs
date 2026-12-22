// Build first; run with CHROME=/usr/bin/chromium node tests/heroics-e2e.mjs [HTML path]
// Plays the crime ladder end to end in a real browser: catches graded by speed, a falling worker caught in the air,
// a street fight calmed, a stolen car stopped, villains, an asteroid pushed off course, sonic boom, orbit, menus.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';

const target = process.argv[2] || 'dist/meridian.html';
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const log = (...a) => console.log('  ✓', ...a);
try {
  const page = await browser.newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewport({ width: 1280, height: 800 });
  await page.goto(pathToFileURL(resolve(target)).href);
  await page.waitForFunction('window.__meridian?.ui && window.__meridian.buildings.count > 0 && window.__meridian.traffic.peds.length > 20', { timeout: 120000 });
  await page.evaluate(() => {
    const g = window.__meridian; cancelAnimationFrame(g._raf); g.skipRender = true; g.director.ladder = null; g.director.nextSpawn = 1e9;
    for (const i of [...g.director.active()]) g.director.abandon(i.id);
    window.__inp = {}; const snap = g.input.snapshot.bind(g.input); g.input.snapshot = (dt) => Object.assign(snap(dt), window.__inp);
    window.__near = (type) => { for (const r of [300, 500, 800, 1200]) for (let a = 0; a < 6.28; a += 0.7) { const ll = g.frame.toLL(g.fs.x + Math.cos(a) * r, g.fs.z + Math.sin(a) * r), i = g.director.spawn(type, ll.lat, ll.lon); if (i) return i.id; } return null; };
  });
  const step = (n, dt = 0.1) => page.evaluate((n, dt) => { for (let k = 0; k < n; k++) window.__meridian.step(dt); }, n, dt);
  const R = () => page.evaluate(() => ({ ...window.__meridian.heroics.restraint.s }));

  // 1. a bag snatcher, caught gently
  let r0 = await R();
  let id = await page.evaluate(() => window.__near('snatch')); assert.ok(id, 'snatch spawned');
  await step(5);
  await page.evaluate((id) => { const g = window.__meridian, a = g.director.rt.get(id).thief; Object.assign(g.fs, { x: a.x + 0.5, y: (a.y || 0) + 1.2, z: a.z, vx: (a.hx || 0) * a.speed, vy: 0, vz: (a.hz || 0) * a.speed, mode: 'fly' }); }, id);
  await step(3);
  let s = await page.evaluate((id) => { const g = window.__meridian, i = g.director.active().find((q) => q.id === id) || g.state.incidents.history.find((q) => q.id === id); return { status: i?.status, saved: i?.saved, caught: g.director.rt.get(id)?.caught }; }, id);
  assert.equal(s.caught, 'clean', JSON.stringify(s)); assert.equal((await R()).clean, r0.clean + 1);
  await step(10); s = await page.evaluate((id) => window.__meridian.director.active().find((q) => q.id === id)?.status, id); assert.equal(s, 'success');
  log('bag snatcher caught cleanly at low speed');

  // 2. A hard approach must still exceed the contact threshold after flight drag.
  const kills0 = await page.evaluate(() => window.__meridian.state.stats.kills);
  id = await page.evaluate(() => window.__near('snatch'));
  await page.evaluate((id) => { const g = window.__meridian, a = g.director.rt.get(id).thief; Object.assign(g.fs, { x: a.x - 5, y: (a.y || 0) + 1.2, z: a.z, vx: 0, vy: 0, vz: 0 }); g.step(0.02); const y=(a.y||0)+1.2;
    const angles=[0,Math.PI/2,Math.PI,Math.PI*1.5];
    const ang=angles.find(k=>{
      const x=a.x-Math.cos(k)*5,z=a.z-Math.sin(k)*5;
      return g.buildings.containsAt(x,y,z)<0&&!g.buildings.raycast(x,y,z,a.x,y,a.z);
    })??0;
    Object.assign(g.fs,{x:a.x-Math.cos(ang)*5,y,z:a.z-Math.sin(ang)*5,vx:105*Math.cos(ang),vy:0,vz:105*Math.sin(ang),mode:'fly'}); }, id);
  await step(1);
  assert.equal(await page.evaluate((id) => window.__meridian.director.rt.get(id)?.caught, id), 'lethal');
  assert.ok((await page.evaluate(() => window.__meridian.state.stats.kills)) > kills0);
  log('hard arrival is graded lethal and counted');

  // 3. a falling window cleaner: match their speed, catch, set down
  id = await page.evaluate(() => window.__near('falling')); assert.ok(id, 'falling spawned');
  await page.evaluate((id) => { window.__meridian.director.rt.get(id).hang = 0.05; }, id);
  await step(8, 0.05);
  const fall = await page.evaluate((id) => { const g = window.__meridian, rt = g.director.rt.get(id), c = rt.person.rag?.centre(); return { c, v: rt.vfall }; }, id);
  assert.ok(fall.c && fall.v && fall.v[1] < -1, JSON.stringify(fall));
  await page.evaluate((id) => { const g = window.__meridian, rt = g.director.rt.get(id), c = rt.person.rag.centre(), v = rt.vfall; Object.assign(g.fs, { x: c[0] + 0.5, y: c[1], z: c[2], vx: v[0], vy: v[1], vz: v[2], mode: 'fly' }); window.__inp = { throttle: 0 }; }, id);
  await step(1, 0.03);
  assert.ok(await page.evaluate((id) => window.__meridian.director.rt.get(id).carried, id), await page.evaluate((id) => { const g = window.__meridian, rt = g.director.rt.get(id), c = rt.person.rag?.centre(); return JSON.stringify({ c, f: [g.fs.x, g.fs.y, g.fs.z], v: rt.vfall, fv: [g.fs.vx, g.fs.vy, g.fs.vz], done: rt.done, was: rt.heroWas, inc: g.director.active().find((q) => q.id === id)?.status }); }, id));
  await page.evaluate(() => { const g = window.__meridian; g.fs.y = g.env.groundAt(g.fs.x, g.fs.z) + 1.5; g.fs.vx = g.fs.vy = g.fs.vz = 0; });
  await step(3);
  assert.equal(await page.evaluate((id) => (window.__meridian.director.active().find((q) => q.id === id))?.saved, id), 1);
  log('falling worker caught at matched speed and set down');

  // 4. a street fight: just being there calms it; hold E to send people home
  id = await page.evaluate(() => window.__near('brawl'));
  if (id) {
    await page.evaluate((id) => { const g = window.__meridian, s = g.director.rt.get(id).site; Object.assign(g.fs, { x: s.x + 6, y: (s.gy ?? 0) + 3, z: s.z, vx: 0, vy: 0, vz: 0 }); }, id);
    await step(50);
    const heat = await page.evaluate((id) => window.__meridian.director.rt.get(id).heat, id); assert.ok(heat < 1, `heat ${heat}`);
    await page.evaluate(() => { window.__inp = { interactHeld: true }; }); await step(40); await page.evaluate(() => { window.__inp = {}; });
    assert.ok((await page.evaluate((id) => window.__meridian.director.active().find((q) => q.id === id)?.saved, id)) >= 2);
    log('street fight calmed by presence and broken up');
  } else log('(no footpath for a street fight here; skipped)');

  // 5. a stolen car stopped by hand
  id = await page.evaluate(() => window.__near('joyride'));
  if (id) {
    await step(3);
    await page.evaluate(() => { window.__inp = { interactHeld: true }; });
    for (let k = 0; k < 16; k++) { await page.evaluate((id) => { const g = window.__meridian, a = g.director.rt.get(id).car; Object.assign(g.fs, { x: a.x + 2, y: a.y + 1, z: a.z, vx: a.hx * a.speed, vy: 0, vz: a.hz * a.speed }); }, id); await step(1); }
    await page.evaluate(() => { window.__inp = {}; });
    assert.ok(['clean', 'rough'].includes(await page.evaluate((id) => window.__meridian.director.rt.get(id)?.stopped, id)));
    log('stolen car stopped by grabbing it');
  }

  // 6. a villain, rehearsed: their figure, the fight, the decision
  await page.evaluate(() => window.__meridian.heroics.rehearse(5)); await step(5);
  const v = await page.evaluate(() => { const g = window.__meridian, i = g.director.active().find((q) => q.type.startsWith('v_')); const rt = i && g.director.rt.get(i.id); return { type: i?.type, training: i?.training, boss: !!rt?.boss, drawn: g.heroics.villainView.items.size }; });
  assert.ok(v.type && v.training && v.boss && v.drawn === 1, JSON.stringify(v));
  await page.evaluate(() => { const g = window.__meridian, i = g.director.active().find((q) => q.type.startsWith('v_')); g.director.rt.get(i.id).boss.hp = 0; }); await step(5);
  assert.equal(await page.evaluate(() => window.__meridian.heroics.villainView.items.size), 0);
  log(`villain rehearsal (${v.type}) drawn, fought and beaten`);

  // 7. a national alert: get within 12 km and the fight starts there
  await page.evaluate(() => { const g = window.__meridian; for (const i of [...g.director.active()]) g.director.abandon(i.id); g.heroics.villains.s.alert = null; const a = g.heroics.startVillain('undertow'); a.lat = g.state.hero.lat + 0.02; a.lon = g.state.hero.lon; });
  await step(3);
  const engaged = await page.evaluate(() => ({ al: window.__meridian.heroics.villains.alert?.engaged, inc: window.__meridian.director.active().some((q) => q.type === 'v_undertow') }));
  assert.ok(engaged.al && engaged.inc, JSON.stringify(engaged));
  await page.evaluate(() => { const g = window.__meridian, i = g.director.active().find((q) => q.type === 'v_undertow'); g.director.rt.get(i.id).boss.hp = 0; i.timer = 0.05; }); await step(5);
  const choice = await page.evaluate(() => window.__meridian.heroics.story.s.choices.map((c) => c.id));
  assert.ok(choice.includes('jail:undertow'), JSON.stringify(choice));
  assert.match(await page.evaluate(() => window.__meridian.heroics.choose('jail:undertow', 'hand')), /federal/);
  log('national alert engaged, villain beaten, decision made');

  // 8. world-ending, rehearsed: meet the asteroid and push it off course
  await page.evaluate(() => { const g = window.__meridian; for (const i of [...g.director.active()]) g.director.abandon(i.id); g.heroics.cat.abort(); g.heroics.startCatastrophe('asteroid', true); });
  let out = null;
  for (let k = 0; k < 400 && !out; k++) out = await page.evaluate(() => { const g = window.__meridian, C = g.heroics.cat; if (!C.active) return C.last?.outcome; const alt = C.asteroidAlt(); Object.assign(g.fs, { y: alt - 360, vx: 0, vy: 40, vz: 0, mode: 'fly' }); g.step(0.1); return C.active ? null : C.last?.outcome; });
  assert.equal(out, 'saved');
  log('asteroid pushed off course');
  await page.evaluate(() => { const g = window.__meridian; g.heroics.startCatastrophe('sunshade', true); });
  const shade = await page.evaluate(() => { const g = window.__meridian; g.fs.y = g.env.groundAt(g.fs.x, g.fs.z) + 100; g.clock.setLocalHour(12); g.step(0.1); const r = g.heroics.solar; g.heroics.cat.abort(); g.step(0.1); return [r, g.heroics.solar]; });
  assert.ok(shade[1] > shade[0] * 4, JSON.stringify(shade)); // the shade blocks most sunlight whatever the time of day or weather
  log('the sunshade starves the hero of sunlight');

  // 9. sonic boom, orbit and overcharge
  const boom = await page.evaluate(() => { const g = window.__meridian, gy = g.env.groundAt(g.fs.x, g.fs.z); Object.assign(g.fs, { y: gy + 80, vx: 300, vy: 0, vz: 0, tier: 3, mode: 'fly' }); g.step(0.05); Object.assign(g.fs, { vx: 520 }); g.step(0.05); return { mach: g.heroics.speedFx.mach, cone: g.heroics.speedFx.cone.visible }; });
  assert.ok(boom.mach > 1 && boom.cone, JSON.stringify(boom));
  const orbit = await page.evaluate(() => { const g = window.__meridian; g.clock.setLocalHour(12); g.state.hero.energy = 100; for (let k = 0; k < 30; k++) { Object.assign(g.fs, { y: 160000, vx: 0, vy: 0, vz: 0 }); g.step(0.1); } return { globe: g.heroics.globe.mesh.visible, cap: g.powers.maxEnergy, e: g.state.hero.energy, zen: g.sky.uniforms.uZenith.value.b }; });
  assert.ok(orbit.globe && orbit.cap === 150 && orbit.e > 100 && orbit.zen < 0.05, JSON.stringify(orbit));
  await page.evaluate(() => { const g = window.__meridian; Object.assign(g.fs, { y: g.env.groundAt(g.fs.x, g.fs.z) + 200 }); g.step(0.1); });
  log('sonic boom with vapour cone; globe, black sky and overcharge in orbit');

  // 10. the ladder spawns by tier
  const tiers = await page.evaluate(() => { const g = window.__meridian; for (const i of [...g.director.active()]) g.director.abandon(i.id); const a = g.director.spawnTier(1, g.fs).map((i) => i.type), b = g.director.spawnTier(2, g.fs).map((i) => i.type); return [a, b]; });
  assert.ok(tiers[0].every((t) => ['snatch', 'joyride'].includes(t)) && tiers[0].length, JSON.stringify(tiers));
  log('ladder spawns tier 1 and 2 crimes:', tiers.flat().join(', '));

  // 11. menus, photo mode
  const tabs = await page.evaluate(() => { const g = window.__meridian, u = g.ui, out = {}; g.ui.setOpen('menu'); for (const t of ['threats', 'phone', 'powers', 'options']) { u.tab = t; u.renderMenu(); out[t] = u.menuIn.textContent.length; } out.threats6 = /World-ending/.test((u.tab = 'threats', u.renderMenu(), u.menuIn.textContent)); g.ui.setOpen(null); return out; });
  assert.ok(tabs.threats > 500 && tabs.phone > 100 && tabs.powers > 200 && tabs.threats6 && tabs.options > 200, JSON.stringify(tabs));
  await page.evaluate(() => { const g = window.__meridian; g.photo.toggle(true); g.step(0.1); g.step(0.1); g.photo.toggle(false); });
  log('Threats, Phone, Powers and Options tabs render; photo mode opens and closes');
  await page.evaluate(() => { window.__meridian.save(); });
  assert.deepEqual(errors, []);
  console.log('heroics e2e passed');
} finally { await browser.close(); }
