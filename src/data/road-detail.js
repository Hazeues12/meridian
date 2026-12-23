// OpenMapTiles transportation metadata. Unknown stays unknown (zero lanes).
export function roadMeta(p,bridge=0){
 const n=Number(p.layer), grade=p.layer!=null&&Number.isFinite(n)?Math.max(-8,Math.min(8,Math.round(n))):p.brunnel==='tunnel'?-1:bridge?1:0;
 const count=Number(p.lanes), lanes=Number.isInteger(count)&&count>0&&count<=8?count:0;
 const ramp=p.ramp===1||p.ramp===true||p.ramp==='1'||p.ramp==='yes'||String(p.class).endsWith('_link');
 const surface=['unpaved','gravel','dirt','earth','ground','sand','grass','fine_gravel','compacted','mud'].includes(p.surface)?2:
  ['sett','cobblestone','paving_stones','brick','concrete','concrete:plates'].includes(p.surface)?3:
  ['asphalt','paved','chipseal'].includes(p.surface)?1:0;
 return {grade,lanes,ramp,surface,form:ramp?3:p.class==='motorway'?1:p.class==='trunk'?2:0};
}
export const SEAM={W:1,E:2,N:4,S:8};
export function seamAt(x,z,b,slop=.10){
 if(!b)return 0;
 return (Math.abs(x-b.x0)<=slop?1:0)|(Math.abs(x-b.x1)<=slop?2:0)|
  (Math.abs(z-b.z0)<=slop?4:0)|(Math.abs(z-b.z1)<=slop?8:0);
}
export function oppositeSeams(a,b){return ((a&5)<<1&b)||((a&10)>>1&b);}

// Preserve network semantics when a vector tile shortens US route refs to digits.
export function mappedRef(p){
 if(typeof p.ref!=='string')return '';
 const network=String(p.network||p.route_1_network||'');
 return p.ref.split(';').map(r=>r.trim()).filter(Boolean).map(r=>{
  if(/^\d+[A-Z]?$/.test(r)&&/^(us-interstate|US:I)$/i.test(network))return 'I-'+r;
  if(/^\d+[A-Z]?$/.test(r)&&/^(us-highway|US:US)$/i.test(network))return 'US '+r;
  return r.replace(/^I\s+(\d)/,'I-$1');
 }).join('; ');
}
// Labels are separately generalized geometries. Require overlapping centerlines
// of matching class/layer; don't guess that a close parallel frontage road shares a name.
const CELL=64;
const key=(x,y)=>x+','+y;
export function createRoadLabels(layer){
 const grid=new Map();
 if(layer)for(let i=0;i<layer.length;i++){
  const f=layer.feature(i),p=f.properties;
  if(f.type!==2)continue;
  const name=[p.name||p['name:nonlatin']||p.name_en||p['name:latin'],mappedRef(p)].filter(v=>typeof v==='string'&&v.trim()).map(v=>v.trim()).filter((v,j,a)=>a.indexOf(v)===j).join(' · ').slice(0,95);
  if(!name)continue;
  for(const line of f.loadGeometry()) for(let j=1;j<line.length;j++){
   const a=line[j-1],b=line[j],dx=b.x-a.x,dy=b.y-a.y,L=Math.hypot(dx,dy);
   if(!L)continue;
   const o={a,b,dx,dy,L,name,cls:p.class,grade:roadMeta(p,p.brunnel==='bridge').grade};
   // DDA-style bounded samples populate intersected grid cells without a giant bbox.
   const n=Math.ceil(L/(CELL*.49));let prev='';
   for(let k=0;k<=n;k++){
    const x=Math.floor((a.x+dx*k/n)/CELL),y=Math.floor((a.y+dy*k/n)/CELL), sig=key(x,y);
    if(sig===prev)continue;prev=sig;
    const items=grid.get(sig);if(items)items.push(o);else grid.set(sig,[o]);
   }
  }
 }
 return (lines,cls,grade)=>{
  const totals=new Map();let length=0;
  for(const line of lines) for(let i=1;i<line.length;i++){
   const a=line[i-1],b=line[i],dx=b.x-a.x,dy=b.y-a.y,L=Math.hypot(dx,dy);
   if(L<1)continue;
   const x=(a.x+b.x)*.5,y=(a.y+b.y)*.5;
   if(x<0||x>4096||y<0||y>4096)continue;
   length+=L;let best=1.5,match='',ambiguous=false;
   for(let X=Math.floor(x/CELL)-1;X<=Math.floor(x/CELL)+1;X++)for(let Y=Math.floor(y/CELL)-1;Y<=Math.floor(y/CELL)+1;Y++)
    for(const o of grid.get(key(X,Y))??[]){
     if(o.cls!==cls||o.grade!==grade||Math.abs(dx*o.dx+dy*o.dy)<.97*L*o.L)continue;
     const t=((x-o.a.x)*o.dx+(y-o.a.y)*o.dy)/(o.L*o.L); if(t<-.002||t>1.002)continue;
     const d=Math.hypot(x-o.a.x-t*o.dx,y-o.a.y-t*o.dy);
     if(d<best-.14){best=d;match=o.name;ambiguous=false;}
     else if(Math.abs(d-best)<.14&&match&&match!==o.name)ambiguous=true;
    }
   if(match&&!ambiguous)totals.set(match,(totals.get(match)??0)+L);
  }
  const wins=[...totals].sort((a,b)=>b[1]-a[1]);
  return wins[0]?.[1]>=length*.60 && !(wins[1]?.[1]>=length*.20)?wins[0][0]:'';
 };
}
