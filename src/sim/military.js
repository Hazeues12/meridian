// Armor and component damage model (from the Forge of War design). Generic vehicles and shells; no real-world weapon data.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const SHELLS = { light: { name: 'Light shell', pen: 60, dmg: 40 }, medium: { name: 'Medium shell', pen: 110, dmg: 70 }, heavy: { name: 'Heavy shell', pen: 190, dmg: 120 } };
export const VEHICLES = {
  light:  { name: 'Light tank',  armor: { front: 40, side: 25, rear: 18, top: 12 }, crew: 3, hp: { hull: 100, engine: 70, turret: 80 } },
  medium: { name: 'Medium tank', armor: { front: 80, side: 50, rear: 35, top: 20 }, crew: 4, hp: { hull: 140, engine: 90, turret: 110 } },
  heavy:  { name: 'Heavy tank',  armor: { front: 140, side: 90, rear: 60, top: 30 }, crew: 5, hp: { hull: 200, engine: 120, turret: 160 } },
};

/** Armor presented to a shell hitting a plate sloped `slopeDeg` from perpendicular: effective = thickness / cos(slope). */
export function effectiveThickness(thick, slopeDeg) { const s = clamp(Number.isFinite(slopeDeg) ? slopeDeg : 0, 0, 89); return thick / Math.cos((s * Math.PI) / 180); }
/** → { effective, penetrates, ricochet }. Very sloped hits ricochet outright. */
export function penetration(shellPen, thick, slopeDeg) {
  const effective = effectiveThickness(thick, slopeDeg), ricochet = slopeDeg >= 75;
  return { effective, ricochet, penetrates: !ricochet && shellPen >= effective };
}

export function makeVehicle(kind) {
  const t = VEHICLES[kind]; if (!t) throw new Error('unknown vehicle ' + kind);
  return { kind, hp: { ...t.hp }, crew: t.crew, ammoHit: false, burning: false };
}
export function status(v) {
  if (v.ammoHit || v.hp.hull <= 0) return 'destroyed';
  if (v.crew <= 0) return 'knocked out';
  if (v.hp.engine <= 0) return 'immobilized';
  if (v.hp.turret <= 0) return 'gun disabled';
  return 'operational';
}
/** Fire one shell at a zone ('front'|'side'|'rear'|'top'). Mutates the vehicle; returns a log line. */
export function fire(v, shell, zone, slopeDeg, rng = Math.random) {
  const t = VEHICLES[v.kind], s = typeof shell === 'string' ? SHELLS[shell] : shell;
  const p = penetration(s.pen, t.armor[zone] ?? t.armor.front, slopeDeg);
  if (p.ricochet) return { ...p, result: 'ricochet' };
  if (!p.penetrates) return { ...p, result: 'bounced' };
  const margin = clamp((s.pen - p.effective) / s.pen, 0, 1), dmg = s.dmg * (0.7 + margin);
  const parts = ['hull', 'engine', 'turret'], hit = parts[Math.floor(rng() * parts.length)];
  v.hp[hit] = Math.max(0, v.hp[hit] - dmg);
  if (rng() < 0.35 + margin * 0.3) v.crew = Math.max(0, v.crew - 1);
  if (rng() < 0.1 + margin * 0.12) v.ammoHit = true;
  if (hit === 'engine' && rng() < 0.3) v.burning = true;
  return { ...p, result: 'penetrated', part: hit, damage: Math.round(dmg), status: status(v) };
}
