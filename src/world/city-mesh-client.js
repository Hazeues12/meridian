// A compact tile snapshot, preserving original procedural seeds and the exact
// building IDs used for damage. Never transfer live BuildingIndex buffers.
export function snapshotBuildings(I,blk,ids){
 const a=blk.start,b=a+blk.n,v=blk.vstart;
 const s={slotBase:a,vo:I.vo.slice(a,b),vn:I.vn.slice(a,b),top:I.top.slice(a,b),bot:I.bot.slice(a,b),bb:I.bb.slice(4*a,4*b),col:I.col.slice(a,b),alive:I.alive.slice(a,b),xz:I.xz.slice(2*v,2*(v+blk.vn)),base:I.base?.slice(a,b),minh:I.minh?.slice(a,b),exact:new Map(),fronts:new Map(),courtyards:new Map(),architecture:new Map(),roofPlans:new Map(),kin:new Map(),nest:null,nested:null};
 for(let i=0;i<s.vo.length;i++)s.vo[i]-=v;
 for(const id of ids)for(const key of ['courtyards','architecture','roofPlans','fronts','kin'])if(I[key]?.has(id))s[key].set(id-a,I[key].get(id));
 // surveyed shapes (sim/exact.js): the triangles are copied, their height grids stay with the live index
 for(const id of ids){const e=I.exact?.get(id);if(e)s.exact.set(id-a,{parts:e.parts.map(({x,z,h,tri,use})=>({x,z,h,tri,use}))});}
 return {index:s,ids:ids.map(i=>i-a),transfers:Object.values(s).filter(ArrayBuffer.isView).map(x=>x.buffer)};
}
export class CityMeshClient{
 constructor({timeout=12000,maxPending=2}={}){
  this.timeout=timeout;this.maxPending=maxPending;this.pending=new Map();this.seq=0;this.ok=false;
  this.url=globalThis.__MERIDIAN_CITY_WORKER_URL__??null;
  const late=globalThis.__MERIDIAN_CITY_WORKER_READY__;if(!this.url&&late)late.then(u=>{if(u&&!this.url){this.url=u;this.start();}}).catch(()=>{});
  this.start();
 }
 start(){
  if(!this.url||typeof Worker==='undefined')return;
  try{
   const w=this.worker=new Worker(this.url);
   w.onmessage=({data})=>{
    if(w!==this.worker)return;
    const p=this.pending.get(data.id);if(!p)return;
    this.pending.delete(data.id);clearTimeout(p.timer);p.error=data.error??null;p.geo=data.geo??null;p.done=true;
   };
   w.onerror=w.onmessageerror=()=>{if(w===this.worker)this.stop('City mesh worker failed');};
   this.ok=true;
  }catch{this.ok=false;}
 }
 stop(reason){
  this.ok=false;this.worker?.terminate();this.worker=null;
  for(const p of this.pending.values()){clearTimeout(p.timer);p.error=reason;p.done=true;}
  this.pending.clear();
 }
 reset(){this.stop('Map frame changed');this.start();}
 get available(){return this.ok&&this.pending.size<this.maxPending;}
 build(I,blk,ids,opts){
  if(!this.available)return null;
  const id=++this.seq,p={done:false,geo:null,error:null,timer:null};
  try{
   const {index,ids:localIds,transfers}=snapshotBuildings(I,blk,ids);
   p.timer=setTimeout(()=>this.stop('City mesh worker timed out'),this.timeout);this.pending.set(id,p);
   this.worker.postMessage({id,index,ids:localIds,cx:opts.cx,cz:opts.cz,frame:opts.frame?{lat0:opts.frame.lat0,lon0:opts.frame.lon0}:null,districts:opts.districts},transfers);
  }catch(e){this.pending.delete(id);clearTimeout(p.timer);p.error=String(e.message);p.done=true;}
  return p;
 }
}
