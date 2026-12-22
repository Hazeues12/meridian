// Shop signs and advertising on the real buildings. Every mapped shop gets a board on the wall it stands behind, facing the street, with its
// parody name (data/businesses.js). Busy corners also get lit advertising screens. Boards go when their building does.
import * as THREE from 'three';
import { BoardSet } from './boards.js';
import { CATS, isOpen, seedOf, unpackShops, PUBLIC } from '../data/businesses.js';

const INKS = [['#17324d', '#fff4dc'], ['#f3ead7', '#20402f'], ['#7b1e2b', '#fbe9d0'], ['#1d1d1f', '#f2f2f0'], ['#e8b23a', '#2a1c08'], ['#0f5c57', '#f6fbf4'], ['#f7f7f4', '#a3262a'], ['#4b2a63', '#ffe9b8'], ['#d8552b', '#fff7ea'], ['#204a87', '#ffffff'], ['#355e2b', '#fdf6d8'], ['#f1d5d8', '#5b1836'], ['#2c2f36', '#7fe3d0'], ['#fffdf5', '#1c4b9b']];
const FACES = ['800 {s}px "Arial Narrow",Impact,system-ui,sans-serif', '700 {s}px Georgia,"Times New Roman",serif', '800 {s}px system-ui,"Noto Sans CJK JP",sans-serif', 'italic 700 {s}px Georgia,serif', '700 {s}px "Trebuchet MS",Verdana,sans-serif', '600 {s}px "Courier New",monospace'];
const CJK = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;
export const inkOf = (name, cat) => (PUBLIC.has(cat) ? ['#24496e', '#ffffff'] : INKS[seedOf(name) % INKS.length]);
const EMOJI = { fastfood: '🍔', restaurant: '🍽️', cafe: '☕', bakery: '🥐', bar: '🍸', grocery: '🍎', convenience: '🥤', clothes: '👗', shop: '🛍️', electronics: '🎧', books: '📚', pharmacy: '💊', bank: '🏦', hotel: '🛏️', beauty: '💇', fuel: '⛽', car: '🔧', cinema: '🎬', gym: '🏋️', office: '🏢', theatre: '🎭', museum: '🏛️' };

function fit(ctx, text, face, size, max) { ctx.font = face.replace('{s}', size); const w = ctx.measureText(text).width; if (w > max) { const s = Math.max(size * 0.45, (size * max) / w); ctx.font = face.replace('{s}', s.toFixed(1)); } }
export function paintSign(name, cat, turned) {
  return (ctx, W, H) => {
    const [bg, fg] = inkOf(name, cat), s = seedOf(name), face = PUBLIC.has(cat) ? FACES[2] : FACES[(s >>> 5) % FACES.length];
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H); ctx.strokeStyle = fg; ctx.globalAlpha = 0.55; ctx.lineWidth = 2.5; if ((s >>> 9) % 3) ctx.strokeRect(4, 4, W - 8, H - 8); ctx.globalAlpha = 1;
    ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (turned && CJK.test(name)) { const ch = Array.from(name).slice(0, 9), step = Math.min(H * 0.9, (W - 16) / ch.length); ctx.font = face.replace('{s}', Math.min(44, step * 0.92).toFixed(0)); ch.forEach((c, k) => { ctx.save(); ctx.translate(W / 2 + (k - (ch.length - 1) / 2) * step, H / 2); ctx.rotate(/[ー〜]/.test(c) ? 0 : -Math.PI / 2); ctx.fillText(c, 0, 2); ctx.restore(); }); return; }
    fit(ctx, name, face, H * 0.6, W - 22); ctx.fillText(name, W / 2, H / 2 + 2, W - 16);
  };
}
export function paintAd(name, cat, line) {
  return (ctx, W, H) => {
    const s = seedOf(name + line), [bg, fg] = INKS[s % INKS.length], [b2] = INKS[(s >>> 6) % INKS.length], g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, bg); g.addColorStop(1, b2 === bg ? '#111318' : b2); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 0.16; ctx.fillStyle = '#fff'; for (let k = 0; k < 7; k++) { ctx.beginPath(); ctx.arc(W * 0.8, H * 0.5, H * (0.18 + k * 0.13), 0, 7); ctx.fill(); } ctx.globalAlpha = 1;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `${H * 0.5}px system-ui,"Noto Color Emoji",sans-serif`; ctx.fillStyle = fg; ctx.fillText(EMOJI[cat] || '⭐', W * 0.8, H * 0.52);
    ctx.textAlign = 'left'; ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 8; ctx.fillStyle = '#fff'; fit(ctx, name, FACES[(s >>> 9) % 5], H * 0.26, W * 0.56); ctx.fillText(name, W * 0.05, H * 0.38);
    fit(ctx, line, '600 {s}px system-ui,sans-serif', H * 0.12, W * 0.56); ctx.fillText(line, W * 0.05, H * 0.66); ctx.shadowBlur = 0;
  };
}

