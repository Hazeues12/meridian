// Profiles three simultaneous collapses in Midtown: per-subsystem ms per frame plus a CPU profile. node tools/profile-collapse.mjs (after npm run build)
// Times each subsystem per frame during a collapse (temporary profiling harness).
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto('file:///home/claude/meridian/dist/meridian.html'); await p.waitForFunction('window.__meridian && window.__meridian.city', { timeout: 180000 });
const cdp = await p.createCDPSession(); await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
await p.evaluate('window.__startProf = true'); await cdp.send('Profiler.start');
console.log(JSON.stringify(await p.evaluate(async () => {
  const g = window.__meridian; cancelAnimationFrame(g._raf); g.skipRender = true; g.weather.useLive = false;
  g.teleport(40.7527, -73.98, 260); for (let i = 0; i < 60; i++) { g.step(1 / 30); await new Promise((r) => setTimeout(r, 20)); }
  const I = g.buildings, bb = I.bb, cand = []; I.queryRadius(g.fs.x, g.fs.z, 900, (i) => { const h = I.top[i] - I.base[i]; if (I.alive[i] && h > 60 && h < 160) cand.push(i); });
  for (const i of cand.slice(0, 3)) g.damage.collapse(i, [(bb[4 * i] + bb[4 * i + 2]) / 2, I.base[i] + 30, (bb[4 * i + 1] + bb[4 * i + 3]) / 2], [30, 0, 10]);
  const wrap = (obj, name, key) => { const f = obj[name].bind(obj); obj[name] = (...a) => { const t = performance.now(); const r = f(...a); T[key] = (T[key] || 0) + performance.now() - t; return r; }; };
  const T = {};
  wrap(g.debris.world, 'step', 'rigid'); wrap(g.debris, '_stepGlass', 'glass'); wrap(g.physics, 'step', 'legacyPhysics'); wrap(g.crowd, 'update', 'crowd'); wrap(g.city, 'update', 'city'); wrap(g.traffic, 'update', 'traffic'); wrap(g.terrain, 'update', 'terrain'); wrap(g.avatar, 'update', 'avatar'); wrap(g.clouds, 'update', 'clouds');
  await new Promise((r) => { window.__goProf = r; setTimeout(r, 100); });
  const t0 = performance.now(); let n = 0;
  for (let i = 0; i < 240; i++) { g.step(1 / 30); n++; }
  const total = (performance.now() - t0) / n; const out = { msPerFrame: +total.toFixed(1), pieces: g.debris.pieces.length, awake: g.debris.world.awake(), boxes: g.debris.world.boxes.length, gravel: g.physics.bodies.filter((q) => q.kind === 'debris').length, bodies: g.physics.bodies.length };
  for (const k in T) out[k] = +(T[k] / n).toFixed(2);
  return out;
})));
const prof = (await cdp.send('Profiler.stop')).profile;
const self = {}, byId = new Map(prof.nodes.map((n) => [n.id, n])); const cnt = {}; for (const s of prof.samples) cnt[s] = (cnt[s] || 0) + 1;
for (const [id, c] of Object.entries(cnt)) { const n = byId.get(+id), k = (n.callFrame.functionName || '(anon)') + ':' + n.callFrame.lineNumber; self[k] = (self[k] || 0) + c; }
const tot = prof.samples.length; console.log(Object.entries(self).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => (100 * v / tot).toFixed(1) + '% ' + k).join('\n'));
await b.close();
