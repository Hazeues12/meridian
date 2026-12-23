// Mapped gate-adjacent building footprints, staged offline through City and
// BuildingIndex. The visual glass/metal treatment is an original estimate.
import data from '../data/airport-terminals.json' with {type:'json'};
import {AIRPORTS} from '../sim/aviation.js';
import {haversine} from '../core/geo.js';
import {airportEntryPoint} from './airport-hall.js';
import {validCourtyards,ringContains} from '../data/building-rings.js';
export const TERMINAL_CREDIT=data.source;
export const terminalRecords=id=>data.airports[id]?.footprints??[];
export const TERMINAL_COUNT=Object.values(data.airports).reduce((n,a)=>n+a.footprints.length,0);
export function terminalPreview(a){
 const rows=terminalRecords(a.id);if(!rows.length)return null;
 const door=a.ops.door,chosen=rows.map(r=>({r,d:Math.min(...r.owner.map(p=>Math.hypot(p[0]-door[0],p[1]-door[1])))})).sort((a,b)=>a.d-b.d)[0].r;
 const box=chosen.owner.reduce((b,[x,z])=>[Math.min(b[0],x),Math.min(b[1],z),Math.max(b[2],x),Math.max(b[3],z)],[Infinity,Infinity,-Infinity,-Infinity]);
 const x=(box[0]+box[2])/2,z=(box[1]+box[3])/2,w=box[2]-box[0],d=box[3]-box[1];
 let dx=a.ops.stand[0]-x,dz=a.ops.stand[1]-z,L=Math.hypot(dx,dz);
 if(L<1){dx=1;dz=0;L=1;}
 let distance=Math.max(70,Math.min(950,Math.hypot(w,d)*.65)),vx=x+dx/L*distance,vz=z+dz/L*distance;
 for(let i=0;i<12&&rows.some(p=>ringContains(p.owner.flat(),vx,vz));i++){distance+=65;vx=x+dx/L*distance;vz=z+dz/L*distance;}
 const alt=Math.max(34,Math.min(220,chosen.height+distance*.3));
 return {...a.frame.toLL(vx,vz),yaw:Math.atan2(x-vx,-(z-vz)),alt,pitch:Math.atan2(chosen.height*.55-alt,distance),label:a.id+' · gate-adjacent terminal'};
}
function overlap(a,b){
 const w=Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0])),h=Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1]));
 const aa=(a[2]-a[0])*(a[3]-a[1]),ba=(b[2]-b[0])*(b[3]-b[1]);
 return aa>0&&ba>0&&w*h/Math.min(aa,ba)>.82&&Math.min(aa,ba)/Math.max(aa,ba)>.55;
}
const empty=()=>({r_vstart:new Uint32Array([0]),r_v:new Float32Array(),r_flag:new Uint8Array(),r_class:new Uint8Array(),r_bank:new Uint8Array(),
 p_poly:new Uint32Array([0]),p_ring:new Uint32Array([0]),p_v:new Float32Array(),p_cls:new Uint8Array(),
 w_poly:new Uint32Array([0]),w_ring:new Uint32Array([0]),w_v:new Float32Array(),w_cls:new Uint8Array(),w_line:new Float32Array()});
