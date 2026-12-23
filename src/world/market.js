// Buying, selling and moving goods in the streets around you (the numbers are sim/economy.js): trucks that pull up and are unloaded by hand,
// courier runs you can take yourself, shares in shops, and prices in the local money.
import * as THREE from 'three';
import { Economy, shopKey, sells, runTerms, MAX_STAKE } from '../sim/economy.js';
import { profile, isOpen } from '../data/businesses.js';
import { money } from '../data/currency.js';
import { planStops, busLimit } from '../sim/transit.js';
export class Market {
  constructor(g, { low = false } = {}) {
    this.g = g; this.low = low; this.econ = new Economy((g.state.econ ??= {})); this.drops = []; this.busy = []; this.t = 0; this.last = null; this.unloaded = 0;
    this.boxes = new THREE.InstancedMesh(new THREE.BoxGeometry(0.46, 0.34, 0.36), new THREE.MeshLambertMaterial({ color: 0xb98a55 }), 40); this.boxes.count = 0; this.boxes.frustumCulled = false; this.boxes.castShadow = !low; this.boxes.name = 'Crates'; g.scene.add(this.boxes); this.o = new THREE.Object3D();
    g.bus.on('building:collapsed', (e) => { if (!(e.id >= 0)) return; for (const [, s] of g.town.signs.near(g.stream, e.x, e.z, 60)) if (s.at?.i === e.id || Math.hypot(s.x - e.x, s.z - e.z) < 22) { this.econ.shut(this.key(s), this.now(s) + 48); if (this.econ.s.owned[this.key(s)]) g.ui?.toast?.(`${s.name}, a shop you own a share of, is closed for repairs.`, 5); } });
  }
  reset() { this.drops = []; this.busy = []; this.at = null; this.last = null; this.boxes.count = 0; if (this.run) this._endRun(false, 'You left the area with the parcel. The run is off.'); }
  get country() { return this.g.town.region.id; }
  ll(s) { return this.g.frame.toLL(s.x, s.z); }
  key(s) { if (!s.key) { const q = this.ll(s); s.key = shopKey(s.name, q.lat, q.lon); } return s.key; }
  /** Local time in whole hours since the calendar began. */
  now(s) { return this.g.clock.utcMs / 3.6e6 + (s ? this.ll(s).lon : this.g.clock.lon) / 15; }
  /** profile() with what is really on the shelf, and prices as the shop writes them. */
  info(s) {
    const p = profile(s, this.country, this.g.clock.civilHour); if (!sells(s.cat)) { for (const i of p.items) i.tag = money(i.price, this.country); return p; } const key = this.key(s), now = this.now(s), st = this.econ.stock(s, key, now); p.items = p.items.map((it, i) => { const usd = Math.round(this.econ.price(it.price, st[i].left, st[i].cap) * 100) / 100; return { ...it, price: usd, tag: money(usd, this.country), left: st[i].left, low: st[i].left / st[i].cap < 0.3 }; });
    if (this.econ.closed(key, now)) { p.open = false; p.repairs = true; p.line = 'Closed for repairs. Mind the rubble.'; } p.shop = s; p.staff = this.staff(s); const own = this.econ.s.owned[key]; if (own) p.own = own.n; return p;
  }
  /** Who is working there right now: people of the town, by name. */
  staff(s) { const C = this.g.town.people, out = []; for (const p of C.people) if (p.job === s && p.st === 'work') { out.push(C.name(p)); if (out.length > 2) break; } return out; }
  /** Someone at the counter pays. Returns the line to show. */
  sell(shop, i = 0) {
    const g = this.g, it = shop.items[i]; if (!it) return null; const s = shop.shop, L = g.life; if (s) { if (shop.repairs) return shop.line; if (!shop.open) return 'They are closed.'; if (!it.left) return `${it.name}: sold out. The next delivery is ${this.when(s)}.`; }
    if (!L.spend(it.price)) return 'Your card was declined.'; if (s) this.econ.buy(s, this.key(s), i, this.now(s)); g.state.hero.energy = Math.min(100, g.state.hero.energy + it.energy); L.life.cash = Math.round(L.life.cash * 100) / 100; if (s) Object.assign(shop, this.info(s)); const by = shop.staff?.[0]; return `${it.name}: ${it.tag ?? `$${it.price.toFixed(2)}`}${it.energy ? `, energy +${it.energy}` : ''}${by ? `. ${by.split(' ')[0]} says thanks` : ''}. $${L.life.cash.toFixed(2)} left.`;
  }
  when(s) { const n = this.now(s), h = this.econ.round(s, n).next - n; return h < 1.5 ? 'any minute' : h < 24 ? `in about ${Math.round(h)} hours` : `in ${Math.round(h / 24)} day${h >= 36 ? 's' : ''}`; }