/** Which wall a shop belongs on: { i, e, t, len, x, z, nx, nz } with (nx, nz) pointing at the street, or null when no building is near. */
export function facadeOf(B, x, z, reach = 14) {
  let best = null, bs = Infinity;
  B.queryRadius(x, z, reach, (i) => {
    if (!B.valid[i] || !B.alive[i] || B.top[i] - B.base[i] < 2.6) return; const o = B.vo[i], n = B.vn[i], within = B._pip(i, x, z); if (!within && best?.within) return;
    for (let k = 0; k < n; k++) {
      const a = 2 * (o + k), b = 2 * (o + ((k + 1) % n)), ax = B.xz[a], az = B.xz[a + 1], dx = B.xz[b] - ax, dz = B.xz[b + 1] - az, len = Math.hypot(dx, dz); if (len < 1.6) continue;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (len * len))), px = ax + dx * t, pz = az + dz * t, d = Math.hypot(px - x, pz - z); if (d > (within ? 60 : reach)) continue;
      let nx = -dz / len, nz = dx / len; const mx = ax + dx * Math.min(0.9, Math.max(0.1, t)), mz = az + dz * Math.min(0.9, Math.max(0.1, t)); if (B._pip(i, mx + nx * 0.4, mz + nz * 0.4)) { nx = -nx; nz = -nz; }
      let score = d + (within ? 0 : 6) - Math.min(len, 12) * 0.12; if (score >= bs) continue;
      if (B.containsAt(mx + nx * 2.2, B.base[i] + 2.5, mz + nz * 2.2) >= 0) score += 25; // a wall shared with the building next door
      if (score < bs) { bs = score; best = { i, e: k, t, len, ax, az, ux: dx / len, uz: dz / len, nx, nz, within }; }
    }
  });
  return best;
}

export class Signs {
  constructor(scene, night, { low = false, light = false } = {}) {
    this.low = low; this.R = low ? 130 : 230; this.root = new THREE.Group(); this.root.name = 'Signs'; scene.add(this.root); this.cache = new Map(); this.t = 0;
    this.signs = new BoardSet(this.root, { W: 256, H: 64, layers: light ? 72 : low ? 128 : 320, night, name: 'Shop signs' });
    this.ads = new BoardSet(this.root, { W: 512, H: 256, layers: light ? 6 : low ? 10 : 20, cap: low ? 18 : 48, night, name: 'Screens', screen: true });
    this.o = new THREE.Object3D(); this.stats = { signs: 0, ads: 0, shops: 0 };
  }
  reset() { this.cache.clear(); this.signs.reset(); this.ads.reset(); this.last = null; }

  _tile(rec) { let c = this.cache.get(rec.key); if (!c || c.tile !== rec.tile) { c = { tile: rec.tile, shops: unpackShops(rec.tile.shops), slots: new Map(), done: new Set() }; this.cache.set(rec.key, c); } return c; }
  /** Real shops within r metres (each once), nearest first. */
  near(stream, x, z, r) { const out = []; for (const rec of stream.near(x, z, r)) for (const s of this._tile(rec).shops) { const d = Math.hypot(s.x - x, s.z - z); if (d < r) out.push([d, s, rec]); } return out.sort((a, b) => a[0] - b[0]); }

