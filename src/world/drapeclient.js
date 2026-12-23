import { answerWorker } from '../data/localmap.js';
import { starterMapBase, getInlineStarterMap } from '../data/starter-map.js';
// Main-thread side of the map-painting worker. Disconnected or abandoned
// requests must not starve the new city of ground textures or skyline.
const DEADLINE=26000;
/* global __DRAPE_WORKER_SRC__ */
export class DrapeClient {
  constructor({timeout=DEADLINE}={}) {
    this.ok=false;this.pending=new Map();this.seq=0;this.timeout=timeout;
    this.aerial=true;this.aerialState='none';this.src=null;
    try{this.src=__DRAPE_WORKER_SRC__;}catch{}
    this._start();
  }
  _start(){
    if(!this.src||typeof Worker==='undefined'||typeof OffscreenCanvas==='undefined')return;
    try{
      const url=URL.createObjectURL(new Blob([this.src],{type:'text/javascript'}));
      try{this.w=new Worker(url);}finally{URL.revokeObjectURL(url);}
      const w=this.w;
      w.onmessage=e=>{
        if(answerWorker(w,e.data))return;
        if(w!==this.w){e.data.bitmap?.close?.();e.data.glow?.close?.();return;}
        const p=this.pending.get(e.data.id);
        if(!p){e.data.bitmap?.close?.();e.data.glow?.close?.();return;}
        if(e.data.preview){if(p.preview)p.preview(e.data);else e.data.bitmap?.close?.();return;}
        this.pending.delete(e.data.id);clearTimeout(p.timer);
        if(e.data.aerial&&e.data.aerial!=='none')this.aerialState=e.data.aerial;
        e.data.error?p.rej(new Error(e.data.error)):p.res(e.data);
      };
      w.onerror=w.onmessageerror=()=>{if(this.w===w)this._stop(new Error('drape worker disconnected'));};
      const inline=getInlineStarterMap();if(inline)w.postMessage({inlineStarter:inline});
      this.ok=true;
    }catch{this._stop(new Error('drape worker unavailable'));}
  }
  _stop(error){
    this.ok=false;const old=this.w;this.w=null;old?.terminate();
    for(const p of this.pending.values()){clearTimeout(p.timer);p.rej(error);}
    this.pending.clear();
  }
  recenter(){
    this._stop(new Error('Map frame changed'));this.aerialState='none';this._start();
  }
  paint(job,preview=null){
    if(job.edge&&job.px>1){const d=job.S/(job.px-1)/2;job={...job,x0:job.x0-d,z0:job.z0-d,S:job.S+2*d};} // edge pixels centred on the border: neighbouring squares then agree there and no seam shows
    if(!this.ok)return Promise.reject(new Error('no drape worker'));
    const id=++this.seq;
    return new Promise((res,rej)=>{
      const timer=setTimeout(()=>{
        if(this.pending.has(id)){
          // A stuck worker can block all tiles, not just this one.
          this._stop(new Error('Map painting timed out'));this._start();
        }
      },this.timeout);
      this.pending.set(id,{res,rej,timer,preview});
      try{this.w.postMessage({id,aerial:this.aerial,...job,base:starterMapBase()});}
      catch(e){this._stop(e);}
    });
  }
}