  // ---------- trucks ----------
  _plan() {
    const g = this.g, f = g.fs, T = g.traffic, side = g.town.region.side ?? 1, due = []; for (const [d, s] of g.town.signs.near(g.stream, f.x, f.z, 260)) { if (!sells(s.cat) || !s.at || d < 12) continue; const now = this.now(s), st = this.econ.stock(s, this.key(s), now); if (this.econ.closed(this.key(s), now)) continue; const low = st.some((q) => q.left / q.cap < 0.45), r = this.econ.round(s, now); if (low || now - r.last < 3 || r.next - now < 2) due.push(s); if (due.length >= 14) break; }
    this.drops = []; for (const s of due) { const q = planStops(T, [{ x: s.at.x + s.at.nx * 6, z: s.at.z + s.at.nz * 6, name: s.name }], f.x, f.z, { side, R: 340, cap: 1, urban: false })[0]; if (q && Math.hypot(q.x - s.at.x, q.z - s.at.z) < 34 && !this.drops.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < 25)) this.drops.push({ ...q, shop: s, v: q.v }); }
    T.truckRoads = new Set(this.drops.map((q) => T.segPoly[q.v])); T.truckLimit = (a) => (a.dropped ? Infinity : busLimit(this.drops, a, (q) => this._pullUp(q, a))); this.at = { x: f.x, z: f.z, T };
  }
  _pullUp(q, a) {
    if (this.busy.some((b) => b.q.shop === q.shop)) return; a.stopT = 26; a.dropped = true; const s = q.shop, door = [s.at.x + s.at.nx * 0.7, s.at.z + s.at.nz * 0.7], back = [a.x - a.hx * 5.2 + (q.x - q.kx) * 0.5, a.z - a.hz * 5.2 + (q.z - q.kz) * 0.5], job = { q, a, s, t: 30, hands: [], done: false }; this.busy.push(job);
    const y = this.g.terrain.surfaceAt(q.x, q.z) + 0.035; if (Math.hypot(q.x - this.g.fs.x, q.z - this.g.fs.z) < 170) for (let k = 0; k < 2; k++) { const w = this.g.transit.errand(q.v, back, [door, back, door, back], y, 0.8 + k * 2.4, 1.7, (i) => { w.a.carry = i % 2 === 0; }); if (w) { w.a.carry = true; job.hands.push(w); } }
  }
  _trucks(dt) {
    for (const b of this.busy) { b.t -= dt; const wrecked = b.a.dead || b.a.detached; if (wrecked && b.t > 0) { this.econ.lost(b.s, this.key(b.s), this.now(b.s)); b.t = 0; b.done = true; for (const w of b.hands) if (w.a.wait) { w.a.carry = false; w.a.panicT = 6; } this.g.ui?.toast?.(`${b.s.name}'s delivery is lost.`, 3); } else if (b.t <= 0 && !b.done) { b.done = true; this.unloaded++; this.econ.bring(b.s, this.key(b.s), this.now(b.s), 14); } }
    if (this.busy.some((b) => b.done)) this.busy = this.busy.filter((b) => !b.done);
  }

  // ---------- courier runs ----------
  /** Up to three runs on offer near you. */
  offers() {
    const g = this.g, f = g.fs, all = g.town.signs.near(g.stream, f.x, f.z, 700).filter(([, s]) => sells(s.cat) && s.at && isOpen(s.cat, g.clock.civilHour)), from = all.filter(([d, s]) => d < 320 && ['grocery', 'bakery', 'restaurant', 'fastfood', 'electronics', 'pharmacy', 'books', 'clothes', 'shop', 'convenience', 'cafe'].includes(s.cat)), out = []; if (from.length < 1 || all.length < 3) return out;
    const day = Math.floor(this.now() / 2); for (let k = 0; k < 3; k++) { const [, a] = from[(day * 7 + k * 3) % from.length], far = all.filter(([, s]) => { const d = Math.hypot(s.x - a.x, s.z - a.z); return d > 140 + k * 90 && d < 900; }); if (!far.length) continue; const [, b] = far[(day * 13 + k * 17) % far.length]; if (out.some((o) => o.a === a && o.b === b)) continue; const m = Math.hypot(b.x - a.x, b.z - a.z), rushed = k === 2, t = runTerms(m, this.country, rushed); out.push({ a, b, m, rushed, ...t, tag: money(t.pay, this.country) }); }
    return out;
  }
  take(o) { if (this.run) return false; this.run = { ...o, step: 0, left: null, key: this.key(o.b) }; this._point(o.a, `Pick up at ${o.a.name}`); this.g.ui?.toast?.(`Courier run: collect the parcel at ${o.a.name}.`, 4); return true; }
  _point(s, name) { const ll = this.ll({ x: s.at.x + s.at.nx * 2, z: s.at.z + s.at.nz * 2 }); this.g.ui && (this.g.ui.trackedRescue = null); this.g.nav?.set(name, ll.lat, ll.lon, false, 'travel'); }
  drop() { if (this.run) this._endRun(false, 'You gave the parcel back.'); }
  _endRun(ok, text) { const r = this.run, g = this.g; this.run = null; g.nav?.clear?.('travel'); if (ok) { g.life.life.cash = Math.round((g.life.life.cash + r.pay) * 100) / 100; this.econ.s.runs++; this.econ.s.earned += r.pay; this.econ.bring(r.b, this.key(r.b), this.now(r.b), 8); g.audio?.chime?.(true); g.save?.(); } g.ui?.toast?.(text, 5); }
  _courier(dt) {
    const r = this.run, g = this.g, f = g.fs; if (!r || g.space?.active) return; const s = r.step ? r.b : r.a, d = Math.hypot(f.x - s.at.x - s.at.nx * 2, f.z - s.at.z - s.at.nz * 2), low = f.y - g.terrain.groundAt(f.x, f.z) < 4, slow = Math.hypot(f.vx, f.vz) < 9; if (r.left !== null) { r.left -= dt; if (r.left <= 0) return this._endRun(false, `Too late. ${r.b.name} sent the parcel back.`); }
    if (d < 7 && low && slow && !g.interior.active) { if (!r.step) { r.step = 1; r.left = r.time; this._point(r.b, `Deliver to ${r.b.name}`); g.ui?.toast?.(`Parcel collected. ${r.b.name} needs it within ${Math.floor(r.time / 60)}:${String(r.time % 60).padStart(2, '0')}.`, 4); } else { const suit = !g.state.life.civilian; if (suit) g.life.noticed(1); this._endRun(true, `Delivered to ${r.b.name}: ${r.tag}${suit ? '. They did ask about the cape' : ''}.`); } }
  }
  /** The line under the objective while you carry something. */
  status() { const r = this.run; return r ? { title: r.step ? `Deliver to ${r.b.name}` : `Pick up at ${r.a.name}`, text: r.step ? `${Math.floor(Math.max(0, r.left) / 60)}:${String(Math.floor(Math.max(0, r.left) % 60)).padStart(2, '0')} left · pays ${r.tag}` : `Stand at the door · pays ${r.tag}` } : null; }

  // ---------- shares ----------
  offset(o) { return o.lon / 15; }
  owed() { return Math.floor(this.econ.owed(this.g.clock.utcMs / 3.6e6, this.offset)); }
  collect() { const n = this.econ.collect(this.g.clock.utcMs / 3.6e6, this.offset); if (n > 0) { this.g.life.life.cash += n; this.g.save?.(); } return n; }
  /** The shop you are in, or standing at. */
  here() { return this.g.interior?.active ? this.g.interior.shop?.shop ?? null : this.g.town.here ?? null; }
  canInvest(s) { const o = this.econ.s.owned[this.key(s)]; return sells(s.cat) && (o?.n ?? 0) < MAX_STAKE; }
  invest(s) { const q = this.econ.stake(s, this.country); if (!this.canInvest(s)) return 'You already own as much as they will sell.'; if (this.g.life.life.cash < q.price) return 'You need the cash in hand for that.'; this.g.life.spend(q.price); this.econ.invest(s, this.key(s), this.ll(s), this.now(s), this.country); this.g.save?.(); return `You own ${this.econ.s.owned[this.key(s)].n * 10}% of ${s.name}.`; }
  sellShare(key) { const n = this.econ.sell(key); this.g.life.life.cash += n; this.g.save?.(); return n; }

  _crates() { const g = this.g, O = this.o; let n = 0; const put = (x, y, z, yaw) => { if (n >= 40) return; O.position.set(x, y, z); O.rotation.set(0, yaw, 0); O.updateMatrix(); this.boxes.setMatrixAt(n++, O.matrix); }; for (const b of this.busy) for (const w of b.hands) if (w.a.carry && w.a.wait && !w.a.hidden) put(w.a.x + w.a.hx * 0.4, w.a.y + 1.05, w.a.z + w.a.hz * 0.4, -Math.atan2(w.a.hx, -w.a.hz)); const f = g.fs; if (this.run?.step && !g.driving && !g.interior.active) put(f.x + Math.sin(f.yaw) * 0.62, f.y + 0.05, f.z - Math.cos(f.yaw) * 0.62, -f.yaw); this.boxes.count = n; this.boxes.visible = n > 0; if (n) this.boxes.instanceMatrix.needsUpdate = true; }
  update(dt) {
    const g = this.g, f = g.fs; this._courier(dt); const on = !g.space?.active && !g.underwater?.active && !g.tunnels?.under && g.camera.position.y - g.terrain.surfaceAt(f.x, f.z) < 450 && !!g.traffic && Math.hypot(f.vx, f.vz) < 260; if (on && (this.t -= dt) <= 0) { this.t = 2.1; const a = this.at; if (!a || a.T !== g.traffic || Math.hypot(a.x - f.x, a.z - f.z) > 110 || (this.age = (this.age ?? 0) + 1) > 30) { this.age = 0; this._plan(); } } if (on) this._trucks(dt); this._crates();
  }
}
