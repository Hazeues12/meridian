import '../core/fast-math.js';
import { worldTile } from './world-tile-cache.js';
import { fetchStarterMap, setInlineStarterMap } from './starter-map.js';
// Web Worker: fetches OpenFreeMap vector tiles and decodes them off the main thread, so flying never hitches on a big city tile.
import { decodeTile, transferablesOf } from './tiledecode.js';
import { decodeRoadTile } from './road-tile.js';
import { LOCAL, packed } from './localmap.js'; import { localVector, realTile } from './local-tiles.js'; import { localCover } from './local-cover.js';
import { PMTiles } from 'pmtiles';
import { decodePlateau, decodeBlock, decodeI3S, readPacked } from './plateau-tile.js';
import { decodePack } from './roof-pack.js';
import { SurveyTree } from './survey-tree.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { heightsFor } from './block-heights.js';
import { boxesOf, coverOf } from './suburb-tile.js';

// Overture buildings (OpenStreetMap merged with Microsoft and Google machine-mapped footprints, most with heights).
// Overture keeps about three monthly releases online, so the releases are read from the store itself, newest first; its catalog (often too busy to answer) is the backup.
const OV_CATALOG = 'https://stac.overturemaps.org/catalog.json';
const ovUrl = (rel, theme = 'buildings') => `https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com/tiles/${rel}/${theme}.pmtiles`;
const OV_LIST = 'https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com/?list-type=2&prefix=tiles/&delimiter=/';
const REL = /\d{4}-\d{2}-\d{2}\.\d+/g;
/** Release names online now, newest first. */
export async function ovReleases(get = (u) => fetch(u, { signal: AbortSignal.timeout(8000) })) {
  for (const u of [OV_LIST, OV_CATALOG]) { try { const r = await get(u); if (!r.ok) continue; const l = [...new Set((await r.text()).match(REL) || [])].sort().reverse(); if (l.length) return l; } catch { /* try the other */ } }
  return [];
}
let ovP = null, ovRetryAt = 0, ovRel = null, baseP = null;
function overture() {
  if (!ovP && Date.now() >= ovRetryAt) ovP = (async () => {
    const rels = await ovReleases();
    for (const rel of [...new Set(rels.filter(Boolean))]) { try { const pm = new PMTiles(ovUrl(rel)); await pm.getHeader(); ovRel = rel; return pm; } catch { /* that release is gone: try the one before */ } }
    throw Error('no Overture release reachable');
  })().catch((e) => { ovP = null; ovRetryAt = Date.now() + 300000; throw e; });
  return ovP;
}
const richTiles=new Map();
function overtureTile(z,x,y,want,base) {
  if(LOCAL||!want||z!==14)return Promise.resolve(null);
  const key=x+','+y;
  const old=richTiles.get(key);
  if(old&&old.expires>Date.now())return old.promise;
  const promise=(async()=>{
    const saved=await worldTile('building',z,x,y,base,async()=>{
      const local=await fetchStarterMap('building',z,x,y,base);
      if(local)return local;
      if(globalThis.navigator?.onLine===false)return new Response(null,{status:503});
      const pm=await overture();
      const row=await pm?.getZxy(14,x,y,AbortSignal.timeout(12000));
      return row?.data?new Response(row.data):new Response(null,{status:404});
    },{keep:24,maxBytes:768*1024});
    return saved.ok?new Uint8Array(await saved.arrayBuffer()):null;
  })().catch(()=>null);
  richTiles.set(key,{promise,expires:Date.now()+30000});
  if(richTiles.size>14)richTiles.delete(richTiles.keys().next().value);
  return promise;
}
/** Lighter jobs for the land between cities: building boxes at any zoom, and ground cover. */
let dracoP = null;
/** The mesh decoder Japan's survey needs (Google Draco, Apache 2.0), fetched the first time it is wanted. */
const draco_ = (base) => (dracoP ??= (async () => { const at = new URL('lib/draco/', base).href, [js, wasm] = await Promise.all(['draco_wasm_wrapper.js', 'draco_decoder.wasm'].map(async (f) => { const r = await fetch(at + f); if (!r.ok) throw Error('decoder ' + r.status); return f.endsWith('js') ? r.text() : r.arrayBuffer(); })); const make = new Function(js + ';return DracoDecoderModule;')(); return new Promise((res) => make({ wasmBinary: wasm }).then((m) => res({ m }))); })().catch((e) => { dracoP = null; throw e; }));
let tree = null;
/** One block of a published city, cut to what stands near the hero. */
async function surveyJob(c, base) {
  const r = await fetch(c.type === 'pack' ? new URL(c.u, base) : c.u, { signal: AbortSignal.timeout(40000) }); if (!r.ok) throw Error('survey ' + r.status); let u = new Uint8Array(await r.arrayBuffer()); const n = c.near;
  if (c.type === 'pack') { u = new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()); const t = decodePack(u, c.i, c.j, n); t.list.cut = !t.all; return t.list; }
  if (c.type === '3dt') await MeshoptDecoder.ready; const draco = c.type === '3dt' || c.geo ? (await draco_(base)).m : null, t = c.type === 'i3s' ? decodeI3S(u, c.at, c.g, { split: !!c.split, draco }) : decodeBlock(u, { draco, meshopt: MeshoptDecoder }, c.m ?? null); if (c.move) for (const q of t) { q.lat += c.move[0]; q.lon += c.move[1]; }
  const k = 111320 * Math.cos((n.lat * Math.PI) / 180), out = t.filter((q) => Math.hypot((q.lat - n.lat) * 111320, (q.lon - n.lon) * k) < n.r); out.cut = out.length < t.length; return out;
}
async function areaJob(d) {
  const { id, kind, x, y, z, origin, base, cap } = d;
  if (kind === 'plateau' && LOCAL) { const u = await packed('wm/japan.bin', base), t = readPacked(u, cap || null); self.postMessage({ id, tile: t }); return; }
  if (kind === 'plateau') { const { m } = await draco_(base), r = await fetch(cap, { signal: AbortSignal.timeout(25000) }); if (!r.ok) throw Error('survey ' + r.status); const t = decodePlateau(new Uint8Array(await r.arrayBuffer()), m); self.postMessage({ id, tile: t }, t.flatMap((q) => [q.tri.buffer, q.g.y.buffer])); return; }
  if (kind === 'survey-list') { tree ??= new SurveyTree(); self.postMessage({ id, tile: await tree.near(cap.src, cap.lat, cap.lon, cap.R) }); return; }
  if (kind === 'survey') { const t = await surveyJob(cap, base); self.postMessage({ id, tile: { list: [...t], cut: t.cut } }, t.flatMap((q) => [q.tri.buffer, q.g.y.buffer])); return; }
  if (LOCAL && kind === 'boxes') { // the same buildings the full tiles will show, as light boxes; coarser squares join their four (or sixteen) tiles
    const k = 2 ** (14 - z), parts = []; for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { const b = await localVector(14, x * k + i, y * k + j, base); if (b) parts.push(boxesOf(b, x * k + i, y * k + j, 14, origin, Math.ceil(cap / k / k))); }
    const n = parts.reduce((s, p) => s + p.big.length, 0), box = new Float32Array(n * 6), big = new Uint8Array(n), tone = new Uint8Array(n); let o = 0; for (const p of parts) { box.set(p.box, o * 6); big.set(p.big, o); tone.set(p.tone, o); o += p.big.length; } self.postMessage({ id, tile: { x, y, z, box, big, tone } }, [box.buffer, big.buffer, tone.buffer]); return;
  }
  if (LOCAL) { const g = await localCover(x, y, z, base); self.postMessage({ id, tile: g }, [g.buffer]); return; }
  if (kind === 'boxes') { let buf; if (z === 14) buf = await overtureTile(14, x, y, true, base); else { const pm = await overture(); buf = (await pm.getZxy(z, x, y, AbortSignal.timeout(15000)))?.data; } const t = boxesOf(buf ? new Uint8Array(buf) : null, x, y, z, origin, cap); self.postMessage({ id, tile: t }, [t.box.buffer, t.big.buffer, t.tone.buffer]); return; }
  await overture(); if (!ovRel) throw Error('no Overture release reachable'); baseP ??= new PMTiles(ovUrl(ovRel, 'base')); const row = await baseP.getZxy(z, x, y, AbortSignal.timeout(15000)), g = coverOf(row?.data ? new Uint8Array(row.data) : null); self.postMessage({ id, tile: g }, [g.buffer]);
}
async function bounded(promise,ms){
 let timer;
 return Promise.race([promise,new Promise(resolve=>{timer=setTimeout(()=>resolve(null),ms);})])
  .finally(()=>clearTimeout(timer));
}

