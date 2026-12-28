import { answerWorker } from './localmap.js';
import { decodeTile } from './tiledecode.js';
import {decodeRoadTile} from './road-tile.js';
import { starterMapBase, getInlineStarterMap, fetchStarterMap } from './starter-map.js';
import { readCachedWorldTile } from './world-tile-cache.js';
// Worker is preferred. A failed or stalled worker must not strand the map queue.
const DEADLINE=22000;
/* global __TILE_WORKER_SRC__ */
export class TileClient {
  constructor(n=2,{timeout=DEADLINE}={}) {
    this.workers=[];this.next=0;this.pending=new Map();this.seq=0;this.timeout=timeout;
    this.overture=true;
    this.inline=getInlineStarterMap();
    this.base=starterMapBase();
    this.workerCount=n;this.generation=0;this.src=null;
    try{this.src=__TILE_WORKER_SRC__;}catch{}
    this._startWorkers();
  }
  _startWorkers(){
    if(!this.src||typeof Worker==='undefined')return;
    const url=URL.createObjectURL(new Blob([this.src],{type:'text/javascript'}));
    try{
      for(let i=0;i<this.workerCount;i++){
        let w;
        try{
          w=new Worker(url);
          w.onmessage=({data})=>answerWorker(w,data)||this._settle(data.id,data.error?new Error(data.error):null,data.tile);
          w.onerror=w.onmessageerror=()=>this._drop(w);
          if(this.inline)w.postMessage({inlineStarter:this.inline});
          this.workers.push(w);
        }catch{w?.terminate();}
      }
    }finally{URL.revokeObjectURL(url);}
  }
  // An old worker may still be decoding a dense city after fast travel.
  // Terminate that pool and reject its promises without retrying old tiles.
  recenter(){
    this.generation++;
    const old=this.workers.splice(0);
    for(const w of old)w.terminate();
    const reason=new Error('Map frame changed');reason.cancelled=true;
    for(const id of this.pending.keys())this._settle(id,reason);
    this.next=0;this._startWorkers();
  }
  get ok(){return !!(this.workers.length||this.inline||this.base);}
  _settle(id,error,tile){
    const p=this.pending.get(id);
    if(!p)return;
    this.pending.delete(id);clearTimeout(p.timer);
    if(error)p.rej(error);else p.res(tile);
  }
  _drop(w){
    this.workers=this.workers.filter(k=>k!==w);
    w.terminate();
    for(const [id,p] of this.pending)if(p.w===w)this._settle(id,new Error('Map worker disconnected'));
  }
  async getInline(x,y,z,origin){
    const tile=await fetchStarterMap('vector',z,x,y,this.base)??await readCachedWorldTile('vector',z,x,y,this.base);
    if(!tile)throw new Error('No saved detail for this tile');
    return decodeTile(new Uint8Array(await tile.arrayBuffer()),x,y,z,origin);
  }
  async getRoads(x,y,z,origin){
    const generation=this.generation;
    if(this.workers.length){
      try{return await this._request(x,y,z,origin,false,{roadsOnly:true});}
      catch(e){if(e.cancelled||generation!==this.generation)throw e;}
    }
    const tile=await fetchStarterMap('road',z,x,y,this.base)??await fetchStarterMap('vector',z,x,y,this.base)??await readCachedWorldTile('vector',z,x,y,this.base);
    if(!tile)throw Error('No saved road detail');
    return decodeRoadTile(new Uint8Array(await tile.arrayBuffer()),x,y,z,origin);
  }
  getDetail(x,y,z,origin){
    if(!this.workers.length||!this.overture)return Promise.resolve(null);
    return this._request(x,y,z,origin,true).catch(()=>null);
  }
  get(x,y,z,origin){
    if(!this.workers.length)return this.getInline(x,y,z,origin);
    const generation=this.generation;
    return this._request(x,y,z,origin,false).catch(original=>{
      if(original.cancelled||generation!==this.generation)throw original;
      return this.getInline(x,y,z,origin).catch(()=>{throw original;});
    });
  }
  /** Building boxes ('boxes') or ground cover ('cover') of one tile. */
  area(kind,x,y,z,origin,cap){
    if(!this.workers.length||globalThis.navigator?.onLine===false)return Promise.reject(new Error('offline'));
    return this._request(x,y,z,origin,false,{kind,cap});
  }
  _request(x,y,z,origin,detail,more){
    const id=++this.seq,w=more?.kind==='survey-list'?this.workers[0]:this.workers[this.next++%this.workers.length],wait=more?.kind?.startsWith('survey')?90000:this.timeout; // one worker keeps the directories it has read
    return new Promise((res,rej)=>{
      const timer=setTimeout(()=>this._settle(id,new Error('Map tile request timed out')),wait);
      this.pending.set(id,{res,rej,w,timer});
      try{w.postMessage({id,x,y,z,origin,base:this.base,overture:this.overture,detail,...more});}
      catch{this._drop(w);}
    });
  }
}
