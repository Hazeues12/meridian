// Loads the baked packs. Browser build: base64(deflate(pack)) inlined on window.__MERIDIAN_DATA__.
// Tests/dev: pass raw pack bytes (Uint8Array) instead of strings.
import { readPack, inflate } from './pack.js';
import {decodeLaunchWorld} from './world-launch.js';
import {correctCountryAnchor} from './country-anchors.js';
import {correctCityAnchor} from './place-corrections.js';

function b64ToBytes(s) {
  const bin = atob(s);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u;
}

async function one(v) {
  if (typeof v === 'string') return readPack(await inflate(b64ToBytes(v)));
  if (v && typeof v.url === 'string') { // web build: deflated pack beside the page
    const r = await (v.request ?? fetch(v.url,{priority:v.lazy?'low':'high'})); if (!r.ok) throw new Error(`could not download ${v.url} (${r.status})`);
    return readPack(await inflate(new Uint8Array(await r.arrayBuffer())));
  }
  if (v instanceof Uint8Array) return readPack(v);
  throw new Error('pack source must be a base64 string or Uint8Array');
}

/**
 * @returns {Promise<{world:object, nyc:object|null, nycLater:Promise|null}>}
 * A web build marks New York as lazy: the game starts without it and nycLater resolves when the download finishes.
 */
export async function loadPacks(src = globalThis.__MERIDIAN_DATA__, onProgress = () => {}, {prefetchNyc=false}={}) {
  if (!src || !src.world || !src.nyc) throw new Error('Baked world data is missing from this build.');
  onProgress('Unpacking world map…');
  const nycLater=src.nyc.lazy&&prefetchNyc?one(src.nyc):null;nycLater?.catch(()=>{});
  const world = decodeLaunchWorld(await one(src.world));
  if(Array.isArray(world.header.countries))world.header.countries=world.header.countries.map(correctCountryAnchor);
  if(Array.isArray(world.header.cities))world.header.cities=world.header.cities.map(correctCityAnchor);
  if (src.nyc.lazy) return { world, nyc: null, nycLater:nycLater??one(src.nyc) };
  onProgress('Unpacking New York…');
  const nyc = await one(src.nyc);
  return { world, nyc, nycLater: null };
}
