// During ascent, suspend optional street-level enrichment before the device
// hits its slow-frame governor. Terrain, physics, collision and mapped base
// tiles remain live. Hysteresis prevents churn at the altitude boundary.
export function ascentLoad(prior, above, verticalSpeed, busy) {
  if (!Number.isFinite(above) || !Number.isFinite(verticalSpeed)) return false;
  if (above >= 600) return true;
  if (prior && above > 120) return true;
  return above > 80 && verticalSpeed > 30 && !!busy;
}
