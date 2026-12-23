// A 25 second flight that measures how the game really runs on this device: smoothness, the worst stutters, and whether the processor or the
// graphics chip is the slow part. The result can be copied and sent. Nothing leaves the device by itself.
export const LEGS = [['street', 7, 28, 30], ['rooftops', 9, 140, 170], ['high', 9, 1400, 420]]; // name, seconds, height above ground, m/s

/** ms: frame times. Returns { fps, low (average of the worst 1 in 100), worst, hitches (frames over 100 ms) }. */
export function summary(ms) { if (!ms.length) return { fps: 0, low: 0, worst: 0, hitches: 0 }; const s = [...ms].sort((a, b) => b - a), sum = ms.reduce((a, b) => a + b, 0), n = Math.max(1, Math.ceil(ms.length / 100)), bad = s.slice(0, n).reduce((a, b) => a + b, 0) / n; return { fps: 1000 / (sum / ms.length), low: 1000 / bad, worst: s[0], hitches: ms.filter((v) => v > 100).length }; }

export class SpeedTest {
  constructor(g) { this.g = g; this.on = false; this.text = null; }
  start() { const g = this.g, f = g.fs; if (this.on || g.space?.active || g.underwater?.active || g.interior?.active || g.driving) { g.ui?.toast?.('Go outside in the open first.', 3); return false; } this.on = true; this.t = 0; this.leg = 0; this.home = [f.x, f.y, f.z, f.mode]; this.an = 0; this.ms = LEGS.map(() => []); this.cpu = []; g.ui?.toast?.('Speed test: 25 seconds. Hands off.', 5); return true; }
  /** After each frame: dt seconds since the last one, cpu ms the game itself used. */
  frame(dt, cpu) {
    if (!this.on) return; const g = this.g, f = g.fs, L = LEGS[this.leg]; if (this.t > 1 && dt < 3) { this.ms[this.leg].push(dt * 1000); this.cpu.push(cpu); }
    this.t += Math.min(dt, 0.25); const r = Math.max(120, L[3] * 5), k = Math.min(dt, 0.1); this.an += (L[3] / r) * k; const x = this.home[0] + Math.sin(this.an) * r, z = this.home[2] + (1 - Math.cos(this.an)) * r, y = Math.max(0, g.terrain.groundAt(x, z)) + L[2];
    f.mode = 'fly'; f.grounded = false; f.vx = Math.cos(this.an) * L[3]; f.vz = Math.sin(this.an) * L[3]; f.vy = 0; f.x = x; f.z = z; f.y += (y - f.y) * Math.min(1, k * 2.5); g.aim.yaw = Math.atan2(f.vx, -f.vz); g.aim.pitch = -0.08;
    if (this.t >= L[1]) { this.t = 0; if (++this.leg >= LEGS.length) this._end(); }
  }
  _end() {
    const g = this.g, f = g.fs; this.on = false; [f.x, f.y, f.z, f.mode] = this.home; f.vx = f.vy = f.vz = 0; const all = this.ms.flat(), A = summary(all), c = this.cpu.reduce((a, b) => a + b, 0) / Math.max(1, this.cpu.length), frame = 1000 / Math.max(1, A.fps);
    let gpu = ''; try { const gl = g.renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); gpu = e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''; } catch { /* hidden by the browser */ }
    const slow = c > frame * 0.6 ? 'the processor' : 'the graphics chip', el = g.renderer.domElement, rate = A.fps >= 50 && A.low >= 28 ? 'Smooth' : A.fps >= 28 && A.low >= 14 ? 'Playable' : 'Struggling';
    this.result = { ...A, cpu: c, legs: this.ms.map(summary) };
    this.text = `${rate}: ${Math.round(A.fps)} frames a second, ${Math.round(A.low)} in the worst moments, longest stutter ${Math.round(A.worst)} ms (${A.hitches} over 100 ms). ` + LEGS.map((l, i) => `${l[0]} ${Math.round(this.result.legs[i].fps)}`).join(', ') + `. Limit: ${slow} (${c.toFixed(1)} ms of ${frame.toFixed(1)}). Picture ${el.width}×${el.height}, quality ${g.gfx.q.name}${gpu ? `, ${gpu}` : ''}.`;
    g.ui?.toast?.(this.text, 14); g.state.flags.speed = this.text; g.save?.();
  }
}
