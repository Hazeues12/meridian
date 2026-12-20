// What happens when the hero hits a building, from kinetic energy. Pure, so it is unit-tested.
// Energies are per kilogram of hero (m^2/s^2): the hero's mass cancels out of "do I get through" and only scales damage.
//
//  - Below BREACH_SPEED the hero bounces off; above ~30 m/s the wall still takes a little damage.
//  - Above it the hero punches through. Each wall absorbs energy according to how heavy the building is
//    (taller buildings have thicker, reinforced walls), so a slow pass bleeds most of the speed and a fast one barely notices.
//  - Damage grows with speed squared plus the energy the wall absorbed. A building's strength (damage.js buildingHp) comes from
//    its real height and footprint, so the same hit cracks a tower and flattens a house.
// The numbers are tuned for a game, not a structural engineering model.
export const BREACH_SPEED = 50;   // m/s (180 km/h): slower than this and walls win
export const SCRAPE_SPEED = 30;   // m/s: below this a bump does nothing at all
const SHOCK = 0.015, ABSORB = 0.1;

/** Specific energy one wall pass absorbs, from the building's height (m) and footprint (m^2). */
export function wallResistance(h, area) {
  const hh = Math.max(3, Number.isFinite(h) ? h : 3), aa = Math.max(20, Number.isFinite(area) ? area : 20);
  return 300 + Math.min(4200, hh * 12) + Math.min(900, Math.sqrt(aa) * 6);
}

/** speed: m/s into the wall (total speed, not just the normal part, since the hero is going through it). */
export function breach(speed, resist) {
  const v = Number.isFinite(speed) ? Math.max(0, speed) : 0;
  if (v < BREACH_SPEED) return { through: false, vAfter: 0, absorbed: 0 };
  const v2 = v * v - 2 * resist;
  if (v2 <= BREACH_SPEED * BREACH_SPEED * 0.25) return { through: false, vAfter: 0, absorbed: v * v / 2 }; // not enough to clear the wall: stopped in it
  return { through: true, vAfter: Math.sqrt(v2), absorbed: resist };
}

/** Hit points of damage one impact does. Never fire: impacts crack and break, heat vision burns. */
export function impactDamage(speed, absorbed) {
  const v = Number.isFinite(speed) ? Math.max(0, speed) : 0;
  if (v < SCRAPE_SPEED) return 0;
  return v * v * SHOCK + Math.max(0, absorbed) * ABSORB;
}
