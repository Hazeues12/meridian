// The moment between a bridge breaking and a bridge falling. A long span that loses its support hangs and sags for some seconds. Get under it and
// grab: you hold it up while the cars and people on it get off. Heat vision (or whatever your hero shoots) on the two glowing seams welds it back.
// Let go, run out of energy or run out of time, and it comes down. A bridge that did fall is rebuilt from both ends by crews (rebuilt() below).
import * as THREE from 'three';
import { TOUCH } from '../core/device.js';
import { inZone } from './bridge-break.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const HANG_MIN = 18; // half length in metres: shorter pieces just fall
/** Seconds a span hangs by itself: longer ones give a little more warning. */
export const hangTime = (hl) => clamp(13 + hl * 0.05, 13, 32);
/** How far the deck has sagged, 0 at the ends and 1 in the middle. s from -hl to hl. */
export const sagShape = (s, hl) => { const u = clamp(s / hl, -1, 1); return (1 - u * u) ** 2 * 0.75 + (1 - Math.abs(u)) * 0.25; };
/** Share of a fallen stretch that crews have rebuilt after ms: a footbridge in minutes, a kilometre of deck in a few hours. */
export const rebuilt = (ms, hl) => clamp((ms / 1000 - 90) / (420 + hl * 18), 0, 1);
/** Does a ray pass within r metres of a point ahead of it? Returns the miss distance or null. */
export function aimsAt(eye, dir, p, r) { const x = p[0] - eye[0], y = p[1] - eye[1], z = p[2] - eye[2], t = x * dir[0] + y * dir[1] + z * dir[2]; if (t < 0) return null; const d = Math.hypot(x - dir[0] * t, y - dir[1] * t, z - dir[2] * t); return d <= Math.max(r, t * 0.035) ? d : null; }