const TILEJSON = 'https://tiles.openfreemap.org/planet';
let template = null, templateFailedAt = 0, asking = null; // one question at a time: dozens of tiles used to ask it together whenever the service was out of reach
async function urlFor(z, x, y) {
  if (!template) {
    if (Date.now() - templateFailedAt < 30000) throw new Error('tile service unreachable');
    asking ??= fetch(TILEJSON,{signal:AbortSignal.timeout(6000)}).then((r) => r.json()).then((j) => { template = j.tiles[0]; }, (e) => { templateFailedAt = Date.now(); throw e; }).finally(() => { asking = null; });
    await asking;
  }
  return template.replace('{z}', z).replace('{x}', x).replace('{y}', y);
}

self.onmessage = async (e) => {
  if(e.data.wmReply)return; // answered in localmap.js
  if(e.data.inlineStarter){ setInlineStarterMap(e.data.inlineStarter); return; }
  if (e.data.kind) { try { await areaJob(e.data); } catch (err) { self.postMessage({ id: e.data.id, error: String(err?.message || err) }); } return; }
  const { id, x, y, z, origin, base, overture: wantOverture = true, detail = false, roadsOnly=false } = e.data;
  // Preserve fast-source heights on ordinary arrivals. Only the explicitly requested
  // nearby detail job waits longer for the optional polygons.
  const ovTile = bounded(overtureTile(z,x,y,wantOverture&&!roadsOnly,base),detail?17500:1800);
  try {
    const road=roadsOnly?await fetchStarterMap('road',z,x,y,base):null;
    const r = road ?? (LOCAL ? await localVector(z,x,y,base).then((b)=>new Response(b,{status:200})) : await fetchStarterMap('vector', z, x, y, base) ?? await worldTile('vector',z,x,y,base,async()=>fetch(await urlFor(z,x,y),{signal:AbortSignal.timeout(12000)})));
    let buf = new Uint8Array(0);
    if (r.ok) buf = new Uint8Array(await r.arrayBuffer());
    else if (r.status !== 404 && r.status !== 204) throw new Error(`tile ${r.status}`);
    if(roadsOnly){if(!buf.byteLength)throw Error('No mapped road tile');const tile=decodeRoadTile(buf,x,y,z,origin);self.postMessage({id,tile},transferablesOf(tile));return;}
    const extra=await ovTile,measured=detail||z!==14?null:await bounded(heightsFor(x,y,base),2500);
    const tile = detail&&!extra ? null : decodeTile(buf, x, y, z, origin,{overture:extra,onlyNew:detail,heightsOnly:!detail,measured});
    if(LOCAL&&tile)tile.estimated=!(await realTile(x,y,base));
    self.postMessage({ id, tile }, tile?transferablesOf(tile):[]);
  } catch (err) {
    self.postMessage({ id, error: String(err && err.message || err) });
  }
};
