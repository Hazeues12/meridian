let inline = null;
export function setInlineStarterMap(data) { inline=data; }
export function getInlineStarterMap() { return inline ?? globalThis.__MERIDIAN_INLINE_MAP__ ?? null; }
export async function inlineStarterTile(kind,z,x,y) {
  const raw=getInlineStarterMap()?.[`${kind}/${z}/${x}/${y}`];
  if(!raw || typeof DecompressionStream==='undefined') return null;
  const bytes=Uint8Array.from(atob(raw),c=>c.charCodeAt(0));
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate')));
}
// Build-time index. Only request files that are shipped with the web build.
export function starterMapURL(kind, z, x, y, base) {
  if (!base || typeof __STARTER_MAP_KEYS__ === 'undefined') return null;
  const key = `${kind}/${z}/${x}/${y}`;
  if (!__STARTER_MAP_KEYS__[key]) return null;
  return new URL(`data/starter-map/${key}.${kind === 'terrain' ? 'png' : 'pbf'}`, base);
}
export function starterMapBase() {
  if (globalThis.__MERIDIAN_BASE__) return globalThis.__MERIDIAN_BASE__; // the phone and desktop apps carry the core and read the big map files from the website
  return typeof document !== 'undefined' && /^https?:/.test(document.baseURI) ? document.baseURI : null;
}
export async function fetchStarterMap(kind,z,x,y,base,signal) {
  const embedded=await inlineStarterTile(kind,z,x,y).catch(()=>null);
  if(embedded) return embedded;
  const url = starterMapURL(kind,z,x,y,base);
  if (!url) return null;
  try {
    const local=AbortSignal.timeout(4000);const response = await fetch(url,{signal:signal&&AbortSignal.any?AbortSignal.any([signal,local]):signal??local});
    return response.ok ? response : null;
  } catch { return null; }
}