export class BridgeHold {
  constructor(B, zone, name) {
    const g = this.g = B.g; this.B = B; this.q = zone; this.name = name; this.left = this.total = hangTime(zone.hl); this.sag = 0; this.v = 0; this.t = 0; this.held = false; this.done = null; this.max = clamp(zone.hl * 0.05, 1.2, 9); this.pieces = [];
    const at = (s) => [zone.x + zone.ux * s, this.deck(s), zone.z + zone.uz * s]; this.welds = [-1, 1].map((e) => ({ s: e * zone.hl * 0.985, p: 0, at: at(e * zone.hl * 0.985) })); this.root = new THREE.Group(); g.scene.add(this.root);
    for (const w of this.welds) { w.mat = new THREE.MeshBasicMaterial({ color: 0xff7a2a, transparent: true, opacity: 0.9, depthTest: false, fog: false }); const m = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, zone.hw * 2), w.mat); m.position.set(...w.at); m.rotation.y = -Math.atan2(zone.uz, zone.ux); m.renderOrder = 5; w.mesh = m; this.root.add(m); }
    this.panel = document.createElement('div'); this.panel.setAttribute('role', 'status'); this.panel.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);z-index:52;max-width:min(88vw,420px);padding:7px 12px;border-radius:12px;background:rgba(40,12,6,.82);border:1px solid #ff7a2a;color:#fff;font:600 13px/1.35 system-ui,sans-serif;text-align:center;pointer-events:none'; document.body.append(this.panel);
    for (const a of this.riders()) a.evac = true; this.say(`${name || 'The bridge'} is giving way. Fly under it and hold it up.`, 5);
  }
  say(t, s) { this.g.ui?.toast?.(t, s); }
  /** Height of the drawn deck at s, from the pieces themselves. */
  deck(s) { let y = null, d = 1e9; for (const p of this.pieces) if (!p.cable && Math.abs(p.s - s) < d) { d = Math.abs(p.s - s); y = p.y0; } return y ?? this.y ?? (this.q.y0 + this.q.y1) / 2; }
  add(p) { p.hang = this; p.y0 = p.grp.position.y; this.pieces.push(p); }
  settle() { let best = null; for (const w of this.welds) { w.at[1] = this.g._deck?.(w.at[0], w.at[2], 1e4, -100) ?? this.deck(w.s); w.mesh.position.y = w.at[1]; best = w.at[1]; } this.y = best ?? this.y; }
  riders() { const T = this.g.traffic, out = []; for (const l of [T.cars, T.peds]) for (const a of l) if (!a.gone && !a.dead && !a.rag && !a.detached && inZone(this.q, a.x, a.z, a.y + 0.5, 1)) out.push(a); return out; }
  along(x, z) { return (x - this.q.x) * this.q.ux + (z - this.q.z) * this.q.uz; }
  /** Can the hero take hold from here: under the deck, or right at it. */
  reach(fs) { const s = this.along(fs.x, fs.z), y = this.deck(s) - this.sag * sagShape(s, this.q.hl); return inZone(this.q, fs.x, fs.z, null, 9) && fs.y < y + 7 && fs.y > y - 45 ? { s, y } : null; }
  grab(fs) { const r = this.reach(fs); if (!r) return false; this.held = true; this.s = clamp(r.s, -this.q.hl * 0.8, this.q.hl * 0.8); this.say(this.q.hl > 60 ? 'You have it. Hold on while they get off.' : 'You have it.', 3); this.g.bus.emit('bridge:held', { name: this.name }); return true; }
  release() { this.held = false; this.left = Math.min(this.left, 5); }
  /** Heat or any beam aimed at a seam welds it. Returns the point hit, or null. */
  weld(eye, dir, amount) {
    let best = null, bd = 1e9; const n = Math.max(6, this.q.hw); for (const w of this.welds) { if (w.p >= 1) continue; for (const k of [-0.7, 0, 0.7]) { const p = [w.at[0] - this.q.uz * n * k, w.at[1] - 0.6, w.at[2] + this.q.ux * n * k], d = aimsAt(eye, dir, p, 5); if (d !== null && d < bd) { bd = d; best = [w, p]; } } } if (!best) return null;
    const [w, p] = best; if (this.held) { w.p = Math.min(1, w.p + amount / 4.5); if (w.p >= 1) { this.g.fx.emit('spark', p, 40, [0, 4, 0], 6); this.say(this.welds.every((q) => q.p >= 1) ? 'Both seams hold.' : 'One seam welded. Now the other end.', 3); } } else this.left += amount * 0.35; // welding alone only buys time
    this.g.fx.emit('spark', p, 3, [0, 3, 0], 3); return p;
  }
  update(dt) {
    const g = this.g, fs = g.fs, q = this.q; this.t += dt; const on = this.riders(); this.on = 0; for (const a of [...g.traffic.cars, ...g.traffic.peds]) if (a.evac && !on.includes(a)) a.evac = false; for (const a of on) if (a.evac) this.on++; // traffic waiting at the edge is not on it
    if (this.held) {
      const y = this.deck(this.s) - this.sag * sagShape(this.s, q.hl), hero = g.state.hero; fs.mode = 'fly'; const want = [q.x + q.ux * this.s, y - 2.6, q.z + q.uz * this.s], k = Math.min(1, dt * 7); fs.x += (want[0] - fs.x) * k; fs.y += (want[1] - fs.y) * k; fs.z += (want[2] - fs.z) * k; fs.vx = fs.vy = fs.vz = 0;
      hero.energy -= (1.1 + q.hl * 0.006) * dt; if (hero.energy <= 0) { hero.energy = 0; this.say('Your strength gives out.', 3); this.release(); } this.v += (-this.sag * 5 - this.v * 3) * dt;
      if (this.welds.every((w) => w.p >= 1)) return (this.done = 'saved'); // a weld holds even with people still on it
    } else { this.left -= dt; const u = 1 - clamp(this.left / this.total, 0, 1); this.v += ((this.max * (0.28 * Math.min(1, this.t / 1.5) + 0.72 * u * u) - this.sag) * 6 - this.v * 2) * dt; if (Math.random() < dt * (1 + u * 5)) { const s = (Math.random() * 2 - 1) * q.hl; g.fx.emit(Math.random() < 0.5 ? 'dust' : 'spark', [q.x + q.ux * s, this.deck(s) - 2, q.z + q.uz * s], 6, [0, -2, 0], 3); } if (this.left <= 0) return (this.done = 'fell'); }
    this.sag = Math.max(0, this.sag + this.v * dt); const shake = this.held ? 0.02 : 0.05 * Math.min(1, this.t);
    for (const p of this.pieces) { const f = sagShape(p.s, q.hl), e = 2, d = (sagShape(p.s + e, q.hl) - sagShape(p.s - e, q.hl)) / (2 * e) * this.sag; p.grp.position.y = p.y0 - this.sag * f + Math.sin(this.t * 23 + p.s) * shake * f; p.grp.quaternion.setFromAxisAngle(this.ax ??= new THREE.Vector3(-q.uz, 0, q.ux), Math.atan(d)); }
    for (const a of on) a.y -= this.sag * sagShape(this.along(a.x, a.z), q.hl); // whoever is on it goes down with it (traffic sets their height afresh each frame)
    for (const w of this.welds) { w.mat.color.setHex(w.p >= 1 ? 0x7dffb0 : 0xff7a2a); w.mat.opacity = w.p >= 1 ? 0.35 : 0.55 + 0.4 * Math.sin(this.t * 7); w.mesh.scale.set(1 + (1 - w.p) * 0.8, 1, 1); }
    if ((this.pt = (this.pt ?? 0) - dt) <= 0) { this.pt = 0.25; const cars = on.filter((a) => a.evac && a.kind === 'car').length, folk = this.on - cars, still = this.on ? `${cars} ${cars === 1 ? 'car' : 'cars'}${folk ? `, ${folk} on foot` : ''} still on it` : 'Everyone is off', pct = this.welds.map((w) => Math.round(w.p * 100) + '%').join(' · '), G = TOUCH ? 'Grab / throw' : 'Q';
      this.panel.textContent = this.held ? `Holding ${this.name || 'the bridge'}. ${still}. Aim your beam at the glowing seam at each end: ${pct}. ${G} lets go.` : `${this.name || 'Bridge'} giving way: ${Math.max(0, Math.ceil(this.left))} s. ${still}. ${this.reach(fs) ? `Press ${G} to hold it up.` : 'Get under the deck.'}`; this.panel.style.top = TOUCH && innerHeight > innerWidth ? '46%' : '120px'; this.panel.hidden = !!g.ui?.open || Math.hypot(fs.x - q.x, fs.z - q.z) > q.hl + 1500; }
    return null;
  }
  end() { this.panel.remove(); g0(this.root); this.g.scene.remove(this.root); for (const l of [this.g.traffic.cars, this.g.traffic.peds]) for (const a of l) a.evac = false; for (const p of this.pieces) p.hang = null; }
}
const g0 = (r) => { for (const m of r.children) { m.geometry.dispose(); m.material.dispose(); } };

