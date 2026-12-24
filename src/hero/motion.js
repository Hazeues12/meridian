// Plays the baked body movement (data/moves.js) on a hero: a looping base move that cross-fades, and one-off moves (a punch, a landing) on top.
// A pose is 25 numbers: torso turn (4), hip height, then for each arm and leg a turn (4) and its bend.
import { MOVES } from '../data/moves.js';
export const POSE = 25;
const memo = new Map();
export function move(name) { let m = memo.get(name); if (m) return m; const [n, loop, secs, stride, b64] = MOVES[name], b = atob(b64), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); const q = new Int16Array(a.buffer), d = new Float32Array(q.length); for (let i = 0; i < q.length; i++) d[i] = q[i] / 10000; memo.set(name, m = { n, loop, secs, stride, d }); return m; }
const QUATS = [0, 5, 10, 15, 20];
/** Mix pose b into a by w. Turns take the short way round. */
export function mix(a, b, w, from = 0) {
  for (const q of QUATS) { if (q < from) continue; const s = a[q] * b[q] + a[q + 1] * b[q + 1] + a[q + 2] * b[q + 2] + a[q + 3] * b[q + 3] < 0 ? -1 : 1; let l = 0; for (let k = 0; k < 4; k++) { const v = a[q + k] + (b[q + k] * s - a[q + k]) * w; a[q + k] = v; l += v * v; } l = Math.sqrt(l) || 1; for (let k = 0; k < 4; k++) a[q + k] /= l; a[q + 4] += (b[q + 4] - a[q + 4]) * w; }
  return a;
}
/** The pose at phase 0..1 of a move. */
export function sample(name, phase, out = new Float32Array(POSE)) {
  const m = move(name), x = m.loop ? (phase - Math.floor(phase)) * m.n : Math.max(0, Math.min(1, phase)) * (m.n - 1), i = Math.floor(x), j = m.loop ? (i + 1) % m.n : Math.min(m.n - 1, i + 1), b = tmp; out.set(m.d.subarray(i % m.n * POSE, i % m.n * POSE + POSE)); b.set(m.d.subarray(j * POSE, j * POSE + POSE)); return mix(out, b, x - i);
}
const tmp = new Float32Array(POSE), one = new Float32Array(POSE), two = new Float32Array(POSE);

export class Motion {
  constructor() { this.name = 'idle'; this.phase = 0; this.pose = sample('idle', 0); this.from = Float32Array.from(this.pose); this.fade = 1; this.shot = null; }
  /** Start a one-off move. upper: only the arms (and half the lean), for use while running or flying. */
  play(name, { rate = 1, upper = false, hold = 0 } = {}) { this.shot = { name, t: 0, rate, upper, hold, secs: move(name).secs / rate }; }
  stop() { if (this.shot) this.shot.t = Math.max(this.shot.t, this.shot.secs + this.shot.hold - 0.12); }
  /** want: the base move. speed: metres a second over the ground, in body lengths (scale divided out), so feet do not slide. */
  step(dt, want, speed = 0, upperOnly = false) {
    if (want !== this.name) { const a = move(this.name), b = move(want); this.from.set(this.pose0 ?? this.pose); this.fade = 0; if (!(a.stride > 0.5 && b.stride > 0.5)) this.phase = 0; this.name = want; } // walk to run keeps step
    const m = move(this.name); this.phase += dt * (m.stride > 0.5 ? Math.min(speed / m.stride, 1.9 / m.secs + 0.35) : 1 / m.secs); if (this.phase > 1e4) this.phase -= 1e4;
    this.fade = Math.min(1, this.fade + dt / 0.22); sample(this.name, this.phase, one); if (this.fade < 1) { const k = this.fade * this.fade * (3 - 2 * this.fade); two.set(this.from); mix(two, one, k); one.set(two); } (this.pose0 ??= new Float32Array(POSE)).set(one);
    const S = this.shot; if (S) {
      S.t += dt; const end = S.secs + S.hold; if (S.t >= end) this.shot = null; else { sample(S.name, Math.min(1, S.t / S.secs), two); const w = Math.min(1, S.t / 0.07, (end - S.t) / 0.16), arms = S.upper || upperOnly; if (arms) { const legs = one.slice(15), hip = one[4], lean = one.slice(0, 4); mix(one, two, w); one.set(legs, 15); one[4] = hip; const t = new Float32Array(POSE); t.set(one); for (let k = 0; k < 4; k++) one[k] = lean[k]; if (!upperOnly) { for (let k = 0; k < 4; k++) one[k] = lean[k] + (t[k] * (lean[0] * t[0] + lean[1] * t[1] + lean[2] * t[2] + lean[3] * t[3] < 0 ? -1 : 1) - lean[k]) * 0.4; } } else mix(one, two, w); }
    }
    this.pose.set(one); return this.pose;
  }
}

/** Which base move suits this hero right now. v: metres a second over the ground; null means the hero's own flying pose is used. */
export function moveFor(style, { v, flying, grounded, hover, climbing, swinging, vy, her, form }) {
  if (climbing) return 'climb'; if (swinging) return 'swing';
  if (flying) {
    if (style === 'mystic') return v < 24 ? 'meditate' : 'levitate'; if (style === 'gravity') return 'fall'; if (style === 'phantom' || style === 'psychic') return 'levitate'; if (style === 'sylvan') return 'climb'; if (/^(armored|storm|ki|sonic|beast|vigilante)$/.test(style)) return null;
    return hover > 0.6 ? 'levitate' : null;
  }
  if (!grounded && vy < -14) return 'fall';
  if (style === 'skater' && v > 3.6) return null; // its own long strides
  const heavy = style === 'giant' || style === 'armored' || style === 'beast' && form === 'bear';
  if (v < 0.5) return { ki: 'guard', storm: 'guard', blinker: 'guard', sonic: 'guard', giant: 'guard', crawler: 'crouch' }[style] ?? 'idle';
  if (v < 3.4) return heavy ? 'heavywalk' : her ? 'walkher' : 'walk';
  if (heavy && v < 8) return 'heavywalk';
  if (style === 'shade' || style === 'ki' || style === 'beast') return 'armsback'; if (style === 'vigilante' || style === 'crawler' || style === 'blinker') return 'sneakrun';
  return v < 7 && style !== 'runner' ? 'jog' : 'sprint';
}
