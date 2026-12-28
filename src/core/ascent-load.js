// While the player shoots upward through a city that is still loading, optional street-level work (roof photos, extra building detail, ground previews)
// waits: it would be thrown away seconds later, and on a phone it lands on top of the busiest moments. Only climbing counts. Cruising or hovering
// high up loads everything as usual, or roofs would stay blank from the air. Terrain, solid things and the mapped base go on throughout.
export function ascentLoad(prior, above, verticalSpeed, busy) {
  if (!Number.isFinite(above) || !Number.isFinite(verticalSpeed)) return false;
  if (prior) return above > 60 && verticalSpeed > 12;
  return above > 80 && verticalSpeed > 30 && !!busy;
}
