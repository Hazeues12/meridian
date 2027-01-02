import { iceSheet } from './elevation.js';
import { until as till } from '../core/allowance.js';
import * as THREE from 'three';
import { VARIANTS, treeParts, barkMaterial,leafCards } from './tree-kit.js';
import { flora, blossom } from '../data/flora.js'; import { PlantGrid, spot, pointKey, treeHeight, woodHeight, woodWidth, isWood, crownHeight } from './plant-grid.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RigidWorld, qaxis, qrot } from '../sim/rigid.js';
import { PLANT, foliageContact, plantHit, shockAt, vehicleWeight } from '../sim/breakables.js';
import { axlesOf } from './cars.js';
import { photoStreetTrees } from '../data/photo-street-trees.js';
import { sceneryRoadClear, buildingClearForTree, sceneryMapKey, mappedSceneryCover } from './scenery-clearance.js';

const clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
const hash=(x,z,k=0)=>{const n=Math.sin(x*127.1+z*311.7+k*72.9)*43758.5453;return n-Math.floor(n);};
const unit=new THREE.Vector3(0,1,0);
export const BREAK_YARD={lat:40.77597,lon:-73.97267};
function inside(x,z,v,a,b){
 let hit=false;
 for(let i=a,j=b-1;i<b;j=i++){
  const ix=v[2*i],iz=v[2*i+1],jx=v[2*j],jz=v[2*j+1];
  if((iz>z)!==(jz>z)&&x<(jx-ix)*(z-iz)/(jz-iz)+ix)hit=!hit;
 }
 return hit;
}
function polys(a){
 const p=a.p_poly,r=a.p_ring,v=a.p_v, out=[];
 if(!p||!r||!v)return out;
 for(let i=0;i+1<p.length;i++){
  const kind=a.p_cls[i];if(kind>2)continue;
  const ring=p[i],start=r[ring],end=r[ring+1];if(end-start<3)continue;
  let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;
  for(let k=start;k<end;k++){x0=Math.min(x0,v[k*2]);x1=Math.max(x1,v[k*2]);z0=Math.min(z0,v[k*2+1]);z1=Math.max(z1,v[k*2+1]);}
  out.push({kind,has(x,z){
   if(x<x0||x>x1||z<z0||z>z1||!inside(x,z,v,start,end))return false;
   for(let j=ring+1;j<p[i+1];j++)if(inside(x,z,v,r[j],r[j+1]))return false;
   return true;
  }});
 }
 return out.sort((p,q)=>q.kind-p.kind);
}
function posed(g,x,y,z,sx,sy,sz){return g.scale(sx,sy,sz).translate(x,y,z);}
function limb(a,b,r0,r1){
 const from=new THREE.Vector3(...a),to=new THREE.Vector3(...b),d=to.clone().sub(from);
 return new THREE.CylinderGeometry(r1,r0,d.length(),6).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(unit,d.clone().normalize())).translate(...from.lerp(to,.5).toArray());
}
/** Two shapes the tree kit does not grow: a dark cypress spire and an armed cactus. */
function regional(kind,ico){
 const wood=[],leaf=[],T=Math.PI*2;
 if(kind==='column'){wood.push(limb([0,0,0],[0,.3,0],.03,.02));for(let i=0;i<5;i++)leaf.push(ico(.012*(i%2?1:-1),.2+i*.165,.01*(i%3-1),[.095,.115,.105,.08,.045][i],.15,[.095,.115,.105,.08,.045][i],i));}
 else{wood.push(limb([0,0,0],[0,.05,0],.03,.03));const arm=(a,b,r)=>{leaf.push(limb(a,b,r,r*.92),ico(...b,r*.92,r*.92,r*.92,3,1));};arm([0,0,0],[0,.95,0],.075);arm([0,.42,0],[.2,.46,0],.045);arm([.2,.46,0],[.21,.76,0],.045);arm([0,.52,0],[-.17,.55,.04],.042);arm([-.17,.55,.04],[-.18,.8,.04],.042);}
 return [wood,leaf];
}
export function botany(kind,variant=0){
 if(VARIANTS[kind]){const t=treeParts(VARIANTS[kind][variant]);return [t.wood.clone(),t.leaf.clone()];}
 const ico=(x,y,z,sx,sy,sz,seed=0,detail=1)=>{
  const geo=new THREE.IcosahedronGeometry(1,detail),p=geo.attributes.position;
  for(let i=0;i<p.count;i++){
   const X=p.getX(i),Y=p.getY(i),Z=p.getZ(i),r=.91+.19*hash(X+seed,Z+Y*.79,7);
   p.setXYZ(i,X*r,Y*r,Z*r);
  }
  return posed(geo,x,y,z,sx,sy,sz);
 };
 const [wood,leaf]=regional(kind,ico);
 const merge=arr=>{
  const all=arr.map(g=>g.index?g.toNonIndexed():g);
  const out=mergeGeometries(all);for(const g of new Set([...arr,...all]))g.dispose();return out;
 };
 const crown=merge(leaf),P=crown.attributes.position,col=new Float32Array(P.count*3);
 for(let i=0;i<P.count;i++){
  const x=P.getX(i),y=P.getY(i),z=P.getZ(i),v=.64+.24*hash(x*37,z*37,y*27)+.15*Math.min(1,y);
  col.set([v*.98,v,v*.93],i*3);
 }
 crown.setAttribute('color',new THREE.BufferAttribute(col,3));
 return [merge(wood),crown];
}

