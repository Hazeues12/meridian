// Device-local cache for worldwide tiles already requested during play.
// 160 vector and terrain entries, 384 KiB each; the optional building cache
// has its own smaller entry count and size budget set by its worker.
export const SAVED_MAP_AREAS = 'meridian-saved-areas-v1';
export const SAVED_BUILDING_AREAS = 'meridian-saved-buildings-v1';
export const CACHE_PREFIX = 'meridian-world-v1-';
const KEEP = 160, MAX_BYTES = 384 * 1024;
const VECTOR_RAW_LIMIT=3*1024*1024, VECTOR_COMPRESSED_LIMIT=768*1024;
let writes = Promise.resolve();
export function worldTileKey(kind,z,x,y,base) {
  if (!base || !['vector','terrain','building'].includes(kind)) return null;
  const url = new URL(base);
  if (!/^https?:$/.test(url.protocol)) return null;
  return new URL(`./__meridian_tiles__/${kind}/${z}/${x}/${y}`,url).href;
}

// Vector tiles are transferred compressed by the provider but fetch exposes
// decoded bytes. Tokyo and many dense cities exceed the old raw storage cap.
// Keep a bounded compressed copy and return ordinary PBF bytes to every reader.
export async function cachedTileResponse(kind,bytes,type,maxBytes=MAX_BYTES){
  if(!bytes.byteLength)return null;
  if(bytes.byteLength<=maxBytes)return new Response(bytes,{headers:{'content-type':type}});
  if(kind!=='vector'||bytes.byteLength>VECTOR_RAW_LIMIT||typeof CompressionStream==='undefined'||typeof DecompressionStream==='undefined')return null;
  // Smaller custom limits in tests/callers are respected.
  const limit=maxBytes>=MAX_BYTES?VECTOR_COMPRESSED_LIMIT:maxBytes;
  const body=await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer();
  return body.byteLength<=limit?new Response(body,{headers:{'content-type':type,'x-meridian-deflate':'1'}}):null;
}
export function restoreCachedTile(response){
  if(!response||response.headers.get('x-meridian-deflate')!=='1')return response;
  if(!response.body||typeof DecompressionStream==='undefined')return null;
  return new Response(response.body.pipeThrough(new DecompressionStream('deflate')),{headers:{'content-type':response.headers.get('content-type')??'application/x-protobuf'}});
}
export async function readCachedWorldTile(kind,z,x,y,base,storage=globalThis.caches) {
  const key=worldTileKey(kind,z,x,y,base);
  if(!key||!storage)return null;
  for(const name of [kind==='building'?SAVED_BUILDING_AREAS:SAVED_MAP_AREAS,CACHE_PREFIX+kind]) {
    try {const hit=await (await storage.open(name)).match(key);if(hit){const r=restoreCachedTile(hit);if(r)return r;}} catch {}
  }
  return null;
}

export async function worldTile(kind,z,x,y,base,network,{storage=globalThis.caches,keep=KEEP,maxBytes=MAX_BYTES}={}) {
  const key=worldTileKey(kind,z,x,y,base);
  let cache;
  if (key && storage) try {
    const pinned=await (await storage.open(kind==='building'?SAVED_BUILDING_AREAS:SAVED_MAP_AREAS)).match(key);
    if(pinned){const r=restoreCachedTile(pinned);if(r)return r;}
    cache=await storage.open(CACHE_PREFIX+kind);
    const hit=await cache.match(key);
    if(hit){const r=restoreCachedTile(hit);if(r)return r;}
  } catch {}
  const reply=await network();
  if (!cache || !reply.ok || reply.type==='opaque') return reply;
  const copy=reply.clone();
  writes=writes.catch(()=>{}).then(async()=>{
    const bytes=await copy.arrayBuffer();
    const packed=await cachedTileResponse(kind,bytes,reply.headers.get('content-type')||'application/octet-stream',maxBytes);
    if(!packed)return;
    await cache.put(key,packed);
    const keys=await cache.keys();
    await Promise.all(keys.slice(0,Math.max(0,keys.length-keep)).map(k=>cache.delete(k)));
  });
  // Save this quietly without putting storage on the rendering path.
  void writes.catch(()=>{});
  return reply;
}
