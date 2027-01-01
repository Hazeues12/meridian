// Bridges you can hit, stand against and bring down. Towers, piers and stretches of deck near the hero are solid entries in the building index, so
// fists, heat, thrown cars and shells all reach them. When one gives way, the stretch it held up is cut out of the drawn bridge: those same triangles
// become the pieces that fall, cables whip loose, and whoever was on it goes down too. Broken stretches are remembered,
// and crews rebuild them from both ends (bridge-hold.js has the timing, and the moment before a long span falls, when it can still be held up).
import * as THREE from 'three';
import { halfWidth } from './citygeo.js';
import { BridgeWires } from './bridge-wires.js';
import { BridgeHold, HANG_MIN, craneGeometry, rebuilt } from './bridge-hold.js';

const REACH = 620, CAP = 300, PANEL = 20, G = 9.81, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Is a point in a zone? A zone is a box lying along the bridge: middle x z, direction ux uz, half length hl, half width hw, heights y0 to y1. */
export const inZone = (q, x, z, y = null, pad = 0) => { const dx = x - q.x, dz = z - q.z; return Math.abs(dx * q.ux + dz * q.uz) <= q.hl + pad && Math.abs(dz * q.ux - dx * q.uz) <= q.hw + pad && (y === null || (y >= q.y0 && y <= q.y1)); };

/** Which stretch comes down with a part. el: { role, s, site, x, z, ux, uz, len, w, y } ; returns zones [{ s0, s1 } along the site] or the part's own stretch. */
export function failure(el) {
  const r = el.site?.r, own = { x: el.x, z: el.z, ux: el.ux, uz: el.uz, hl: el.len / 2 + 0.1, hw: el.w + 1.2, y0: el.y - 3.4, y1: el.y + 3.4 }; if (!r) return el.role === 'pier' ? { ...own, hl: 40, y0: el.y - 3.4 } : own;
  const S = r.span, half = S / 2, at = (a, b, up) => { const m = el.site.at((a + b) / 2), t = el.site; return { x: m[0], z: m[2], ux: t.ux, uz: t.uz, hl: Math.abs(b - a) / 2, hw: t.hw + Math.max(3, S / 60), y0: m[1] - (r.kind === 'arch' ? S * 0.6 + 20 : Math.max(14, S * 0.05)), y1: m[1] + up }; }, tall = Math.max(30, S * 0.45);
  if (el.role === 'tower') { const e = Math.sign(el.s) || 1; if (r.kind === 'suspension') { const side = clamp(Math.min(S * 0.42, (r.len - S) / 2), S * 0.12, S * 0.5); return e < 0 ? at(-half - side, half * 0.985, tall) : at(-half * 0.985, half + side, tall); }
    if (r.kind === 'cable') return at(el.s - S * 0.48, el.s + S * 0.48, tall); if (r.kind === 'cantilever') return e < 0 ? at(-half - S * 0.4, half * 0.2, tall) : at(-half * 0.2, half + S * 0.4, tall); return at(-half, half, tall); }
  if (Math.abs(el.s) < half && ['through', 'arch', 'truss', 'swing', 'cantilever', 'lift', 'covered'].includes(r.kind) && S > 20) return at(-half, half, tall); // one broken member and the whole span goes
  if (r.kind === 'viaduct' || (r.kind === 'arch' && S < 46)) own.y0 = el.y - 70; // stone comes down to the ground
  return own;
}

export class BridgeBreak {
  constructor(g) { this.g = g; this.root = new THREE.Group(); this.root.name = 'Falling bridge'; g.scene.add(this.root); this.els = new Map(); this.blk = null; this.hurt = new Map(); this.pieces = []; this.zones = []; this.t = 0; this.v = new THREE.Vector3(); this.q = new THREE.Quaternion(); g.state.bridges ||= [];
    g.city.onCell = (rec) => { for (const z of this.zones) this._cut(rec, z); };
    g.bus.on('building:collapsed', (e) => { for (const [id, s] of [['golden-gate-n', 1], ['golden-gate-s', -1]]) if (g.landmarks?.live.get(id)?.ids.has(e.id)) this._landmarkTower(s, e); }); }
  reset() { if (this.hold) { this.hold.end(); this.hold = null; } if (this.blk && this.g.buildings.blocks.has(this.blk)) this.g.buildings.removeBlock(this.blk); this.blk = null; this.els.clear(); this.hurt.clear(); this.gate = null; this.waiting = []; for (const p of this.pieces) this._drop(p); this.pieces = []; this.at = null; this._load(); }
  owns(i) { return this.els.has(i); }
  _load() { const f = this.g.frame, now = Date.now(); this.g.state.bridges = this.g.state.bridges.filter((z) => rebuilt(now - z.t, z.hl0 ?? z.hl) < 1); this.zones = this.g.state.bridges.map((z) => { const p = f.toLocal(z.lat, z.lon), hl0 = z.hl0 ?? z.hl; return { ...z, x: p.x, z: p.z, hl0, hl: hl0 * (1 - rebuilt(now - z.t, hl0)), save: z }; }).filter((z) => Math.hypot(z.x, z.z) < 60000); this._shut(); }
  /** Close broken stretches to traffic. */
  _shut() { const T = this.g.traffic; this.shutFor = T; if (!T) return; const s = new Set(); if (this.zones.length) for (let p = 0; p < T.cls.length; p++) { if (!T.flags?.[p]) continue; for (let v = T.vs[p]; v + 1 < T.vs[p + 1]; v++) { const x = (T.rv[2 * v] + T.rv[2 * v + 2]) / 2, z = (T.rv[2 * v + 1] + T.rv[2 * v + 3]) / 2, y = T.roadY ? (T.roadY[v] + T.roadY[v + 1]) / 2 : null; if (this.zones.some((q) => inZone(q, x, z, y, 2))) s.add(v); } } T.shut = s.size ? s : null; }
  broken(x, z, y) { for (const q of this.zones) if (!q.hang && inZone(q, x, z, y)) return true; return false; }

