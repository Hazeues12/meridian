import {wrapLon} from '../core/geo.js';
const zone=10;
export function adminKey(lat,lon){
 const l=wrapLon(lon);return [Math.min(17,Math.floor((lat+90)/zone)),Math.floor(((l===180?-180:l)+180)/zone)].join('-');
}
function inRing(x,y,ring){
 let inside=false;
 for(let i=0,j=ring.length-2;i<ring.length;j=i,i+=2){
  const ax=ring[i],ay=ring[i+1],bx=ring[j],by=ring[j+1];
  if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)inside=!inside;
 }
 return inside;
}
export function adminAtPoint(cell,lat,lon,country=''){
 const x=wrapLon(lon)===180?-180:wrapLon(lon), matches=[];
 for(const [name,native,admin,kind,b,rings,nation] of cell??[]){
  if(x<b[0]||lat<b[1]||x>b[2]||lat>b[3])continue;
  if(inRing(x,lat,rings[0])&&!rings.slice(1).some(r=>inRing(x,lat,r)))matches.push({name,native,country:admin,kind,nation});
 }
 const same=matches.filter(m=>m.country===country);
 const set=same.length?same:matches;
 if(set.length===1||set.length&&set.every(m=>m.name===set[0].name&&m.country===set[0].country))return set[0];
 return null; // genuinely ambiguous, no nearby-state guess
}

// Known bundled centers: the short ranges remain within the stated region.
// Leave the region blank outside those areas when the hosted index is absent.
const bundled=[
 [41.881,-87.632,12,'Illinois','United States of America'],
 [34.052,-118.244,22,'California','United States of America'],
 [39.739,-104.990,18,'Colorado','United States of America'],
 [38.0875,-106.1417,12,'Colorado','United States of America'],
 [51.5074,-.1278,15,'England','United Kingdom'],
 [52.448866,-3.540156,15,'Wales','United Kingdom'],
 [35.68124,139.76714,7,'Tokyo','Japan'],
 [-1.286389,36.817223,5,'Nairobi County','Kenya'],
 [-23.55052,-46.633308,14,'São Paulo','Brazil'],
 [-33.8688,151.2093,12,'New South Wales','Australia'],
 [-41.805558,172.327970,8,'Tasman','New Zealand'],
];
export function bundledAdmin(lat,lon,country){
 for(const [a,o,r,name,admin] of bundled){
  if(country&&country!==admin)continue;
  const d=Math.hypot((a-lat)*111.2,wrapLon(o-lon)*111.2*Math.cos(a*Math.PI/180));
  if(d<=r)return {name,country:admin};
 }
 return null;
}
export class AdminLabelIndex {
 constructor(base,fetcher=globalThis.fetch){
  this.cells=new Map();this.loading=new Set();this.retry=new Map();this.fetcher=fetcher;
  try{this.url=base?new URL('data/admin-v1/',base):null;}catch{this.url=null;}
 }
 at(lat,lon,country){
  if(!Number.isFinite(lat)||Math.abs(lat)>90||!Number.isFinite(lon))return null;
  const key=adminKey(lat,lon);
  if(!this.cells.has(key))this._load(key);
  return adminAtPoint(this.cells.get(key),lat,lon,country)??bundledAdmin(lat,lon,country);
 }
 _load(key){
  if(!this.url||!/^https?:$/.test(this.url.protocol)||this.loading.size>=2||this.loading.has(key)||Date.now()<(this.retry.get(key)??0))return;
  this.loading.add(key);
  (async()=>{
   try{
    const fetcher=this.fetcher;
    const r=await fetcher(new URL(key+'.json',this.url),{signal:AbortSignal.timeout(6000)});
    const rows=r.status===404?[]:r.ok?await r.json():null;
    if(!Array.isArray(rows))throw Error('Region data unavailable');
    this.cells.set(key,rows);this.retry.delete(key);
    if(this.cells.size>18)this.cells.delete(this.cells.keys().next().value);
   }catch{this.retry.set(key,Date.now()+45000);if(this.retry.size>40)this.retry.delete(this.retry.keys().next().value);}
   finally{this.loading.delete(key);}
  })();
 }
}
