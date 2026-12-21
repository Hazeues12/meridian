// Checks the Google 3D layer without a Google key: serves a stand-in 3D Tiles tileset in Earth-centred coordinates
// (flat ground 32.5 m below sea level, the way Google's ellipsoid heights sit around New York, plus red towers at
// real landmarks), then checks the towers land on their lat/lon, the near cut works and the height match converges.
// node tools/google-shots.mjs dist/meridian.html /tmp/shots/google
import puppeteer from 'puppeteer-core';
import http from 'node:http';
import path from 'node:path';
import { geodeticToEcef } from '../src/world/googletiles.js';
const [, , html, prefix] = process.argv;
const C = [40.7128, -74.006], c0 = geodeticToEcef(C[0], C[1], 0);
const TOWERS = [[40.7484, -73.9857, 380], [40.7069, -74.0113, 300], [40.6892, -74.0445, 90], [40.7829, -73.9654, 150]]; // Empire State, Wall St, Liberty, Central Park
const pos = [], col = [], idx = [];
const quad = (a, b, c, d, rgb) => { const n = pos.length / 3; for (const p of [a, b, c, d]) { pos.push(p[0] - c0[0], p[2] - c0[2], -(p[1] - c0[1])); col.push(...rgb); } idx.push(n, n + 1, n + 2, n, n + 2, n + 3); }; // Earth-centred → glTF y-up
const E = (lat, lon, h) => geodeticToEcef(lat, lon, h);
const G = 16; for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) { const la = (k) => C[0] - 0.15 + (0.3 * k) / G, lo = (k) => C[1] - 0.2 + (0.4 * k) / G; const g = (i + j) % 2 ? [0.35, 0.5, 0.35] : [0.3, 0.45, 0.3]; quad(E(la(i), lo(j), -32.5), E(la(i), lo(j + 1), -32.5), E(la(i + 1), lo(j + 1), -32.5), E(la(i + 1), lo(j), -32.5), g); }
for (const [lat, lon, h] of TOWERS) { const d = 0.0004, lo = d / Math.cos((lat * Math.PI) / 180), r = [0.9, 0.1, 0.1], b = -32.5, t = h - 32.5;
  const P = [[lat - d, lon - lo], [lat - d, lon + lo], [lat + d, lon + lo], [lat + d, lon - lo]];
  for (let k = 0; k < 4; k++) { const [a1, o1] = P[k], [a2, o2] = P[(k + 1) % 4]; quad(E(a1, o1, b), E(a2, o2, b), E(a2, o2, t), E(a1, o1, t), r); }
  quad(...P.map(([a, o]) => E(a, o, t)), r); }
