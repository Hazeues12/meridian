// Build-time index. Only request files that are shipped with the web build.
export function starterMapURL(kind, z, x, y, base) {
  if (!base || typeof __STARTER_MAP_KEYS__ === 'undefined') return null;
  const key = `${kind}/${z}/${x}/${y}`;
  if (!__STARTER_MAP_KEYS__[key]) return null;
  return new URL(`data/starter-map/${key}.${kind === 'terrain' ? 'png' : 'pbf'}`, base);
}
export function starterMapBase() {
  return typeof document !== 'undefined' && /^https?:/.test(document.baseURI) ? document.baseURI : null;
}
export async function fetchStarterMap(kind,z,x,y,base) {
  const url = starterMapURL(kind,z,x,y,base);
  if (!url) return null;
  try {
    const response = await fetch(url,{signal:AbortSignal.timeout(4000)});
    return response.ok ? response : null;
  } catch { return null; }
}
