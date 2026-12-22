// Flying somewhere real: pick a town or city and the HUD points the way along the shortest path over the globe
// (a great circle), with distance and time. Autopilot (optional) turns you onto that path, climbs to cruising height,
// and brings you down over the place itself. Distances and bearings are on a spherical Earth (R = 6371 km).

const D = Math.PI / 180, R = 6371;
export function greatCircleKm(a1, o1, a2, o2) { return 2 * R * Math.asin(Math.sqrt(Math.sin(((a2 - a1) * D) / 2) ** 2 + Math.cos(a1 * D) * Math.cos(a2 * D) * Math.sin(((o2 - o1) * D) / 2) ** 2)); }
/** Initial bearing (radians clockwise from north) of the great circle from point 1 to point 2. Pure. */
export function bearing(a1, o1, a2, o2) { const y = Math.sin((o2 - o1) * D) * Math.cos(a2 * D), x = Math.cos(a1 * D) * Math.sin(a2 * D) - Math.sin(a1 * D) * Math.cos(a2 * D) * Math.cos((o2 - o1) * D); return Math.atan2(y, x); }
export const compass16 = (rad) => ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'][Math.round(((rad / D + 360) % 360) / 22.5) % 16];
export const timeWords = (s) => (s < 90 ? `${Math.round(s)} s` : s < 5400 ? `${Math.round(s / 60)} min` : `${(s / 3600).toFixed(1)} h`);

export class Nav {
  constructor(game) { this.g = game; this.to = null; this.auto = false; }
  set(name, lat, lon, auto = false) { this.to = { name, lat, lon }; this.auto = auto; this.g.ui?.toast?.(`Heading for ${name}${auto ? ' on autopilot (any steering takes over)' : ': follow the arrow'}`, 4); }
  clear() { this.to = null; this.auto = false; }
  /** Where the destination is from here: km, bearing, compass word, time at current speed. */
  info() {
    if (!this.to) return null; const g = this.g, ll = g.frame.toLL(g.fs.x, g.fs.z), km = greatCircleKm(ll.lat, ll.lon, this.to.lat, this.to.lon), brg = bearing(ll.lat, ll.lon, this.to.lat, this.to.lon), sp = Math.max(1, Math.hypot(g.fs.vx, g.fs.vz));
    return { km, brg, word: compass16(brg), eta: (km * 1000) / sp, name: this.to.name };
  }
  /** Each frame while flying on Earth: autopilot steers onto the great circle, climbs to cruise, and lands. */
  update(dt, inp) {
    const g = this.g, n = this.info(); if (!n || g.space?.active) return;
    if (n.km < 0.6 && g.fs.grounded) { g.ui?.toast?.(`You have arrived: ${n.name}`, 4); this.clear(); return; }
    if (!this.auto) return;
    if (inp.mouseMoved || inp.turn || inp.toggleFly) { this.auto = false; g.ui?.toast?.('Autopilot off', 2); return; }
    const a = g.aim, fs = g.fs, yaw = n.brg; // bearing clockwise from north = the game's yaw (0 looks north, +π/2 east)
    a.yaw += Math.atan2(Math.sin(yaw - a.yaw), Math.cos(yaw - a.yaw)) * Math.min(1, dt * 1.5);
    const ground = g.env?.groundAt?.(fs.x, fs.z) ?? 0, cruise = n.km > 180 ? 60000 : n.km > 30 ? 8000 : n.km > 3 ? 1500 : 250, want = ground + cruise;
    a.pitch = 0; const dy = want - fs.y; inp.lift = dy > 300 ? 1 : dy < -300 ? -1 : 0; // climb or sink with Space / C, nose level
    if (fs.mode !== 'fly') fs.mode = 'fly';
    fs.tier = n.km > 30 ? 4 : n.km > 3 ? 3 : n.km > 0.8 ? 2 : 1;
    inp.throttle = n.km < 0.3 ? 0 : 1; if (n.km < 0.4) { inp.lift = -1; a.pitch = -0.1; }
  }
}