function glb() {
  const p = Buffer.from(new Float32Array(pos).buffer), c = Buffer.from(new Float32Array(col).buffer), ix = Buffer.from(new Uint32Array(idx).buffer);
  const mn = [0, 1, 2].map((k) => Math.min(...pos.filter((_, i) => i % 3 === k))), mx = [0, 1, 2].map((k) => Math.max(...pos.filter((_, i) => i % 3 === k)));
  const json = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], extensionsUsed: ['KHR_materials_unlit'],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, COLOR_0: 1 }, indices: 2, material: 0 }] }], materials: [{ pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1] }, extensions: { KHR_materials_unlit: {} }, doubleSided: true }],
    buffers: [{ byteLength: p.length + c.length + ix.length }], bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: p.length }, { buffer: 0, byteOffset: p.length, byteLength: c.length }, { buffer: 0, byteOffset: p.length + c.length, byteLength: ix.length }],
    accessors: [{ bufferView: 0, componentType: 5126, count: pos.length / 3, type: 'VEC3', min: mn, max: mx }, { bufferView: 1, componentType: 5126, count: col.length / 3, type: 'VEC3' }, { bufferView: 2, componentType: 5125, count: idx.length, type: 'SCALAR' }] };
  let js = Buffer.from(JSON.stringify(json)); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
  const bin = Buffer.concat([p, c, ix]), hd = Buffer.alloc(12); hd.writeUInt32LE(0x46546c67, 0); hd.writeUInt32LE(2, 4); hd.writeUInt32LE(12 + 8 + js.length + 8 + bin.length, 8);
  const ch = (b, t) => { const h = Buffer.alloc(8); h.writeUInt32LE(b.length, 0); h.writeUInt32LE(t, 4); return Buffer.concat([h, b]); };
  return Buffer.concat([hd, ch(js, 0x4e4f534a), ch(bin, 0x004e4942)]);
}
const tileset = { asset: { version: '1.0' }, geometricError: 2000, root: { transform: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, c0[0], c0[1], c0[2], 1], boundingVolume: { sphere: [0, 0, 0, 40000] }, geometricError: 0, refine: 'REPLACE', content: { uri: 'city.glb' } } };
const files = { '/tileset.json': [JSON.stringify(tileset), 'application/json'], '/city.glb': [glb(), 'model/gltf-binary'] };
const srv = http.createServer((q, s) => { const f = files[q.url.split('?')[0]]; s.writeHead(f ? 200 : 404, { 'access-control-allow-origin': '*', 'content-type': f?.[1] || 'text/plain' }); s.end(f ? f[0] : ''); }).listen(8765);
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 }); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto('file://' + path.resolve(html)); await p.waitForFunction('window.__meridian && window.__meridian.city', { timeout: 180000 });
const r = await p.evaluate(async (towers) => {
  const g = window.__meridian; cancelAnimationFrame(g._raf); g.skipRender = true; g.weather.useLive = false;
  g.teleport(40.7128, -74.006, 300); g.clock.lon = -74; g.clock.setLocalHour(14);
  for (let i = 0; i < 60; i++) { g.step(1 / 30); await new Promise((r) => setTimeout(r, 25)); }
  await g.google.start({ url: 'http://localhost:8765/tileset.json' });
  // stand 6 km south-west of the Empire State, looking at it
  const T = g.frame.toLocal(towers[0][0], towers[0][1]);
  for (let i = 0; i < 150 && !(g.google.aligned && g.google.meshes.size); i++) { g.fs.x = T.x - 4300; g.fs.z = T.z + 4300; g.fs.y = 420; g.fs.vx = g.fs.vy = g.fs.vz = 0; g.aim.yaw = g.fs.yaw = Math.atan2(-4300, 4300); g.aim.pitch = -0.08; g.fs.mode = 'fly'; g.step(1 / 30); await new Promise((r) => setTimeout(r, 40)); }
  for (let i = 0; i < 40; i++) { g.fs.vx = g.fs.vy = g.fs.vz = 0; g.step(1 / 30); await new Promise((r) => setTimeout(r, 20)); }
  if (!g.google.meshes.size) return { state: g.google.state, err: g.google.error, tiles: !!g.google.tiles, kids: g.google.tiles?.group.children.length, stats: JSON.stringify(g.google.tiles?.stats || {}), root: g.google.stack };
  // where did each red tower land, versus where our frame puts that lat/lon?
  const off = [], o = [...g.google.meshes][0], P = o.geometry.attributes.position, nt = towers.length, start = P.count - nt * 20;
  for (let k = 0; k < nt; k++) { let x = 0, z = 0, top = -1e9; for (let i = start + k * 20; i < start + k * 20 + 20; i++) { x += P.getX(i) / 20; z += P.getZ(i) / 20; top = Math.max(top, P.getY(i)); } const L = g.frame.toLocal(towers[k][0], towers[k][1]); off.push([Math.hypot(x - L.x, z - L.z).toFixed(2), (top + g.google.datum - g.terrain.groundAt(L.x, L.z)).toFixed(0)]); }
  const ring = []; for (let a = 0; a < 16; a++) { const x = g.fs.x + Math.cos(a) * 2600, z = g.fs.z + Math.sin(a) * 2600; ring.push(g.terrain.groundAt(x, z)); } ring.sort((a, b) => a - b);
  return { state: g.google.state, err: g.google.error, meshes: g.google.meshes.size, datum: g.google.datum.toFixed(1), expect: (32.5 + ring[11]).toFixed(1), towers: off, credit: g.ui.gCredit.textContent, gcutShown: g.farCity.group.visible === false };
}, TOWERS);
console.log(JSON.stringify(r));
const shot = async (name, fn) => { await p.evaluate(fn); await p.screenshot({ path: `${prefix}_${name}.png` }); };
await shot('skyline', () => { const g = window.__meridian; g.skipRender = false; g.gfx.render(g.sky.uniforms.uNight.value); });
await shot('topdown', () => { const g = window.__meridian; const c = g.camera; c.position.set(g.fs.x, 6000, g.fs.z); c.lookAt(g.fs.x, 0, g.fs.z - 1); c.updateMatrixWorld(); g.gfx.render(g.sky.uniforms.uNight.value); });
console.log(errs.length ? 'ERRORS ' + errs.slice(0, 3).join(' | ') : 'no page errors');
await b.close(); srv.close();
