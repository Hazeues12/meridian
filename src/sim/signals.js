// Traffic lights. Where the real signals are mapped (data/street-data.js) those junctions get them; in other built-up places the game
// puts them where two busy streets cross. Cars stop at red, people wait at the kerb. Pure simulation: world/signal-view.js draws it.
import { until as till } from '../core/allowance.js';
const CYCLE = [24, 3, 2, 19, 3, 2], TOTAL = CYCLE.reduce((a, b) => a + b, 0); // main green, amber, all red, side green, amber, all red
const HALF = { 1: 7, 2: 5.5, 3: 4.5, 4: 3.6, 5: 3, 7: 1.8 };
const CELL = 64, R = 460;
const h2 = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };

/** Colours for the main street and the side street, t seconds into this junction's cycle. */
export function phase(t) {
  t = ((t % TOTAL) + TOTAL) % TOTAL; let k = 0; while (t >= CYCLE[k]) t -= CYCLE[k++];
  return [['green', 'red'], ['amber', 'red'], ['red', 'red'], ['red', 'green'], ['red', 'amber'], ['red', 'red']][k];
}

export class Signals {
  /** real(x, z, r): mapped signal points; urban(x, z): is this built-up? */
  constructor({ real = () => [], urban = () => true } = {}) { this.real = real; this.urban = urban; this.t = 0; this.list = []; this.grid = new Map(); this.at = null; this.version = 0; }
  reset() { this.job = null; this.list = []; this.grid.clear(); this.at = null; this.version++; }
  colours(j) { return phase(this.t + j.offset); }
  /** Which of the two streets a heading belongs to: 0 = main, 1 = side. */
  group(j, hx, hz) { return Math.abs(hx * j.ax + hz * j.az) > 0.7071 ? 0 : 1; }

  update(dt, T, hero, stamp = 0) {
    this.t += dt;
    if (this.job) this._work(); const a = this.at; if (a && a.T === T && a.stamp === stamp && Math.hypot(hero.x - a.x, hero.z - a.z) < 150) return;
    this.at = { T, stamp, x: hero.x, z: hero.z }; this.job = this._build(T, { x: hero.x, z: hero.z }); if (!this.list.length) while (!this.job.next().done); this._work();
  }
  /** The lights that stand keep working until the new set is known. */
  _work() { if (!this.job) return; const end = till(1); do { if (this.job.next().done) { this.job = null; break; } } while (performance.now() < end); }

