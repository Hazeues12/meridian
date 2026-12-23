// Parked cars (sim/parking.js says where). Most are light copies drawn together; the few beside you are real cars, so you can get in one and drive off,
// lift it or wreck it, and its space stays empty.
import * as THREE from 'three';
import { LiteCars, LITE } from './lite-cars.js';
import { CAR_MODELS, pickCar } from './cars.js';
import { kerbSpaces, lotSpaces, kerbShare, lotShare } from '../sim/parking.js';
import { regionAt } from '../data/world-regions.js';
import { surfaceTriangles, roadLift } from './surface-mesh.js';
import { NEAR_SURFACE_STEP } from './terrain.js';
import { cutGround } from './ground-cut.js';
export class Parking {
  constructor(g, { low = false } = {}) {
    this.g = g; this.low = low; this.cap = low ? 130 : 420; this.R = low ? 150 : 270; this.cars = new LiteCars(g.scene, { cap: low ? 34 : 110 }); this.real = new Map(); this.gone = new Set(); this.list = []; this.t = 0;
    this.paint = new THREE.Mesh(new THREE.BufferGeometry(), cutGround(new THREE.MeshLambertMaterial({ color: 0xc9cac4, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }))); this.paint.name = 'Parking bays'; this.paint.frustumCulled = false; g.scene.add(this.paint);
  }
  reset() { this.list = []; this.at = null; this.real.clear(); this.gone.clear(); this.cars.begin(); this.cars.end(); this.paint.visible = false; }
  _plan() {
    const g = this.g, f = g.fs, T = g.traffic, ll = g.frame.toLL(f.x, f.z), reg = regionAt(ll.lat, ll.lon), B = g.buildings, ground = (x, z) => g.terrain.surfaceAt(x, z), hour = g.clock.hour, dens = g.populationDensity?.(ll.lat, ll.lon) || 800;
    const clear = (x, z) => { const y = ground(x, z) + 1; return [[0, 0], [1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6]].every(([a, b]) => B.containsAt(x + a, y, z + b) < 0) && g.tunnels?.cutAt(x, z) == null; };
    const aisles = []; for (const r of g.city.recs.values()) { const a = r.tile.arrays; if (!a.r_rail || !r.b || Math.hypot(r.b.cx - f.x, r.b.cz - f.z) > this.R + r.b.r) continue; for (let p = 0; p < a.r_class.length; p++) if (a.r_rail[p] & 128 && !a.r_flag[p]) { const l = []; for (let v = a.r_vstart[p]; v < a.r_vstart[p + 1]; v++) l.push({ x: a.r_v[2 * v], z: a.r_v[2 * v + 1] }); if (l.some((q) => Math.hypot(q.x - f.x, q.z - f.z) < this.R + 60)) aisles.push(l); } }
    const lot = lotSpaces(aisles, f.x, f.z, this.R, lotShare(hour), clear, Math.round(this.cap * 0.55)), kerb = kerbSpaces(T, f.x, f.z, this.R, kerbShare(dens, reg.id, hour), reg.side ?? 1, this.cap - lot.spaces.length).filter((q) => clear(q.x, q.z));
    this.list = [...lot.spaces, ...kerb]; for (const q of this.list) { const m = pickCar(q.seed % 99991, 5, reg.style, reg.id); q.id = LITE.includes(m.model.id) ? m.model.id : 'sedan'; q.paint = m.paint; q.y = ground(q.x, q.z) + (q.lot ? 0.1 : roadLift(q.cls)); const h = ground(q.x + q.hx * 1.4, q.z + q.hz * 1.4) - ground(q.x - q.hx * 1.4, q.z - q.hz * 1.4); q.pitch = Math.atan(h / 2.8); }
    const pos = []; for (const [a, b, c, d] of lot.lines) { const L = Math.hypot(c - a, d - b), nx = (-(d - b) / L) * 0.055, nz = ((c - a) / L) * 0.055; surfaceTriangles([[a + nx, b + nz], [c + nx, d + nz], [c - nx, d - nz], [a - nx, b - nz]], NEAR_SURFACE_STEP, (...pts) => { for (const [x, z] of pts) pos.push(x, ground(x, z) + roadLift(6) + 0.03, z); }); }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.computeVertexNormals(); this.paint.geometry.dispose(); this.paint.geometry = G; this.bays = lot.lines.length / 2; this.at = { x: f.x, z: f.z, T, hour, n: aisles.length, r: g.city.renderVersion };
  }
  _draw() { const C = this.cars; C.begin(); for (const q of this.list) if (!this.gone.has(q.seed) && !this.real.has(q.seed)) C.put(q.id, q.x, q.y, q.z, Math.atan2(q.hx, -q.hz), q.paint, q.pitch); C.end(); }
  /** Real cars for the spaces beside the hero, light ones again once he leaves them alone. */
  _swap() {
    const g = this.g, f = g.fs, T = g.traffic, on = new Set(T.cars); let n = 0, changed = false;
    for (const [k, a] of this.real) { const moved = a.detached || a.dead || a.driven || Math.hypot(a.x - a.home.x, a.z - a.home.z) > 1; if (moved) { this.gone.add(k); this.real.delete(k); } else if (!on.has(a) || Math.hypot(a.x - f.x, a.z - f.z) > 38) { const i = T.cars.indexOf(a); if (i >= 0) T.cars.splice(i, 1); if (a.body) { g.physics.remove(a.body); a.body = null; } this.real.delete(k); changed = true; } else n++; }
    if (f.y - g.terrain.surfaceAt(f.x, f.z) < 30) for (const q of this.list) { if (n >= (this.low ? 6 : 12)) break; if (this.real.has(q.seed) || this.gone.has(q.seed) || Math.hypot(q.x - f.x, q.z - f.z) > 24) continue;
      const a = { id: -(q.seed % 1e9) - 10, x: q.x, y: q.y + 0.75, z: q.z, hx: q.hx, hz: q.hz, kind: 'car', speed: 0, occupants: 0, deadT: 0, yard: true, parked: true, base: 0, target: 0, stopT: 1e9, v: 0, detached: false, home: { x: q.x, z: q.z }, car: { model: CAR_MODELS.find((m) => m.id === q.id), paint: q.paint } }; T.cars.push(a); this.real.set(q.seed, a); n++; changed = true; }
    if (this.gone.size > 400) this.gone.delete(this.gone.values().next().value); return changed;
  }
  update(dt) {
    const g = this.g, f = g.fs, above = g.camera.position.y - g.terrain.surfaceAt(f.x, f.z), show = !g.space?.active && !g.underwater?.active && !g.interior?.active && above < 420 && !g.tunnels?.under && !!g.traffic; this.cars.root.visible = show; this.paint.visible = show && this.bays > 0; if (!show) return;
    if ((this.t -= dt) > 0) return; this.t = 0.3; const a = this.at, V = g.city.renderVersion; if (Math.hypot(f.vx, f.vz) > 260) return; let draw = false;
    if (!a || a.T !== g.traffic || Math.hypot(f.x - a.x, f.z - a.z) > 70 || Math.abs(a.hour - g.clock.hour) > 1.2 || (a.r !== V && performance.now() - (this.when ?? 0) > 3000)) { this._plan(); this.when = performance.now(); draw = true; } if (this._swap()) draw = true; if (draw || this.shown !== this.gone.size) { this.shown = this.gone.size; this._draw(); }
  }
}