const archStyle=a=>{const r=Uint32Array.from(a??[0,0,0,0,0,0,0,0]);r[0]||=1;r[4]||=3;r[5]||=6;return r;};
export function terminalTile(airport,frame){
 const a=empty(),anchor=[],v=[],n=[],heights=[],colors=[],ids=[],arch=[],holeN=[],holeOwner=[],holeV=[],keys=[],rows=[];
 let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;
 const local=([x,z])=>{const ll=airport.frame.toLL(x,z),p=frame.toLocal(ll.lat,ll.lon);return [Math.round(p.x*10),Math.round(p.z*10)]};
 for(const [k,p] of terminalRecords(airport.id).entries()){
  const points=p.owner.map(local);if(points.length<3)continue;
  const flat=points.flat(),holes=validCourtyards(flat,p.holes.map(r=>r.map(local).flat()));
  const bounds=points.reduce((b,[x,z])=>[Math.min(b[0],x),Math.min(b[1],z),Math.max(b[2],x),Math.max(b[3],z)],[Infinity,Infinity,-Infinity,-Infinity]).map(x=>x/10);
  x0=Math.min(x0,bounds[0]);z0=Math.min(z0,bounds[1]);x1=Math.max(x1,bounds[2]);z1=Math.max(z1,bounds[3]);
  const j=n.length;
  anchor.push(...points[0]);let prior=points[0];for(const q of points){v.push(q[0]-prior[0],q[1]-prior[1]);prior=q;}
  n.push(points.length);heights.push(Math.round(p.height*10));colors.push(0x78919f);ids.push(Number(p.sourceId)||0);arch.push(j,...archStyle());
  for(const h of holes){holeOwner.push(j);holeN.push(h.length/2);holeV.push(...h);}
  const stable='airport-terminal:'+airport.id+':'+(p.sourceId??'unknown')+':'+p.centroid.join(',')+':'+k;
  keys.push(stable);rows.push({sourceId:Number(p.sourceId)||0,bounds,stable,kind:p.heightSource});
 }
 if(!rows.length)return null;
 Object.assign(a,{b_anchor:Int32Array.from(anchor),b_n:Uint16Array.from(n),b_h:Uint16Array.from(heights),b_minh:new Uint16Array(n.length),b_col:Uint32Array.from(colors),b_id:Float64Array.from(ids),b_v:Int32Array.from(v),b_arch:Uint32Array.from(arch),b_hole_owner:Uint32Array.from(holeOwner),b_hole_n:Uint16Array.from(holeN),b_hole_v:Int32Array.from(holeV)});
 const cx=(x0+x1)/2,cz=(z0+z1)/2,nw=frame.toLL(x0,z0),se=frame.toLL(x1,z1);
 return {arrays:a,keys,rows,b:{x0,z0,x1,z1,cx,cz,r:Math.hypot(x1-x0,z1-z0)/2+200,ll:{north:nw.lat,south:se.lat,west:nw.lon,east:se.lon}},origin:{lat:frame.lat0,lon:frame.lon0}};
}
export class AirportTerminals{
 constructor(game){this.g=game;this.live=new Map();this.timer=0;}
 keyOf(i){for(const r of this.live.values())if(i>=r.blk.start&&i<r.blk.start+r.blk.n)return r.tile.keys[i-r.blk.start]??null;return null;}
 infoOf(i){
  for(const r of this.live.values())if((i>=r.blk.start&&i<r.blk.start+r.blk.n)||r.styles.has(i))
   return {room:'airport',airport:r.airport.id,name:r.airport.name,gate:r.airport.gateRef??'Concourse',items:[]};
  return null;
 }
 entry(id){
  const r=this.live.get(id);if(!r)return null;const I=this.g.buildings,G=r.airport.frame.toLL(...r.airport.ops.door),q=this.g.frame.toLocal(G.lat,G.lon);
  const ids=[...Array.from({length:r.blk.n},(_,j)=>r.blk.start+j),...r.styles.keys()];let best=null;
  for(const i of ids){
   if(!I.valid[i]||!I.alive[i])continue;const b=I.bb.subarray(i*4,i*4+4),area=(b[2]-b[0])*(b[3]-b[1]);
   if(area<400)continue;
   const p=airportEntryPoint(I,i,[q.x,q.z]);if(!p)continue;
   // Prefer broad terminal halls over gate bridge fragments.
   const score=Math.hypot(p[0]-q.x,p[1]-q.z)+Math.max(0,45-Math.min(b[2]-b[0],b[3]-b[1]))*3+Math.max(0,2500-area)/120;
   if(!best||score<best.score)best={i,p,score,info:this.infoOf(i)};
  }return best;
 }

