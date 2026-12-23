// Public transport as people use it: shelters and signs at bus stops, stairs down to the underground, and passengers who wait, get on when the
// bus or train is standing there, and get off again. sim/transit.js places the stops; world/trains.js runs the trains.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { planStops, busLimit, offRoad, routeOf, rush } from '../sim/transit.js';
import { regionAt } from '../data/world-regions.js';
const box = (w, h, d, x, y, z, c) => { const g = new THREE.BoxGeometry(w, h, d).toNonIndexed().translate(x, y, z), k = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([k.r, k.g, k.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g; };
// local axes: -z is the way the bus drives, +x is away from the road
const pole = () => mergeGeometries([box(0.07, 2.7, 0.07, 0, 1.35, 0, 0x5a6268), box(0.05, 0.42, 0.42, 0, 2.62, 0.2, 0x1e64b4), box(0.06, 0.05, 0.3, 0, 2.62, 0.2, 0xf2f2f2), box(0.04, 0.6, 0.36, 0, 1.6, 0.2, 0xe9e7df)]);
const shelter = () => mergeGeometries([box(1.5, 0.09, 3.9, 0.35, 2.42, 2.6, 0x3d464c), ...[0.75, 4.45].map((z) => box(0.07, 2.4, 0.07, 1.02, 1.2, z, 0x3d464c)), box(0.03, 1.8, 3.6, 1.02, 1.35, 2.6, 0x8fb0ba), box(1.2, 1.8, 0.03, 0.42, 1.35, 4.45, 0x8fb0ba), box(0.36, 0.06, 2.3, 0.72, 0.5, 2.6, 0x8a6a44), box(0.05, 0.5, 0.05, 0.72, 0.25, 1.7, 0x3d464c), box(0.05, 0.5, 0.05, 0.72, 0.25, 3.5, 0x3d464c)]);
const stairs = () => mergeGeometries([box(2.2, 0.04, 4.4, 0, 0.03, 0, 0x14161a), ...[0, 1, 2, 3, 4].map((k) => box(1.9, 0.02, 0.24, 0, 0.055, 1.9 - k * 0.42, [0x8f8d86, 0x6e6c67, 0x4e4d49, 0x33322f, 0x201f1e][k])), ...[-1, 1].flatMap((s) => [box(0.16, 0.5, 4.6, s * 1.15, 0.25, 0, 0x9a978f), box(0.05, 0.06, 4.6, s * 1.15, 1.1, 0, 0x2b5a45), ...[0, 1, 2, 3, 4, 5].map((k) => box(0.04, 0.6, 0.04, s * 1.15, 0.8, -2.2 + k * 0.88, 0x2b5a45))]), box(2.4, 0.5, 0.16, 0, 0.25, -2.25, 0x9a978f), box(2.3, 0.06, 0.05, 0, 1.1, -2.25, 0x2b5a45), ...[-1, 1].flatMap((s) => [box(0.09, 2.7, 0.09, s * 1.15, 1.35, 2.25, 0x2b5a45), box(0.3, 0.3, 0.3, s * 1.15, 2.8, 2.25, 0xf4efd8)])]);

export class Transit {
  constructor(g, { low = false } = {}) {
    this.g = g; this.low = low; this.stops = []; this.doors = []; this.wait = []; this.t = 0; this.root = new THREE.Group(); this.root.name = 'Transit'; g.scene.add(this.root); this.o = new THREE.Object3D(); this.signs = []; const m = new THREE.MeshLambertMaterial({ vertexColors: true }), M = (geo, n) => { const i = new THREE.InstancedMesh(geo, m, n); i.count = 0; i.frustumCulled = false; i.castShadow = !low; i.receiveShadow = true; this.root.add(i); return i; };
    this.pole = M(pole(), 48); this.shelter = M(shelter(), 48); this.stairs = M(stairs(), 12); this.max = low ? 12 : 34; this.boarded = 0;
  }
  reset() { this.stops = []; this.doors = []; this.wait = []; this.at = null; for (const m of [this.pole, this.shelter, this.stairs]) m.count = 0; this._signs([]); }
  /** Where a commute can start: [{ x, z, name, kind }]. */
  places() { const out = this.stops.map((q) => (q.place ??= { x: q.x, z: q.z, name: q.name || 'the bus stop', kind: 'bus', q })); for (const d of this.doors) out.push((d.place ??= { x: d.x, z: d.z, name: d.name, kind: 'metro' })); for (const p of this.g.trains?.plats ?? []) out.push((p.place ??= { x: p.mid[0], z: p.mid[2], name: p.name, kind: p.kind === 4 ? 'tram' : 'train', p })); return out; }
  _plan() {
    const g = this.g, f = g.fs, T = g.traffic, ll = g.frame.toLL(f.x, f.z), reg = regionAt(ll.lat, ll.lon), B = g.buildings, mapped = [], sts = [], seen = new Set(), gy = (x, z) => g.terrain.surfaceAt(x, z), clear = (x, z) => B.containsAt(x, gy(x, z) + 1.2, z) < 0;
    for (const r of g.city.recs.values()) { if (!r.b || Math.hypot(r.b.cx - f.x, r.b.cz - f.z) > 520 + r.b.r) continue; mapped.push(...(r.tile.stops ?? [])); for (const q of r.tile.stations ?? []) if ((q.sub === 'subway' || q.sub === 'station') && !seen.has(q.name)) { seen.add(q.name); sts.push(q); } }
    const dens = g.populationDensity?.(ll.lat, ll.lon) || 500, side = reg.side ?? 1; this.region = reg; this.stops = planStops(T, mapped, f.x, f.z, { side, cap: this.low ? 20 : 44, urban: dens > 1800, clear }); this.mapped = this.stops.filter((q) => !q.est).length;
    for (const q of this.stops) { q.y = gy(q.x, q.z); q.route = routeOf(T.roadNames?.[T.segPoly[q.v]] ?? '', q.seed); q.sheltered = q.cls <= 4 && q.seed % 3 !== 0; }
    const lines = g.trains?.plats ?? []; this.doors = []; for (const s of sts) { if (this.doors.length >= 12 || Math.hypot(s.x - f.x, s.z - f.z) > 480 || lines.some((p) => p.name === s.name || Math.hypot(p.mid[0] - s.x, p.mid[2] - s.z) < 90)) continue; const e = T.towardRoad?.(s.x, s.z), q = this._door(T, s.x, s.z, side, clear); if (q) this.doors.push({ ...q, y: gy(q.x, q.z), name: s.name }); void e; }
    const O = this.o, put = (mesh, k, q) => { O.position.set(q.x, q.y, q.z); O.rotation.set(0, Math.atan2(-q.hx, -q.hz), 0); O.scale.set(side < 0 && mesh !== this.stairs ? -1 : 1, 1, 1); O.updateMatrix(); mesh.setMatrixAt(k, O.matrix); }; let a = 0, b = 0, c = 0; for (const q of this.stops) { put(this.pole, a++, q); if (q.sheltered) put(this.shelter, b++, q); } for (const q of this.doors) put(this.stairs, c++, q); this.pole.count = a; this.shelter.count = b; this.stairs.count = c; for (const m of [this.pole, this.shelter, this.stairs]) m.instanceMatrix.needsUpdate = true;
    this._signs([...this.doors.map((q) => [q, q.name, true]), ...this.stops.filter((q) => q.d < 160).map((q) => [q, `${q.route}  ${q.name}`, false])].slice(0, this.low ? 5 : 12));
    T.busStops = this.stops; T.stopRoads = new Set(this.stops.map((q) => T.segPoly[q.v])); T.busLimit = (car) => busLimit(this.stops, car, (q) => this._bus(q)); for (const w of this.wait) if (w.goal === 'errand') w.a.v = this._any(T); else if (w.stop) { const n = this.stops.find((q) => Math.hypot(q.x - w.stop.x, q.z - w.stop.z) < 6); if (n) { w.stop = n; w.a.v = n.v; w.a.u = n.u; w.a.dir = n.dir; } else w.goal = 'free'; } else w.a.v = this._any(T);
    this.at = { x: f.x, z: f.z, T, n: mapped.length + lines.length, b: B.count };
  }
  _door(T, x, z, side, clear) { const s = planStops(T, [{ x, z, name: '' }], x, z, { side, R: 60, cap: 1, urban: false }); let q = s[0]; if (!q) return null; for (const k of [0, 6, -6, 12, -12]) { const X = q.x + q.hx * k, Z = q.z + q.hz * k; if (offRoad(T, X, Z, 1.4) && [-2, 2].every((b) => offRoad(T, X + q.hx * b, Z + q.hz * b, 1) && clear(X + q.hx * b, Z + q.hz * b))) return { ...q, x: X, z: Z }; } return null; }
  _signs(list) {
    for (const s of this.signs) { this.root.remove(s); s.material.map.dispose(); s.material.dispose(); s.geometry.dispose(); } this.signs = []; if (typeof document === 'undefined') return;
    for (const [q, text, metro] of list) { if (!text.trim()) continue; const c = document.createElement('canvas'); c.width = 384; c.height = 64; const x = c.getContext('2d'); x.fillStyle = metro ? '#153d2f' : '#1e64b4'; x.fillRect(0, 0, 384, 64); x.fillStyle = '#fff'; let f = 36; do x.font = `600 ${f}px system-ui, sans-serif`; while (x.measureText(text).width > 364 && (f -= 2) > 11); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 192, 34); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      const w = metro ? 2.5 : 1.5, m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 6), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide, color: 0xdadada })), back = metro ? 2.25 : 0.9; m.position.set(q.x - q.hx * back, q.y + (metro ? 2.35 : 2.62), q.z - q.hz * back); m.rotation.y = metro ? Math.atan2(-q.hx, -q.hz) : Math.atan2(-q.hx, -q.hz) + Math.PI / 2; this.root.add(m); this.signs.push(m); }
  }

  /** Someone who walked here to catch a ride: true if they wait now. */
  join(a, place) { if (!place?.kind || place.kind === 'metro' || this.wait.length >= this.max) return false; a.dest = null; if (place.q && this.stops.includes(place.q)) this._stand({ a, stop: place.q }); else if (place.p && this.g.trains.plats.includes(place.p)) this._stand({ a, plat: place.p }); else return false; return true; }
  _stand(w) {
    const a = w.a, r = (k) => { const s = Math.sin(a.id * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s); }; a.wait = true; a.speed = 0; a.panicT = 0;
    if (w.stop) { const q = w.stop, e = (this.region?.side ?? 1), s = 1 + r(1) * 3.6, l = -0.55 + r(2) * 1.1; w.x = q.x - q.hx * s - q.hz * e * l; w.z = q.z - q.hz * s + q.hx * e * l; w.y = this.g.terrain.surfaceAt(w.x, w.z) + 0.035; const j = r(4) - 0.5; w.fx = q.hz * e + q.hx * j; w.fz = -q.hx * e + q.hz * j; } // look at the road, or for the bus
    else { const p = w.plat, at = p.at((r(1) - 0.5) * 1.5 * p.hl, p.z0 + 1 + r(2) * Math.max(0.1, p.z1 - p.z0 - 1.6)); [w.x, w.y, w.z] = at; w.y += p.h; const o = p.at((r(1) - 0.5) * 1.5 * p.hl, 0); w.fx = o[0] - at[0]; w.fz = o[2] - at[2]; }
    const L = Math.hypot(w.fx, w.fz) || 1; w.fx /= L; w.fz /= L; w.goal = 'wait'; w.at = performance.now(); if (!w.walkIn) { a.x = w.x; a.z = w.z; a.y = w.y; a.hx = w.fx; a.hz = w.fz; } this.wait.push(w); if (!this.g.traffic.peds.includes(a)) this.g.traffic.peds.push(a);
  }
  _any(T) { for (const l of T.pedGrid.values()) return l[0]; return 0; } // someone on a platform still needs a street to belong to
  _new(v) { const T = this.g.traffic; if (v == null) { if (!T.pedGrid.size) return null; v = this._any(T); } const a = T.spawn('ped', v); this.g.town?.people.bind(a); a.dest = null; return a; }
  /** A bus has pulled up: some get on, some get off. */
  _bus(q) { let n = 0; for (const w of this.wait) if (w.stop === q && w.goal === 'wait' && n < 6) { w.goal = 'board'; w.tx = q.kx - q.hx * 1.2; w.tz = q.kz - q.hz * 1.2; w.delay = n++ * 0.9; } const f = this.g.fs; if (Math.hypot(q.x - f.x, q.z - f.z) < 150) for (let k = 0; k < 1 + (q.seed + Math.floor(performance.now() / 1000)) % 3; k++) this._off({ stop: q, x: q.kx, z: q.kz, y: q.y + 0.035, delay: 0.6 + k * 1.1 }); }
  _off(o) { if (this.wait.length >= this.max + 8) return; const a = this._new(o.stop?.v); if (!a) return; a.wait = true; a.hidden = true; a.x = o.x; a.z = o.z; a.y = o.y; a.speed = 0; this.wait.push({ a, ...o, goal: o.plat ? 'leave' : 'free' }); this.g.traffic.peds.push(a); }
  /** Someone with a job to do on foot: starts at `from`, walks the points, then leaves. arrive(i) is told at each. */
  errand(v, from, path, y, delay = 0, pace = 1.5, arrive = null) { const a = this._new(v); if (!a) return null; a.wait = true; a.hidden = true; a.x = from[0]; a.z = from[1]; a.y = y; a.speed = 0; const w = { a, goal: 'errand', path, i: 0, y, delay, pace, arrive }; this.wait.push(w); this.g.traffic.peds.push(a); return w; }
  _people(dt) {
    const g = this.g, f = g.fs, T = g.traffic, hour = g.clock.hour, on = new Set(T.peds), near = (x, z) => Math.hypot(x - f.x, z - f.z), rm = (w) => { const i = T.peds.indexOf(w.a); if (i >= 0) T.peds.splice(i, 1); if (w.a.citizen) w.a.citizen.ped = null; w.done = true; };
    for (const w of this.wait) {
      const a = w.a; if (!on.has(a) || a.dead || a.rag || a.detached) { a.wait = false; w.done = true; continue; } if (a.panicT > 0) { w.done = true; a.wait = false; if (w.plat || w.goal === 'leave') rm(w); /* off the street anyway */ else T._place(a, a.v, a.u, a.dir); continue; } if (near(a.x, a.z) > 190) { rm(w); continue; }
      a.talkT > 0 && (a.talkT -= dt); if (w.delay > 0) { w.delay -= dt; continue; } a.hidden = false; const go = (x, z, y, v = 1.35) => { const dx = x - a.x, dz = z - a.z, d = Math.hypot(dx, dz); if (d < v * dt + 0.05) { a.x = x; a.z = z; a.y = y; a.speed = 0; return true; } a.hx = dx / d; a.hz = dz / d; a.x += a.hx * v * dt; a.z += a.hz * v * dt; a.y += (y - a.y) * Math.min(1, dt * 5); a.speed = v; return false; };
      if (w.goal === 'wait') { if (go(w.x, w.z, w.y)) { a.hx = w.fx; a.hz = w.fz; } if (performance.now() - w.at > 240000) w.goal = w.stop ? 'free' : 'leave'; }
      else if (w.goal === 'board') { if (go(w.tx, w.tz, w.ty ?? a.y, 1.5)) { this.boarded++; rm(w); } }
      else if (w.goal === 'errand') { const q = w.path[w.i]; if (!q) rm(w); else if (go(q[0], q[1], w.y, w.pace)) { w.arrive?.(w.i); w.i++; w.delay = 0.9; } }
      else if (w.goal === 'leave') { const e = w.plat.at(w.plat.hl * (a.id % 2 ? 0.96 : -0.96), w.plat.z1 - 0.6); if (go(e[0], e[2], e[1] + w.plat.h)) rm(w); }
      else { const q = w.stop; if (go(q.x + q.hx * 1.5, q.z + q.hz * 1.5, q.y + 0.035)) { a.wait = false; w.done = true; { a.v = q.v; a.u = q.u; a.dir = q.dir; a.side = Math.abs(a.side || 1) * (this.region?.side ?? 1) * 1; T._place(a, a.v, a.u, a.dir); } } }
    }
    if (this.wait.some((w) => w.done)) this.wait = this.wait.filter((w) => !w.done);
    for (const t of g.trains?.rail.trains ?? []) if (t.dwell > 0 && t.done && t.called !== t.done) { t.called = t.done; const p = g.trains.plats.find((p) => p.q === t.done && p.line === t.line); if (!p || near(p.mid[0], p.mid[2]) > 190) continue; let n = 0; for (const w of this.wait) if (w.plat === p && w.goal === 'wait') { w.goal = 'board'; const d = p.at(this._along(p, w), p.z0 - 0.5); w.tx = d[0]; w.tz = d[2]; w.ty = d[1] + p.h; w.delay = 1 + (n++ % 5) * 0.5; } for (let k = 0; k < 2 + (t.id % 4); k++) { const d = p.at((k / 5 - 0.4) * p.hl * 1.5, p.z0 + 0.2); this._off({ plat: p, x: d[0], z: d[2], y: d[1] + p.h, delay: 0.5 + k * 0.5 }); } }
    if ((this.nt = (this.nt ?? 0) - dt) > 0 || this.wait.length >= this.max) return; this.nt = 0.7; const r = rush(hour), dens = Math.min(1, (g.populationDensity?.(...Object.values(g.frame.toLL(f.x, f.z))) || 800) / 9000), pick = []; // top up the nearest stops and platforms, a person at a time
    for (const q of this.stops) if (near(q.x, q.z) < 130) pick.push([q, null, Math.round((0.5 + 4.5 * dens) * r + (q.seed % 100) / 100 - 0.4)]); for (const p of g.trains?.plats ?? []) if (near(p.mid[0], p.mid[2]) < 150) pick.push([null, p, Math.round((2 + 12 * dens) * r)]);
    for (const [q, p, n] of pick) { if (this.wait.filter((w) => (q ? w.stop === q : w.plat === p) && w.goal === 'wait').length >= n) continue; const a = this._new(q?.v); if (a) this._stand({ a, stop: q, plat: p }); break; }
    const d = this.doors[Math.floor(performance.now() / 900) % (this.doors.length || 1)]; if (d?.v != null && near(d.x, d.z) < 140 && Math.random() < r * 0.7 && T.peds.length < T.maxPeds) { const a = T.spawn('ped', d.v); T._place(a, d.v, d.u, d.dir); g.town?.people.bind(a); T.peds.push(a); } // up the stairs
  }
  update(dt) {
    const g = this.g, f = g.fs, above = g.camera.position.y - g.terrain.surfaceAt(f.x, f.z), show = !g.space?.active && !g.underwater?.active && !g.interior?.active && !g.tunnels?.under && above < 500 && !!g.traffic; this.root.visible = show; if (!show || Math.hypot(f.vx, f.vz) > 260) return;
    if ((this.t -= dt) <= 0) { this.t = 1.3; const a = this.at; if (!a || a.T !== g.traffic || Math.hypot(a.x - f.x, a.z - f.z) > 130 || a.b !== g.buildings.count && performance.now() - this.when > 5000) { this._plan(); this.when = performance.now(); } } this._people(dt);
  }
  /** How far along the platform someone stands. */
  _along(p, w) { const a = p.at(-p.hl, 0), b = p.at(p.hl, 0), dx = b[0] - a[0], dz = b[2] - a[2], q = dx * dx + dz * dz || 1; return -p.hl + 2 * p.hl * Math.max(0, Math.min(1, ((w.x - a[0]) * dx + (w.z - a[2]) * dz) / q)); }
}
