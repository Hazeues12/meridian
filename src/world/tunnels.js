// Road tunnels you can drive, walk or fly through. sim/tunnel.js works out each tube from the mapped route; this draws it, cuts the ground open at the
// mouths, runs traffic through it, and while you are inside gives the physics and the camera a floor, walls and a roof instead of the world above.
import * as THREE from 'three';
import { tunnelSteps, locate, confine, groundCuts, TUBE } from '../sim/tunnel.js';
import { setCuts, CUT_MAX } from './ground-cut.js';
import { LiteCars } from './lite-cars.js';
import { pickCar } from './cars.js';
import { regionAt } from '../data/world-regions.js';
import { until as till } from '../core/allowance.js';
const R = 2600, SHOW = 1700, CELL = 16;
const LOOK = `
  float s = vT.x, v = vT.y, part = vT.z, deep = vT.w; vec3 c = vec3(.5); float lit = mix(uDay, 1., deep);
  if (part < .5) { c = vec3(.115, .116, .12) * (.9 + .16 * fract(sin(dot(floor(vec2(s, v) * 14.), vec2(12.99, 78.23))) * 43758.5)); float e = abs(abs(v) - (vHw - .32)), w = max(.05, fwidth(v)); c = mix(c, vec3(.78), 1. - smoothstep(.06, .06 + w, e));
    float mid = vTwo > .5 ? min(abs(abs(v) - .14), 9.) : abs(v); vec3 lc = vTwo > .5 ? vec3(.8, .6, .12) : vec3(.78); float dash = vTwo > .5 ? 1. : step(fract(s / 12.), .34); if (vHw > 3.6) c = mix(c, lc, dash * (1. - smoothstep(.06, .06 + w, mid)));
    float pool = .45 + .55 * exp(-pow(fract(s / 8.) - .5, 2.) * 9.); c *= mix(1., 1.6 * pool, deep); }
  else if (part < 1.5) { vec2 g = vec2(s / .6, v / .3); vec2 k = fwidth(g); float seam = 1. - max(smoothstep(.04 + k.x, .04, abs(fract(g.x) - .5) * -1. + .5), smoothstep(.06 + k.y, .06, abs(fract(g.y) - .5) * -1. + .5)) * .16 * (1. - smoothstep(.3, .9, max(k.x, k.y)));
    c = mix(vec3(.33, .34, .35), vec3(.80, .79, .72) * seam, deep); if (deep > .5) { if (v > 2.7 && v < 3.) c = vec3(.10, .30, .44); if (v < .9) c = vec3(.27, .28, .29); } c *= mix(1., .55 + .45 * smoothstep(0., 5., v), deep); }
  else if (part < 2.5) { c = vec3(.20, .205, .21); float strip = step(abs(abs(v) - vHw * .5), .16) * step(fract(s / 8.), .62); c = mix(c, vec3(3.4, 3.1, 2.5), strip); }
  else { c = vec3(.47, .47, .455) * (.86 + .14 * fract(sin(floor(s / 3.)) * 91.7)); lit = uDay; }
  diffuseColor.rgb = c * lit * mix(1., .5, deep);`;
function tubeMaterial(day) {
  const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }); m.fog = false;
  m.onBeforeCompile = (s) => { s.uniforms.uDay = day; s.vertexShader = 'attribute vec4 aT; attribute vec2 aHw; varying vec4 vT; varying float vHw, vTwo;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vT = aT; vHw = aHw.x; vTwo = aHw.y;'); s.fragmentShader = 'uniform float uDay; varying vec4 vT; varying float vHw, vTwo;\n' + s.fragmentShader.replace('#include <color_fragment>', LOOK); };
  m.customProgramCacheKey = () => 'tunnel'; return m;
}

