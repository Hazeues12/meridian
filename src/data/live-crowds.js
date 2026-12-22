// WorldPop Global2 annual census-derived gridded resident estimates, not measured footfall.
// A bounded batch of nine ~1km cells around the virtual player, never the device's location.
export const WORLDPOP_SOURCE = 'https://api.worldpop.org/v3/documentation';
export const WORLDPOP_CREDIT = 'WorldPop, Global2 R2025A (2015–2030), University of Southampton; census-derived modeled population, CC BY 4.0.';
const ENDPOINT = 'https://api.worldpop.org/v3/batch';
const KEY = 'meridian.crowds.v1', LIMIT = 180, TTL = 30*864e5;
const wrap = x => ((x+180)%360+360)%360-180;
const yearNow = () => Math.max(2015,Math.min(2030,new Date().getUTCFullYear()));
function rowCols(row) {
  return Math.max(1,Math.round(36000*Math.cos(((row+.5)/100)*Math.PI/180)));
}
export function crowdCell(lat,lon) {
  if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>=85)return null;
  const row=Math.floor(lat*100), n=rowCols(row);
  const col=Math.min(n-1,Math.floor((wrap(lon)+180)/360*n));
  return {row,col,n,id:row+':'+col};
}
export function crowdCells(lat,lon) {
  const c=crowdCell(lat,lon); if(!c)return [];
  const cells=[];
  for(let row=c.row-1;row<=c.row+1;row++){
    const n=rowCols(row), center=Math.min(n-1,Math.floor((wrap(lon)+180)/360*n));
    for(let dx=-1;dx<=1;dx++){
      const col=(center+dx+n)%n, w=col/n*360-180, e=(col+1)/n*360-180, s=row/100, north=(row+1)/100;
      cells.push({id:row+':'+col,geometry:{type:'Polygon',coordinates:[[[w,s],[e,s],[e,north],[w,north],[w,s]]]}});
    }
  }
  return cells;
}
export function crowdBatch(cells,year) {
  return {year,features:{type:'FeatureCollection',features:cells.map(({id,geometry})=>({type:'Feature',id,properties:{},geometry}))}};
}
export function validateCrowdBatch(result,cells,year) {
  if(result?.data_year!==year||!Array.isArray(result.features))throw Error('Invalid WorldPop year/response');
  const ids=new Set(cells.map(c=>c.id)), found=new Map();
  for(const f of result.features){
    if(!ids.has(f.id)||found.has(f.id)||f.skipped||!Number.isFinite(f.total_population)||f.total_population<0||
       !Number.isFinite(f.area_km2)||f.area_km2<.1||f.area_km2>3)continue;
    const density=f.total_population/f.area_km2;
    if(density<=250000)found.set(f.id,Math.round(density*10)/10);
  }
  if(!found.size)throw Error('No usable WorldPop cells');
  return found;
}
function valid(r){return Array.isArray(r)&&r.length===4&&typeof r[0]==='string'&&/^-?\d+:\d+$/.test(r[0])&&Number.isInteger(r[1])&&r[1]>=2015&&r[1]<=2030&&Number.isFinite(r[2])&&r[2]>=0&&r[2]<=250000&&Number.isFinite(r[3])&&r[3]>=0;}
export class LiveCrowds {
  constructor({seed=[],storage,fetcher=globalThis.fetch,now=Date.now,year=yearNow}={}){
    this.seed=new Map(seed.filter(valid).map(r=>[r[0],r]));this.local=new Map();this.storage=storage;this.fetcher=fetcher;this.now=now;this.year=year;
    this.version=0;this.next=0;this.last=null;this.settled=0;this.pending=null;
    try{const rows=JSON.parse(storage?.getItem(KEY)||'[]');if(Array.isArray(rows))for(const r of rows.slice(-LIMIT))if(valid(r))this.local.set(r[0],r);}catch{}
  }
  lookup(lat,lon){
    const c=crowdCell(lat,lon);if(!c)return null;
    const a=this.local.get(c.id),b=this.seed.get(c.id);
    const r=a&&(!b||a[1]>=b[1])?a:b;
    return r?{density:r[2],year:r[1],fetched:r[3],source:r===a?'cached':'bundled'}:null;
  }
  // Called periodically, not per road or frame. One request at a time and no retry storms.
  want(lat,lon,online=true){
    const c=crowdCell(lat,lon),now=this.now();
    if(!online||!c||typeof this.fetcher!=='function')return null;
    if(this.last!==c.id){this.last=c.id;this.settled=now;return null;}
    if(now-this.settled<2500||this.pending||now<this.next)return null;
    const year=this.year(),cells=crowdCells(lat,lon).filter(x=>{
      const r=this.local.get(x.id)||this.seed.get(x.id);
      return !r||r[1]!==year||now-r[3]>TTL;
    });
    if(!cells.length)return null;
    this.next=now+15000;
    let p;
    p=Promise.resolve().then(async()=>{
      const response=await this.fetcher(ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(crowdBatch(cells,year)),signal:AbortSignal.timeout(10000),credentials:'omit'});
      if(!response.ok){
        if(response.status===429)this.next=Math.max(this.next,this.now()+Math.max(60000,Math.min(864e5,(Number(response.headers?.get('Retry-After'))||60)*1000)));
        throw Error('WorldPop '+response.status);
      }
      const result=validateCrowdBatch(await response.json(),cells,year),ts=this.now();
      for(const [id,density] of result){this.local.delete(id);this.local.set(id,[id,year,density,ts]);}
      while(this.local.size>LIMIT)this.local.delete(this.local.keys().next().value);
      try{this.storage?.setItem(KEY,JSON.stringify([...this.local.values()]));}catch{}
      this.version++;
      return result.size;
    }).catch(()=>{this.next=Math.max(this.next,this.now()+60000);return 0;}).finally(()=>{if(this.pending===p)this.pending=null;});
    this.pending=p;return p;
  }
}
// National trends calibrate the older GHS grid where no local WorldPop cell is available.
// Modelled change, not a claim of exact local growth.
export function censusDensity(base,local,national){
  if(local)return local.density;
  if(base==null)return undefined;
  const ratio=national?.p20>0&&national?.p26>=0?Math.max(.5,Math.min(2.0,national.p26/national.p20)):1;
  return Math.max(0,base)*ratio;
}
