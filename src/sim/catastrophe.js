// World-ending events (tier 6). They happen in space, above a real city, on a timer measured in minutes.
// Asteroid: meet it on the way down and push it off course. Sunshade: Eclipse's shade starves you of sunlight;
// break its anchor nodes by ramming them before the planet goes cold.
// Positions are lat/lon/altitude; distances use Earth-centred coordinates so they hold up at orbital heights.
export const R_EARTH = 6371e3;
export const KINDS = {
  asteroid: {
    name: 'Asteroid strike', seconds: 900, alt0: 3_000_000, radius: 350, pushSeconds: 30,
    goal: 'Fly straight up and meet it on the way down. Get right up against it and keep flying into it until it is knocked off course.',
    win: 'The asteroid skips off the atmosphere and tumbles back into space.', lose: 'The asteroid hits. The shockwave flattens everything for kilometres.',
  },
  sunshade: {
    name: 'The Sunshade', seconds: 1500, alt: 1_200_000, ring: 40000, nodes: 5, nodeHp: 1500, radius: 120,
    goal: 'Eclipse has hung a shade between Earth and the sun, and your energy is failing. Fly up and break its 5 glowing anchor nodes; ram them hard, because heat vision will not last.',
    win: 'The last anchor breaks and the shade drifts apart. Sunlight floods back.', lose: 'The shade holds. Crops fail and the cold sets in; it will take a long time to break up.',
  },
};
const fin = (v, d = 0) => (Number.isFinite(v) ? v : d);
const rad = (d) => (d * Math.PI) / 180;

export function ecef(lat, lon, alt = 0) {
  const r = R_EARTH + fin(alt), a = rad(lat), b = rad(lon);
  return [r * Math.cos(a) * Math.cos(b), r * Math.cos(a) * Math.sin(b), r * Math.sin(a)];
}
export const dist3 = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
/** A point d metres from (lat, lon) along a bearing (degrees). */
export function offsetLL(lat, lon, bearing, d) {
  const dr = d / R_EARTH, a = rad(lat), b = rad(lon), br = rad(bearing);
  const la = Math.asin(Math.sin(a) * Math.cos(dr) + Math.cos(a) * Math.sin(dr) * Math.cos(br));
  const lo = b + Math.atan2(Math.sin(br) * Math.sin(dr) * Math.cos(a), Math.cos(dr) - Math.sin(a) * Math.sin(la));
  return { lat: (la * 180) / Math.PI, lon: ((((lo * 180) / Math.PI) + 540) % 360) - 180 };
}

export class Catastrophe {
  /** st: state.heroics.cat (holds { active, aftermath }) */
  constructor(st) { this.s = st && typeof st === 'object' ? st : {}; if (this.s.active && !KINDS[this.s.active.kind]) this.s.active = null; if (!this.s.aftermath || !Number.isFinite(this.s.aftermath.t)) this.s.aftermath = null; }
  get active() { return this.s.active || null; }
  start(kind, target, { training = false } = {}) {
    const K = KINDS[kind]; if (!K || this.s.active || !target || !Number.isFinite(target.lat)) return null;
    const a = { kind, target: { lat: target.lat, lon: target.lon, name: target.name || 'a city' }, t: K.seconds, progress: 0, training };
    if (kind === 'sunshade') a.nodes = Array.from({ length: K.nodes }, (_, i) => ({ ...offsetLL(target.lat, target.lon, (360 * i) / K.nodes, K.ring), alt: K.alt, hp: K.nodeHp }));
    this.s.active = a; return a;
  }
  /** Where the asteroid is now (it falls straight down onto its target). */
  asteroidAlt(a = this.s.active) { const K = KINDS.asteroid; return K.alt0 * Math.max(0, a.t) / K.seconds; }
  /** Objects to draw / aim at: [{ lat, lon, alt, r, kind, i }] */
  objects() {
    const a = this.s.active; if (!a) return [];
    if (a.kind === 'asteroid') return [{ kind: 'asteroid', lat: a.target.lat, lon: a.target.lon, alt: this.asteroidAlt(a), r: KINDS.asteroid.radius, i: 0 }];
    return a.nodes.map((n, i) => ({ kind: 'node', lat: n.lat, lon: n.lon, alt: n.alt, r: KINDS.sunshade.radius, i, dead: n.hp <= 0 })).concat([{ kind: 'shade', lat: a.target.lat, lon: a.target.lon, alt: KINDS.sunshade.alt + 2000, r: KINDS.sunshade.ring * 1.25, i: -1 }]);
  }
  /** How much sunlight is blocked (0..1) everywhere on Earth right now. */
  shade() { const a = this.s.active; if (a?.kind === 'sunshade') return 0.85; if (this.s.aftermath?.kind === 'sunshade') return 0.5; return 0; }
  /** Nearest target and how far it is (metres), for the HUD. */
  nearest(hero) {
    const h = ecef(hero.lat, hero.lon, hero.alt); let best = null;
    for (const o of this.objects()) { if (o.kind === 'shade' || o.dead) continue; const d = dist3(h, ecef(o.lat, o.lon, o.alt)) - o.r; if (!best || d < best.d) best = { ...o, d: Math.max(0, d) }; }
    return best;
  }
  /** hero: { lat, lon, alt, speed, pushing } ; strength multiplies how fast you can shift it. Returns 'saved' | 'lost' | null. */
  tick(dt, hero, strength = 1) {
    const a = this.s.active;
    if (this.s.aftermath) { this.s.aftermath.t -= fin(dt); if (this.s.aftermath.t <= 0) this.s.aftermath = null; }
    if (!a) return null;
    const n = this.nearest(hero); // contact is judged where things stood at the start of this step
    a.t -= Math.max(0, fin(dt));
    a.contact = !!n && n.d < 60;
    if (a.kind === 'asteroid' && a.contact && hero.pushing) a.progress = Math.min(1, a.progress + (fin(dt) / KINDS.asteroid.pushSeconds) * strength);
    if (a.kind === 'sunshade') a.progress = a.nodes.filter((q) => q.hp <= 0).length / a.nodes.length;
    if (a.progress >= 1) return this._end('saved');
    if (a.t <= 0) return this._end('lost');
    return null;
  }
  /** Ram or burn a sunshade node. Returns true when it broke. */
  hitNode(i, dmg) { const q = this.s.active?.nodes?.[i]; if (!q || q.hp <= 0 || !(dmg > 0)) return false; q.hp = Math.max(0, q.hp - dmg); return q.hp <= 0; }
  _end(outcome) {
    const a = this.s.active; this.s.active = null; this.last = { ...a, outcome };
    if (outcome === 'lost' && a.kind === 'sunshade' && !a.training) this.s.aftermath = { kind: 'sunshade', t: 3600 };
    return outcome;
  }
  abort() { this.s.active = null; }
}
