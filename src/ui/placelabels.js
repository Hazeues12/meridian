// Names of cities, towns and villages floating over them once you are high enough to look down on a map: villages low down, only big cities from
// the edge of space. Names come from the map tiles under you (world/terrain.js collects them) and, from very high, the world's largest cities.
import { behind } from '../core/depth.js';
import * as THREE from 'three';
import { CURV } from '../world/terrain.js';
const RANK = { city: 0, borough: 1, town: 1, suburb: 2, village: 3, hamlet: 4 }, PX = [15, 13, 12, 11, 10.5];
/** Which kinds of place get a name at this height, and how far away. Pure, for tests. */
export function labelReach(alt) { return alt < 450 ? null : alt < 2500 ? { rank: 3, far: 9000 + alt * 4 } : alt < 9000 ? { rank: alt < 5000 ? 2 : 1, far: 34000 } : alt < 45000 ? { rank: 1, far: 120000 } : { rank: 0, far: 1.4e6 }; }
/** Most important first, never two on top of each other. list: [{ x, y, rank, w }] in screen pixels. Pure, for tests. */
export function pickLabels(list, max) { const out = []; for (const a of [...list].sort((p, q) => p.rank - q.rank || q.pop - p.pop || p.d - q.d)) { if (out.length >= max) break; if (out.some((b) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 + 8 && Math.abs(a.y - b.y) < 24)) continue; out.push(a); } return out; }
export class PlaceLabels {
  constructor(g, touch) {
    this.g = g; this.max = touch ? 9 : 16; this.t = 0; this.shown = []; this.v = new THREE.Vector3(); this.el = document.createElement('div'); this.el.id = 'mplaces'; this.el.setAttribute('aria-hidden', 'true');
    this.el.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:45;overflow:hidden;font:600 13px system-ui,sans-serif;color:#fff;text-shadow:0 0 3px #000,0 1px 4px #000'; document.body.append(this.el);
    this.pool = Array.from({ length: this.max }, () => { const d = document.createElement('div'); d.style.cssText = 'position:absolute;left:0;top:0;white-space:nowrap;opacity:0;transition:opacity .3s'; this.el.append(d); return d; });
  }
  _project(p) { // screen position, or null when behind or off screen
    const c = this.g.camera, dx = p.wx - c.position.x, dz = p.wz - c.position.z, v = this.v.set(p.wx, p.y - (dx * dx + dz * dz) * CURV, p.wz).project(c); if (behind(c, v) || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1) return null;
    return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight];
  }
  update(dt) {
    const g = this.g, fs = g.fs, alt = g.camera.position.y, reach = g.space?.active || g.underwater?.active || g.interior?.active || g.ui?.open || g.ui?.hudOn === false || g.state.flags.placeNames === false ? null : labelReach(alt - Math.max(0, g.terrain.groundAt(fs.x, fs.z)));
    if (!reach) { if (this.shown.length) { this.shown = []; for (const d of this.pool) d.style.opacity = 0; } return; }
    if ((this.t -= dt) <= 0) {
      this.t = 0.6; const seen = new Set(), list = [], offer = (name, rank, pop, x, z) => { if (rank > reach.rank || seen.has(name)) return; const d = Math.hypot(x - fs.x, z - fs.z); if (d > reach.far) return; const p = { name, rank, pop, wx: x, wz: z, d, y: 0 }, s = this._project(p); if (!s || s[1] < 70) return; seen.add(name); list.push(Object.assign(p, { x: s[0], y0: s[1], w: name.length * PX[rank] * 0.56, sy: s[1] })); };
      if (alt > 9000) for (const c of g.packs.world.header.cities) { if (alt > 45000 && c.pop < 1e5) continue; const q = g.frame.toLocal(c.lat, c.lon); offer(c.name, 0, c.pop, q.x, q.z); }
      if (alt < 45000) for (const p of g.terrain.placeNames()) offer(p.name, RANK[p.cls] ?? 4, 0, p.x, p.z);
      const flat = list.map((p) => ({ ...p, y: p.sy })); this.shown = pickLabels(flat, this.max).map((p) => ({ ...p, y: d3(g, p, alt) }));
      this.pool.forEach((d, i) => { const p = this.shown[i]; d.style.opacity = p ? 1 : 0; if (p) { if (d.textContent !== p.name) d.textContent = p.name; d.style.fontSize = PX[p.rank] + 'px'; } });
    }
    this.shown.forEach((p, i) => { const s = this._project(p); this.pool[i].style.transform = s ? `translate(${s[0].toFixed(1)}px,${s[1].toFixed(1)}px) translate(-50%,-50%)` : 'translate(-999px,0)'; });
  }
}
const d3 = (g, p, alt) => (p.d < 60000 ? Math.max(0, g.terrain.groundAt(p.wx, p.wz)) : 0) + Math.min(400, alt * 0.03);