  /** Crews close the gap from both ends: the broken stretch gets shorter, and the bridge there is drawn whole again. */
  _repair() {
    const g = this.g, now = Date.now(); let near = null, nd = 700; for (const q of [...this.zones]) { if (q.hang) continue; const hl0 = q.hl0 ?? q.hl, done = rebuilt(now - q.t, hl0), hl = hl0 * (1 - done), d = Math.hypot(q.x - g.fs.x, q.z - g.fs.z) - hl0; if (d < nd) { nd = d; near = [q, done]; }
      if (q.hl - hl > Math.max(2.5, hl0 * 0.04) || done >= 1) { q.hl = hl; if (done >= 1) { this._forget(q); if (d < 3000) g.ui?.toast?.(`${q.name || 'The bridge'} is open again.`, 5); g.bus.emit('bridge:repaired', { name: q.name }); } this._redraw(q, hl0); this._shut(); this.at = null; } }
    this._cranes(); if (near && now - (this.toldRepair ?? 0) > 9e4 && near[1] > 0) { this.toldRepair = now; g.ui?.toast?.(`Crews are rebuilding ${near[0].name || 'this bridge'}: ${Math.round(near[1] * 100)}%.`, 4); }
  }
  _forget(q) { this.zones = this.zones.filter((z) => z !== q); this.g.state.bridges = this.g.state.bridges.filter((z) => z !== q.save); }
  _redraw(q, hl) { for (const [k, r] of this.g.city.recs) if (r.b && q.x + hl + 60 > r.b.x0 && q.x - hl - 60 < r.b.x1 && q.z + hl + 60 > r.b.z0 && q.z - hl - 60 < r.b.z1) this.g.city.markDirty(k); }
  _cranes() {
    const want = []; for (const q of this.zones) if (!q.hang && Date.now() - q.t > 9e4 && Math.hypot(q.x - this.g.fs.x, q.z - this.g.fs.z) < 1800) for (const e of [-1, 1]) want.push([q.x + q.ux * e * (q.hl + 7), (q.deck ?? q.y1 - 4) + 0.1, q.z + q.uz * e * (q.hl + 7), Math.atan2(-q.uz * -e, q.ux * -e)]);
    this.craneMesh ??= (() => { const m = new THREE.InstancedMesh(craneGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true }), 24); m.frustumCulled = false; m.name = 'Repair cranes'; this.root.add(m); return m; })(); const o = this.o ??= new THREE.Object3D(); want.length = Math.min(24, want.length); want.forEach((w, i) => { o.position.set(w[0], w[1], w[2]); o.rotation.set(0, w[3], 0); o.updateMatrix(); this.craneMesh.setMatrixAt(i, o.matrix); }); this.craneMesh.count = want.length; this.craneMesh.instanceMatrix.needsUpdate = true;
  }
  /** Now and then a ship, a lorry fire or plain old age gets a real bridge near you. Rare on purpose; force for tests and the rehearsal button. */
  trouble(force = false) {
    const g = this.g; if (this.hold || g.space?.active || g.underwater?.active || g.interior?.active || (!force && (g.director?.active?.length || Math.random() > 0.035))) return false; let best = null, bd = 900;
    for (const e of this.els.values()) { if (e.role === 'tower' || !g.buildings.alive[e.i]) continue; const f = failure(e); if (f.hl < HANG_MIN + 6 || f.hl > 330) continue; const d = Math.hypot(e.x - g.fs.x, e.z - g.fs.z); if (d > 40 && d < bd) { bd = d; best = e; } } if (!best) return false;
    const over = g.env.waterColumn?.(best.x, best.z), why = over ? 'A barge has hit' : 'A truck fire has weakened'; this._fail(failure(best), best, [best.x, best.y - 2, best.z], [0, 0, 0]); if (this.hold) this.hold.left = this.hold.total = this.hold.total + 22; g.ui?.toast?.(`${why} ${best.site?.r.name || 'a bridge'} near you. It is giving way.`, 6); return true;
  }
  /** Grab under a sagging span takes hold of it (true when the press was used). */
  brace(fs) { const h = this.hold; if (!h || h.done) return false; if (h.held) { h.release(); return true; } return h.grab(fs); }
  weld(eye, dir, amount) { return this.hold && !this.hold.done ? this.hold.weld(eye, dir, amount) : null; }
  _hold(dt) {
    const h = this.hold, g = this.g, q = h.q, out = h.update(dt); if (!out) return; this.hold = null; h.end(); q.hang = false;
    if (out === 'saved') { if (h.held) { g.fs.y -= 5; g.fs.mode = 'fly'; } this.zones = this.zones.filter((z) => z !== q); this._redraw(q, q.hl); this._shut(); this.at = null; for (const p of h.pieces) { p.grp.position.y = p.y0; p.grp.quaternion.identity(); p.rest = true; p.gone = 3; } g.ui?.toast?.(`${h.name || 'The bridge'} is saved. The road is open.`, 6); g.bus.emit('bridge:saved', { name: h.name, metres: Math.round(q.hl * 2), pos: [q.x, h.y ?? 0, q.z] }); return; }
    for (const p of h.pieces) p.delay = Math.random() * 0.25 + Math.abs(p.s) / 90; this._down(q, h.info, 0);
  }

  update(dt) { (this.wires ??= new BridgeWires(this.g)).update();
    const g = this.g, fs = g.fs; if (this.hold) this._hold(Math.min(dt, 0.05)); if (this.shutFor !== g.traffic) this._shut(); if ((this.rt = (this.rt ?? 0) - dt) <= 0) { this.rt = 5; if (!g.space?.active) this._repair(); if ((this.tt = (this.tt ?? 0) + 1) % 12 === 0) this.trouble(); } if (this.pieces.length) this._fall(Math.min(dt, 0.05));
    this.t -= dt; if (this.t > 0 || g.space?.active) return; this.t = 0.8; let stamp = 0; for (const r of g.city.recs.values()) if (r.cell && Math.hypot(r.b.cx - fs.x, r.b.cz - fs.z) < REACH + r.b.r) stamp += (r.cell.stamp ??= ++this.n || (this.n = 1)) * 7 + (r.cell.detail ? 3 : 1);
    const a = this.at; if (a && a.stamp === stamp && Math.hypot(fs.x - a.x, fs.z - a.z) < 170) return; this.at = { stamp, x: fs.x, z: fs.z }; this._solids();
  }

  /** Make what is near the hero solid. */
  _solids() {
    const g = this.g, I = g.buildings, fs = g.fs, list = [], D = g.damage; if (this.blk) { for (const [i, e] of this.els) if (D.hp.has(i)) this.hurt.set(e.key, D.hp.get(i) / Math.max(1, D.maxHp(i))); D.forget(this.blk.start, this.blk.n); if (I.blocks.has(this.blk)) I.removeBlock(this.blk); this.blk = null; } this.els.clear();
    const add = (e) => { const d = Math.hypot(e.x - fs.x, e.z - fs.z); if (d < REACH + (e.role === 'tower' ? 500 : 0) && !this.zones.some((q) => inZone(q, e.x, e.z, clamp(e.y, q.y0, q.y1), -0.5) && e.y > q.y0 - 1)) { e.d = e.role === 'tower' ? d * 0.3 : d; e.key = e.role + Math.round(e.x) + ',' + Math.round(e.z); list.push(e); } };
    for (const rec of g.city.recs.values()) { const c = rec.cell; if (!c || Math.hypot(rec.b.cx - fs.x, rec.b.cz - fs.z) > REACH + rec.b.r + 500) continue; for (const s of c.solids ?? []) add({ ...s }); for (const p of c.piers ?? []) add({ role: 'pier', x: p[0], z: p[1], bot: p[2], y: p[3], top: p[3] - 0.6, ux: p[4], uz: p[5], w: p[6], len: 2.2, a: 1.6, b: p[6] * 0.8 });
      for (const ch of rec.bridges ?? []) { if (ch.cls === 9 && ch.len < 40) continue; const n = ch.ids.length, w = halfWidth(rec.tile.arrays, ch.poly), N = Math.max(1, Math.round(ch.len / PANEL)); let k = 0; const on = (s) => { while (k < n - 2 && ch.s[k + 1] < s) k++; const t = (s - ch.s[k]) / Math.max(1e-6, ch.s[k + 1] - ch.s[k]); return [ch.xz[2 * k] + (ch.xz[2 * k + 2] - ch.xz[2 * k]) * t, ch.y[k] + (ch.y[k + 1] - ch.y[k]) * t, ch.xz[2 * k + 1] + (ch.xz[2 * k + 3] - ch.xz[2 * k + 1]) * t]; };
        let A = on(0); for (let i = 1; i <= N; i++) { const B = on(ch.len * i / N), len = Math.hypot(B[0] - A[0], B[2] - A[2]), x = (A[0] + B[0]) / 2, z = (A[2] + B[2]) / 2, y = (A[1] + B[1]) / 2; if (len > 2 && Math.hypot(x - fs.x, z - fs.z) < REACH && y - g.terrain.groundAt(x, z) > 2.6) { const ux = (B[0] - A[0]) / len, uz = (B[2] - A[2]) / len; let site = null, s = 0; for (const q of c.works ?? []) { const m = q.at(0), dx = x - m[0], dz = z - m[2], t = dx * q.ux + dz * q.uz; if (Math.abs(t) < q.r.len / 2 + 5 && Math.abs(dz * q.ux - dx * q.uz) < q.hw + 4) { site = q; s = t; } } add({ role: 'deck', x, z, ux, uz, len, w, y, a: len / 2, b: w + 0.2, top: Math.min(A[1], B[1]) - 0.14, bot: Math.min(A[1], B[1]) - 1.7, site, s }); } A = B; } } }
    for (const e of list) if (e.role === 'tower') { const i = I.containsAt(e.x, e.y + 1, e.z), rec = i >= 0 ? g.city._recOf(i) : null; if (rec) { (rec.quiet ??= new Set()).add(i); I.kill(i); g.city.hide(i, false); g.city._dropRubble(i); } } // gone from the solid world too, or fists would meet a tower nobody sees; the map drew this tower as a building
    for (const rec of g.city.recs.values()) for (const q of rec.cell?.works ?? []) if (/Golden Gate/.test(q.r.name) && Math.hypot(q.r.x - fs.x, q.r.z - fs.z) < 3000) { const own = new Set(['golden-gate-n', 'golden-gate-s'].flatMap((id) => [...(g.landmarks?.live.get(id)?.ids.keys() ?? [])])); if (own.size) for (const S of [-1, 1]) { const t = q.at(S * q.r.span / 2), hide = []; I.queryRadius(t[0], t[2], 48, (i) => { const r = own.has(i) ? null : g.city._recOf(i); if (!r || I.top[i] < 14) return; const x = (I.bb[4 * i] + I.bb[4 * i + 2]) / 2 - t[0], z = (I.bb[4 * i + 1] + I.bb[4 * i + 3]) / 2 - t[2]; if (Math.abs(x * q.ux + z * q.uz) < 30 && Math.abs(z * q.ux - x * q.uz) < q.hw + 18) hide.push([i, r]); }); for (const [i, r] of hide) { (r.quiet ??= new Set()).add(i); I.kill(i); g.city.hide(i, false); g.city._dropRubble(i); } } }
    if (!list.length) return; list.sort((p, q) => p.d - q.d); list.length = Math.min(list.length, CAP); const arr = { b_anchor: [], b_v: [], b_n: [], b_h: [], b_minh: [], b_col: [] }, dm = (v) => Math.round(v * 10);
    for (const e of list) { let X = dm(e.x), Z = dm(e.z); arr.b_anchor.push(X, Z); for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const x = dm(e.x + e.ux * e.a * i - e.uz * e.b * j), z = dm(e.z + e.uz * e.a * i + e.ux * e.b * j); arr.b_v.push(x - X, z - Z); X = x; Z = z; } arr.b_n.push(4); arr.b_h.push(10); arr.b_minh.push(1); arr.b_col.push(0x9a968c); }
    this.blk = I.addBlock(arr, () => 0); list.forEach((e, k) => { const i = this.blk.start + k; I.bot[i] = e.bot; I.base[i] = e.bot; I.top[i] = e.top; I.hgt[i] = e.top - e.bot; I.minh[i] = 1; e.i = i; this.els.set(i, e); const max = this._hp(e); D.max.set(i, max); if (this.hurt.has(e.key)) D.hp.set(i, max * this.hurt.get(e.key)); });
  }
  _hp(e) { return e.role === 'tower' ? 2600 + (e.top - e.bot) * 26 + e.a * e.b * 40 : e.role === 'pier' ? 1500 + (e.top - e.bot) * 14 : 900 + e.w * 45; }

  /** DamageModel calls this when a solid runs out of strength. True when it was part of a bridge. */
  broke(info) { const e = this.els.get(info.id); if (!e) return false; this.g.buildings.kill(info.id); const push = info.push ?? [0, 0, 0]; if (e.role === 'tower') { for (const [i, q] of this.els) if (q.role === 'tower' && q.site === e.site && Math.abs(q.s - e.s) < 1) this.g.buildings.kill(i); this._topple(e, push); } this._fail(failure(e), e, info.point ?? [e.x, e.y, e.z], push); return true; }
  _landmarkTower(s, e) { for (const rec of this.g.city.recs.values()) for (const q of rec.cell?.works ?? []) if (/Golden Gate/.test(q.r.name)) { const m = q.at(0), S = Math.sign((e.x - m[0]) * q.ux + (e.z - m[2]) * q.uz) || s, D = this.g.damage, I = this.g.buildings, more = new Set(this.g.landmarks.live.get(s > 0 ? 'golden-gate-n' : 'golden-gate-s').ids.keys()); if (this.gate?.has(s)) return; (this.gate ??= new Set()).add(s);
    setTimeout(() => { for (const i of more) if (i !== e.id && I.alive[i]) D.collapse(i, [e.x, m[1], e.z], e.push); }, 0); // both legs and whatever the map drew there
    this._fail(failure({ role: 'tower', site: q, s: S * q.r.span / 2, x: e.x, z: e.z, y: m[1], ux: q.ux, uz: q.uz, w: q.hw, len: 10 }), { site: q, role: 'tower', x: e.x, z: e.z }, [e.x, m[1], e.z], e.push ?? [0, 0, 0]); return; } }

  _fail(zone, e, point, push) {
    const g = this.g, I = g.buildings; if (this.zones.some((q) => q.x === zone.x && q.z === zone.z && q.hl >= zone.hl)) return; const ll = g.frame.toLL(zone.x, zone.z), name = e.site?.r.name, deck = g._deck?.(zone.x, zone.z, 1e4, -100) ?? undefined, rec = { ...zone, lat: ll.lat, lon: ll.lon, t: Date.now(), name, deck };
    if (this.hold && Math.abs((zone.x - this.hold.q.x) * zone.ux + (zone.z - this.hold.q.z) * zone.uz) < zone.hl + this.hold.q.hl) { this.hold.left = 0; this.hold.held = false; } // hit again while it hangs: nothing left to save
    const hang = !this.hold && zone.hl >= HANG_MIN && Math.hypot(zone.x - g.fs.x, zone.z - g.fs.z) < zone.hl + 1400 && !this.noHang; this.zones.push(rec); const H = hang ? new BridgeHold(this, rec, name) : null; if (H) rec.hang = true;
    for (const [i, q] of this.els) if (I.alive[i] && q.role !== 'tower' && inZone(zone, q.x, q.z, q.y, 1)) I.kill(i);
    const from = (point[0] - zone.x) * zone.ux + (point[2] - zone.z) * zone.uz; this.cutting = H; this.tag = rec; for (const r of g.city.recs.values()) this._cut(r, zone, { from, push }); this.tag = this.cutting = null; if (e.role === 'pier') this._column(e, push); this._shut();
    const info = { name, from, point, push, kind: e.site?.r.kind }; g.traffic.panic([zone.x, 0, zone.z], Math.min(420, 90 + zone.hl)); if (H) { this.hold = H; H.info = info; H.settle(); g.fx.emit('dust', point, 30, [0, 3, 0], 8); if (g.heroics) g.heroics.shake = Math.min(2, (g.heroics.shake ?? 0) + 0.8); return; } this._down(rec, info, 1);
  }
  /** It falls: whoever is on it goes too, and the gap is remembered. */
  _down(zone, { name, from, point, push, kind }, wait) {
    const solid = this._solid(zone, from, push, kind, wait);
    const g = this.g, save = { t: Date.now(), lat: zone.lat, lon: zone.lon, ux: zone.ux, uz: zone.uz, hl: zone.hl, hl0: zone.hl, hw: zone.hw, y0: zone.y0, y1: zone.y1, name, deck: zone.deck }; zone.hang = false; zone.t = save.t; zone.hl0 = zone.hl; zone.save = save; g.state.bridges.push(save); if (g.state.bridges.length > 60) g.state.bridges.shift(); this._shut();
    const drop = (list, f) => { for (const a of list) if (!a.gone && !a.dead && !a.rag && inZone(zone, a.x, a.z, a.y + 0.5, 1.5)) (this.waiting ??= []).push({ a, f, t: Math.abs((a.x - zone.x) * zone.ux + (a.z - zone.z) * zone.uz - from) / 70 * wait }); };
    drop(g.traffic.cars, (a) => { const b = g.crowd.ensureBody(a); if (b) { b.pinned = false; b.asleep = false; b.vx = (a.hx || 0) * a.speed; b.vz = (a.hz || 0) * a.speed; b.pitchV = -0.5; } a.detached = true; a.speed = 0; }); drop(g.traffic.peds, (a) => g.crowd.ragdoll(a, [(a.hx || 0) * 1.5, -0.5, (a.hz || 0) * 1.5], a.y));
    const big = zone.hl > 60; g.fx.emit('dust', point, solid ? 7 : 40, [0, solid ? 1 : 3, 0], solid ? 4 : 9); g.fx.emit('spark', point, 24, [0, 5, 0], 5); if (g.heroics) g.heroics.shake = Math.min(2.5, (g.heroics.shake ?? 0) + (big ? 1.6 : 0.5));
    g.bus.emit('building:collapsed', { id: -1, x: zone.x, z: zone.z, base: zone.y0, top: zone.y1, h: big ? 90 : 18, area: 4 * zone.hl * zone.hw, point, push }); g.bus.emit('bridge:broken', { name, metres: Math.round(zone.hl * 2), pos: point });
    if (big || !this.told || performance.now() - this.told > 8000) { this.told = performance.now(); g.ui?.toast?.(big ? `${name || 'The bridge'} is coming down. ${Math.round(zone.hl * 2)} metres of it.` : `Part of ${name ? 'the ' + name.replace(/^The /, '') : 'a bridge'} has fallen. The road is closed.`, 5); }
  }

  /** Take a zone's triangles out of a tile's bridge meshes. With how, they become falling pieces; without, they are simply gone (rebuilt tiles). */
  _cut(rec, q, how = null) {
    const c = rec.cell; if (!c || q.x + q.hl + 60 < rec.b.x0 || q.x - q.hl - 60 > rec.b.x1 || q.z + q.hl + 60 < rec.b.z0 || q.z - q.hl - 60 > rec.b.z1) return; const towers = [...this.els.values()].filter((e) => e.role === 'tower' && this.g.buildings.alive[e.i]), N = clamp(Math.round(q.hl * 2 / 17), 1, 46), bins = new Map(), v = [0, 0, 0];
    for (const [m, kind] of [[c.roads, 0], [c.bridgeWalls, 1], [c.worksMesh, 2]]) { if (!m) continue; const I = m.geometry.index, ix = I.array, P = m.geometry.attributes.position.array, ox = m.position.x, oz = m.position.z; let hit = false;
      for (let t = 0; t < ix.length; t += 3) { const a = ix[t] * 3, b = ix[t + 1] * 3, d = ix[t + 2] * 3; if (a === b && b === d) continue; v[0] = (P[a] + P[b] + P[d]) / 3 + ox; v[1] = (P[a + 1] + P[b + 1] + P[d + 1]) / 3; v[2] = (P[a + 2] + P[b + 2] + P[d + 2]) / 3 + oz; if (!inZone(q, v[0], v[2], v[1])) continue; if (kind === 0 && v[1] - this.g.terrain.groundAt(v[0], v[2]) < 1.2) continue; // the street below stays
        if (kind === 2 && towers.some((e) => v[1] < e.top + 1 && inZone({ ...e, hl: e.a + 1, hw: e.b + 1 }, v[0], v[2]))) continue; // a tower still standing keeps its own steel
        if (how) { const s = (v[0] - q.x) * q.ux + (v[2] - q.z) * q.uz, k = clamp(Math.floor((s + q.hl) / (2 * q.hl) * N), 0, N - 1) * 2 + (kind === 2 && v[1] > (q.y0 + q.y1) / 2 - (q.y1 - q.y0) / 2 + Math.min(18, (q.y1 - q.y0) * 0.6) ? 1 : 0); let l = bins.get(k); if (!l) bins.set(k, (l = [[], [], []])); l[kind].push(ix[t], ix[t + 1], ix[t + 2]); }
        ix[t] = ix[t + 1] = ix[t + 2] = 0; hit = true; } if (hit) I.needsUpdate = true; }
    if (how) for (const [k, l] of bins) this._piece(c, l, q, (Math.floor(k / 2) + 0.5) / N * 2 * q.hl - q.hl, how, k & 1);
  }
  _piece(c, lists, q, s, how, cable) {
    if (this.pieces.length > 110) this._drop(this.pieces.shift()); const grp = new THREE.Group(), centre = [0, 0, 0]; let n = 0, r = 0; const meshes = []; for (const [m, l] of [[c.roads, lists[0]], [c.bridgeWalls, lists[1]], [c.worksMesh, lists[2]]]) { if (!l.length) continue; const A = m.geometry.attributes, at = { position: new Float32Array(l.length * 3) }; l.forEach((v, i) => { for (let k = 0; k < 3; k++) at.position[3 * i + k] = A.position.array[3 * v + k] + (k === 0 ? m.position.x : k === 2 ? m.position.z : 0); }); for (let i = 0; i < l.length; i++) for (let k = 0; k < 3; k++) centre[k] += at.position[3 * i + k]; n += l.length; meshes.push([m, l, at]); }
    if (!n) return; for (let k = 0; k < 3; k++) centre[k] /= n;
    for (const [m, l, at] of meshes) { const g = new THREE.BufferGeometry(), P = at.position; for (let i = 0; i < l.length; i++) { for (let k = 0; k < 3; k++) P[3 * i + k] -= centre[k]; r = Math.max(r, Math.hypot(P[3 * i], P[3 * i + 1], P[3 * i + 2])); } g.setAttribute('position', new THREE.BufferAttribute(P, 3)); for (const name of ['color', 'aRoadPaint']) { const A = m.geometry.attributes[name]; if (!A) continue; const o = new A.array.constructor(l.length * A.itemSize); l.forEach((v, i) => { for (let k = 0; k < A.itemSize; k++) o[A.itemSize * i + k] = A.array[A.itemSize * v + k]; }); g.setAttribute(name, new THREE.BufferAttribute(o, A.itemSize, A.normalized)); } g.computeVertexNormals(); const M = new THREE.Mesh(g, m.material); M.castShadow = true; M.receiveShadow = true; M.frustumCulled = false; M.userData.road = m === c.roads; grp.add(M); }
    grp.position.set(...centre); this.root.add(grp); const h = Math.sin(s * 12.9) * 43758.5, u = h - Math.floor(h), side = u < 0.5 ? -1 : 1; this.pieces.push({ grp, r, delay: Math.abs(s - how.from) / 70 + (cable ? 0 : u * 0.12), v: [how.push[0] * 0.03 + (cable ? (u - 0.5) * 16 : 0), cable ? 3 * u : 0, how.push[2] * 0.03 + (cable ? (u - 0.5) * 11 : 0)], w: [q.uz * side * (0.1 + u * 0.3) + (cable ? u * 0.8 : 0), cable ? (u - 0.5) * 0.9 : 0, -q.ux * side * (0.1 + u * 0.3)], thick: cable ? 0.5 : 1.4, cable, age: 0, s, tag: this.tag }); if (this.cutting) this.cutting.add(this.pieces.at(-1));
  }
  /** The drawn triangles of some pieces, in metres from o, with their paint: what world/ruins.js needs to make them solid. */
  _faces(list, o) {
    const mats = [], faces = [], road = [], v = this.v; for (const p of list) { p.grp.updateMatrixWorld(true); for (const m of p.grp.children) { let k = mats.indexOf(m.material); if (k < 0) k = mats.push(m.material) - 1; const A = m.geometry.attributes, P = A.position, C = A.color, R = A.aRoadPaint;
      for (let t = 0; t + 2 < P.count; t += 3) { const q = []; for (let j = t; j < t + 3; j++) { v.fromBufferAttribute(P, j).applyMatrix4(m.matrixWorld); q.push([v.x - o[0], v.y - o[1], v.z - o[2], C ? C.getX(j) : 1, C ? C.getY(j) : 1, C ? C.getZ(j) : 1, R ? R.getX(j) : 0, R ? R.getY(j) : 0, R ? R.getZ(j) : 0, R ? R.getW(j) : 0]); }
        const [a, b, c] = q, x = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), y = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), z = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), l = Math.hypot(x, y, z); if (l < 1e-7) continue; faces.push({ p: q, n: [x / l, y / l, z / l], m: k }); if (m.userData.road && y / l > 0.7) road.push(...q); } } }
    return { mats, faces, road };
  }
  _take(list) { for (const p of list) this._drop(p); const gone = new Set(list); this.pieces = this.pieces.filter((p) => !gone.has(p)); }
  /** The broken stretch becomes solid matter: it lets go where it was hit, the ends that are still attached swing down and tear, and every part breaks on what it lands on. */
  _solid(q, from, push, kind, wait) {
    const R = this.g.ruins, hung = kind === 'suspension' || kind === 'cable', list = this.pieces.filter((p) => p.tag === q && !(p.cable && hung)); if (!R?.ready || !list.length) return false; // loose cables whip about as before
    const o = [q.x, q.deck ?? list[0].grp.position.y, q.z], { mats, faces, road } = this._faces(list, o), src = road.length > 5 ? road : faces.flatMap((f) => (f.n[1] > 0.7 ? f.p : [])); if (src.length < 6) return false; const low = R.low, hl = q.hl, S = src.map((p) => [p[0] * q.ux + p[2] * q.uz, p[1], Math.abs(p[2] * q.ux - p[0] * q.uz)]);
    const top = (s) => { for (const w of [3, 8, 20, 60, 1e9]) { let y = 0, n = 0; for (const a of S) if (Math.abs(a[0] - s) < w) { y += a[1]; n++; } if (n > 1) return y / n; } return 0; }; let hw = 2; for (const a of S) hw = Math.max(hw, Math.min(a[2], q.hw)); let deep = 1.5; if (kind === 'viaduct' || kind === 'arch' && hl < 24) for (const f of faces) for (const p of f.p) deep = Math.max(deep, Math.min(16, -p[1]));
    const L = Math.max(low ? 34 : 26, (2 * hl) / (low ? 8 : 15)), cut = hl > 13 && Math.abs(from) < hl - 7 ? [-hl, from, hl] : [-hl, hl], ends = [cut[0]]; for (let i = 1; i < cut.length; i++) { const a = cut[i - 1], b = cut[i], n = Math.max(1, Math.round((b - a) / L)); for (let k = 1; k <= n; k++) ends.push(a + ((b - a) * k) / n); }
    ends[0] += 0.3; ends[ends.length - 1] -= 0.3; /* clear of the deck that stays */ const parts = []; for (let i = 0; i + 1 < ends.length; i++) { const a = ends[i], b = ends[i + 1], s = (a + b) / 2, t0 = top(a), t1 = top(b), m = (t0 + t1) / 2, near = Math.max(0, a > from ? a - from : b < from ? from - b : 0), e = i === 0 && !(ends.length === 2 && from < 0) ? -1 : i + 2 === ends.length ? 1 : 0, dip = s > from ? 1 : -1, w = 0.05 * dip, r = b - a; parts.push({ x: q.ux * s, z: q.uz * s, ux: q.ux, uz: q.uz, hl: r / 2, hw, y0: m - deep, y1: m, top0: t0, top1: t1, faces: [], wait: near > 1 ? (near / 70) * Math.max(0.4, wait) : 0, pin: e ? [q.ux * e * hl, (e < 0 ? t0 : t1) - deep / 2, q.uz * e * hl] : null, spin: [-q.uz * w, 0, q.ux * w] }); }
    for (const f of faces) { const s = ((f.p[0][0] + f.p[1][0] + f.p[2][0]) * q.ux + (f.p[0][2] + f.p[1][2] + f.p[2][2]) * q.uz) / 3; let i = 0; while (i + 2 < ends.length && s > ends[i + 1]) i++; parts[i].faces.push(f); }
    if (!R.span({ o, mats, parts, density: 1100, steel: ['truss', 'through', 'cantilever', 'lift', 'swing'].includes(kind) || hung, push })) return false; this._take(list); return true;
  }
  /** A pier or tower goes over as solid matter, hinged at its foot until it leans too far. half: [along, across]. */
  _tip(list, e, half, push) {
    const R = this.g.ruins, w0 = this.g.env.waterColumn?.(e.x, e.z), foot = Math.max(e.bot, w0 ? w0.bed : this.g.terrain.groundAt(e.x, e.z)) + 0.4; e = { ...e, bot: Math.min(foot, e.top - 2) }; const h = e.top - e.bot; if (!R?.ready || !list.length || !(h > 2)) return false; const o = [e.x, e.bot, e.z], { mats, faces } = this._faces(list, o); if (!faces.length) return false; const pl = Math.hypot(push[0], push[2]), d = pl > 5 ? [push[0] / pl, push[2] / pl] : [e.ux, e.uz], w = 0.09 + Math.min(0.25, pl / 700);
    if (!R.span({ o, mats, density: 420, steel: h > 60, kick: { dir: d }, parts: [{ x: 0, z: 0, ux: e.ux, uz: e.uz, hl: half[0], hw: half[1], y0: 0, y1: h, top0: h, top1: h, faces, wait: 0, pin: [-d[0] * half[0] * 0.3, 0.5, -d[1] * half[0] * 0.3], tilt: 0.5, hold: 9, spin: [d[1] * w, 0, -d[0] * w] }] })) return false; this._take(list); return true;
  }
  /** The drawn pier itself, not just the deck it carried. */
  _column(e, push) {
    if (!this.g.ruins?.ready) return; const q = { ...e, hl: e.a + 0.7, hw: e.b + 0.7 }, list = []; for (const rec of this.g.city.recs.values()) { const c = rec.cell; if (!c || q.x + 30 < rec.b.x0 || q.x - 30 > rec.b.x1 || q.z + 30 < rec.b.z0 || q.z - 30 > rec.b.z1) continue; const bins = [[], [], []];
      for (const [m, k] of [[c.bridgeWalls, 1], [c.worksMesh, 2]]) { if (!m) continue; const I = m.geometry.index, ix = I.array, P = m.geometry.attributes.position.array; for (let t = 0; t < ix.length; t += 3) { const a = ix[t] * 3, b = ix[t + 1] * 3, d = ix[t + 2] * 3; if (a === b && b === d) continue; if (![a, b, d].every((v) => P[v + 1] < e.y && inZone(q, P[v] + m.position.x, P[v + 2] + m.position.z))) continue; bins[k].push(ix[t], ix[t + 1], ix[t + 2]); ix[t] = ix[t + 1] = ix[t + 2] = 0; I.needsUpdate = true; } }
      if (bins[1].length || bins[2].length) { const n = this.pieces.length; this._piece(c, bins, q, 0, { from: 0, push: [0, 0, 0] }, 0); list.push(...this.pieces.slice(n)); } }
    if (list.length && !this._tip(list, e, [e.a, e.b], push)) this._take(list);
  }
  /** A tower goes over as one, pivoting at its foot. */
  _topple(e, push) {
    const g = this.g; for (const rec of g.city.recs.values()) { const c = rec.cell, m = c?.worksMesh; if (!m || !(c.solids ?? []).some((s) => Math.abs(s.x - e.x) < 1 && Math.abs(s.z - e.z) < 1)) continue; const I = m.geometry.index, ix = I.array, P = m.geometry.attributes.position.array, l = [], mid = e.site.at(e.s), z = { ...e, x: mid[0], z: mid[2], hl: e.a + 1.2, hw: Math.max(e.site.hw, Math.hypot(e.x - mid[0], e.z - mid[2])) + e.b + 1.6 };
      for (let t = 0; t < ix.length; t += 3) { const a = ix[t] * 3, b = ix[t + 1] * 3, d = ix[t + 2] * 3; if (a === b && b === d) continue; const x = (P[a] + P[b] + P[d]) / 3 + m.position.x, y = (P[a + 1] + P[b + 1] + P[d + 1]) / 3, w = (P[a + 2] + P[b + 2] + P[d + 2]) / 3 + m.position.z; if (inZone(z, x, w)) { l.push(ix[t], ix[t + 1], ix[t + 2]); ix[t] = ix[t + 1] = ix[t + 2] = 0; } }
      if (!l.length) continue; I.needsUpdate = true; const n0 = this.pieces.length; this._piece(c, [[], [], l], { ux: e.ux, uz: e.uz }, 0, { from: 0, push: [0, 0, 0] }, 0); const p = this.pieces.at(-1); if (!p || this.pieces.length === n0) continue; if (this._tip([p], { ...e, x: mid[0], z: mid[2] }, [e.a, Math.hypot(e.x - mid[0], e.z - mid[2]) + e.b], push)) return; const pl = Math.hypot(push[0], push[2]), d = pl > 5 ? [push[0] / pl, push[2] / pl] : [e.ux, e.uz], foot = e.bot, cy = p.grp.position.y - foot; p.grp.position.y = foot; const dx = p.grp.position.x - mid[0], dz = p.grp.position.z - mid[2]; p.grp.position.x = mid[0]; p.grp.position.z = mid[2]; for (const M of p.grp.children) M.geometry.translate(dx, cy, dz); p.topple = { axis: new THREE.Vector3(d[1], 0, -d[0]), a: 0.02, w: 0.05 + Math.min(0.2, pl / 900), H: Math.max(e.top - e.bot, p.r), d }; p.delay = 0; return; }
  }

  _fall(dt) {
    const g = this.g; if (this.waiting?.length) this.waiting = this.waiting.filter((w) => { if ((w.t -= dt) > 0) return true; if (!w.a.gone && !w.a.dead) w.f(w.a); return false; });
    if (this.pieces.some((p) => p.gone)) this.pieces = this.pieces.filter((p) => { if (!p.gone || (p.gone -= dt) > 0) return true; this._drop(p); return false; }); // a saved span's stand-ins, until the real deck is drawn again
    for (const p of this.pieces) { if (p.rest || p.hang) continue; if (p.delay > 0) { p.delay -= dt; continue; } p.age += dt; const o = p.grp.position;
      if (p.topple) { const t = p.topple; t.w += 1.5 * G / t.H * Math.sin(t.a) * dt; t.a += t.w * dt; p.grp.quaternion.setFromAxisAngle(t.axis, t.a); if (t.a >= 1.5) { t.a = 1.5; p.rest = true; for (let k = 1; k < 6; k++) { const s = t.H * k / 6, x = o.x + t.d[0] * s, z = o.z + t.d[1] * s; this._land(p, [x, 0, z], t.w * s, 6); } } continue; }
      const wet = p.wet ? 0.86 : 1; p.v[1] -= G * dt * (p.wet ? 0.35 : 1); for (let k = 0; k < 3; k++) { if (p.wet) { p.v[k] *= Math.exp(-dt * 1.4); p.w[k] *= Math.exp(-dt * 0.8); } } o.x += p.v[0] * dt; o.y += p.v[1] * dt; o.z += p.v[2] * dt; const w = Math.hypot(...p.w); if (w > 1e-4) p.grp.quaternion.premultiply(this.q.setFromAxisAngle(this.v.set(p.w[0] / w, p.w[1] / w, p.w[2] / w), w * dt * wet));
      const col = g.env.waterColumn?.(o.x, o.z), gy = g.terrain.groundAt(o.x, o.z), bed = col ? Math.min(gy, col.bed ?? gy) : gy; if (col && !p.wet && o.y < col.surface + p.thick) { p.wet = true; this._land(p, [o.x, col.surface, o.z], -p.v[1], p.cable ? 3 : 14, true); p.v[1] *= 0.25; }
      if (o.y < bed + p.thick) { o.y = bed + p.thick; if (!p.wet) { this._land(p, [o.x, gy, o.z], -p.v[1], p.cable ? 2 : 10); const e = new THREE.Euler().setFromQuaternion(p.grp.quaternion, 'YXZ'); p.grp.quaternion.setFromEuler(new THREE.Euler(clamp(e.x, -0.32, 0.32), e.y, clamp(e.z, -0.32, 0.32), 'YXZ')); } p.rest = true; } if (p.age > 40) p.rest = true; }
    if (this.pieces.some((p) => p.rest && p.wet)) this.pieces = this.pieces.filter((p) => { if (p.rest && p.wet) { this._drop(p); return false; } return true; });
  }
  _land(p, at, speed, n, water = false) { const g = this.g; if (Math.hypot(at[0] - g.fs.x, at[2] - g.fs.z) > 2500) return; if (water) { g.fx.emit('spray', at, n * 3, [0, 7 + speed * 0.3, 0], 7); return; } const y = g.terrain.groundAt(at[0], at[2]); g.fx.emit('dust', [at[0], y + 1.5, at[2]], n * 2, [0, 3, 0], 8); if (speed < 8) return; const i = g.buildings.containsAt(at[0], y + 2, at[2]); if (i >= 0 && !this.owns(i)) g.damage.damage(i, speed * 45, [at[0], y + 3, at[2]], { fire: false, push: [0, -speed, 0] }); g.breakables?.queue?.([at[0], y + 1, at[2]], 14, 12); }
  _drop(p) { this.root.remove(p.grp); for (const m of p.grp.children) m.geometry.dispose(); }
}