 update(dt){
  this.timer-=dt;if(this.timer>0)return;this.timer=.8;
  const g=this.g,h=g.state.hero,frame=g.frame,frameKey=frame.lat0+':'+frame.lon0;
  for(const [id,r] of this.live)if(r.frameKey!==frameKey||haversine(h.lat,h.lon,r.airport.lat,r.airport.lon)>10500)this.remove(id);
  if(g.space?.active)return;
  for(const a of AIRPORTS)if(haversine(h.lat,h.lon,a.lat,a.lon)<7800){
   if(!this.live.has(a.id))this.add(a,frameKey);
   const r=this.live.get(a.id);if(r)this.sync(r);
  }
 }
 add(airport,frameKey){
  const g=this.g,tile=terminalTile(airport,g.frame);if(!tile)return;
  const blk=g.buildings.addBlock(tile.arrays,g.env.groundAt),key='airport-terminal:'+airport.id+':detail';
  for(let j=0;j<tile.keys.length;j++)if(g.destroyed?.has(tile.keys[j]))g.buildings.kill(blk.start+j);
  const rec=g.city.addTile(key,tile,blk,tile.b);
  this.live.set(airport.id,{airport,frameKey,tile,blk,key,rec,hidden:new Set(),styles:new Map(),sourceIds:new Set(tile.rows.map(r=>r.sourceId).filter(Boolean))});
 }
 sync(r){
  const g=this.g,I=g.buildings;
  if(!I.blocks.has(r.blk))return;
  const near=[];
  for(const rec of g.city.recs.values()){
   if(rec===r.rec||rec.key?.startsWith('airport-terminal:')||!rec.tile?.arrays?.b_id)continue;
   if(Math.hypot(rec.b.cx-r.tile.b.cx,rec.b.cz-r.tile.b.cz)>r.tile.b.r+rec.b.r+100)continue;
   for(let j=0;j<rec.blk.n;j++){const i=rec.blk.start+j,id=rec.tile.arrays.b_id[j];if(id&&I.valid[i]&&r.sourceIds.has(id))near.push({id,i,rec,stable:rec.tile.keys?.[j]});}
  }
  for(let j=0;j<r.tile.rows.length;j++){
   const row=r.tile.rows[j],i=r.blk.start+j;
   const match=near.find(n=>n.id===row.sourceId&&overlap(row.bounds,I.bb.subarray(4*n.i,4*n.i+4)));
   if(match){
    // Same source plus overlapping shape: prefer the engine's streamed
    // building, retaining its original collision, height and damage.
    if(I.alive[match.i]&&r.styles.get(match.i)!==match.rec){
     const existing=I.architecture.get(match.i),style=archStyle(existing);
     if(!existing||style.some((v,k)=>v!==existing[k])){I.setArchitecture(match.i,style);g.city.markDirty(match.rec.key);}
     r.styles.set(match.i,match.rec);
    }
    if(match.stable&&g.destroyed?.has(match.stable)&&!g.destroyed.has(row.stable)){
     g.destroyed.add(row.stable);const list=g.state.world.destroyed??=[];if(list.length<5000)list.push(row.stable);
    }
    if(!r.hidden.has(i)){r.hidden.add(i);(r.rec.quiet??=new Set()).add(i);g.city.hide(i);g.city._dropRubble?.(i);}
   }else if(r.hidden.has(i)&&!g.destroyed?.has(row.stable)){
    r.hidden.delete(i);r.rec.quiet?.delete(i);g.city.show(i);g.city.markDirty(r.key);
   }
  }
  for(const [i,rec] of r.styles)if(g.city._recOf(i)!==rec)r.styles.delete(i);
 }
 remove(id){const r=this.live.get(id);if(!r)return;this.live.delete(id);const g=this.g;g.city.removeTile(r.key);g.damage?.forget(r.blk.start,r.blk.n);if(g.buildings.blocks.has(r.blk))g.buildings.removeBlock(r.blk);}
 reset(){for(const id of [...this.live.keys()])this.remove(id);this.timer=0;}
}