/** Cranes where crews are closing the gap: two per broken stretch, at the ends that are growing. */
export function craneGeometry() {
  const p = [], c = [], box = (x, y, z, w, h, d, col) => { const g = new THREE.BoxGeometry(w, h, d).toNonIndexed().translate(x, y, z), P = g.attributes.position.array, C = new THREE.Color(col); for (let i = 0; i < P.length; i += 3) { p.push(P[i], P[i + 1], P[i + 2]); c.push(C.r, C.g, C.b); } g.dispose(); };
  box(0, 0.5, 0, 4.4, 1, 3.4, 0x33373b); box(0, 1.9, 0, 3.6, 1.8, 2.6, 0xe0a81c); box(1.1, 3.2, 0.7, 1.2, 1.1, 1.1, 0x2b3a44); box(-1.4, 3.1, 0, 1.2, 1.0, 2.2, 0x55595c); const g = new THREE.BoxGeometry(18, 0.7, 0.7).toNonIndexed().rotateZ(0.62).translate(7.6, 8, 0), P = g.attributes.position.array, C = new THREE.Color(0xe0a81c); for (let i = 0; i < P.length; i += 3) { p.push(P[i], P[i + 1], P[i + 2]); c.push(C.r, C.g, C.b); }
  box(14.8, 9, 0, 0.09, 8, 0.09, 0x222222); box(14.8, 4.7, 0, 3, 0.8, 1.8, 0x8d8a83); for (const z of [-4, 4]) box(-6, 0.5, z, 0.5, 1, 0.5, 0xff6a1a);
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); o.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); o.computeVertexNormals(); return o;
}
