// Diagnostics for known bug classes (Young Blood lesson: a selfCheck that grows with every bug found).
export function selfCheck(state, modules = []) {
  const p = [];
  const h = state.hero;
  for (const k of ['lat', 'lon', 'alt', 'yaw']) if (!Number.isFinite(h[k])) p.push(`hero.${k} is not finite`);
  if (h.energy < 0 || h.energy > 100) p.push(`hero energy out of range: ${h.energy}`);
  const ids = new Set();
  for (const i of [...state.incidents.active, ...state.incidents.history]) {
    if (ids.has(i.id)) p.push(`duplicate incident id ${i.id}`);
    ids.add(i.id);
  }
  for (const m of state.rep.memory) if (m.incident !== undefined && !ids.has(m.incident)) p.push(`orphan memory ref to incident ${m.incident}`);
  if (state.rep.memory.length > 200) p.push('rep.memory over cap');
  if (state.life.cash < -50000) p.push('life.cash below debt cap');
  for (const m of modules) if (typeof m?.selfCheck === 'function') p.push(...m.selfCheck());
  return p;
}
