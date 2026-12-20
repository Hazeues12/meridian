import { starterMapBase } from './starter-map.js';
// Main-thread side of the tile workers. get() returns a Promise of a decoded tile; failures reject (offline, blocked, server error).
/* global __TILE_WORKER_SRC__ */
export class TileClient {
  constructor(n = 2) {
    this.workers = []; this.next = 0; this.pending = new Map(); this.seq = 0; this.ok = false;
    let src = null;
    try { src = __TILE_WORKER_SRC__; } catch { src = null; }
    if (!src || typeof Worker === 'undefined') return;
    const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    for (let i = 0; i < n; i++) {
      try {
        const w = new Worker(url);
        w.onmessage = (e) => { const p = this.pending.get(e.data.id); if (!p) return; this.pending.delete(e.data.id); e.data.error ? p.rej(new Error(e.data.error)) : p.res(e.data.tile); };
        w.onerror = () => { for (const [id, p] of this.pending) if (p.w === w) { this.pending.delete(id); p.rej(new Error('worker error')); } };
        this.workers.push(w);
      } catch { /* blocked by the page's policy: no network tiles */ }
    }
    this.ok = this.workers.length > 0;
  }
  get(x, y, z, origin) {
    if (!this.ok) return Promise.reject(new Error('no tile workers'));
    const id = ++this.seq, w = this.workers[this.next++ % this.workers.length];
    return new Promise((res, rej) => { this.pending.set(id, { res, rej, w }); w.postMessage({ id, x, y, z, origin, base: starterMapBase() }); });
  }
}
