// A short guided first outing for each hero type: move the way it moves, use both powers, try its special move,
// then save someone. Shown in the objective box until done (or skipped); each step gives experience and the
// last gives a skill point. Progress is kept per hero type in state.training.

const SPECIAL = {
  paragon: { text: 'Boost past the speed of sound (Shift, speed 3 or higher)', test: (g) => Math.hypot(g.fs.vx, g.fs.vy, g.fs.vz) > 360 },
  velocity: { text: 'Slow time down: hold Shift while running', test: (g) => g.kits.slow },
  tidecaller: { text: 'Dive in and swim fast through the water', test: (g) => g.fs.depth > 1 && Math.hypot(g.fs.vx, g.fs.vz) > 40 },
  weaver: { text: 'Swing from a building: jump, then hold Shift in the air', test: (g) => !!g.kits.swing },
  colossus: { text: 'Make a super leap: hold Shift as you jump', test: (g) => !g.fs.grounded && g.fs.mode !== 'fly' && g.fs.y - (g.env?.groundAt?.(g.fs.x, g.fs.z) ?? 0) > 250 },
  arcanist: { text: 'Open a portal: aim somewhere and press Shift', event: 'hero:blink', match: (e) => e.kind === 'arcanist' && e.d > 300 },
  blink: { text: 'Long jump: tap Shift', event: 'hero:blink', match: (e) => e.kind === 'blink' && e.d > 1000 },
  kinetic: { text: 'Lift something with your mind from far away (Q, more than 40 m)', test: (g) => { const b = g.powers?.held; return !!b && (b._grabD || 0) > 40; } },
  pyre: { text: 'Fly as a living flame at more than 250 m/s', test: (g) => g.fs.mode === 'fly' && Math.hypot(g.fs.vx, g.fs.vy, g.fs.vz) > 250 },
  bastion: { text: 'Boost the suit past 300 m/s (Shift, speed 3 or higher)', test: (g) => g.fs.mode === 'fly' && Math.hypot(g.fs.vx, g.fs.vy, g.fs.vz) > 300 },
  fulcrum: { text: 'Crush down from the sky: fly up, then press Shift', event: 'hero:slam', match: () => true },
  rime: { text: 'Launch off an ice ramp: skate fast and press Shift', event: 'hero:ramp', match: () => true },
  arclight: { text: 'Dash as a bolt of lightning: aim and press Shift', event: 'hero:blink', match: (e) => e.kind === 'arclight' },
  kaida: { text: 'Charge a spirit wave: hold right mouse for a second, then let go', event: 'hero:wave', match: (e) => e.charge > 0.8 },
  wildform: { text: 'Change form: press Shift to become a hawk', event: 'hero:form', match: (e) => e.form === 'hawk' },
  veil: { text: 'Phase: press Shift and walk through a wall', event: 'hero:phase', match: () => true },
  nightjar: { text: 'Fire the grapple at a rooftop (aim and press Shift)', event: 'hero:grapple', match: () => true },
  verdant: { text: 'Ride a vine up: hold Shift', event: 'hero:vine', match: () => true },
  umbra: { text: 'Shadow-step: aim and press Shift', event: 'hero:blink', match: (e) => e.kind === 'umbra' },
  echo: { text: 'Boom jump: press Shift on the ground', event: 'hero:boom', match: () => true },
  minim: { text: 'Shrink: press Shift', event: 'hero:shrink', match: () => true },
};

/** The steps for a hero type. Pure. */
export function stepsFor(a) {
  const L = a.labels, fly = a.move === 'fly';
  return [
    { id: 'move', text: fly ? 'Take off (F) and fly 400 m' : a.move === 'blink' ? 'Blink a few times (left mouse) to cover 400 m' : 'Move 400 m', need: 400, kind: 'distance' },
    { id: 'p1', text: `Use ${L.primary} (left mouse) 3 times`, need: 3, kind: 'use0' },
    { id: 'p2', text: `Use ${L.secondary} (right mouse) 2 times`, need: 2, kind: 'use1' },
    { id: 'special', text: SPECIAL[a.id].text, need: 1, kind: 'special' },
    { id: 'save', text: 'Save someone at the next emergency (hold E nearby)', need: 1, kind: 'rescue' },
  ];
}

export class Training {
  constructor(game) {
    this.g = game; game.state.training ||= {}; this.dist = 0; this.last = null;
    game.bus?.on('incident:rescued', () => this._bump('rescue'));
    for (const id of Object.keys(SPECIAL)) if (SPECIAL[id].event) game.bus?.on(SPECIAL[id].event, (e) => { if (this.a?.id === id && SPECIAL[id].match(e)) this._bump('special'); });
  }
  get a() { return this.g.kits?.a; }
  st() { const a = this.a; return a ? (this.g.state.training[a.id] ||= { step: 0, n: 0, base0: null, base1: null }) : null; }
  skip() { const s = this.st(); if (s) { s.step = 99; this.g.ui?.toast?.('Training skipped', 2); } }
  restart() { const s = this.st(); if (s) Object.assign(s, { step: 0, n: 0, base0: null, base1: null }); }
  /** { title, text, n, need } for the HUD, or null when done. */
  current() { const a = this.a, s = this.st(); if (!a || !s || !this.g.state.character?.created) return null; const steps = stepsFor(a), k = steps[s.step]; if (!k) return null; return { title: `Training · ${a.name} (${s.step + 1}/${steps.length})`, text: k.text, n: Math.min(k.need, Math.floor(s.n)), need: k.need }; } // training starts once you have made your hero
  _bump(kind, by = 1) { const a = this.a, s = this.st(); if (!a || !s) return; const k = stepsFor(a)[s.step]; if (!k || k.kind !== kind) return; s.n += by; if (s.n >= k.need) this._next(); }
  _next() {
    const g = this.g, a = this.a, s = this.st(), steps = stepsFor(a); s.step++; s.n = 0; s.base0 = s.base1 = null;
    g.kits?.skills?.gain?.(a.id, 40);
    if (s.step >= steps.length) { const b = g.kits?.skills?.of(a.id); if (b) b.points++; g.ui?.toast?.(`Training done: you know how to be ${a.name}. A skill point is waiting in Menu → Skills.`, 6); g.save?.(); }
    else g.ui?.toast?.(`Done. Next: ${steps[s.step].text}`, 4);
  }
  update(dt) {
    const g = this.g, a = this.a, s = this.st(); if (!a || !s || g.space?.active || g.creator?.open) return; const k = stepsFor(a)[s.step]; if (!k) return;
    const fs = g.fs, uses = g.kits.skills.of(a.id).uses;
    if (k.kind === 'distance') { const p = [fs.x, fs.z]; if (this.last) { const d = Math.hypot(p[0] - this.last[0], p[1] - this.last[1]); if (d < 3000) this._bump('distance', d); } this.last = p; }
    else this.last = null;
    if (k.kind === 'use0') { s.base0 ??= uses[0]; s.n = uses[0] - s.base0; if (s.n >= k.need) this._next(); }
    if (k.kind === 'use1') { s.base1 ??= uses[1]; s.n = uses[1] - s.base1; if (s.n >= k.need) this._next(); }
    if (k.kind === 'special') { const sp = SPECIAL[a.id]; if (sp.test && sp.test(g)) this._bump('special'); }
  }
}
