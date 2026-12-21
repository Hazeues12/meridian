// X-ray: people inside nearby buildings, red where trapped. node tools/xray-shots.mjs dist/meridian.html /tmp/shots/xray
import puppeteer from 'puppeteer-core';
import path from 'node:path';
const [, , html, prefix] = process.argv;
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 }); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto('file://' + path.resolve(html)); await p.waitForFunction('window.__meridian && window.__meridian.city', { timeout: 180000 });
const r = await p.evaluate(async () => {
  const g = window.__meridian; cancelAnimationFrame(g._raf); g.skipRender = true; g.weather.useLive = false;
  g.teleport(40.7527, -73.9772, 60); g.clock.lon = -74; g.clock.setLocalHour(11);
  for (let i = 0; i < 200; i++) { g.fs.vx = g.fs.vy = g.fs.vz = 0; g.step(1 / 30); await new Promise((r) => setTimeout(r, 15)); }
  const inc = g.director.spawn('fire', 40.7527, -73.9772); for (let i = 0; i < 30; i++) g.step(1 / 30);
  g.powers.xray = true; g.state.hero.energy = 100;
  for (let i = 0; i < 20; i++) { g.fs.vx = g.fs.vy = g.fs.vz = 0; g.powers.xray = true; g.step(1 / 30); }
  g.gfx.render(g.sky.uniforms.uNight.value);
  return { seen: g.xrayView.seen, hud: document.querySelector('#mhud')?.innerText.match(/X-RAY[^\n]*/)?.[0], fire: inc?.type };
});
console.log(JSON.stringify(r)); await p.screenshot({ path: `${prefix}.png` });
console.log(errs.length ? 'ERRORS ' + errs[0] : 'no page errors'); await b.close();
