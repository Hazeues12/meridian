import { starterMapBase, getInlineStarterMap } from '../data/starter-map.js';
// Main-thread side of the map-painting worker (data/drapeworker.js). paint() resolves with { bitmap, drawn } or rejects.
/* global __DRAPE_WORKER_SRC__ */
export class DrapeClient {
  constructor() {
    this.ok = false; this.pending = new Map(); this.seq = 0;
    this.aerial = true; this.aerialState = 'none'; // US aerial photos under the map; state: none | ok | partial | fail (last patch)
    let src = null;
    try { src = __DRAPE_WORKER_SRC__; } catch { src = null; }
    if (!src || typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') return;
    try {
      const url=URL.createObjectURL(new Blob([src],{type:'text/javascript'}));
      try{this.w=new Worker(url);}finally{URL.revokeObjectURL(url);}
      this.w.onmessage = (e) => { const p = this.pending.get(e.data.id); if (!p) { e.data.bitmap?.close?.(); return; } this.pending.delete(e.data.id); if (e.data.aerial && e.data.aerial !== 'none') this.aerialState = e.data.aerial; e.data.error ? p.rej(new Error(e.data.error)) : p.res(e.data); };
      this.w.onerror = () => { this.ok=false; this.w.terminate(); for (const p of this.pending.values()) p.rej(new Error('drape worker error')); this.pending.clear(); };
      const inline=getInlineStarterMap(); if(inline) this.w.postMessage({inlineStarter:inline});
      this.ok = true;
    } catch { this.ok = false; }
  }
  paint(job) {
    if (!this.ok) return Promise.reject(new Error('no drape worker'));
    const id = ++this.seq;
    return new Promise((res, rej) => { this.pending.set(id, { res, rej }); try{this.w.postMessage({ id, aerial: this.aerial, ...job, base: starterMapBase() });}catch(e){this.pending.delete(id);rej(e);} });
  }
}
