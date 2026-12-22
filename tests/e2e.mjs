// End-to-end check of the built game in headless Chrome (software GL, so it is slow but real).
// Run: npm run build && npm run e2e      Needs Chrome at $CHROME or /usr/bin/google-chrome and puppeteer-core.
// Proves what unit tests cannot: the single-file build boots from file://, the HUD is on screen, real key presses move the hero,
// the menu/map open and pause, an emergency shows up in the objective card, a throwing frame is survived, and a browser with no WebGL gets a message not a blank page.
import puppeteer from 'puppeteer-core';
import path from 'node:path';
import fs from 'node:fs';

const HTML = path.resolve(process.argv[2] || 'dist/meridian.html');
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
if (!fs.existsSync(HTML)) { console.error(`missing ${HTML}: run npm run build first`); process.exit(2); }

const GL = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--window-size=1280,720'];
const NOGL = ['--no-sandbox', '--disable-gpu', '--disable-3d-apis', '--disable-webgl', '--disable-webgl2', '--disable-software-rasterizer', '--window-size=1280,720'];
let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); if (!ok) failed++; };

async function open(args) {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/GPU stall|WebGL|webgl|Failed to load resource|injected-/i.test(m.text())) errors.push('console: ' + m.text()); });
  await page.goto('file://' + HTML);
  return { browser, page, errors };
}

