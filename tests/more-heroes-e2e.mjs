// Build first. The eight heroes added after the first thirteen: each power and special move works in the real game.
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
  await page.evaluate(() => { const g = window.__meridian; cancelAnimationFrame(g._raf); g.skipRender = true; g.director.nextSpawn = 1e9; window.__inp = {}; const snap = g.input.snapshot.bind(g.input); g.input.snapshot = (dt) => Object.assign(snap(dt), window.__inp);
    window.__park = (id, lat = 40.7812, lon = -73.9665) => { for (const b of [...g.physics.bodies]) if (b.kind === 'threat') g.physics.remove(b); g.kits.apply({ archetype: id, created: true }); g.state.hero.energy = 100; const p = g.frame.toLocal(lat, lon); Object.assign(g.fs, { x: p.x, z: p.z, y: g.env.groundAt(p.x, p.z) + 1.2, vx: 0, vy: 0, vz: 0, mode: 'ground', tier: 2 }); g.aim.yaw = 0; g.aim.pitch = 0; g.kits.abilities.reset(); for (let k = 0; k < 3; k++) g.step(1 / 30); };
    window.__drone = (dz = -40, dy = 0.5) => { const f = g.fs, d = g.physics.add({ pos: [f.x, f.y + dy, f.z + dz], radius: 1.2, mass: 80, kind: 'threat', hp: 400, data: {} }); d.pinned = true; return d; };
    window.__press = (k, n = 1) => { for (let i = 0; i < n; i++) { window.__inp = { [k]: true }; g.step(1 / 30); window.__inp = {}; g.step(1 / 30); } };
    window.__hold = (k, n) => { window.__inp = { [k]: true }; for (let i = 0; i < n; i++) g.step(1 / 30); window.__inp = {}; g.step(1 / 30); };
    window.__ev = (name) => { let n = 0; g.bus.on(name, () => n++); return () => n; };
  });
  const run = (fn) => page.evaluate(fn);
  let r = await run(() => { const g = window.__meridian; window.__park('kaida'); const a = window.__drone(-30); window.__hold('fire1', 20); const shots = 400 - a.hp; g.physics.remove(a); for (let k = 0; k < 30; k++) g.step(1 / 30); g.aim.pitch = 0; const b = window.__drone(-80, 1), c = window.__drone(-120, 2); const wave = window.__ev('hero:wave'); window.__hold('fire2', 40); g.aim.pitch = 0; const z0 = g.fs.z; window.__press('boost'); return { shots, wave: wave(), hit: [400 - b.hp, 400 - c.hp], step: z0 - g.fs.z, space: g.kits.a.space.can }; });
  ok(r.shots > 50 && r.wave === 1 && r.hit.every((v) => v > 100) && r.step > 40 && r.space, 'Kaida: spirit shots, a charged wave through two drones in a line, instant step; can reach space', r);
  r = await run(() => { const g = window.__meridian; window.__park('wildform'); const form = window.__ev('hero:form'); window.__press('boost'); const hawk = { mode: g.fs.mode, form: g.kits._form }; window.__press('boost'); const bear = { form: g.kits._form, scale: g.kits.a.scale }; g.fs.mode = 'ground'; for (let k = 0; k < 20; k++) g.step(1 / 30); const d = window.__drone(-4); window.__press('fire1'); return { hawk, bear, claws: 400 - d.hp, n: form() }; });
  ok(r.hawk.mode === 'fly' && r.hawk.form === 'hawk' && r.bear.form === 'bear' && r.bear.scale > 1.2 && r.claws > 80, 'Wildform: Shift turns it into a flying hawk, then a big bear whose claws hit hard', r);
  r = await run(() => { const g = window.__meridian; window.__park('veil', 40.7580, -73.9855); window.__press('boost'); const ghost = g.fs.ghost; let inside = false; g.aim.yaw = 0; window.__inp = { throttle: 1 };
    for (let k = 0; k < 240 && !inside; k++) { g.step(1 / 30); const B = g.buildings; B.queryRadius(g.fs.x, g.fs.z, 30, (i) => { if (B.alive[i] && B.inside(i, g.fs.x, g.fs.y, g.fs.z)) inside = true; }); }
    window.__inp = {}; window.__press('boost'); const d = window.__drone(-5); window.__press('fire1'); return { ghost, inside, solidAgain: !g.fs.ghost, strike: 400 - d.hp }; });
  ok(r.ghost && r.inside && r.solidAgain && r.strike > 100, 'Veil: phased, it walks right inside a Midtown building; solid again, a phase strike wrecks a drone', r);
  r = await run(() => { const g = window.__meridian; window.__park('nightjar', 40.7580, -73.9855); { const B = g.buildings; let best = -1, bd = 1e9; B.queryRadius(g.fs.x, g.fs.z, 120, (i) => { if (!B.alive[i] || B.top[i] - B.base[i] < 40) return; const cx = (B.bb[4 * i] + B.bb[4 * i + 2]) / 2, cz = (B.bb[4 * i + 1] + B.bb[4 * i + 3]) / 2, d = Math.hypot(cx - g.fs.x, cz - g.fs.z); if (d > 25 && d < bd) { bd = d; best = i; } }); const cx = (B.bb[4 * best] + B.bb[4 * best + 2]) / 2, cz = (B.bb[4 * best + 1] + B.bb[4 * best + 3]) / 2; g.aim.yaw = Math.atan2(cx - g.fs.x, -(cz - g.fs.z)); g.aim.pitch = Math.atan2(25, bd); } const gr = window.__ev('hero:grapple'); const y0 = g.fs.y; window.__press('boost'); let up = 0; for (let k = 0; k < 60; k++) { g.step(1 / 30); up = Math.max(up, g.fs.y - y0); }
    g.fs.y += 60; g.fs.vy = 0; g.fs.grounded = false; window.__inp = { lift: 1 }; let minVy = 0; for (let k = 0; k < 40; k++) { g.step(1 / 30); minVy = Math.min(minVy, g.fs.vy); } window.__inp = {}; return { n: gr(), up, minVy }; });
  ok(r.n === 1 && r.up > 5 && r.minVy > -8, 'Nightjar: the grapple zips it up a building; holding Space in the air glides', r);
  r = await run(() => { const g = window.__meridian; window.__park('verdant'); const y0 = g.fs.y; window.__hold('boost', 60); const up = g.fs.y - y0; for (let k = 0; k < 120 && !g.fs.grounded; k++) g.step(1 / 30); const d = window.__drone(-40); window.__press('fire2'); return { up, frozen: d.frozen > 0 }; });
  ok(r.up > 20 && r.frozen, 'Verdant: a vine carries it up; roots hold a drone in place', r);
  r = await run(() => { const g = window.__meridian; window.__park('umbra'); const z0 = g.fs.z; window.__press('boost'); const step = z0 - g.fs.z; const d = window.__drone(-30); window.__press('fire1'); const pulled = d.vz > 0; const e = window.__drone(-10); window.__press('fire2'); return { step, pulled, blind: e.frozen > 0 }; });
  ok(r.step > 100 && r.pulled && r.blind, 'Umbra: shadow step, tendrils drag a drone in, darkness blinds another', r);
  r = await run(() => { const g = window.__meridian; window.__park('echo'); const d = window.__drone(-20); window.__press('fire1'); const blast = 400 - d.hp; window.__press('fire2'); const fast = g.kits._echoT > 0; const y0 = g.fs.y; window.__press('boost'); let top = 0; for (let k = 0; k < 30; k++) { g.step(1 / 30); top = Math.max(top, g.fs.y - y0); } return { blast, fast, top }; });
  ok(r.blast > 15 && r.fast && r.top > 20, 'Echo: a sonic blast hits, echolocation speeds rescues, the boom jump launches it', r);
  r = await run(() => { const g = window.__meridian; window.__park('minim'); window.__press('boost'); const tiny = g.kits._tiny && g.kits.a.scale < 0.2; window.__press('boost'); const d = window.__drone(-6, 0); window.__inp = { fire2: true }; for (let k = 0; k < 40; k++) g.step(1 / 30); const giant = g.kits.a.scale; window.__inp = {}; g.step(1 / 30); return { tiny, giant, stomp: 400 - d.hp }; });
  ok(r.tiny && r.giant > 4 && r.stomp > 40, 'Minim: shrinks to bee size, grows into a giant whose steps flatten a drone', r);
  r = await run(() => { const g = window.__meridian, out = {}; for (const id of ['kaida', 'wildform', 'veil', 'nightjar', 'verdant', 'umbra', 'echo', 'minim']) { window.__park(id); g.state.training = {}; out[id] = g.training?.current?.()?.title || ''; } return out; });
  ok(Object.values(r).every((t) => /Training/.test(t)), 'each of the eight gets its own guided first outing', r);
  assert.deepEqual(errors, []); console.log('more heroes e2e passed');
} finally { await browser.close(); }
