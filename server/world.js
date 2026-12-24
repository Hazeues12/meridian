// Meridian's shared world: a small free relay on Cloudflare (one Durable Object, so it can never use more than one object's free daily time).
// It passes on where heroes are, how they look, what they do and their emotes. No accounts, no typed chat, no addresses kept, nothing saved about players.
// Strangers see codenames only; a hero's own name is shown only in private rooms, joined with a code.
export const LIMITS = {
  players: 80, room: 12, perSecond: 14, bytes: 700, near: 6000,
  daily: 1_100_000, // messages a day: about 55% of the free plan, so other projects on the same account keep working
};
const num = (v, lo, hi, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d), int = (v, lo, hi, d = 0) => Math.round(num(v, lo, hi, d));
const A = ['Swift', 'Quiet', 'Golden', 'Brave', 'Silver', 'Bright', 'Lucky', 'Amber', 'Crimson', 'Northern', 'Midnight', 'Copper', 'Gentle', 'Electric', 'Wandering', 'Velvet'], B = ['Falcon', 'Comet', 'Otter', 'Lantern', 'Harbor', 'Maple', 'Tempest', 'Sparrow', 'Meteor', 'Willow', 'Badger', 'Cinder', 'Beacon', 'Heron', 'Summit', 'Pixel'];
export const codename = (r = Math.random) => `${A[Math.floor(r() * A.length)]} ${B[Math.floor(r() * B.length)]} ${10 + Math.floor(r() * 90)}`;
const colour = (v) => int(v, 0, 0xffffff), pick = (v, list) => (list.includes(v) ? v : list[0]);
/** Only what the game draws gets through, in the shape it expects. */
export function cleanLook(l = {}) {
  const c = l.colors ?? {}; return { archetype: /^[a-z]{2,16}$/.test(l.archetype) ? l.archetype : 'paragon', colors: { suit: colour(c.suit), accent: colour(c.accent), cape: colour(c.cape), trim: colour(c.trim) }, cape: !!l.cape, skin: colour(l.skin), hair: colour(l.hair), body: pick(l.body, ['a', 'b']), hairCut: pick(l.hairCut, ['auto', 'hair', 'crop', 'long', 'spiky']), build: pick(l.build, ['athletic', 'slim', 'heavy']), height: num(l.height, 0.88, 1.12, 1) };
}
export const cleanName = (n) => String(n ?? '').replace(/[^\p{L}\p{N} .'-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 20);
export const cleanRoom = (r) => (/^[A-Z0-9]{4,8}$/.test(String(r ?? '').toUpperCase()) ? String(r).toUpperCase() : '');
/** [lat, lon, height, above ground, vx, vy, vz, yaw, pitch, roll, flags] */
export const cleanState = (s) => (Array.isArray(s) && s.length >= 11 ? [num(s[0], -90, 90), num(s[1], -180, 180), num(s[2], -12000, 2e6), num(s[3], -12000, 2e6), num(s[4], -2e4, 2e4), num(s[5], -2e4, 2e4), num(s[6], -2e4, 2e4), num(s[7], -1e5, 1e5), num(s[8], -7, 7), num(s[9], -7, 7), int(s[10], 0, 65535)] : null);
export function metres(a, b) { const k = Math.PI / 180, y = (a[0] - b[0]) * k, x = ((((a[1] - b[1]) % 360) + 540) % 360 - 180) * k * Math.cos((a[0] + b[0]) / 2 * k); return Math.hypot(x, y) * 6371000; }

/** The rules, with no Cloudflare in them, so they can be tested. A peer is anything with send(text) and close(code, why). */
export class World {
  constructor({ now = () => Date.now(), used = 0, day = null } = {}) { this.now = now; this.peers = new Map(); this.next = 1; this.day = day ?? this._today(); this.used = used; }
  _today() { return Math.floor(this.now() / 864e5); }
  _count() { const d = this._today(); if (d !== this.day) { this.day = d; this.used = 0; } return ++this.used <= LIMITS.daily; }
  get full() { return this._today() === this.day && this.used >= LIMITS.daily; }
  /** null when welcome, or why not. */
  refuse(room) { if (this.full) return 'today'; if (this.peers.size >= LIMITS.players) return 'full'; if (room && [...this.peers.values()].filter((p) => p.room === room).length >= LIMITS.room) return 'room'; return null; }
  join(ws, hello, keep = null) {
    const room = cleanRoom(hello.room), p = { ws, id: keep?.id ?? this.next++, room, look: cleanLook(hello.look), name: (room && cleanName(hello.name)) || keep?.name || codename(), s: null, t: 0, n: 0 }; this.next = Math.max(this.next, p.id + 1); this.peers.set(ws, p);
    if (!keep) { this._to(p, ['w', p.id, p.name, this.others(p).length]); for (const o of this.others(p)) { this._to(p, ['j', o.id, o.name, o.look]); if (o.s) this._to(p, ['s', o.id, ...o.s]); this._to(o, ['j', p.id, p.name, p.look]); } } return p;
  }
  others(p) { return [...this.peers.values()].filter((o) => o !== p && o.room === p.room); }
  near(p) { return this.others(p).filter((o) => p.s && o.s && metres(p.s, o.s) < LIMITS.near); }
  _to(p, m) { try { p.ws.send(JSON.stringify(m)); } catch { /* closing */ } }
  leave(ws) { const p = this.peers.get(ws); if (!p) return; this.peers.delete(ws); for (const o of this.others(p)) this._to(o, ['l', p.id]); }
  message(ws, text) {
    const p = this.peers.get(ws); if (!p) return; if (!this._count()) { for (const q of [...this.peers.values()]) { this._to(q, ['x', 'today']); q.ws.close(4001, 'today'); } this.peers.clear(); return; }
    const sec = Math.floor(this.now() / 1000); if (p.t !== sec) { p.t = sec; p.n = 0; } if (++p.n > LIMITS.perSecond) { if (p.n > LIMITS.perSecond * 6) { ws.close(4002, 'fast'); this.leave(ws); } return; }
    if (typeof text !== 'string' || text.length > LIMITS.bytes) return; let m; try { m = JSON.parse(text); } catch { return; } if (!Array.isArray(m)) return;
    if (m[0] === 's') { const s = cleanState(m.slice(1)); if (!s) return; const was = this.near(p); p.s = s; const now = this.near(p); for (const o of now) this._to(o, ['s', p.id, ...s]); for (const o of was) if (!now.includes(o)) { this._to(o, ['f', p.id]); this._to(p, ['f', o.id]); } for (const q of [p, ...was, ...now]) { const k = q === p ? now.length : this.near(q).length; if (k !== q.k) { q.k = k; this._to(q, ['n', k]); } } for (const o of now) if (!was.includes(o)) this._to(p, ['s', o.id, ...o.s]); }
    else if (m[0] === 'a') { const a = String(m[1]); if (/^[a-z]{2,8}$/.test(a)) for (const o of this.near(p)) this._to(o, ['a', p.id, a]); }
    else if (m[0] === 'e') { const e = int(m[1], 0, 15); for (const o of this.near(p)) this._to(o, ['e', p.id, e]); }
    else if (m[0] === 'b') { const b = [num(m[1], -90, 90), num(m[2], -180, 180), num(m[3], -12000, 1e5), num(m[4], 1, 60), num(m[5], 1, 400)]; if (p.s && metres(p.s, b) < 4000) for (const o of this.near(p)) this._to(o, ['b', p.id, ...b]); }
    else if (m[0] === 'k') { const k = [num(m[1], -90, 90), num(m[2], -180, 180)]; if (p.room && p.s && metres(p.s, k) < 4000) for (const o of this.near(p)) this._to(o, ['k', p.id, ...k]); } // buildings fall for everyone only among friends
    else if (m[0] === 'l') { p.look = cleanLook(m[1]); for (const o of this.others(p)) this._to(o, ['j', p.id, p.name, p.look]); }
    else if (m[0] === 'r') this._to(p, ['r', this.others(p).filter((o) => o.s).slice(0, 40).map((o) => [o.id, o.name, Math.round(o.s[0] * 100) / 100, Math.round(o.s[1] * 100) / 100, o.look.archetype])]); // who is where, to about a kilometre
  }
}