export class Tunnels {
  constructor(g, { low = false } = {}) {
    this.g = g; this.low = low; this.list = []; this.cells = new Map(); this.tube = null; this.s = 0; this.stamp = ''; this.t = 0; this.day = { value: 1 }; this.root = new THREE.Group(); this.root.name = 'Tunnels'; g.scene.add(this.root);
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), tubeMaterial(this.day)); this.mesh.frustumCulled = false; this.root.add(this.mesh); this.signs = []; this.cars = new LiteCars(g.scene, { cap: low ? 24 : 70, models: ['sedan', 'suv', 'hatch', 'van', 'taxi'], name: 'Tunnel traffic' }); this.run = [];
  }
  /** The road tunnel you are in, or the underground (world/metro.js): anything truthy means the world above does not apply. */
  get inside() { return this.dry ? null : this.tube ?? (this.g.metro?.active ? this.g.metro : null); }
  get under() { return !!this.g.metro?.active || (!!this.tube && !!this.q?.under); }
  reset() { this.list = []; this.cells.clear(); this.tube = null; this.q = null; this.stamp = ''; this.run = []; setCuts([]); this.job = null; for (const _ of this._mesh()); this.cars.begin(); this.cars.end(); }
  /** The road level in an open cut, or null: anything on the surface asks this first. */
  cutAt(x, z) { if (!this.cells.size) return null; const l = this.cells.get(Math.floor(x / CELL) * 65537 + Math.floor(z / CELL)); if (!l) return null; for (const t of l) { const q = locate(t, x, z); if (q && !q.under && Math.abs(q.lat) < t.hw + 0.3 && q.d < t.hw + 0.4 && q.g - q.y > 0.05) return q.y; } return null; }
  /** While you are inside: the floor under a point in the tube, or null. */
  floorAt(x, z) { if (this.g.metro?.active) return this.g.metro.floorAt(x, z); const t = this.tube; if (!t) return null; const q = locate(t, x, z, this.s); return q && q.d < 45 ? q.y : null; } // generous: a fast frame can overshoot the wall before after() puts you back

  *_load() {
    const g = this.g, fs = g.fs, frame = g.frame, recs = [...g.city.recs.values()].filter((r) => r.b && Math.hypot(r.b.cx - fs.x, r.b.cz - fs.z) < R + r.b.r), stamp = recs.map((r) => `${r.key}:${r.tile.arrays.u_class?.length ?? 0}:${r.tile.arrays.r_class?.length ?? 0}`).sort().join() + '|' + Math.round(fs.x / 700) + ',' + Math.round(fs.z / 700);
    if (stamp === this.stamp) return; const wait = performance.now(); if (g.stream?.pending?.() && wait - (this.waited ??= wait) < 6000 && !this.fresh) return; this.waited = null; this.fresh = false; this.stamp = stamp; /* once for a batch of tiles, not once for each */ const tubes = [], roads = [], poly = (v, a, b) => { const x = [], z = []; for (let i = a; i < b; i++) { x.push(v[2 * i]); z.push(v[2 * i + 1]); } return { x, z }; };
    for (const r of recs) { if (!r.tile) continue; const a = r.tile.arrays, n = a.u_class?.length ?? 0; for (let p = 0; p < n; p++) if (a.u_kind[p] === 1 && a.u_class[p] >= 1 && a.u_class[p] <= 5) tubes.push({ ...poly(a.u_v, a.u_vstart[p], a.u_vstart[p + 1]), cls: a.u_class[p], dir: a.u_dir?.[p] ?? 0, name: r.tile.hiddenRoadNames?.[p] ?? '' }); }
    if (tubes.length) { const near = tubes.map((t) => [Math.min(...t.x) - 260, Math.min(...t.z) - 260, Math.max(...t.x) + 260, Math.max(...t.z) + 260]); for (const r of recs) { yield; if (!r.tile) continue; const a = r.tile.arrays; for (let p = 0; p < (a.r_class?.length ?? 0); p++) { if (a.r_class[p] < 1 || a.r_class[p] > 6) continue; const s = a.r_vstart[p], e = a.r_vstart[p + 1], x = a.r_v[2 * s], z = a.r_v[2 * s + 1], X = a.r_v[2 * e - 2], Z = a.r_v[2 * e - 1]; if (near.some((b) => (x > b[0] && x < b[2] && z > b[1] && z < b[3]) || (X > b[0] && X < b[2] && Z > b[1] && Z < b[3]))) roads.push({ ...poly(a.r_v, s, e), cls: a.r_class[p], flag: a.r_flag?.[p] ?? 0 }); } } }
    const list = tubes.length ? yield* tunnelSteps(tubes, roads, { ground: (x, z) => g.terrain.surfaceAt(x, z), bed: (x, z) => this._water(x, z)?.bed ?? null, max: this.low ? 10 : 24 }) : []; yield; if (g.frame !== frame) { this.stamp = ''; return; }
    const keep = this.tube, hold = keep && locate(keep, fs.x, fs.z, this.s);
    this.list = list; for (const t of this.list) t.d = 1e9;
    this.cells.clear(); for (const t of this.list) for (const [a, b] of [[0, t.from], [t.to, t.x.length - 1]]) for (let i = a; i < b; i++) for (let u = 0; u <= 1; u += 0.5) { const x = t.x[i] + (t.x[i + 1] - t.x[i]) * u, z = t.z[i] + (t.z[i + 1] - t.z[i]) * u; for (let I = -1; I <= 1; I++) for (let J = -1; J <= 1; J++) { const k = (Math.floor(x / CELL) + I) * 65537 + Math.floor(z / CELL) + J, l = this.cells.get(k); if (!l) this.cells.set(k, [t]); else if (!l.includes(t)) l.push(t); } }
    if (keep) { let best = null, bd = keep.hw + 6; for (const t of this.list) { const q = locate(t, fs.x, fs.z); if (q && q.d < bd) { bd = q.d; best = [t, q]; } } if (best) { const dy = best[1].y - (hold?.y ?? best[1].y); this.tube = best[0]; this.s = best[1].s; fs.y += dy; if (g.driving) g.driving.veh.y += dy; } else this.list.push(keep); }
    yield; const now = this.list; for (const _ of this._mesh()) { yield; if (this.list !== now || g.frame !== frame) { this.stamp = ''; return; } } yield; this._traffic(true); if (g.traffic) this._portals();
  }
  /** The map's own water, not what the hero's surroundings say. */
  _water(x, z) { this.dry = true; try { return this.g.env.waterColumn(x, z); } finally { this.dry = false; } }
  /** Traffic that reaches a mouth drives in: tell the road network where they are. */
  _portals() { const T = this.g.traffic, set = new Set(); for (const t of this.list) for (const [e, i] of [[0, t.from], [1, t.to]]) if (t.ends[e]) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) set.add(Math.round(t.x[i]) + a + ',' + (Math.round(t.z[i]) + b)); T.portals = set.size ? set : null; this.traffic = T; }

  *_mesh() {
    const P = [], A = [], W = [], I = [], cuts = [], fs = this.g.fs; for (const s of this.signs) { this.root.remove(s); s.material.map?.dispose(); s.material.dispose(); s.geometry.dispose(); } this.signs = [];
    for (const t of this.list) { yield;
      const n = t.x.length, two = t.oneway ? 0 : 1, H = TUBE.H, w = t.hw, k = TUBE.wall; cuts.push(...groundCuts(t));
      const ring = (i) => { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = t.x[b] - t.x[a], dz = t.z[b] - t.z[a], L = Math.hypot(dx, dz) || 1; return [-dz / L, dx / L]; };
      const strip = (from, to, f) => { let on = false; for (let i = from; i <= to; i++) { const [nx, nz] = ring(i), pair = f(i); if (!pair) { on = false; continue; } const base = P.length / 3; for (const [lat, y, v, part, deep] of pair) { P.push(t.x[i] + nx * lat, y, t.z[i] + nz * lat); A.push(t.s[i], v, part, deep); W.push(w, two); } if (on) I.push(base - 2, base - 1, base, base, base - 1, base + 1); on = true; } };
      const other = (i, lat) => { const [nx, nz] = ring(i), x = t.x[i] + nx * lat, z = t.z[i] + nz * lat; for (const o of this.list) if (o !== t) { const q = locate(o, x, z); if (q?.under && Math.abs(q.lat) < o.hw - 0.1 && Math.abs(q.y - t.y[i]) < 3) return true; } return false; };
      const deep = (i) => (i >= t.from && i <= t.to ? 1 : 0); for (const [a, b, d] of [[0, t.from, 0], [t.from, t.to, 1], [t.to, n - 1, 0]]) { if (b <= a) continue;
        const cutOf = (i) => t.g[i] - t.y[i] > 0.03 || (i > 0 && t.g[i - 1] - t.y[i - 1] > 0.03) || (i < n - 1 && t.g[i + 1] - t.y[i + 1] > 0.03); strip(a, b, (i) => (d || cutOf(i) ? [[-w, t.y[i] + 0.02, -w, 0, d], [w, t.y[i] + 0.02, w, 0, d]] : null));
        for (const e of [-1, 1]) { const top = (i) => (d ? t.y[i] + H : t.g[i] + 0.95 * Math.min(1, (t.g[i] - t.y[i]) / 0.8)); strip(a, b, (i) => (d ? (other(i, w * e) ? null : [[w * e, t.y[i], 0, 1, d], [w * e, top(i), H, 1, d]]) : cutOf(i) ? [[w * e, t.y[i], 0, 1, 0], [w * e, top(i), top(i) - t.y[i], 1, 0]] : null));
          if (!d) { strip(a, b, (i) => (cutOf(i) ? [[w * e, top(i), 0, 3, 0], [(w + k) * e, top(i), 1, 3, 0]] : null)); strip(a, b, (i) => (cutOf(i) ? [[(w + k) * e, top(i), 0, 3, 0], [(w + k) * e, t.g[i] - 0.5, 1, 3, 0]] : null)); }
          else strip(a, b, (i) => (t.y[i] + H + 0.45 > t.g[i] ? [[(w + k) * e, t.y[i] + H + 0.45, 0, 3, 0], [(w + k) * e, t.y[i], 1, 3, 0]] : null)); }
        if (d) { strip(a, b, (i) => [[-w, t.y[i] + H, -w, 2, 1], [w, t.y[i] + H, w, 2, 1]]); strip(a, b, (i) => (t.y[i] + H + 0.45 > t.g[i] ? [[-w - k, t.y[i] + H + 0.45, 0, 3, 0], [w + k, t.y[i] + H + 0.45, 1, 3, 0]] : null)); } }
      const wall = (i, lat0, lat1, y0, y1, part) => { const [nx, nz] = ring(i), b = P.length / 3; for (const [q, y] of [[lat0, y0], [lat1, y0], [lat0, y1], [lat1, y1]]) { P.push(t.x[i] + nx * q, y, t.z[i] + nz * q); A.push(t.s[i], q, part, 0); W.push(w, two); } I.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); };
      for (const [e, i] of [[0, t.from], [1, t.to]]) { if (!t.ends[e]) { wall(i, -w, w, t.y[i], t.y[i] + H, 1); continue; } const top = Math.max(t.y[i] + H + 0.5, t.g[i] + 1.1), W2 = w + 0.9; wall(i, -W2, W2, t.y[i] + H - 0.02, top, 3); wall(i, -W2, -w, t.y[i] - 0.2, t.y[i] + H, 3); wall(i, w, W2, t.y[i] - 0.2, t.y[i] + H, 3); if (t.name && Math.hypot(t.x[i] - fs.x, t.z[i] - fs.z) < 1500 && this.signs.length < 8) this._sign(t, i, e, ring(i)); }
    }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('aT', new THREE.Float32BufferAttribute(A, 4)); G.setAttribute('aHw', new THREE.Float32BufferAttribute(W, 2)); G.setIndex(I); this.mesh.geometry.dispose(); this.mesh.geometry = G; this.allCuts = cuts; this.cutAt0 = null; this._cuts();
  }
  _cuts() { const f = this.g.fs, a = this.cutAt0; if (a && Math.hypot(a.x - f.x, a.z - f.z) < 120) return; this.cutAt0 = { x: f.x, z: f.z }; const c = this.allCuts ?? []; if (c.length > CUT_MAX) c.sort((p, q) => Math.hypot(p[0] - f.x, p[1] - f.z) - Math.hypot(q[0] - f.x, q[1] - f.z)); setCuts(c); }
  _sign(t, i, e, [nx, nz]) {
    if (typeof document === 'undefined') return; const c = document.createElement('canvas'); c.width = 512; c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#17553a'; x.fillRect(0, 0, 512, 64); x.fillStyle = '#fff'; let f = 40; do x.font = `600 ${f}px system-ui, sans-serif`; while (x.measureText(t.name).width > 490 && (f -= 3) > 12); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t.name, 256, 34);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; const W = Math.min(7, t.hw * 1.5), m = new THREE.Mesh(new THREE.PlaneGeometry(W, W / 8), new THREE.MeshBasicMaterial({ map: tex })), out = e ? 1 : -1, ux = nz * out, uz = -nx * out; m.position.set(t.x[i] + ux * 0.08, t.y[i] + TUBE.H + 0.62, t.z[i] + uz * 0.08); m.rotation.y = Math.atan2(ux, uz); this.root.add(m); this.signs.push(m);
  }

  /** Before anyone moves: are you coming in at a mouth? */
  before() {
    const g = this.g, f = g.fs; if (g.metro?.active || this.tube || !this.list.length || f.y > 400 && !this.list.some((t) => Math.abs(t.g[0] - f.y) < 40)) return; const sp = Math.hypot(f.vx, f.vz) / 30;
    for (const t of this.list) { const q = locate(t, f.x, f.z); if (!q || Math.abs(q.lat) > t.hw + 0.4 || q.d > t.hw + 0.5) continue; const depth = q.g - q.y, foot = f.y - 1; if (!(depth > 0.35 && foot < q.y + TUBE.H && foot > q.y - 2.5)) continue; if (q.under && f.y > q.g + 0.4) continue; void sp; this._enter(t, q); return; }
  }
  _enter(t, q) { this.tube = t; this.s = q.s; this.q = q; if (t.named !== t.name && t.name) { t.named = t.name; this.g.ui?.toast?.(t.name, 2.5); } }
  _swap(o) { for (const t of this.list) { if (t === this.tube) continue; const q = locate(t, o.x, o.z); if (q && q.under && Math.abs(q.lat) < t.hw - 0.1 && Math.abs(q.y - (o.y - 1)) < 4) { this.tube = t; this.s = q.s; this.q = q; return true; } } return false; }
  /** After you have moved: keep to the tube. */
  after() {
    if (this.g.metro?.active) { this.g.metro.after(); return; } if (!this.tube) return; const g = this.g, f = g.fs, v = g.driving?.veh, o = v ? { x: v.x, y: v.y + 0.6, z: v.z } : f, r = v ? 1.05 : 0.6; if (!v && f.mode !== 'fly' && f.y < (this.q?.y ?? -1e9) - 3) f.y = this.q.y + 1;
    const pre = locate(this.tube, o.x, o.z, this.s); if (!v && f.mode === 'fly' && pre && this.q && Math.abs(pre.y - this.q.y) < 6) f.y += pre.y - this.q.y; // flying level follows the road down the ramp and up again
    const wide = pre && Math.abs(pre.lat) > this.tube.hw - r; if ((wide || !pre) && this._swap(o)) return; const c = confine(this.tube, o, r, this.s);
    if (c.state === 'out') { if (this._swap(o)) return; this.tube = null; this.q = null; return; } if (c.state === 'end' && this._swap({ ...o, x: o.x + (c.q.over > 0 ? 1 : -1) * c.q.ux, z: o.z + (c.q.over > 0 ? 1 : -1) * c.q.uz })) return; this.s = c.q.s; this.q = c.q;
    if (!v && o.y < c.q.y + 0.9) { o.y = c.q.y + 1; if (o.vy < 0) o.vy = 0; } if (v) { if (c.q.wall || c.state === 'end') { v.v *= c.state === 'end' ? -0.1 : 0.985; if (c.q.wall) { const [hx, hz] = v.heading, a = hx * c.q.ux + hz * c.q.uz > 0 ? 1 : -1; v.yaw += Math.atan2(Math.sin(Math.atan2(c.q.ux * a, -c.q.uz * a) - v.yaw), Math.cos(Math.atan2(c.q.ux * a, -c.q.uz * a) - v.yaw)) * 0.12; } } v.x = o.x; v.z = o.z; v.y = c.q.y; f.x = v.x; f.z = v.z; f.y = v.y + 1.2; const a = g.driving.agent; a.x = v.x; a.z = v.z; a.y = v.y + 0.75; this._bump(v); }
  }
  /** Under the ground the sun and the rain stop, and the tube's own lamps light whoever is in it. */
  light() { if (!this.under) return; const g = this.g; g.sky.sun.intensity = 0.02; g.sky.hemi.intensity = 1.25; g.rain.mesh.visible = false; g.snowView.mesh.visible = false; }
  camera(p) { if (this.g.metro?.active) { this.g.metro.camera(p); return; } if (!this.tube) return; const q = locate(this.tube, p.x, p.z, this.s); if (!q || !q.under && q.g - q.y < 0.5) return; const o = { x: p.x, y: p.y, z: p.z }; confine(this.tube, o, 0.35, this.s); if (q.under) o.y = Math.min(Math.max(o.y, q.y + 0.5), q.y + TUBE.H - 0.45); p.set(o.x, o.y, o.z); }
  _bump(v) { const [hx, hz] = v.heading; for (const c of this.run) if (c.t === this.tube && Math.abs(c.x - v.x) < 5 && Math.abs(c.z - v.z) < 5) { const dx = c.x - v.x, dz = c.z - v.z, on = dx * hx + dz * hz, lat = Math.abs(dx * -hz + dz * hx); if (Math.abs(on) < 4.4 && lat < 1.7) { const closing = on > 0 ? v.v : -v.v; if (closing > 1 && !(performance.now() < (this.hitT ?? 0))) { this.hitT = performance.now() + 700; this.g.bus.emit('vehicle:contact', { speed: Math.abs(v.v) }); c.v = Math.min(30, c.v + v.v * 0.5); v.v *= 0.35; v.hp -= Math.min(8, closing * 0.4); } } } }

  _traffic(fresh) {
    const g = this.g, f = g.fs, ll = g.frame.toLL(f.x, f.z), reg = regionAt(ll.lat, ll.lon), side = reg.side ?? 1; if (fresh) { this.run = []; let id = 1; const list = [...this.list].map((t) => [t, locate(t, f.x, f.z, NaN)?.d ?? 1e9]).sort((a, b) => a[1] - b[1]).slice(0, 6);
      for (const [t, d] of list) { if (d > SHOW) continue; const n = Math.min(this.low ? 10 : 26, Math.floor((t.s1 - t.s0) / (t.cls <= 2 ? 48 : 90))); for (let k = 0; k < n; k++) { const lane = k % 2 ? 1 : -1, dir = t.oneway ? t.way || 1 : lane, m = pickCar(++id * 7 + 13, 5, reg.style, reg.id), model = this.cars.models.includes(m.model.id) ? m.model.id : 'sedan'; this.run.push({ t, dir, lat: t.oneway ? (t.hw > 3.6 ? lane * t.hw * 0.46 : 0) : dir * side * t.hw * 0.5, s: t.s0 + ((k + 0.5) / n) * (t.s1 - t.s0), v: 14, top: (t.cls <= 1 ? 21 : 14) * (0.85 + (id % 7) * 0.04), id: model, paint: m.paint }); } } }
  }
  _move(dt) {
    const g = this.g, v = g.driving?.veh, C = this.cars; C.begin(); const ps = this.tube && locate(this.tube, g.fs.x, g.fs.z, this.s);
    for (const c of this.run) {
      let top = c.top; for (const o of this.run) if (o !== c && o.t === c.t && o.dir === c.dir && Math.abs(o.lat - c.lat) < 1.5) { const d = (o.s - c.s) * c.dir; if (d > 0 && d < 30) top = Math.min(top, Math.max(0, o.v + (d - 11) * 0.7)); }
      if (ps && this.tube === c.t && g.fs.y < ps.y + 2.6 && Math.abs(ps.lat - c.lat) < 2.3) { const d = (ps.s - c.s) * c.dir; if (d > 0 && d < 34) top = Math.min(top, Math.max(0, (v ? Math.max(0, v.v) : 0) * 0.9 + (d - 9) * 0.7)); }
      c.v += Math.max(-7 * dt, Math.min(3 * dt, top - c.v)); c.s += c.v * c.dir * dt; if (c.s > c.t.s1) c.s = c.t.s0; else if (c.s < c.t.s0) c.s = c.t.s1; const q = at(c.t, c.s); c.x = q[0] - q[4] * c.lat; c.z = q[2] + q[3] * c.lat; if (Math.hypot(c.x - g.fs.x, c.z - g.fs.z) < 700) C.put(c.id, c.x, q[1] + 0.03, c.z, Math.atan2(q[3] * c.dir, -q[4] * c.dir), c.paint, Math.atan(q[5]) * c.dir);
    }
    C.end();
  }
  update(dt) {
    const g = this.g, away = !!g.space?.active || Math.max(0, g.fs.y) > 2500; this.root.visible = this.cars.root.visible = !away; if (away) return; this.day.value = 1 - 0.86 * g.sky.uniforms.uNight.value; if ((this.t -= dt) <= 0) { this.t = 1.1; this.job ??= this._load(); this._cuts(); if (g.traffic !== this.traffic) this._portals(); } if (this.job) { const end = till(1.5); do { if (this.job.next().done) { this.job = null; break; } } while (performance.now() < end); } this._move(dt);
  }
}
function at(t, s) { let a = 0, b = t.s.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (t.s[m] <= s) a = m; else b = m; } const d = t.s[b] - t.s[a] || 1, u = (s - t.s[a]) / d, dx = t.x[b] - t.x[a], dz = t.z[b] - t.z[a]; return [t.x[a] + dx * u, t.y[a] + (t.y[b] - t.y[a]) * u, t.z[a] + dz * u, dx / d, dz / d, (t.y[b] - t.y[a]) / d]; }