  _place(s, c, B, asia) {
    const f = facadeOf(B, s.x, s.z); s.at = null; if (!f) return; const ground = B.base[f.i], room = B.top[f.i] - ground, key = f.i + ':' + f.e, slots = c.slots.get(key) || c.slots.set(key, []).get(key);
    const len = Array.from(s.name).length, wide = CJK.test(s.name) ? 0.62 : 0.36, big = f.len > 9 ? 1.35 : 1, w = Math.min(9, f.len * 0.94, Math.max(2.4, 0.9 + len * wide) * big), h = Math.min(1.45, w / 3.6), mid = Math.min(f.len - w / 2, Math.max(w / 2, f.t * f.len));
    for (let row = 0; row < 7; row++) { // along the shopfront, then one floor up, and so on
      const y = 3.3 + row * 1.75; if (y + h / 2 > room - 0.3 && row) break; let at = null;
      for (const off of [0, w + 0.4, -w - 0.4, 2 * w + 0.8, -2 * w - 0.8]) { const m = mid + off; if (m - w / 2 < -0.01 || m + w / 2 > f.len + 0.01) continue; if (!slots.some((q) => q[2] === row && m - w / 2 < q[1] && m + w / 2 > q[0])) { at = m; break; } }
      if (at === null) continue; slots.push([at - w / 2, at + w / 2, row]);
      s.at = { i: f.i, x: f.ax + f.ux * at + f.nx * 0.16, z: f.az + f.uz * at + f.nz * 0.16, y: ground + Math.min(y, room - h / 2 - 0.15), nx: f.nx, nz: f.nz, w, h, len: f.len, room };
      if (seedOf(s.name + s.k) % (asia ? 2 : 4) === 0 && room > 6.5) { // a sign sticking out over the pavement, readable from along the street; tall ones in East Asia
        const tall = asia && CJK.test(s.name), bh = tall ? Math.min(4.2, room - 4.6) : 0.62, by = tall ? 4.4 + bh / 2 + (seedOf(s.name) % 3) * Math.min(3, Math.max(0, room - 5 - bh)) / 2 : 3.9, m = at - w / 2 + 0.3;
        s.blade = { x: f.ax + f.ux * m + f.nx * 0.95, z: f.az + f.uz * m + f.nz * 0.95, y: ground + by, w: tall ? bh / 4 : 1.55, h: bh, tall };
      }
      return;
    }
  }

  /** Which mapped shops are inside building i, nearest to (x, z) first. */
  shopsIn(stream, B, i, x, z) { const k = 4 * i, cx = (B.bb[k] + B.bb[k + 2]) / 2, cz = (B.bb[k + 1] + B.bb[k + 3]) / 2, r = Math.hypot(B.bb[k + 2] - B.bb[k], B.bb[k + 3] - B.bb[k + 1]) / 2 + 14, out = [];
    for (const [, s] of this.near(stream, cx, cz, r)) if (B._pip(i, s.x, s.z) || s.at?.i === i) out.push([Math.hypot(s.x - x, s.z - z), s]); return out.sort((a, b) => a[0] - b[0]).map((q) => q[1]); }

