// In-game guidance, generated from actual route connections and OSM labels.
// Signs are approximations, not a surveyed inventory or real-world navigation.
import * as THREE from 'three';
import { BoardSet } from './boards.js';
import { roadHalfWidth } from '../data/world-traffic.js';

const GREEN='#07553b', BLUE='#124d87', WHITE='#f6f6ed';
const WIDTH=(T,p)=>roadHalfWidth(T.cls[p],T.lanes?.[p],T.form?.[p],!!T.dir?.[p]);
const length=(T,v)=>Math.hypot(T.rv[2*v+2]-T.rv[2*v],T.rv[2*v+3]-T.rv[2*v+1]);
const clean=s=>String(s??'').trim().slice(0,95);
const splitName=s=>clean(s).split(' · ').filter(Boolean);
const highway=(T,p)=>T.form?.[p]===1||T.form?.[p]===2||T.cls[p]===1;
const express=(T,p)=>T.form?.[p]===1||(!T.form?.[p]&&T.cls[p]===1);
export function guideStyle(id,isExpress,exit=false){
 // Explicitly reviewed official sign systems; other locations retain a
 // conservative generic green guide, not an asserted local replica.
 switch(id){
  case 826:return {bg:isExpress?BLUE:GREEN,fg:WHITE,route:isExpress?WHITE:'#ffdf62',reviewed:true};
  case 276:return {bg:isExpress?BLUE:'#f5c844',fg:isExpress?WHITE:'#171f21',route:isExpress?WHITE:'#171f21',reviewed:true};
  case 250:return {bg:isExpress&&!exit?BLUE:GREEN,fg:WHITE,route:WHITE,reviewed:true};
  case 392:case 344:return {bg:isExpress?GREEN:BLUE,fg:WHITE,route:WHITE,reviewed:true};
  case 710:return {bg:isExpress?BLUE:GREEN,fg:WHITE,route:'#ffda55',reviewed:true};
  case 36:return {bg:GREEN,fg:WHITE,route:'#ffdf62',reviewed:true};
  case 840:case 76:case 554:return {bg:GREEN,fg:WHITE,route:WHITE,reviewed:true};
  default:return {bg:GREEN,fg:WHITE,route:WHITE,reviewed:false};
 }
}
function nearbySegments(T,x,z,r){
 const grid=T._locationSegments(),seen=new Set(),res=[];
 for(let i=Math.floor((x-r)/128);i<=Math.floor((x+r)/128);i++)for(let j=Math.floor((z-r)/128);j<=Math.floor((z+r)/128);j++)for(const v of grid.get(i*65537+j)??[]){
  if(seen.has(v))continue;seen.add(v);let p=T.segPoly[v],q=project(T,v,x,z);if(q.d<=r)res.push({v,p,d:q.d});
 }return res;
}
function project(T,v,x,z){
 const k=v*2,ax=T.rv[k],az=T.rv[k+1],dx=T.rv[k+2]-ax,dz=T.rv[k+3]-az,L=dx*dx+dz*dz||1,u=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/L));
 return {u,d:Math.hypot(x-ax-u*dx,z-az-u*dz)};
}
function heading(T,v,d){const l=length(T,v)||1;return [(T.rv[2*v+2]-T.rv[2*v])*d/l,(T.rv[2*v+3]-T.rv[2*v+1])*d/l];}
function guidance(T,p,d){
 const g=T.roadGuide?.[p]; if(!g)return null;
 const specific=d===1?g.forward:g.back;const texts=specific?.length?specific:T.dir?.[p]?g.dest:[];
 return texts?.length||g.ref?{texts:(texts??[]).slice(0,2),ref:g.ref??'',exit:g.exit??'',source:'destination tag'}:null;
}
// Follow the branch's actual directed connected road, not the nearest map
// label. Stop on multiple ambiguous continuations, closures, or a loop.
export function branchLabel(T,o){
 const start=o.p,seen=new Set();let p=o.p,d=o.dir,v=o.v,dist=0;
 for(let k=0;k<12&&dist<1300;k++){
  if(seen.has(p+':'+d)||T.shut?.has(v))break;seen.add(p+':'+d);
  const g=guidance(T,p,d);if(g)return g;
  const name=splitName(T.names?.[p]);
  if(name.length&&T.form?.[p]!==3)return {texts:name.slice(0,1),ref:name[1]??'',exit:'',source:'connected road'};
  let end=d>0?T.vs[p+1]-1:T.vs[p];
  for(let j=d>0?v:end;j<=(d>0?end-1:v);j++)dist+=length(T,j);
  const options=T.junctionOptions(end,p).filter(q=>q.p!==start&&!seen.has(q.p+':'+q.dir)&&!T.shut?.has(q.v));
  let forward=options.filter(q=>{const a=heading(T,d>0?end-1:end,d),b=heading(T,q.v,q.dir);return a[0]*b[0]+a[1]*b[1]>-.15;});
  // Prefer a single ramp continuation; never choose between divergent
  // named exits just because one is geometrically closer.
  const ramp=forward.filter(q=>T.form?.[q.p]===3);
  if(ramp.length===1)forward=ramp;
  const unique=[...new Map(forward.map(q=>[q.p+':'+q.dir,q])).values()];
  if(unique.length!==1)break;
  ({p,v,dir:d}=unique[0]);
 }
 return null;
}
function junctionLabel(T,x,z){
 let best=null,d=5,ambiguous=false;for(const j of T.roadJunctions??[]){const dd=Math.hypot(x-j.x,z-j.z);if(dd<d-.15){best=j;d=dd;ambiguous=false;}else if(Math.abs(dd-d)<.15&&best&&(best.ref!==j.ref||best.native!==j.native))ambiguous=true;}
 return ambiguous?null:best;
}
function before(T,v,d,want){
 let p=T.segPoly[v],total=0,k=v;
 for(let n=0;n<50;n++){
  const l=length(T,k);if(l>.045){const use=Math.min(l,want-total);
   if(total+use>=want||k-d<T.vs[p]||k-d>=T.vs[p+1]-1){
    if(total+use<7)return null;const u=d===1?1-use/l:use/l, a=heading(T,k,d);
    const x=T.rv[2*k]+(T.rv[2*k+2]-T.rv[2*k])*u,z=T.rv[2*k+1]+(T.rv[2*k+3]-T.rv[2*k+1])*u;
    return {x,z,v:k,u,hx:a[0],hz:a[1],distance:total+use};
   }total+=use;
  }k-=d;
 }return null;
}
function labelAt(T,v,d,branches){
 const p=T.segPoly[v],end=d>0?v+1:v,x=T.rv[2*end],z=T.rv[2*end+1],j=junctionLabel(T,x,z),[hx,hz]=heading(T,v,d);
 const out=[];
 for(const o of branches){
  if(T.shut?.has(o.v))continue;
  const [ox,oz]=heading(T,o.v,o.dir),dot=hx*ox+hz*oz,cross=hx*oz-hz*ox;
  if(dot<-.2)continue; // no U-turn signs
  const ramp=T.form?.[o.p]===3;
  if(!ramp&&(!highway(T,o.p)&&!highway(T,p)||Math.abs(cross)<.30||T.names?.[o.p]&&T.names[o.p]===T.names[p]))continue;
  const g=branchLabel(T,o);
  if(!g&&!j)continue;
  let texts=g?.texts??[],ref=g?.ref??'',exit=g?.exit??'';
  // A place name/number from a mapped motorway junction is stronger than
  // an inferred next street. Use it only for an actual outgoing ramp.
  if(j&&ramp){if(j.native||j.latin)texts=[j.native||j.latin,...(j.native&&j.latin?[j.latin]:[])];exit=j.ref||exit;}
  if(!texts.length&&!ref&&!exit)continue;
  const turn=Math.abs(cross)<.075?'straight':cross>0?'right':'left';
  out.push({texts,ref,exit,turn,source:j&&ramp?'mapped junction':g?.source,branch:o.v});
 }
 return out;
}
// A board/gantry must not pierce an overpass, or hide immediately behind
// its deck. Sample actual elevated ribbons at the board and along the
// approximate driver sightline. Also protect the posts below the panel.
function deckConflict(T,x,z,lo,hi,except,nearby){
 if(!T.roadY)return false;
 return nearby.some(({v,p})=>{
  if(p===except||T.flags?.[p]!==1)return false;
  const hit=project(T,v,x,z);
  if(hit.d>WIDTH(T,p)+.35)return false;
  const y=T.roadY[v]+hit.u*(T.roadY[v+1]-T.roadY[v]);
  return lo<y+1.0&&hi>y-.8;
 });
}
export function planHighwaySigns(T,cam,{limit=25,radius=600,ground=()=>0,water=()=>false,open=()=>true}={}){
 if(!T?.rv?.length)return [];
 const segs=nearbySegments(T,cam.x,cam.z,radius+160).filter(({p})=>T._canDrive(p)&&T.cls[p]<=3&&(T.form?.[p]??0)!==3&&T.flags?.[p]!==2&&(T.layer?.[p]??0)>=0);
 segs.sort((a,b)=>a.d-b.d);const rows=[],candidates=[];
 for(const {v,p,d:dist} of segs.slice(0,1800)){
  if(length(T,v)<.045||T.shut?.has(v))continue;
  const legal=T.dir?.[p]?[T.dir[p]]:[1,-1];
  for(const d of legal){
   const end=d>0?v+1:v;
   if(highway(T,p)||T.cls[p]<=2){
    const options=T.junctionOptions(end,p),branches=labelAt(T,v,d,options);
    for(const b of branches){
     const loc=before(T,v,d,highway(T,p)?85:29);
     if(loc)candidates.push({...loc,...b,p,d,rank:0,dist});
    }
   }
   // Confirmation boards identify an actual named route; do not invent
   // a city based on the position of an unrelated straight-line POI.
   const g=guidance(T,p,d),name=splitName(T.names?.[p]);
   if(highway(T,p)&&(g||name.length)&&length(T,v)>45){
    const loc=before(T,v,d,length(T,v)*.5);
    if(loc)candidates.push({...loc,...(g??{texts:name.slice(0,1),ref:name[1]??'',exit:'',source:'mapped route'}),turn:'straight',p,d,rank:1,dist});
   }
  }
 }
 candidates.sort((a,b)=>a.rank-b.rank||a.dist-b.dist);
 for(const q of candidates){
  if(rows.length>=limit)break;
  const region=T.profileOf(q.v)??{},side=region.side===-1?-1:1,half=WIDTH(T,q.p),raised=T.flags?.[q.p]===1;
  const [nx,nz]=[-q.hz*side,q.hx*side],y=raised&&T.roadY?T.roadY[q.v]*(1-q.u)+T.roadY[q.v+1]*q.u:ground(q.x,q.z);
  if(!Number.isFinite(y)||Math.hypot(q.x-cam.x,q.z-cam.z)>radius)continue;
  if(rows.some(r=>Math.hypot(r.x-q.x,r.z-q.z)<(r.rank===1&&q.rank===1&&r.texts?.join()===q.texts?.join()&&r.ref===q.ref?230:75)&&r.hx*q.hx+r.hz*q.hz>.45))continue;
  // Use a cantilever for bridges/expressways, supported by the shoulder.
  // Ordinary roads use an off-road post. Keep the panel clear of vehicles.
  const freeway=highway(T,q.p),width=freeway?5.6:3.5,h=freeway?2.45:1.6,clear=freeway?5.7:3.0;
  let placed=null;
  for(const mult of [1,-1]){
   for(const off of raised?[Math.max(.7,half-.30)]:[half+1.4,half+3,half+5]){
    const px=q.x+nx*off*mult,pz=q.z+nz*off*mult,base=raised?y:ground(px,pz);
    if(!Number.isFinite(base)||(!raised&&water(px,pz))||!open(px,base,pz,.4))continue;
    const blocked=nearbySegments(T,px,pz,18).some(({v,p})=>{
     const hit=project(T,v,px,pz);
     if(raised&&p===q.p)return false;
     if((T.flags?.[p]===1)!==raised)return false;
     if(raised&&T.roadY&&Math.abs(T.roadY[v]+hit.u*(T.roadY[v+1]-T.roadY[v])-base)>2)return false;
     return hit.d<WIDTH(T,p)+.32;
    });if(blocked)continue;
    if(!freeway&&Math.abs(base-y)>1.3)continue;
    const bx=freeway?q.x+nx*Math.min(half*.2,1.2)*mult:px,bz=freeway?q.z+nz*Math.min(half*.2,1.2)*mult:pz,by=y+clear+h/2;
    if(!open(bx,by,bz,width*.5))continue;
    const decks=nearbySegments(T,bx,bz,52).filter(o=>T.flags?.[o.p]===1);
    const risk=(x,z,lo,hi)=>deckConflict(T,x,z,lo,hi,q.p,decks);
    if(risk(px,pz,base,by+.12))continue;
    let obstruction=false;
    for(let t=0;t<=1;t+=.20){
     const n=width*(t-.5);
     if(risk(bx+nx*n,bz+nz*n,by-h*.5,by+h*.5)||
        risk(px+(bx-px)*t,pz+(bz-pz)*t,by-.15,by+.15)){obstruction=true;break;}
    }
    if(obstruction)continue;
    // Assess the sight line approaching the board instead of placing it
    // just below a bridge which occludes the printed destination.
    for(let k=0;k<=24;k+=4){
     const t=k/24,sight=by+(y+1.65-by)*t;
     const sx=bx-q.hx*k,sz=bz-q.hz*k;
     // Verified by the elevated Chicago interchange review: avoid a
     // higher crossing directly over this approach even when a narrow
     // center ray happens to pass underneath it. The sign should be
     // visible from ordinary chase-camera and driver viewpoints.
     if(risk(sx,sz,sight-.7,sight+.7)||risk(sx,sz,y+2.35,by+h*.5+3)){obstruction=true;break;}
    }
    if(obstruction)continue;
    placed={...q,x:q.x,z:q.z,px,pz,base,bx,bz,by,w:width,h,yaw:Math.atan2(-q.hx,-q.hz),style:guideStyle(region.id,express(T,q.p),q.turn!=='straight'),freeway,country:region.id??0};
    break;
   }if(placed)break;
  }if(placed)rows.push(placed);
 }
 return rows;
}
export function paintGuide(row){
 const {style,texts,ref,exit,turn}=row;
 return (c,W,H)=>{
  c.fillStyle=style.bg;c.fillRect(0,0,W,H);c.strokeStyle=style.fg;c.lineWidth=3;c.strokeRect(5,5,W-10,H-10);
  const draw=(s,x,y,size,color,max)=>{if(!s)return;c.fillStyle=color;c.textAlign='left';c.textBaseline='middle';c.font='700 '+size+'px Arial, "Noto Sans CJK JP", sans-serif';c.fillText(s,x,y,max);};
  const label=[...texts].filter(Boolean).slice(0,2),exitWord=({840:'EXIT',826:'JCT',276:'Ausfahrt',250:'Sortie',392:'出口',344:'出口',76:'SAÍDA',710:'EXIT',36:'EXIT',554:'EXIT'})[row.country]??'';
  const heading=[exit?([exitWord,exit].filter(Boolean).join(' ')):'',ref].filter(Boolean).join('  ·  ');
  if(heading&&label.length)draw(heading,14,22,19,style.route,W-62);
  const y=heading?55:42;label.forEach((s,i)=>draw(s,14,y+i*32,label.length===1?29:23,style.fg,W-58));
  if(!label.length&&heading)draw(heading,14,64,30,style.fg,W-62);
  // Direction of the actual branch, expressed relative to the approach.
  c.fillStyle=style.fg;c.strokeStyle=style.fg;c.lineWidth=6;c.lineCap='square';const ax=W-29,ay=H-26;
  c.beginPath();c.moveTo(ax,ay+12);
  if(turn==='straight'){c.lineTo(ax,ay-25);c.stroke();c.beginPath();c.moveTo(ax,ay-43);c.lineTo(ax-12,ay-24);c.lineTo(ax+12,ay-24);}
  else {const s=turn==='right'?1:-1;c.lineTo(ax,ay-10);c.lineTo(ax+s*13,ay-23);c.stroke();c.beginPath();c.moveTo(ax+s*22,ay-34);c.lineTo(ax+s*3,ay-29);c.lineTo(ax+s*19,ay-13);}
  c.closePath();c.fill();
 };
}
export class HighwaySigns{
 constructor(scene,night,{low=false}={}){
  this.root=new THREE.Group();this.root.name='Highway direction signs';scene.add(this.root);this.night=night;this.low=low;this.cap=low?16:34;this.rows=[];this.last=null;this.timer=0;
 }
 _init(){
  this.boards=new BoardSet(this.root,{W:256,H:128,layers:this.cap,cap:this.cap,night:this.night,name:'Road guide boards',frontOnly:true});
  this.posts=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshLambertMaterial({color:0x838d92}),this.cap*2);this.posts.count=0;this.posts.frustumCulled=false;this.root.add(this.posts);this.o=new THREE.Object3D();
 }
 reset(){this.last=null;this.rows=[];this.root.visible=false;this.boards?.reset();if(this.posts)this.posts.count=0;}
 update(dt,T,cam,{ground,water,open,hidden=false}){
  if(hidden||cam.y-ground(cam.x,cam.z)>175){this.root.visible=false;this.last=null;return;}
  if(!this.boards)this._init();this.root.visible=true;this.timer-=dt;
  if(this.timer<=0||this.last?.T!==T||!this.last||Math.hypot(cam.x-this.last.x,cam.z-this.last.z)>100){
   this.rows=planHighwaySigns(T,cam,{limit:this.cap,radius:this.low?490:750,ground,water,open});this.last={x:cam.x,z:cam.z,T};this.timer=1.2;
  }
  const O=this.o,B=this.boards;B.begin();this.posts.count=0;
  const post=(x,y,z,sx,sy,sz,yaw)=>{O.position.set(x,y,z);O.rotation.set(0,yaw,0);O.scale.set(sx,sy,sz);O.updateMatrix();this.posts.setMatrixAt(this.posts.count++,O.matrix);};
  for(const r of this.rows){
   const k=JSON.stringify([r.style.bg,r.style.route,r.texts,r.ref,r.exit,r.turn]);const l=B.layer(k,paintGuide(r));if(l<0)continue;
   O.position.set(r.bx,r.by,r.bz);O.rotation.set(0,r.yaw,0);O.scale.set(r.w,r.h,.18);O.updateMatrix();B.add(O.matrix,l,0,.75);
   post(r.px,(r.base+r.by)*.5,r.pz,.18,r.by-r.base,.18,0);
   if(r.freeway){const d=Math.hypot(r.px-r.bx,r.pz-r.bz);post((r.px+r.bx)/2,r.by,(r.pz+r.bz)/2,d+.18,.22,.22,r.yaw);}
  }B.end();B.paint(this.low?2:4);this.posts.instanceMatrix.needsUpdate=true;
 }
}