// ---------- 1. the normal game ----------
{
  const { browser, page, errors } = await open(GL);
  await page.waitForFunction('window.__meridian && window.__meridian.city', { timeout: 180000 });
  await page.evaluate('cancelAnimationFrame(window.__meridian._raf); window.__meridian.skipRender = true;');
  check('boots from file:// and the loading screen is gone', await page.evaluate(() => !document.getElementById('mpanel')));

  const hud = await page.evaluate(() => {
    const vis = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 20 && r.height > 8 && getComputedStyle(el).display !== 'none'; };
    const g = window.__meridian;
    return { place: g.ui.place, speedo: vis(g.ui.speedo), placeShown: getComputedStyle(g.ui.placeEl).opacity === '1', noEmergencyCard: getComputedStyle(g.ui.objEl).display === 'none' || g.director.active().length > 0 || !!g.training?.current() || !!g.nav?.target };
  });
  check('clean HUD: place name shown on arrival, speed panel visible, no empty emergency card', hud.speedo && hud.placeShown && hud.noEmergencyCard && /New York|Manhattan|Theater|Midtown|District/i.test(hud.place), JSON.stringify(hud));
  const look = await page.evaluate(() => { const g = window.__meridian, p0 = g.aim.pitch; g.input.look(0, -150); g.step(1 / 30); const up = g.aim.pitch - p0; g.input.look(0, 150); g.step(1 / 30); return up; });
  check('moving the mouse up looks up (not inverted)', look > 0.2, `pitch change ${look.toFixed(2)}`);
  await page.keyboard.press('u'); await page.evaluate(() => window.__meridian.step(1 / 30));
  const off = await page.evaluate(() => ({ off: window.__meridian.ui.hud.classList.contains('off'), speedo: getComputedStyle(window.__meridian.ui.speedo).display }));
  await page.keyboard.press('u'); await page.evaluate(() => window.__meridian.step(1 / 30));
  const back = await page.evaluate(() => !window.__meridian.ui.hud.classList.contains('off'));
  check('U hides the HUD and brings it back', off.off && off.speedo === 'none' && back, JSON.stringify(off));

  // real key presses reach the game
  const before = await page.evaluate(() => ({ x: window.__meridian.fs.x, y: window.__meridian.fs.y, z: window.__meridian.fs.z }));
  await page.keyboard.down('w'); await page.keyboard.down('Shift');
  await page.evaluate(() => { for (let i = 0; i < 90; i++) window.__meridian.step(1 / 30); });
  await page.keyboard.up('w'); await page.keyboard.up('Shift');
  const after = await page.evaluate(() => ({ x: window.__meridian.fs.x, y: window.__meridian.fs.y, z: window.__meridian.fs.z }));
  const moved = Math.hypot(after.x - before.x, after.y - before.y, after.z - before.z);
  check('holding W + Shift flies the hero', moved > 150, `${Math.round(moved)} m in 3 s`);

  // arrow keys: Up flies forward, Left turns
  const a0 = await page.evaluate(() => ({ x: window.__meridian.fs.x, z: window.__meridian.fs.z, yaw: window.__meridian.aim.yaw }));
  await page.keyboard.down('ArrowUp');
  await page.evaluate(() => { for (let i = 0; i < 45; i++) window.__meridian.step(1 / 30); });
  await page.keyboard.down('ArrowLeft');
  await page.evaluate(() => { for (let i = 0; i < 30; i++) window.__meridian.step(1 / 30); });
  await page.keyboard.up('ArrowLeft'); await page.keyboard.up('ArrowUp');
  const a1 = await page.evaluate(() => ({ x: window.__meridian.fs.x, z: window.__meridian.fs.z, yaw: window.__meridian.aim.yaw }));
  check('arrow Up flies forward and arrow Left turns left', Math.hypot(a1.x - a0.x, a1.z - a0.z) > 60 && a1.yaw < a0.yaw - 0.8, `${Math.round(Math.hypot(a1.x - a0.x, a1.z - a0.z))} m, turned ${(a0.yaw - a1.yaw).toFixed(2)} rad`);

  // camera calm: fly low and fast through Midtown with the arrows only; the camera must never sit inside a building or teleport
  const cam = await page.evaluate(async () => {
    const g = window.__meridian, I = g.buildings, tick = () => new Promise((r) => setTimeout(r, 0));
    g.teleport(40.7549, -73.9840, 45); g.aim.yaw = 0; g.aim.pitch = -0.12; g.fs.tier = 1;
    for (let i = 0; i < 90; i++) { g.step(1 / 30); await tick(); } // tiles load between frames, as in real play
    let near = 0; I.queryRadius(g.fs.x, g.fs.z, 400, () => near++);
    g.input.hold('ArrowUp');
    let inside = 0, maxJump = 0, prev = null, frames = 0, breaches = 0, lastIn = -99;
    for (let i = 0; i < 240; i++) {
      if (i === 80) g.input.hold('ArrowRight'); if (i === 140) g.input.release('ArrowRight');
      g.step(1 / 30); frames++; if (i % 4 === 0) await tick();
      const p = g.camera.position, h = g.fs;
      const ci = I.containsAt(p.x, p.y, p.z);
      if (h.phasing >= 0) lastIn = i;
      if (ci >= 0 && h.phasing < 0 && i - lastIn > 20) inside++; // inside a building only counts when the hero is not in there (or just came out of one)
      if (prev && h.phasing < 0 && prev.ph < 0) { const camMove = Math.hypot(p.x - prev.cx, p.y - prev.cy, p.z - prev.cz), heroMove = Math.hypot(h.x - prev.hx, h.y - prev.hy, h.z - prev.hz); maxJump = Math.max(maxJump, camMove - heroMove); }
      breaches += g.impacts.filter((e) => e.kind === 'breach').length;
      prev = { cx: p.x, cy: p.y, cz: p.z, hx: h.x, hy: h.y, hz: h.z, ph: h.phasing };
    }
    g.input.release('ArrowUp');
    return { inside, frames, near, breaches, maxJump: Math.round(maxJump * 10) / 10, fov: Math.round(g.camera.fov) };
  });
  check('Midtown is actually loaded for the camera test', cam.near > 100, `${cam.near} buildings within 400 m`);
  check('flying low through Midtown, the camera never ends up inside a building the hero is not in', cam.inside === 0, `${cam.inside} of ${cam.frames} frames, ${cam.breaches} walls broken through on the way`);
  check('the camera never jumps more than 4 m beyond the hero\'s own motion in one frame', cam.maxJump < 4, `worst ${cam.maxJump} m, fov ${cam.fov}`);

  // menu and map open on their keys, are on screen, and pause the world
  await page.keyboard.press('Tab');
  await page.evaluate(() => window.__meridian.step(1 / 30));
  const menu = await page.evaluate(() => { const g = window.__meridian, el = g.ui.menuO, r = el.getBoundingClientRect(); return { open: g.ui.open, paused: g.paused, shown: getComputedStyle(el).display !== 'none' && r.width > 300 && r.height > 200, dispatch: !!g.ui.menuIn.querySelector('#request-rescue') }; });
  check('Tab opens the menu, visibly, and pauses', menu.open === 'menu' && menu.paused && menu.shown && menu.dispatch, JSON.stringify(menu));
  await page.screenshot({ path: '/tmp/e2e_menu.png' });
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.__meridian.step(1 / 30));
  check('Escape resumes', await page.evaluate(() => window.__meridian.ui.open === null && window.__meridian.paused === false));
  await page.keyboard.press('m');
  await page.evaluate(() => window.__meridian.step(1 / 30));
  const map = await page.evaluate(() => { const g = window.__meridian, el = g.ui.mapO, c = el.querySelector('canvas[width="960"]'); return { open: g.ui.open, w: c?.width, shown: getComputedStyle(el).display !== 'none' }; });
  check('M opens the world map', map.open === 'map' && map.shown && map.w === 960, JSON.stringify(map));
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.__meridian.step(1 / 30));

  // an emergency appears in the objective card and can be resolved by unattended timeout without errors
  const inc = await page.evaluate(() => {
    const g = window.__meridian, h = g.state.hero;
    const i = g.director.spawn('fire', h.lat, h.lon); window.__fireId = i && i.id;
    g.step(1 / 30); g.ui.update(1.1, g.input.snapshot(0)); // force the 1 s HUD refresh path
    return { spawned: !!i, title: g.ui.objTitle.textContent, active: g.director.active().length };
  });
  check('an emergency shows in the objective card', inc.spawned && /fire/i.test(inc.title), inc.title);
  const resolved = await page.evaluate(() => {
    // the Director keeps spawning new emergencies, so follow this one by id rather than waiting for "none active"
    const g = window.__meridian, id = window.__fireId, open = () => g.director.active().some((x) => x.id === id);
    let steps = 0; for (; steps < 3000 && open(); steps++) g.step(0.1);
    return { stillOpen: open(), steps, inHistory: g.state.incidents.history.some((x) => x.id === id), finite: Number.isFinite(g.fs.x) };
  });
  check('left alone, an emergency resolves instead of hanging', !resolved.stillOpen && resolved.inHistory && resolved.finite, JSON.stringify(resolved));

  // a real frame renders something (not a blank canvas)
  await page.evaluate(() => { const g = window.__meridian; g.skipRender = false; g.step(1 / 30); });
  const shot = await page.screenshot({ type: 'png' });
  fs.writeFileSync('/tmp/e2e_frame.png', shot);
  const distinct = await page.evaluate(async (b64) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = 64; c.height = 36; const x = c.getContext('2d'); x.drawImage(img, 0, 0, 64, 36);
    const d = x.getImageData(0, 0, 64, 36).data, seen = new Set(); for (let i = 0; i < d.length; i += 4) seen.add(`${d[i] >> 4},${d[i + 1] >> 4},${d[i + 2] >> 4}`);
    return seen.size;
  }, shot.toString('base64'));
  check('a rendered frame is not blank', distinct > 25, `${distinct} distinct colours`);
  await page.evaluate('window.__meridian.skipRender = true');

  // ---------- 2. the error boundary ----------
  await page.evaluate(() => { // survive a couple of bad frames, then recover
    const g = window.__meridian; g.skipRender = true; g.__real = g.input.snapshot.bind(g.input); let n = 0;
    g.input.snapshot = (dt) => { if (n++ < 2) throw new Error('injected-soft'); return g.__real(dt); };
    g.run();
  });
  await new Promise((r) => setTimeout(r, 700));
  const soft = await page.evaluate(() => { const g = window.__meridian; const out = { total: g.guard.total, fatal: g.guard.fatal, banner: document.getElementById('mbanner')?.textContent || '' }; cancelAnimationFrame(g._raf); g.input.snapshot = g.__real; return out; });
  check('two bad frames are survived and the player is told', soft.total === 2 && !soft.fatal && /still running/.test(soft.banner), JSON.stringify(soft));
  await page.evaluate(() => { const g = window.__meridian; g.input.snapshot = () => { throw new Error('injected-hard'); }; g.run(); });
  await new Promise((r) => setTimeout(r, 1200));
  const hard = await page.evaluate(() => { const g = window.__meridian; const t0 = g.guard.total; return new Promise((res) => setTimeout(() => res({ fatal: g.guard.fatal, total: g.guard.total, stable: g.guard.total === t0, banner: document.getElementById('mbanner')?.textContent || '', reload: !!document.querySelector('#mbanner button')?.textContent.match(/Reload/) }), 400)); });
  check('a permanently failing frame stops the loop with a Reload prompt', hard.fatal && hard.stable && hard.reload && /Reload to continue/.test(hard.banner), JSON.stringify(hard));

  check('no page errors in the normal run', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
}

// ---------- 3. no WebGL ----------
{
  const { browser, page, errors } = await open(NOGL);
  await new Promise((r) => setTimeout(r, 2500));
  const r = await page.evaluate(() => ({ panel: document.getElementById('mpanel')?.innerText || '', canvasGame: !!document.getElementById('game') }));
  const hasGl = await page.evaluate(() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } });
  if (hasGl) console.log('SKIP  no-WebGL run: this Chrome still offers WebGL with those flags, so the fallback cannot be exercised here');
  else check('without WebGL the player sees an explanation, not a blank page', /needs WebGL/i.test(r.panel) && !r.canvasGame, r.panel.slice(0, 60));
  check('no page errors without WebGL', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
}

console.log(failed ? `\n${failed} check(s) failed` : '\nall e2e checks passed');
process.exit(failed ? 1 : 0);