  update(dt, cam, { stream, B, hour, region, above, hidden }) {
    this.ads.uniforms.uT.value += dt; const on = !hidden && above < 420; this.root.visible = on; if (!on) { this.last = null; return; }
    if ((this.frame = (this.frame || 0) + 1) % 2) this.signs.paint(this.low ? 1 : 3); else if (this.frame % 8 === 0) this.ads.paint(1);
    if (this.todo?.length) { const t0 = performance.now(); while (this.todo.length && performance.now() - t0 < 1.2) { const [s, rec] = this.todo.shift(); if (rec.tile && rec.blk) this._place(s, this._tile(rec), B, this.asia); } }
    this.t -= dt; if (this.t > 0 && this.last && Math.hypot(cam.x - this.last.x, cam.z - this.last.z) < 14) return; this.t = 0.5; this.last = { x: cam.x, z: cam.z };
    for (const k of this.cache.keys()) if (!stream.recs.has(k)) this.cache.delete(k);
    const near = this.near(stream, cam.x, cam.z, this.R), asia = [392, 156, 158, 344, 410, 446].includes(region); this.stats.shops = near.length;
    this.asia = asia; this.todo = []; for (const [, s, rec] of near) if (s.at === undefined || (s.at && s.gen !== rec.blk?.start)) { s.gen = rec.blk?.start; this.todo.push([s, rec]); }
    this.signs.begin(); const O = this.o; let ads = [];
    for (const [d, s] of near) {
      const a = s.at; if (!a || !B.alive[a.i] || !B.valid[a.i]) continue; const lit = isOpen(s.cat, hour) || seedOf(s.name) % 3 === 0 ? 1 : 0.12;
      const l = this.signs.layer(s.name + '|' + s.cat, paintSign(s.name, s.cat, false));
      if (l >= 0) { O.position.set(a.x, a.y, a.z); O.rotation.set(0, Math.atan2(a.nx, a.nz), 0); O.scale.set(a.w, a.h, 0.22); O.updateMatrix(); this.signs.add(O.matrix, l, 0, lit); }
      if (s.blade) { const b = s.blade, bl = b.tall ? this.signs.layer(s.name + '|v', paintSign(s.name, s.cat, true)) : l; if (bl >= 0) { O.position.set(b.x, b.y, b.z); O.rotation.set(0, Math.atan2(a.nx, a.nz) + Math.PI / 2, 0); O.scale.set(b.w, b.h, 0.16); O.updateMatrix(); this.signs.add(O.matrix, bl, b.tall ? 1 : 0, lit); } }
      if (a.room > 15 && a.len > 6.5 && d < this.R) ads.push([a, s]);
    }
    this.signs.end(); this.stats.signs = this.signs.n;
    // advertising only where shops really crowd together
    this.ads.begin(); const seen = new Set(), brands = near.filter(([, s]) => !PUBLIC.has(s.cat)).slice(0, 60);
    for (const [a, s] of ads) {
      if (this.ads.n >= this.ads.cap) break; if (s.crowd === undefined || s.of !== near.length >> 4) { s.of = near.length >> 4; let n = 0; for (const [, q] of near) if (Math.abs(q.x - s.x) < 60 && Math.abs(q.z - s.z) < 60) n++; s.crowd = n; } const crowd = s.crowd; if (crowd < 13) continue;
      const wall = a.i + ':' + Math.round(a.nx * 4) + Math.round(a.nz * 4), floors = crowd > 30 && a.room > 40 ? 3 : crowd > 20 && a.room > 26 ? 2 : 1; for (let level = 0; level < floors && this.ads.n < this.ads.cap; level++) { const id = wall + '/' + level; if (seen.has(id)) continue; seen.add(id);
      const w = Math.min(a.len * 0.86, a.room > 40 ? 18 : 13), h = w / 2, y0 = B.base[a.i] + 7.5 + level * (h + 1.2), y = Math.min(B.top[a.i] - h / 2 - 1, y0 + h / 2 + (level ? 0 : (seedOf(id) % 4) * 1.2)); if (y - h / 2 < y0 - 2.5) continue;
      const pick = (k) => brands[(seedOf(id) + k * 7) % Math.max(1, brands.length)]?.[1] ?? s, art = (q) => { const L = CATS[q.cat].lines, line = L[seedOf(q.name) % L.length]; return this.ads.layer(q.name, paintAd(q.name, q.cat, line)); };
      const keep = Math.max(2, this.ads.layers >> 1), l1 = art(pick(seedOf(id) % keep)), l2 = art(pick((seedOf(id) >>> 4) % keep)); if (l1 < 0 && l2 < 0) continue;
      O.position.set(a.x + a.nx * 0.3, y, a.z + a.nz * 0.3); O.rotation.set(0, Math.atan2(a.nx, a.nz), 0); O.scale.set(w, h, 0.5); O.updateMatrix(); this.ads.add(O.matrix, l1 < 0 ? l2 : l1, 0, 1, l2 < 0 ? l1 : l2); }
    }
    this.ads.end(); this.stats.ads = this.ads.n;
  }
  /** The nearest shopfront to someone on foot, or null. */
  front(x, z, y, r = 6) { let best = null, bd = r; for (const c of this.cache.values()) for (const s of c.shops) { const a = s.at; if (!a) continue; const d = Math.hypot(a.x - x, a.z - z); if (d < bd && Math.abs(a.y - 2 - y) < 6) { bd = d; best = s; } } return best; }
}
