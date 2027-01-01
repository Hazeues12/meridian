// Shapes that the first minute can do without travel in files of their own, so that the game itself arrives sooner. The one-file copy, tests and
// development read the same data from the modules.
/* global __LATE__ */
import { inflate } from '../data/pack.js';
export async function lateData(name) {
  if (typeof __LATE__ !== 'undefined' && __LATE__) {
    const url = new URL('late/' + name + '.bin', globalThis.__MERIDIAN_BASE__ ?? document.baseURI); let r = await fetch(url, { priority: 'low' }).catch(() => null);
    if (!r?.ok) { await new Promise((d) => setTimeout(d, 2500)); r = await fetch(url); } if (!r.ok) throw Error(name + ' ' + r.status); return JSON.parse(new TextDecoder().decode(await inflate(new Uint8Array(await r.arrayBuffer()))));
  } else return name === 'rocks' ? import('../data/rock-shapes.js') : import('../data/undergrowth.js');
}
