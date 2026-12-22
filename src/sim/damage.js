import {signedArea} from '../data/building-rings.js';
// Damage rules (pure). Buildings have hit points scaled by volume; the model tracks per-building hp lazily so 188k buildings cost nothing until hit.
export const thresholds = { burning: 0.5, collapsed: 0 };

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** hp after taking dmg through armor (0..1 = fraction absorbed). Never below 0, never above the starting hp. */
export function applyDamage(hp, dmg, armor = 0) {
  const a = clamp(Number.isFinite(armor) ? armor : 0, 0, 1);
  const d = Math.max(0, Number.isFinite(dmg) ? dmg : 0) * (1 - a);
  return Math.max(0, Math.min(hp, hp - d));
}

/** Tougher with height x footprint. A corner shop (8 m, 120 m2) is ~560 hp; the Empire State Building is ~85,000. */
export function buildingHp(h, area) {
  const hh = Math.max(3, Number.isFinite(h) ? h : 3), aa = Math.max(20, Number.isFinite(area) ? area : 20);
  return Math.round(300 + hh * Math.sqrt(aa) * 4.8 + hh * aa * 0.02);
}

/** Heat received by a target `distance` m from the beam centre over `seconds` (falls off with distance squared). */
export function heatDose(distance, seconds) {
  const d = Math.max(0, distance), s = Math.max(0, seconds);
  return s / (1 + (d / 6) ** 2);
}

export function footprintArea(index, i) {
  let a = 0; const o = index.vo[i], n = index.vn[i], xz = index.xz;
  for (let j = 0; j < n; j++) { const k = (j + 1) % n; a += xz[2 * (o + j)] * xz[2 * (o + k) + 1] - xz[2 * (o + k)] * xz[2 * (o + j) + 1]; }
  return Math.max(0,Math.abs(a)/2-(index.courtyards?.get(i)??[]).reduce((sum,r)=>sum+Math.abs(signedArea(r)),0));
}

/** Per-building hit points on top of a BuildingIndex. `onCollapse(info)` is called once per building. */
export class DamageModel {
  constructor(index, onCollapse = () => {}) {
    this.index = index; this.onCollapse = onCollapse;
    this.hp = new Map(); this.max = new Map(); this.burning = new Set(); this.collapsed = new Set();
  }
  maxHp(i) { let m = this.max.get(i); if (m === undefined) { m = buildingHp(this.index.top[i] - this.index.base[i], footprintArea(this.index, i)); this.max.set(i, m); } return m; }
  /** Forget damage for slots that are being freed (their tile unloaded), so reused slots start healthy. */
  forget(start, n) { for (let i = start; i < start + n; i++) { this.hp.delete(i); this.max.delete(i); this.burning.delete(i); this.collapsed.delete(i); } }
  clear() { this.hp.clear(); this.max.clear(); this.burning.clear(); this.collapsed.clear(); }
  hpOf(i) { return this.hp.has(i) ? this.hp.get(i) : this.maxHp(i); }
  /** Returns 'ok' | 'burning' | 'collapsed' (or 'gone' if already collapsed). */
  /** opts.fire = false: structural damage only (impacts crack buildings, they don't set them alight). */
  damage(i, amount, point = null, opts = null) {
    if (!this.index.alive[i] || this.collapsed.has(i)) return 'gone';
    const max = this.maxHp(i), hp = applyDamage(this.hpOf(i), amount, 0);
    this.hp.set(i, hp);
    if (hp <= max * thresholds.collapsed) { this.collapse(i, point, opts?.push); return 'collapsed'; }
    if (hp <= max * thresholds.burning && opts?.fire !== false) { this.burning.add(i); return 'burning'; }
    return 'ok';
  }
  collapse(i, point = null, push = null) {
    if (this.collapsed.has(i) || !this.index.alive[i]) return false;
    this.collapsed.add(i); this.burning.delete(i); this.hp.set(i, 0);
    const bb = this.index.bb, cx = (bb[4 * i] + bb[4 * i + 2]) / 2, cz = (bb[4 * i + 1] + bb[4 * i + 3]) / 2;
    const info = { id: i, x: cx, z: cz, base: this.index.base[i], top: this.index.top[i], h: this.index.top[i] - this.index.base[i], area: footprintArea(this.index, i), point, push };
    this.onCollapse(info); // the callback hides the mesh and kills the index entry
    return true;
  }
}