  *_build(T, hero) {
    const { rv, cls, ends, grid, segPoly } = T, nodes = new Map(), g0 = 128;
    for (let gx = Math.floor((hero.x - R) / g0); gx <= Math.floor((hero.x + R) / g0); gx++) { yield; for (let gz = Math.floor((hero.z - R) / g0); gz <= Math.floor((hero.z + R) / g0); gz++) for (const v of grid.get(gx * 65537 + gz) || []) for (const q of [v, v + 1]) {
      const x = rv[2 * q], z = rv[2 * q + 1], key = T._key(x, z); if (nodes.has(key)) continue; nodes.set(key, null);
      const arms = []; for (const o of ends.get(key) || []) {
        const c = cls[o.p]; if (c > 5 || c < 1) continue; if (T.layer?.[o.p] || (T.lifted ? T.lifted(o.p, o.point ?? o.v) : T.flags?.[o.p]) || T.drive?.[o.p] === 0) continue; // bridges and tunnels cross without meeting
        const s = o.dir > 0 ? o.v : o.v + 1, e = o.dir > 0 ? o.v + 1 : o.v, dx = rv[2 * e] - rv[2 * s], dz = rv[2 * e + 1] - rv[2 * s + 1], L = Math.hypot(dx, dz); if (L < 0.5) continue;
        if (arms.some((m) => m.x * dx / L + m.z * dz / L > 0.94)) continue;
        const way = T.dir?.[o.p] || 0, form=T.form?.[o.p]??0, lanes=T.lanes?.[o.p]??0;
        const half=lanes?Math.min(16,(lanes*3.3+(form===1?2.4:.7))*.5):form===3?2.8:form===1&&way?6.9:(c===1?8:c===4?3.75:HALF[c]??3);
        arms.push({ x: dx / L, z: dz / L, c, half: HALF[c] ?? 3, paintHalf:half, lanes, inbound: !way || way !== o.dir, ox:rv[2*s], oz:rv[2*s+1], length:L, walkable:!!T.foot?.[o.p] && form!==3 && (T.surface?.[o.p]??0)!==2, oneway:!!way });
      }
      if (arms.length >= 3) nodes.set(key, { x, z, arms });
    } }
    let step = 0;
    // one signal per crossing: a divided road has two or four nodes a few metres apart
    const all = [...nodes.values()].filter(Boolean), used = new Set(), J = [];
    for (const n of all) { if (used.has(n)) continue; if (++step % 12 === 0) yield; const grp = all.filter((m) => !used.has(m) && Math.hypot(m.x - n.x, m.z - n.z) < 26); for (const m of grp) used.add(m);
      const arms = []; for (const m of grp) for (const q of m.arms) if (!arms.some((p) => p.x * q.x + p.z * q.z > 0.9)) arms.push(q);
      if (arms.length >= 3) J.push({ x: grp.reduce((s, m) => s + m.x, 0) / grp.length, z: grp.reduce((s, m) => s + m.z, 0) / grp.length, arms, spread: Math.max(...grp.map((m) => Math.hypot(m.x - n.x, m.z - n.z))) }); }
    yield; const pts = this.real(hero.x, hero.z, R + 40), mapped = pts.length > 0; this.mapped = mapped;
    yield; const at = new Map(), cellOf = (x, z) => Math.floor(x / 64) * 65537 + Math.floor(z / 64), list = []; for (const p of pts) { const k = cellOf(p[0], p[1]); (at.get(k) ?? at.set(k, []).get(k)).push(p); }
    const marked = (x, z, r) => { const c = Math.ceil(r / 64); for (let i = -c; i <= c; i++) for (let k = -c; k <= c; k++) for (const p of at.get(cellOf(x + i * 64, z + k * 64)) ?? []) if (Math.hypot(p[0] - x, p[1] - z) < r) return true; return false; };
    for (const j of J) { if (++step % 4 === 0) yield;
      if (mapped) { if (!marked(j.x, j.z, 27 + j.spread * 0.5)) continue; }
      else { const busy = j.arms.filter((a) => a.c <= 3 && a.c > 1).length, mid = j.arms.filter((a) => a.c <= 4 && a.c > 1).length; if (!(busy >= 2 && mid >= 3 && this.urban(j.x, j.z))) continue; }
      const main = j.arms.reduce((b, a) => (a.c < b.c ? a : b)), wide = Math.max(...j.arms.map((a) => a.half));
      list.push({ x: j.x, z: j.z, arms: j.arms, ax: main.x, az: main.z, r: wide + 3 + j.spread * 0.5, offset: h2(Math.round(j.x / 9), Math.round(j.z / 9)) * TOTAL });
    }
    this.list = list;
    this.grid.clear(); for (const j of this.list) { const k = Math.floor(j.x / CELL) * 65537 + Math.floor(j.z / CELL); (this.grid.get(k) || this.grid.set(k, []).get(k)).push(j); }
    this.version++;
  }

  /** The fastest this car or person may go because of the light ahead (Infinity: nothing to stop for). */
  limit(a, fence = null) {
    if (fence) fence.distance = Infinity;
    const gx = Math.floor(a.x / CELL), gz = Math.floor(a.z / CELL), ped = a.kind === 'ped'; let out = Infinity;
    for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) for (const j of this.grid.get((gx + i) * 65537 + gz + k) || []) {
      const dx = j.x - a.x, dz = j.z - a.z, ahead = dx * a.hx + dz * a.hz, side = Math.abs(dx * -a.hz + dz * a.hx), d = ahead - j.r;
      if (ped) { if (d < -0.6 || d > 1.6 || side > j.r + 5) continue; if (this.colours(j)[this.group(j, a.hx, a.hz)] !== 'green') { out = 0; if (fence && d >= 0) fence.distance = Math.min(fence.distance, d); } continue; }
      if (d < -1 || d > 34 || side > j.r + 1) continue; // past the line, too far, or on another street
      const c = this.colours(j)[this.group(j, a.hx, a.hz)]; if (c === 'green' || (c === 'amber' && d < a.speed * 0.9)) continue;
      out = Math.min(out, d < 1.2 ? 0 : Math.max(0.8, (d - 1) * 0.7));
      // Braking alone can cross the stop line on the frame the light turns red
      // or the actor streams in. Fence this step at the actual stop line.
      if (fence) fence.distance = Math.min(fence.distance, Math.max(0, d - 0.4));
    }
    return out;
  }
}