import { COVER_TREES, TREE_STEP } from './forest.js';
import { treeChance, plantCrown } from '../data/canopy.js';
export class Breakables{
 constructor(game,low){
  this.g=game;this.low=low;this.root=new THREE.Group();game.scene.add(this.root);
  this.trunk=new THREE.MeshStandardMaterial({color:0x6a5c4e,roughness:.97});if(!low)barkMaterial(this.trunk);
  this.green=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.94,side:THREE.DoubleSide,vertexColors:true});
  this.leafy=leafCards(new THREE.MeshStandardMaterial({color:0xffffff,roughness:.9}));
  this.crowns=Object.fromEntries(Object.keys(PLANT).map(k=>{const c={pine:0x24472a,palm:0x3f7030,column:0x24472a,cactus:0x416739}[k]??0x3f6a2c;return [k,VARIANTS[k]?leafCards(new THREE.MeshStandardMaterial({color:c,roughness:.92})):new THREE.MeshStandardMaterial({color:c,roughness:.92,side:THREE.DoubleSide,vertexColors:true})];}));
  this.stumps=new THREE.InstancedMesh(new THREE.CylinderGeometry(.85,1,1,8),this.trunk,low?72:140);
  this.stumps.count=0;this.stumps.frustumCulled=false;this.root.add(this.stumps);
  this.wood=new THREE.CylinderGeometry(.76,1,1,7);
  this.box=new THREE.BoxGeometry(1,1,1);
  this.tire=new THREE.CylinderGeometry(.5,.5,1,13).rotateZ(Math.PI/2);
  this.tireMat=new THREE.MeshStandardMaterial({color:0x23252a,roughness:.89});
  this.plate=new THREE.MeshStandardMaterial({color:0x1e2326,metalness:.42,roughness:.71});
  this.rimMat=new THREE.MeshStandardMaterial({color:0x8a9199,metalness:.55,roughness:.43});
  this.glass=new THREE.MeshStandardMaterial({color:0x82c2cb,metalness:.28,roughness:.21,transparent:true,opacity:.68,side:THREE.DoubleSide});
  this.shard=new THREE.TetrahedronGeometry(.65);
  this.temp=new THREE.Object3D();this.color=new THREE.Color();
  // A few differently grown trees per kind, so a row of them is not one tree repeated. groups[kind] is the first of them.
  this.sets=Object.fromEntries(Object.keys(PLANT).map(k=>[k,(VARIANTS[k]||[k]).map((_,n)=>botany(k,n).map((geo,i)=>{
   const m=new THREE.InstancedMesh(geo,i?(VARIANTS[k]?this.leafy:this.green):this.trunk,low?240:460);
   m.frustumCulled=false;m.count=0;m.castShadow=m.receiveShadow=true;m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.root.add(m);return m;
  }))]));
  this.groups=Object.fromEntries(Object.entries(this.sets).map(([k,v])=>[k,v[0]]));
  this.plants=[];this.damage=new Map();this.parts=[];this.pulses=[];this.t=0;
  this.world=new RigidWorld({...game.env,onGround:(b,e)=>{if(e>100&&b.data?.type==='trunk'&&!b.data.landed){b.data.landed=true;game.fx.emit('dust',b.p,7,[0,2,0],2);}}});
 }
 reset(){
  this.clearParts();this.plants=[];this.damage.clear();this.pulses.length=0;this.center=null;this.next=0;this.yard=null;this.stumps.count=0;
  for(const pair of Object.values(this.sets).flat())for(const m of pair)m.count=0;
 }
 clearParts(){for(const p of this.parts)this._drop(p);this.parts.length=0;this.world.acc=0;}
 _drop(p){this.root.remove(p.mesh);this.world.remove(p.b);for(const m of p.owned||[])m.dispose();}
 /** v: the tree's own number, 0 to 1. The woods seen from afar draw it with the same one. */
 _plant(id,x,z,kind,h,v=spot(...pointKey(this.g.frame,x,z),4)){
  const p=this.damage.get(id)||{id,x,z,kind,h,v,y:0,kx:0,kz:0,dx:0,dz:0,vx:0,vz:0};
  p.y=this.g.terrain.surfaceAt(x,z);return p;
 }
 /** Choosing the trees around the hero is a few thousand small questions. Answers are remembered while the map stays as it is, and the work is
  * spread over frames; the trees already standing stay until the new set is whole. */
 refresh(fs,lat){
  if(!this.job){if(this.t<(this.next??0))return;this.next=this.t+.55;this.job=this._choose({x:fs.x,z:fs.z},lat);}
  const end=this.plants?.length>(this.yard?.plants?.length??0)?till(1.6):Infinity;let q;
  if(this.around?.some(r=>!r.tile)){this.job=this.around=null;this.center=null;return;} // a tile this was reading has gone: start over with what is loaded
  do q=this.job.next();while(!q.done&&performance.now()<end);
  if(q.done)this.job=this.around=null;
 }
 *_choose(fs,lat){
  const lon=this.g.state.hero.lon;
  const frame=this.g.frame;
  const x0=Math.round(fs.x/28),z0=Math.round(fs.z/28),near=this.g.stream.near(fs.x,fs.z,180);this.around=near;
  const map=sceneryMapKey(near)+':'+(this.g.town?.street.version??0)+':'+(this.g.suburbs?.cover.version??0)+':'+(this.g.terrain.canopyVersion??0)+':'+(this.g.ny?.version??0)+':'+(this.g.sidewalks?.version??0),signature=x0+':'+z0+':'+map;
  if(signature===this.center)return;this.center=signature;let tick=0;
  if(this.fitFor!==map||this.fitIn!==frame){this.fitFor=map;this.fitIn=frame;this.fit=new Map();}const fit=this.fit,once=(id,f)=>{let v=fit.get(id);if(v===undefined)fit.set(id,v=f()??null);return v;};
  const data=near.map(q=>({a:q.tile.arrays,b:q.b,p:polys(q.tile.arrays)})),out=[];
  const step=TREE_STEP[this.low?1:0], reach=this.low?110:150, count=this.low?215:390;
  const grid=new PlantGrid(frame,step),oz=grid.row(fs.z),n=Math.ceil(reach/step)+1;
  for(let j=oz-n;j<=oz+n;j++)for(let i=grid.col(fs.x,j)-n,e=i+2*n;i<=e;i++){
   const [x,z]=grid.at(i,j),r=spot(i,j,3);
   if(Math.hypot(x-fs.x,z-fs.z)>reach||this.yard&&Math.hypot(x-this.yard.x,z-this.yard.z)<33)continue;
   if(++tick%24===0)yield;
   const got=once(i+','+j,()=>{
   if(lat>72.6||lat<-56||iceSheet(lat,lon)!=null)return null; // beyond the last trees
   const t=data.find(d=>x>=d.b.x0&&x<d.b.x1&&z>=d.b.z0&&z<d.b.z1);
   if(!t)return null;
   let p=t.p.find(q=>q.has(x,z));
   if(!p){ // nothing drawn on the map here: go by the satellite land cover
    const c=this.g.suburbs?.cover.at(x,z)??-1,chance=COVER_TREES[c]??0;if(r<chance)p={kind:c===1||c===8?2:1};
   }
   const seen=this.g.terrain.canopyAt?.(x,z)??-1; // an aerial photo shows which spots really have a tree: those are planted below, one per crown
   if(!p||r>(p.kind===2?.93:p.kind===0?.48:.34)||seen>=0&&!(p.kind===2&&seen<.2)&&spot(i,j,6)>=.25)return null;
   const y=this.g.env.groundAt(x,z);
   if(this.g.buildings.containsAt(x,y+1,z)>=0||this.g.env.waterColumn?.(x,z))return null;
   if(Math.max(Math.abs(this.g.env.groundAt(x+3,z)-y),Math.abs(this.g.env.groundAt(x,z+3)-y))>3)return null;
   const sat=this.g.suburbs?.cover?.frame?this.g.suburbs.cover.at(x,z):0,c=sat>0?sat:mappedSceneryCover(near,x,z),wood=isWood(c);
   const kind=spot(i,j,6)<.25?'brush':flora(lat,lon,spot(i,j,4),false,y),h=kind==='brush'?.8+spot(i,j,5)*1.3:(wood?woodHeight:treeHeight)(kind,spot(i,j,5),lat)*(c===8?.55:1);
   const margin=kind==='brush'?Math.max(.6,h*.40):Math.max(.8,h*.075);
   if(!sceneryRoadClear(near,x,z,margin)||!buildingClearForTree(this.g.buildings,x,y,z,h,kind==='brush'))return null;
   return [kind,h,wood&&kind!=='brush'?woodWidth(kind,h):h];});
   if(got){const p=this._plant(i+','+j,x,z,got[0],got[1],spot(i,j,4));p.w=got[2];out.push(p);}
  }
  for(const [cx,cz,size] of this.g.terrain.crownsNear?.(fs.x,fs.z,0,reach)??[]){if(out.length>=count*1.6)break;if(++tick%8===0)yield;
   const [a,b]=pointKey(frame,cx,cz),y=this.g.terrain.surfaceAt(cx,cz);if(this.g.env.waterColumn?.(cx,cz)||this.yard&&Math.hypot(cx-this.yard.x,cz-this.yard.z)<33)continue;
   const t=once('c'+cx+','+cz,()=>{const sat=this.g.suburbs?.cover?.frame?this.g.suburbs.cover.at(cx,cz):0,wood=isWood(sat>0?sat:mappedSceneryCover(near,cx,cz)),q=plantCrown(cx,cz,crownHeight(size,spot(a,b,5))*(wood?1.7:1),(x,z,h)=>sceneryRoadClear(near,x,z,.4)&&buildingClearForTree(this.g.buildings,x,y,z,h));if(q){q.kind=flora(lat,lon,spot(a,b,4),!wood,y);q.w=wood?woodWidth(q.kind,q.h):q.h;}return q;});
   if(t&&!out.some(q=>Math.hypot(q.x-t.x,q.z-t.z)<2.6)){const p=this._plant('c'+a+','+b,t.x,t.z,t.kind,t.h,spot(a,b,4));p.w=t.w;out.push(p);}}
  // Street trees at their real mapped positions, where the city has mapped them.
  const census=this.g.ny?.treesNear(fs.x,fs.z,reach);
  if(census){ // New York counted every street tree: its place, species and trunk
   for(let k=out.length-1;k>=0;k--)if(this.g.sidewalks.offRoad(out[k].x,out[k].z)<9)out.splice(k,1);
   for(const [x0,z0,sp,cm] of census){if(out.length>=(this.low?230:440))break;if(++tick%8===0)yield;const at=this.g.sidewalks.treeSpot(x0,z0),x=at?at[0]:x0,z=at?at[1]:z0,y=this.g.terrain.surfaceAt(x,z);if(once('n'+x0+','+z0,()=>this.g.buildings.containsAt(x,y+1,z)>=0||!!this.g.env.waterColumn?.(x,z)||!sceneryRoadClear(near,x,z,.3)))continue;
    const kind=sp===6&&this.bloom>.05?'cherry':sp===10?'pine':'broadleaf',h=Math.min(kind==='cherry'?7:17,3.6+cm*.17),p=this._plant('n'+Math.round(x0*2)+','+Math.round(z0*2),x,z,kind,h,spot(...pointKey(frame,x0,z0),4));p.sp=sp;p.pit=at?at[2]:0;out.push(p);}
  } else if(this.g.town){const real=this.g.town.street.near('trees',fs.x,fs.z,reach);
   for(const [x,z] of real){if(out.length>=(this.low?230:440))break;if(++tick%8===0)yield;const y=this.g.terrain.surfaceAt(x,z);if(this.g.buildings.containsAt(x,y+1,z)>=0||this.g.env.waterColumn?.(x,z))continue;
    const [ka,kb]=pointKey(frame,x,z),r=spot(ka,kb,4);const kind=flora(lat,lon,r,true),h=5+r*5.5;
    // The trunk must stay clear of the rendered carriageway even when a
    // mapped tree point is snapped inaccurately by the source.
    if(once('s'+x+','+z,()=>!sceneryRoadClear(near,x,z,.38)||!buildingClearForTree(this.g.buildings,x,y,z,h)))continue;
    for(let k=out.length-1;k>=0;k--)if(Math.hypot(out[k].x-x,out[k].z-z)<2.8&&!out[k].id.startsWith('s'))out.splice(k,1);
    if(out.some(q=>Math.hypot(q.x-x,q.z-z)<1.4))continue;
    out.push(this._plant('s'+ka+','+kb,x,z,kind,h,r));}}
  // Verified greenery along a named tree-lined pedestrian corridor, using
  // mapped road alignment. Trees use the same sway/contact/destruction engine.
  for(const rec of near)for(const t of photoStreetTrees(rec.tile,rec.b,fs.x,fs.z,reach)){
   const y=this.g.terrain.surfaceAt(t.x,t.z);
   if(this.g.env.waterColumn?.(t.x,t.z)||out.some(q=>Math.hypot(q.x-t.x,q.z-t.z)<4))continue;
   if(!sceneryRoadClear(near,t.x,t.z,.45)||!buildingClearForTree(this.g.buildings,t.x,y,t.z,t.h))continue;
   out.push(this._plant(t.id,t.x,t.z,t.kind,t.h));
  }
  out.sort((a,b)=>Math.hypot(a.x-fs.x,a.z-fs.z)-Math.hypot(b.x-fs.x,b.z-fs.z));
  this.plants=[...(this.yard?.plants||[]),...out.slice(0,count)];
 }
 _piece(type,p,q,v,w,half,mass,mesh,owned){
  if(this.parts.length>=(this.low?67:115))this._drop(this.parts.shift());
  mesh.position.set(...p);mesh.quaternion.set(...q);
  this.root.add(mesh);
  const b=this.world.add({p,q,v,w,half,mass,data:{type}});
  this.parts.push({type,b,mesh,owned});return b;
 }
 _mesh(geo,mat,scale){const m=new THREE.Mesh(geo,mat);m.scale.set(...scale);return m;}
 hitPlant(p,amount,x,z){
  if(!plantHit(p,amount,x,z))return false;
  this.damage.set(p.id,p);
  if(this.damage.size>900)this.damage.delete(this.damage.keys().next().value);
  const {h,kind}=p,brush=kind==='brush',n=brush?7:5;
  this.g.bus.emit('material:break',{kind:brush?'brush':'wood',point:[p.x,p.y+h*.4,p.z]});
  this.g.fx.emit('leaf',[p.x,p.y+h*(brush?.6:.71),p.z],brush?23:34,[x*2,3,z*2],brush?1.3:2.8);
  for(let i=0;i<n;i++){
   const a=i*2.39996,f=brush?.23:.5,t=hash(p.x,p.z,i);
   const len=brush?.19+t*.35:.37+t*.95,r=brush?.025:.07,rx=Math.cos(a),rz=Math.sin(a);
   this._piece(brush?'twig':'branch',[p.x+rx*h*f*.5,p.y+h*(brush?.48:.73+t*.11),p.z+rz*h*f*.5],qaxis([rx,0,rz],1.1),[x*3+rx*2,2+t*3,z*3+rz*2],[rx*3,1,rz*4],[r,len/2,r],brush?1:9,this._mesh(this.wood,this.trunk,[r,len,r]));
  }
  if(!brush){
   const len=h*.72,r=h*.047,angle=.12;
   const log=new THREE.Group(),cw=(p.w??h)*.88,crown=this._mesh(this.groups[kind][1].geometry,this.crowns[kind],[cw,h,cw]);
   crown.position.y=-h*.53;crown.rotation.y=p.v*6.283;
   log.add(this._mesh(this.wood,this.trunk,[r,len,r]),crown);
   this._piece('trunk',[p.x+x*.24,p.y+h*.53,p.z+z*.24],qaxis([z,0,-x],angle),[x*2.4,1,z*2.4],[z*1.1,0,-x*1.1],[r,len/2,r],h*h*3,log);
  }
  return true;
 }
 contact(a,b,vel,dt,vehicle=false){
  const speed=Math.hypot(...vel);if(speed<1.2)return null;
  const step=Math.hypot(b.x-a.x,b.z-a.z)||1,dx=(b.x-a.x)/step,dz=(b.z-a.z)/step;
  let obstruction=null;
  for(const p of this.plants){
   if(p.broken||!foliageContact(p,a,b,vehicle?.95:.48))continue;
   const brush=p.kind==='brush';
   // Let the player step away if a moving terrain sample or teleport already put them inside.
   const av=(a.x-p.x)**2+(a.z-p.z)**2,bv=(b.x-p.x)**2+(b.z-p.z)**2;
   if(!brush&&av<(.32+p.h*.049)**2&&bv>av)continue;
   const power=Math.min(3,(speed/(brush?(vehicle?4:8):vehicle?17:36))**2);
   const broken=this.hitPlant(p,dt*power*5,dx,dz);
   if(!broken&&!brush){
    if(speed>22&&this.hitPlant(p,power*.84,dx,dz))continue;
    obstruction=p;
   }
  }
  return obstruction;
 }
 cast(o,d,range){
  let best=null;
  for(const p of this.plants){
   if(p.broken)continue;
   const brush=p.kind==='brush',r=p.h*(brush?.65:.115);
   for(const h of brush?[.53]:[.19,.37,.56,.73,.9]){
    const x=p.x-o[0],y=p.y+p.h*h-o[1],z=p.z-o[2],proj=x*d[0]+y*d[1]+z*d[2];
    if(proj<=0||proj>range)continue;
    const l2=x*x+y*y+z*z-proj*proj;if(l2>r*r)continue;
    const t=Math.max(0,proj-Math.sqrt(r*r-l2));
    if(!best||t<best.t)best={kind:'foliage',t,point:o.map((a,i)=>a+d[i]*t),plant:p};
   }
  }
  return best;
 }
 queue(point,radius,force,who){if(this.pulses.length<14&&radius>0&&force>0)this.pulses.push({point:[...point],radius,force,who});}
 _blast({point,radius,force,who}){
  for(const p of this.plants){
   const s=shockAt(point,radius,force,p.x,p.y+Math.min(2,p.h*.45),p.z);
   if(s)this.hitPlant(p,s.f*.081,s.x,s.z);
  }
  for(const p of this.parts){
   const s=shockAt(point,radius,force,...p.b.p);if(!s)continue;
   const n=s.f*clamp(19/Math.sqrt(p.b.m),.34,3.1);p.b.wake();
   p.b.v[0]+=s.x*n;p.b.v[1]+=n*.56;p.b.v[2]+=s.z*n;
   p.b.w[0]+=s.z*n*.15;p.b.w[2]-=s.x*n*.15;
  }
  for(const a of this.g.traffic.cars){
   if(a===who||a.dead||a.gone||a===this.g.driving?.agent)continue;
   const s=shockAt(point,radius,force,a.x,a.y,a.z);if(!s||s.f<2.8)continue;
   this.g.crowd.shove(a,s);
  }
 }
 wreck(a,from,by){
  const m=a.car.model, y=a.y-.75,q=qaxis([0,1,0],-Math.atan2(a.hx,-a.hz)||0), base=[a.x,y,a.z];
  const speed=from?[from.vx,from.vy,from.vz]:[(a.hx||0)*a.speed,0,(a.hz||0)*a.speed];
  const mass=vehicleWeight(m), hot=by==='heat'||by==='blast', top=Math.max(...m.profile.map(p=>p[1]));
  const paint=new THREE.MeshStandardMaterial({color:new THREE.Color(a.car.paint).multiplyScalar(hot?.53:.8),roughness:.68,metalness:.4});
  const specs=[
   ['chassis',[0,.39,0],[m.w*.78,.42,m.L*.94],.69,this.plate],
   ['cabin',[0,Math.max(.96,top-.55),m.L*.06],[m.w*.86,Math.min(.58,top*.36),m.L*(m.bus?.68:.36)],.16,this.plate],
   ['hood',[0,m.profile[1][1]+.18,-m.L*.32],[m.w*.89,.095,m.L*.29],.033,paint],
   ['bumper',[0,.47,-m.L*.53],[m.w*.98,.19,.22],.017,this.rimMat],
   ['door-left',[-m.w*.52,.89,-m.L*.05],[.12,.68,m.L*.23],.022,paint],
   ['door-right',[m.w*.52,.89,-m.L*.05],[.12,.68,m.L*.23],.022,paint],
  ];
  for(const z of axlesOf(m))for(const sx of [-1,1])
   specs.push(['wheel',[sx*(m.w/2+.16),m.wheel,z-m.L/2],[.29,m.wheel*2,m.wheel*2],.012,this.tireMat]);
  for(const [i,[type,o,size,f,mat]] of specs.entries()){
   const n=qrot(q,o),rx=type==='door-left'?-1:type==='door-right'?1:Math.sign(o[0]),rz=Math.sign(o[2]),lift=i===0?.28:i===1?.55:.9;
   const kick=hot?10:3.2,N=qrot(q,[rx*kick*(i%2?.8:1.2),kick*lift,rz*kick*.6]);
   const mesh=this._mesh(type==='wheel'?this.tire:this.box,mat,size);
   if(type==='wheel'){
    const hub=this._mesh(this.tire,this.rimMat,[1.04,.58,.58]);mesh.add(hub);
   }
   const v=speed.map((x,k)=>x*.82+N[k]);
   this._piece(type,base.map((u,k)=>u+n[k]+(k===1?.22:0)),q,v,[.85*rz*lift,1.5*rx*lift,-1.15*rx],[size[0]/2,size[1]/2,size[2]/2],mass*f,mesh);
  }
  // Paint is unique to this wreck; shared once with reference-counted lifetime.
  const paintParts=this.parts.filter(p=>p.mesh.material===paint);
  let refs=paintParts.length;
  for(const p of paintParts)p.owned=[{dispose:()=>{if(--refs===0)paint.dispose();}}];
  if(!refs)paint.dispose();
  for(let i=0;i<(this.low?5:9);i++){
   const ang=i*2.39996,h=hash(a.x,a.z,i),sz=.11+h*.22;
   this._piece('glass',[a.x+Math.cos(ang)*.75,y+top+.16,a.z+Math.sin(ang)*.75],qaxis([1,1,1],ang),[speed[0]*.55+Math.cos(ang)*6,2.8+h*4,speed[2]*.55+Math.sin(ang)*6],[3,-4,6],[sz,.03,sz],.5,this._mesh(this.shard,this.glass,[sz*2,sz,.12]));
  }
  if(hot)this.queue([a.x,y+1,a.z],24,19,a);
 }
 update(dt,fs,lat,wind,season=0){
  if(Math.abs(lat)<27)season=0; // evergreen in the tropics
  this.t+=dt;this.bloom=blossom(lat,this.g.clock?.dayOfYear??0);this.refresh(fs,lat);
  if(this.yard?.at!=null&&this.yard.at<=this.t){
   const a=this.yard;a.at=null;const pt=[a.x,this.g.env.groundAt(a.x,a.z-11)+.7,a.z-11];
   this.g.fx.emit('boom',pt,3,[0,3,0],1.6);
   this.g.bus.emit('material:break',{kind:'blast',point:pt});this.queue(pt,29,35);
  }
  for(const e of this.pulses.splice(0,4))this._blast(e);
  this.world.env.buildings=this.g.env.buildingsActive?this.g.buildings:null;
  this.world.step(dt, 4);
  for(let i=this.parts.length-1;i>=0;i--){
   const p=this.parts[i],b=p.b;
   if(b.age>(['trunk','chassis'].includes(p.type)?68:28)||Math.hypot(b.p[0]-fs.x,b.p[2]-fs.z)>360){
    this._drop(p);this.parts.splice(i,1);continue;
   }
   p.mesh.position.set(...b.p);p.mesh.quaternion.set(...b.q);
  }
  for(const pair of Object.values(this.sets).flat())pair.n=0;
  const v=this.temp;this.stumps.count=0;
  for(const p of this.plants){
   if(!p.broken)p.y=this.g.terrain.surfaceAt(p.x,p.z);
   const set=this.sets[p.kind],pair=set[Math.floor(p.v*97)%set.length],[b,l]=pair,i=pair.n++;
   if(i>=b.instanceMatrix.count)continue;
   const t=this.t*2.1+p.x*.43-p.z*.27,flex=PLANT[p.kind].heave;
   for(const a of ['x','z']){
    const D='d'+a,V='v'+a,K='k'+a;
    const load=(wind?.[a]||0)*flex*.14*(.78+.22*Math.sin(t));
    p[V]=(p[V]+((load-(p[D]||0))*19+(p[K]||0)*18)*dt)*Math.exp(-4.25*dt);
    p[D]=(p[D]||0)+p[V]*dt;p[K]=(p[K]||0)*Math.exp(-6*dt);
   }
   const own=(k)=>(p.v*(977+k*131))%1,rot=p.v*6.283;
   if(p.broken&&p.kind!=='brush'&&this.stumps.count<this.stumps.instanceMatrix.count){
    v.position.set(p.x,p.y+p.h*.075,p.z);v.rotation.set(0,rot,0);v.scale.set(p.h*.057,p.h*.15,p.h*.057);v.updateMatrix();
    this.stumps.setMatrixAt(this.stumps.count++,v.matrix);
   }
   v.position.set(p.x,p.y,p.z);v.rotation.set(clamp(-p.dz,-.45,.45),rot,clamp(p.dx,-.45,.45),'YXZ');
   if(p.broken)v.scale.setScalar(.0001);else v.scale.set(p.w??p.h,p.h,p.w??p.h);
   v.updateMatrix();b.setMatrixAt(i,v.matrix);l.setMatrixAt(i,v.matrix);
   const fade=p.kind==='broadleaf'||p.kind==='brush'||p.kind==='cherry'?clamp(season,0,1)*(1-this.bloom):0;
   const colors={palm:[.15,.34,.09],pine:[.070,.165,.058],broadleaf:[.145,.29,.075],brush:[.29,.43,.13],umbrella:[.27,.36,.13],column:[.09,.21,.11],gum:[.20,.29,.12],cactus:[.20,.36,.17],cherry:[.22+.62*this.bloom,.38+.18*this.bloom,.14+.52*this.bloom]};
   const [r,g,blue]=colors[p.kind];const variation=.78+.39*own(1);
   {const gold=Math.min(1,fade*2.3)*(1-clamp((fade-.45)/.25,0,1)),bare=clamp((fade-.45)/.25,0,1);const t=own(4),A=t<.2?[.52,.20,.05]:t<.62?[.60,.36,.06]:t<.86?[.62,.46,.10]:[.34,.36,.10],k2=gold*(.55+.45*own(6)),m=(a,i,w)=>(a+(A[i]-a)*k2+(w-a-(A[i]-a)*k2)*bare)*variation;this.color.setRGB(m(r,0,.21),m(g,1,.17),m(blue,2,.13));}l.setColorAt(i,this.color);
  }
  this.stumps.instanceMatrix.needsUpdate=true;
  // bare winter crowns need fewer twigs than a summer crown needs leaves
  const thin=clamp(season,0,1)*(1-this.bloom)>.6;if(thin!==this.thin){this.thin=thin;for(const k of ['broadleaf','brush','cherry'])for(const [,l] of this.sets[k])l.geometry.setDrawRange(0,thin?Math.ceil(l.geometry.index.count/6*.45)*6:Infinity);}
  for(const pair of Object.values(this.sets).flat()){
   const [b,l]=pair;b.count=l.count=Math.min(pair.n,b.instanceMatrix.count);
   b.instanceMatrix.needsUpdate=l.instanceMatrix.needsUpdate=true;if(l.instanceColor)l.instanceColor.needsUpdate=true;
  }
 }
 seedYard(x,z){
  this.yard={x,z,at:this.t+2.4,plants:[[-8,-11,'broadleaf',7],[-11,-3,'pine',7],[-7,-5,'brush',1.7],[6,-13,'broadleaf',6.4],[9,-6,'brush',1.95],[10,-9,'pine',6.4]].map(([a,b,k,h],i)=>this._plant('yard'+i,x+a,z+b,k,h))};
  this.center=null;this.next=0;
 }
}
