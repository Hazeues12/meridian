// Fortress and companion: resources, build rules and a simple bond. Panel only; there is no physical base in the world yet.
export const PARTS = { gym: { name: 'Training hall', cost: 30 }, archive: { name: 'Archive', cost: 60 }, lab: { name: 'Crystal lab', cost: 40 }, vault: { name: 'Vault', cost: 90 } };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const MOODS = ['curious', 'content', 'worried', 'proud'];

export class Fortress {
  /** f: state.fortress ({built, resources, companion:{bond,mood}, parts?}) */
  constructor(f) { this.f = f; if (!Array.isArray(f.parts)) f.parts = []; f.resources = Math.max(0, Number.isFinite(f.resources) ? f.resources : 0); }
  gather(n) { if (n > 0) this.f.resources += Math.floor(n); }
  build(id) {
    const p = PARTS[id]; if (!p) return { ok: false, reason: 'unknown part' };
    if (this.f.parts.includes(id)) return { ok: false, reason: 'already built' };
    if (this.f.resources < p.cost) return { ok: false, reason: `need ${p.cost - this.f.resources} more resources` };
    this.f.resources -= p.cost; this.f.parts.push(id); this.f.built = true; return { ok: true };
  }
  /** kind: 'talk' | 'train' | 'gift' */
  interact(kind) {
    const c = this.f.companion, gain = { talk: 2, train: 3, gift: 5 }[kind]; if (!gain) return false;
    if (kind === 'gift') { if (this.f.resources < 5) return false; this.f.resources -= 5; }
    c.bond = clamp((c.bond || 0) + gain, 0, 100); c.mood = c.bond > 70 ? 'proud' : c.bond > 35 ? 'content' : 'curious'; return true;
  }
  neglect(n = 1) { const c = this.f.companion; c.bond = clamp((c.bond || 0) - n, 0, 100); if (c.bond < 10 && c.mood !== 'worried') c.mood = 'worried'; }
}
