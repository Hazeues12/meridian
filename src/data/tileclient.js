import { decodeTile } from './tiledecode.js';
import { starterMapBase, getInlineStarterMap, inlineStarterTile } from './starter-map.js';
// Main-thread side of the tile workers. get() returns a Promise of a decoded tile; failures reject (offline, blocked, server error).
/* global __TILE_WORKER_SRC__ */
export class TileClient {
  constructor(n = 2) {
    this.workers = []; this.next = 0; this.pending = new Map(); this.seq = 0; this.ok = false;
    this.overture = true; // merge Overture's extra buildings and heights into each tile (Options can switch it off)
    this.inline = getInlineStarterMap();
    this.ok = Boolean(this.inline);
    let src = null;
    try { src = __TILE_WORKER_SRC__; } catch { src = null; }
    if (!src || typeof Worker === 'undefined') return;
    const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    for (let i = 0; i < n; i++) {
      try {
        const w = new Worker(url);
        w.onmessage = (e) => { const p = this.pending.get(e.data.id); if (!p) return; this.pending.delete(e.data.id); e.data.error ? p.rej(new Error(e.data.error)) : p.res(e.data.tile); };
        w.onerror = () => { for (const [id, p] of this.pending) if (p.w === w) { this.pending.delete(id); p.rej(new Error('worker error')); } };
        if(this.inline) w.postMessage({inlineStarter:this.inline});
        this.workers.push(w);
      } catch { /* blocked by the page's policy: no network tiles */ }
    }
    this.ok = this.workers.length > 0 || Boolean(this.inline);
  }
  async getInline(x,y,z,origin){
    const tile=await inlineStarterTile('vector',z,x,y);
    if(!tile) throw Error('No bundled detail for this tile');
    return decodeTile(new Uint8Array(await tile.arrayBuffer()),x,y,z,origin);
  }
  get(x, y, z, origin) {
    if (!this.ok) return Promise.reject(new Error('no tile workers'));
    if (!this.workers.length) return this.getInline(x,y,z,origin);
    const id = ++this.seq, w = this.workers[this.next++ % this.workers.length];
    const request=new Promise((res, rej) => { this.pending.set(id, { res, rej, w }); w.postMessage({ id, x, y, z, origin, base: starterMapBase(), overture: this.overture }); });
    return this.inline ? request.catch(()=>this.getInline(x,y,z,origin)) : request;
  }
}
