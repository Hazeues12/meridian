// Loads the baked packs. Browser build: base64(deflate(pack)) inlined on window.__MERIDIAN_DATA__.
// Tests/dev: pass raw pack bytes (Uint8Array) instead of strings.
import { readPack, inflate, bytesFromBase64 } from './pack.js';
import {decodeLaunchWorld} from './world-launch.js';
import {correctCountryAnchor} from './country-anchors.js';
import {correctCityAnchor} from './place-corrections.js';
import {decodeNycLaunch} from './nyc-launch.js';

async function one(v) {
  if (typeof v === 'string') return readPack(await inflate(bytesFromBase64(v)));
  if (v && typeof v.url === 'string') { // web build: deflated pack beside the page
    const again = () => new Promise((d) => setTimeout(d, 900)).then(() => fetch(v.url)); // one dropped download should not stop the game
    const r = await (v.request ?? fetch(v.url,{priority:v.lazy?'low':'high',...(v.timeout?{signal:AbortSignal.timeout(v.timeout)}:{})}).then((q) => (q.ok || v.lazy || v.timeout ? q : again()), (e) => { if (v.lazy || v.timeout) throw e; return again(); })); if (!r.ok) throw new Error(`could not download ${v.url} (${r.status})`);
    return readPack(await inflate(new Uint8Array(await r.arrayBuffer())));
  }
  if (v instanceof Uint8Array) return readPack(v);
  throw new Error('pack source must be a base64 string or Uint8Array');
}

/**
 * @returns {Promise<{world:object, nyc:object|null, nycLater:Promise|null}>}
 * Web builds outside NYC keep its big pack on demand. startNyc returns the shared download.
 */
export async function loadPacks(src = globalThis.__MERIDIAN_DATA__, onProgress = () => {}, {prefetchNyc=false,launchNyc=false}={}) {
  if (!src || !src.world || !src.nyc) throw new Error('Baked world data is missing from this build.');
  onProgress('Unpacking world map…');
  const launchLater=src.nyc.lazy&&launchNyc&&src.nycLaunch?one(src.nycLaunch).then(decodeNycLaunch).catch(()=>null):null;
  // Request the small exact starting district before the much larger city.
  let nycLater=null;
  const startNyc=()=>{if(!nycLater){nycLater=launchLater?launchLater.then(()=>one(src.nyc)):one(src.nyc);nycLater.catch(()=>{});}return nycLater;};
  if(src.nyc.lazy&&prefetchNyc)startNyc();
  const worker=src===globalThis.__MERIDIAN_DATA__?globalThis.__MERIDIAN_WORLD_READY__:null;
  const world = worker?await worker.catch(async()=>decodeLaunchWorld(await one(src.world))):decodeLaunchWorld(await one(src.world));
  if(Array.isArray(world.header.countries))world.header.countries=world.header.countries.map(correctCountryAnchor);
  if(Array.isArray(world.header.cities))world.header.cities=world.header.cities.map(correctCityAnchor);
  if (src.nyc.lazy) return { world, nyc: null, nycLater,launchLater,startNyc };
  onProgress('Unpacking New York…');
  const nyc = await one(src.nyc);
  return { world, nyc, nycLater: null };
}
