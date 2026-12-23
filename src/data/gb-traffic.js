// Department for Transport AADF 2025 (both directions), UK Open Government Licence v3.0.
// Data points are NOT whole road geometries. Match a numbered reference and a close
// projected location; leave unknown or ambiguous streets to the global estimate.
import seed from './local/gb-traffic.json' with {type:'json'};
export const GB_SOURCE='https://roadtraffic.dft.gov.uk/downloads';
const valid=r=>Array.isArray(r)&&r.length===8&&r.every((v,i)=>i===2?typeof v==='string'&&/^[MAB]\d+(?:\(M\))?$/.test(v):Number.isFinite(v))&&r[0]>=49&&r[0]<=61&&r[1]>=-9&&r[1]<=3&&r[3]>0&&r[3]<250000;
const key=(lat,lon)=>Math.floor(lat)+'_'+Math.floor(lon);
export class GBTraffic {
  constructor({fetcher=globalThis.fetch,rows=seed.rows,storage}={}){
    this.seed=rows.filter(valid);this.fetcher=fetcher;this.storage=storage;this.cells=new Map();this.misses=new Map();this.version=0;this.next=0;this.pending=null;
    try{
      const cached=JSON.parse(storage?.getItem('meridian.gb-flow-2025')??'[]');
      if(Array.isArray(cached))for(const [k,rows] of cached.slice(-8))
        if(/^\d{2}_-?\d{1,2}$/.test(k)&&Array.isArray(rows)&&rows.length<=8000&&rows.every(valid))this.cells.set(k,rows);
    }catch{}

  }
  _save(){
    while(this.cells.size>8)this.cells.delete(this.cells.keys().next().value);
    try{let rows=JSON.stringify([...this.cells]);while(rows.length>350000&&this.cells.size>1){this.cells.delete(this.cells.keys().next().value);rows=JSON.stringify([...this.cells]);}
      if(rows.length<=350000)this.storage?.setItem('meridian.gb-flow-2025',rows);
    }catch{}
  }
  want(lat,lon){
    if(lat<49||lat>61||lon<-9||lon>3||this.pending||Date.now()<this.next||!globalThis.__MERIDIAN_HOSTED__)return null;
    const keys=new Set([key(lat,lon)]);
    for(const y of [-.07,0,.07])for(const x of [-.10,0,.10])keys.add(key(lat+y,lon+x));
    const k=[...keys].find(k=>!this.cells.has(k)&&Date.now()>(this.misses.get(k)??0));if(!k)return null;
    this.next=Date.now()+1500;
    const p=Promise.resolve().then(async()=>{
      const r=await this.fetcher('data/gb-flow/'+k+'.json',{signal:AbortSignal.timeout(8000)});
      if(r.status===404){this.misses.set(k,Date.now()+300000);while(this.misses.size>24)this.misses.delete(this.misses.keys().next().value);return;}
      if(!r.ok)throw Error('DfT shard '+r.status);
      const j=await r.json();if(j.year!==2025||!Array.isArray(j.rows)||j.rows.length>8000||!j.rows.every(valid))throw Error('Invalid DfT data');
      this.cells.set(k,j.rows);this._save();this.version++;
    }).catch(()=>{this.next=Date.now()+60000;}).finally(()=>{this.pending=null;});
    this.pending=p;return p;
  }
  /** Overlay only exact numbered-route matches near an official point. */
  apply(T,frame){const g=this.applySteps(T,frame);let r;do{r=g.next();}while(!r.done);return r.value;}
  *applySteps(T,frame){
    const G=80,grid=new Map();let work=0;
    for(const rows of [this.seed,...this.cells.values()])for(const r of rows){
      if(work++%128===0)yield;
      if(Math.abs(r[0]-frame.lat0)>.10||Math.abs(r[1]-frame.lon0)>.15)continue;
      const a=frame.toLocal(r[0],r[1]),k=Math.floor(a.x/G)+','+Math.floor(a.z/G);
      const list=grid.get(k)??[];list.push({a,r});grid.set(k,list);
    }
    let matched=0,counted=0,total=0;
    for(let p=0;p<T.cls.length;p++){
      const cls=T.cls[p];if(cls<1||cls>5)continue;
      const refs=String(T.names?.[p]??'').toUpperCase().match(/\b[MAB]\s*\d+(?:\s*\(M\))?(?![A-Z0-9])/g)?.map(s=>s.replace(/\s/g,''))??[];
      for(let v=T.vs[p];v<T.vs[p+1]-1;v++){
        if(work++%32===0)yield;
        total++;if(!refs.length)continue;
        const x=T.rv[2*v],z=T.rv[2*v+1],dx=T.rv[2*v+2]-x,dz=T.rv[2*v+3]-z,L=dx*dx+dz*dz;
        if(L<.5)continue;
        let best=null,bd=28;
        for(let gx=Math.floor((Math.min(x,x+dx)-28)/G);gx<=Math.floor((Math.max(x,x+dx)+28)/G);gx++)
          for(let gz=Math.floor((Math.min(z,z+dz)-28)/G);gz<=Math.floor((Math.max(z,z+dz)+28)/G);gz++)
            for(const {a,r} of grid.get(gx+','+gz)??[]){
              if(!refs.includes(r[2]))continue;
              const u=Math.max(0,Math.min(1,((a.x-x)*dx+(a.z-z)*dz)/L));
              const d=Math.hypot(a.x-x-u*dx,a.z-z-u*dz);
              if(d<bd){best=r;bd=d;}
            }
        if(!best)continue;
        // The publication is both directions. A one-way mapped carriageway receives half,
        // not the entire two-way flow, unless directional source data becomes available.
        T.flow[v]=best[3]*(T.dir?.[p] ? .5 : 1);T.trucks[v]=best[4]/best[3];T.busShare[v]=best[5]/best[3];
        T.measured[v]=best[7]?2:3;matched++;counted+=best[7];
      }
    }
    if(matched)T.dataInfo={source:'GB DfT',matched,counted,total,years:[2025],states:[]};
    return {matched,counted,total};
  }
}
