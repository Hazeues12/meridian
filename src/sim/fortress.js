// Fortress and companion: resources, build rules, a simple bond, and where the base stands (state.fortress.site).
// The world model is in world/fortressview.js. Each part gives a lasting bonus (see bonuses()).
export const PARTS = {
  gym: { name: 'Training hall', cost: 30, gives: 'Energy recovers 30% faster everywhere' },
  archive: { name: 'Archive', cost: 60, gives: 'Keeps a record of every emergency you have handled' },
  lab: { name: 'Crystal lab', cost: 40, gives: 'Powers cost 15% less energy' },
  vault: { name: 'Vault', cost: 90, gives: 'Rescues earn 25% more resources' },
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const MOODS = ['curious', 'content', 'worried', 'proud'];

export class Fortress {
  /** f: state.fortress ({built, resources, companion:{bond,mood}, parts?}) */
  constructor(f) { this.f = f; if (!Array.isArray(f.parts)) f.parts = []; f.resources = Math.max(0, Number.isFinite(f.resources) ? f.resources : 0); }
  gather(n) { if (n > 0) this.f.resources += Math.floor(n * this.bonuses().resources); }
  /** Found (or move) the base at lat/lon. ok() decides whether the ground there is fit to build on. */
  found(lat, lon, ok = true) { if (!ok || !Number.isFinite(lat) || !Number.isFinite(lon)) return false; this.f.site = { lat, lon }; this.f.built = true; return true; }
  bonuses() { const p = this.f.parts || []; return { regen: p.includes('gym') ? 1.3 : 1, cost: p.includes('lab') ? 0.85 : 1, resources: p.includes('vault') ? 1.25 : 1, archive: p.includes('archive') }; }
  /** The archive's record: the latest emergencies handled. */
  record(entry) { if (!this.bonuses().archive) return; (this.f.log ||= []).unshift(entry); this.f.log.length = Math.min(this.f.log.length, 40); }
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
