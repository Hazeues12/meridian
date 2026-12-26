import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {AIRPORTS,CIRCUITS,AirTraffic,JET} from '../sim/aviation.js';
import {clamp,distance} from '../sim/aviation-path.js';
import {haversine} from '../core/geo.js';
import {terminalRecords} from './airport-terminals.js';

const material=(color)=>new THREE.MeshLambertMaterial({color});
const materials={
 white:material(0xe8eff2),blue:material(0x172f51),accent:material(0x63b7a9),dark:material(0x20262c),metal:material(0x778492),
 asphalt:material(0x34383c),taxi:material(0x74777a),apron:material(0x82898d),
 paint:material(0xebeee9),yellow:material(0xe5b64a),
 red:new THREE.MeshBasicMaterial({color:0xff4540}),green:new THREE.MeshBasicMaterial({color:0x58f397}),
 lamp:new THREE.MeshBasicMaterial({color:0xf7f8e0}),skin:material(0xbe8b64),clothes:material(0x8b4b43),
 glass:new THREE.MeshLambertMaterial({color:0x233d56,transparent:true,opacity:.68,depthWrite:false}),
};
for(const m of [materials.white,materials.blue,materials.accent,materials.asphalt,materials.apron,materials.taxi,materials.paint,materials.yellow])m.side=THREE.DoubleSide;
const cube=new THREE.BoxGeometry(),ball=new THREE.SphereGeometry(1,12,8),cone=new THREE.CylinderGeometry(.9,1,1,16);
const airportLightGeo=new THREE.BoxGeometry(1,1,1);
const airportLightMats={runway:new THREE.MeshBasicMaterial({color:0xf9f5db}),taxi:new THREE.MeshBasicMaterial({color:0x47a5ff}),center:new THREE.MeshBasicMaterial({color:0x61ff9d})};
const part=(p,g,m,s,pos)=>{
 const o=new THREE.Mesh(g,m);o.scale.set(...s);o.position.set(...pos);p.add(o);return o;
};
// Original visual geometry, not an aircraft engineering model. The simulator supplies scale and motion.
const TAU=2*Math.PI;
function loft(rings,segments){
 const positions=rings.flat(2),indices=[];
 const centre=ring=>ring.reduce((a,p)=>a.map((n,k)=>n+p[k]/segments),[0,0,0]);
 const centers=rings.map(centre);
 const add=(a,b,c,normalHint)=>{
   const A=new THREE.Vector3(...positions.slice(a*3,a*3+3)),B=new THREE.Vector3(...positions.slice(b*3,b*3+3)),C=new THREE.Vector3(...positions.slice(c*3,c*3+3));
   if(B.sub(A).cross(C.sub(A)).dot(new THREE.Vector3(...normalHint))<0)indices.push(a,c,b);else indices.push(a,b,c);
 };
 for(let r=0;r<rings.length-1;r++)for(let j=0;j<segments;j++){
  const a=r*segments+j,b=r*segments+(j+1)%segments,c=b+segments,d=a+segments;
  const hint=rings[r][j].map((n,k)=>n-centers[r][k]);
  add(a,b,c,hint);add(a,c,d,hint);
 }
 for(const [r,other] of [[0,1],[rings.length-1,rings.length-2]]){
   const i=positions.length/3;positions.push(...centers[r]);
   const hint=centers[r].map((n,k)=>n-centers[other][k]);
   for(let j=0;j<segments;j++)add(i,r*segments+j,r*segments+(j+1)%segments,hint);
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeVertexNormals();g.computeBoundingBox();return g;
}
// More stations smooth the pointed nose and aft taper while retaining the original door and cabin placement.
const bodyRings=[[-18.8,.06,.06,3.87],[-18.1,.34,.42,3.92],[-16.6,.84,.71,3.95],[-14.7,1.29,1.22,3.92],[-12.8,1.75,1.62,3.84],[-9.6,1.95,1.92,3.84],[10.9,1.95,1.92,3.84],[12.8,1.95,1.92,3.84],[14.2,1.80,1.85,3.82],[15.5,1.63,1.64,3.80],[17.0,1.15,1.23,3.70],[17.7,.80,1.02,3.64],[18.35,.39,.62,3.52],[18.8,.035,.055,3.5]];
const tubeGeometry=loft(bodyRings.map(([z,rx,ry,y])=>Array.from({length:32},(_,j)=>[rx*Math.cos(j/32*TAU),y+ry*Math.sin(j/32*TAU),z])),32);
// Wing and stabilizer cross-sections have actual thickness, rounded leading edges and thin trailing edges.
function airfoil(stations,side=1,vertical=false){
 return loft(stations.map(([span,y,zLead,zTrail,thickness])=>Array.from({length:16},(_,j)=>{
  const a=j*TAU/16,c=Math.cos(a),h=Math.sin(a)*thickness*(.65+.35*c),z=(zLead+zTrail)/2+(zLead-zTrail)/2*c;
  return vertical?[h,span,z]:[side*span,y+h,z];
 })),16);
}
const wingGeo=[-1,1].map(side=>airfoil([[1.35,3.50,5.4,-4.6,.48],[4.9,3.63,2.9,-5.05,.37],[9.1,3.91,-.04,-5.65,.25],[14.5,4.27,-3.83,-6.54,.12],[17.8,4.45,-5.6,-7.1,.07]],side));
const tailGeo=[-1,1].map(side=>airfoil([[.45,4.65,-12.4,-16.9,.24],[3.3,4.81,-14.35,-17.1,.13],[5.8,5,-16.4,-17.5,.04]],side));
const finGeo=airfoil([[4.5,0,-12.7,-18,.28],[7.8,0,-14.6,-17.6,.18],[10,0,-15.4,-17.2,.075]],1,true);
// Tapered winglets lean outward, not floating paper shapes.
const wingletGeo=[-1,1].map(side=>loft([[17.7,4.43,-5.6,-7.09,.065],[17.82,5.04,-6.02,-7.27,.06],[17.9,5.55,-6.31,-7.4,.035]].map(([x,y,l,r,t])=>Array.from({length:12},(_,j)=>{const a=j*TAU/12;return [side*(x+t*Math.sin(a)),y,(l+r)/2+(l-r)/2*Math.cos(a)];})),12));
const nacelleOuter=new THREE.CylinderGeometry(1,1.12,3.28,24,1,true);
const nacelleInner=new THREE.CylinderGeometry(.82,.72,1.10,24,1,true);
const intakeRing=new THREE.TorusGeometry(.92,.12,8,24);
const exhaustRing=new THREE.TorusGeometry(.78,.10,8,24);
const wheelGeo=new THREE.CylinderGeometry(.44,.44,.25,18);
const hubGeo=new THREE.CylinderGeometry(.235,.235,.016,14);
const fanGeo=new THREE.BoxGeometry(.10,.67,.037);
function fuselageProfile(z){
 let i=1;while(i<bodyRings.length-1&&bodyRings[i][0]<z)i++;
 const a=bodyRings[i-1],b=bodyRings[i],u=clamp((z-a[0])/(b[0]-a[0]));const mix=(x,y)=>x+(y-x)*u,rx=mix(a[1],b[1]),ry=mix(a[2],b[2]),cy=mix(a[3],b[3]);
 return {rx,ry,cy};
}
function glassSurfaceX(y,z){const {rx,ry,cy}=fuselageProfile(z);return rx*Math.sqrt(Math.max(0,1-((y-cy)/ry)**2));}
const windscreenMat=material(0x20374a);windscreenMat.side=THREE.DoubleSide;
function windscreen(body,side){
 // Split windscreen and side panes conform to the nose cross-sections; paint mullions between them.
 const p=[],idx=[];
 for(const [low,high] of [[.34,.68],[.73,1.37]]){
  const base=p.length/3;
  for(let row=0;row<=6;row++)for(let col=0;col<=6;col++){
   const u=col/6,v=row/6,a=low+(high-low)*v;
   const back=14.78+v*.26,front=17.2-v*.5,z=back+(front-back)*u;
   const {rx,ry,cy}=fuselageProfile(z);
   p.push(side*(rx+.037)*Math.cos(a),cy+(ry+.037)*Math.sin(a),z);
  }
  for(let row=0;row<6;row++)for(let col=0;col<6;col++){
   const a=base+row*7+col,b=a+1,c=a+8,d=a+7;idx.push(a,b,c,a,c,d);
  }
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setIndex(idx);g.computeVertexNormals();
 const panes=new THREE.Mesh(g,windscreenMat);panes.name='Surface conforming cockpit windscreen';body.add(panes);
}
function windowBatch(body,side){
 const windows=new THREE.InstancedMesh(cube,materials.glass,26),o=new THREE.Object3D();
 for(let j=0;j<26;j++){const z=11.9-j*.92,y=4.23;
  o.position.set(side*(glassSurfaceX(y,z)+.025),y,z);o.scale.set(.058,.38,.37);o.updateMatrix();windows.setMatrixAt(j,o.matrix);}
 windows.instanceMatrix.needsUpdate=true;windows.computeBoundingSphere();windows.name='Cabin window strip';body.add(windows);
}
export function makeAirliner(colors,{fused=true}={}){
 const blue=colors?material(colors[0]):materials.blue, accent=colors?material(colors[1]):materials.accent;
 blue.side=accent.side=THREE.DoubleSide;
 const root=new THREE.Group(), body=new THREE.Group();root.add(body);
 // Neutral, fictional Meridian Air livery; one world unit is one metre.
 const fuselage=part(body,tubeGeometry,materials.white,[1,1,1],[0,0,0]);
 const fin=part(body,finGeo,blue,[1,1,1],[0,0,0]);fin.name='Solid vertical stabilizer';
 const fans=[];
 for(const [i,side] of [-1,1].entries()){
   const wing=part(body,wingGeo[i],materials.white,[1,1,1],[0,0,0]);wing.name='Solid main wing';
   const winglet=part(body,wingletGeo[i],blue,[1,1,1],[0,0,0]);winglet.name='Wingtip';
   const tail=part(body,tailGeo[i],accent,[1,1,1],[0,0,0]);tail.name='Solid horizontal stabilizer';
   const engine=pivot(body);engine.position.set(side*5.65,2.37,2.1);engine.name='Civil turbofan nacelle';
   const shell=part(engine,nacelleOuter,blue,[1,1,1],[0,0,0]);shell.rotation.x=Math.PI/2;
   part(engine,intakeRing,materials.metal,[1,1,1],[0,0,1.67]);
   part(engine,exhaustRing,materials.metal,[1,1,1],[0,0,-1.64]);
   const liner=part(engine,nacelleInner,materials.dark,[1,1,1],[0,0,1.03]);liner.rotation.x=Math.PI/2;liner.material.side=THREE.DoubleSide;
   const bulkhead=part(engine,cone,materials.dark,[.78,.04,.78],[0,0,.48]);bulkhead.rotation.x=Math.PI/2;
   const fan=pivot(engine);fan.position.z=.58;fan.name='Animated turbine fan';
   const blades=new THREE.InstancedMesh(fanGeo,materials.metal,12),o=new THREE.Object3D();
   for(let k=0;k<12;k++){let a=k*TAU/12;o.position.set(-.40*Math.sin(a),.40*Math.cos(a),0);o.rotation.z=a+.22;o.updateMatrix();blades.setMatrixAt(k,o.matrix);}
   blades.instanceMatrix.needsUpdate=true;blades.computeBoundingSphere();fan.add(blades);
   part(fan,ball,materials.dark,[.22,.22,.20],[0,0,.05]);fans.push(fan);
   part(body,ball,side<0?materials.red:materials.green,[.20,.14,.29],[side*17.8,4.65,-6]);
   windscreen(body,side);
   windowBatch(body,side);
 }
 const gear=pivot(body), wheels=[];
 for(const [x,z] of [[-.98,-.4],[.98,-.4],[0,12.3]]){
   part(gear,cube,materials.metal,[.19,1.72,.21],[x,1.25,z]);
   for(const dx of [-.16,.16]){
     const w=pivot(gear);w.position.set(x+dx,.44,z);w.name='Landing wheel spin axis';wheels.push(w);
     const tire=part(w,wheelGeo,materials.dark,[1,1,1],[0,0,0]);tire.rotation.z=Math.PI/2;
     for(const k of [-1,1]){const hub=part(w,hubGeo,materials.metal,[1,1,1],[k*.129,0,0]);hub.rotation.z=Math.PI/2;}
   }
 }
 const gateDoor=part(body,cube,blue,[.09,1.16,.70],[-1.93,3.90,11.8]);
 const stairs=pivot(body);
 for(let i=0;i<10;i++)part(stairs,cube,materials.metal,[.43,.18,1.10],[-2.2-i*.41,3.35-i*.34,11.8]);
 // Rails follow the actual stair slope and are not attached to the walking character.
 for(const side of [-1,1]){
   const z=11.8+side*.61;
   for(let i of [0,3,6,9])part(stairs,cube,materials.metal,[.06,.82,.06],[-2.2-i*.41,3.35-i*.34+.47,z]);
   const rail=part(stairs,cube,materials.metal,[Math.hypot(3.69,3.06),.07,.07],[-4.045,3.35-1.53+.89,z]);
   rail.rotation.z=Math.atan2(3.06,3.69);
 }
 const queue=[],seats=[];
 for(let i=0;i<JET.passengers;i++){
   const person=pivot(body);
   part(person,ball,materials.skin,[.114,.126,.106],[0,1.54,0]);
   part(person,cube,i%3?materials.clothes:accent,[.41,.60,.25],[0,1.06,0]);
   const legs=[-.11,.11].map(x=>{const p=pivot(person);p.position.set(x,.74,0);part(p,cube,materials.dark,[.133,.69,.16],[0,-.34,0]);return p;});
   queue.push({person,legs});
   // Actual cabin NPC silhouettes (a small sample load, not the airliner's maximum capacity).
   const seat=part(body,ball,materials.skin,[.18,.23,.17],[i%2?1.69:-1.69,4.24,9.4-Math.floor(i/2)*1.64]);
   seat.renderOrder=1;seats.push(seat);
 }
 if(fused){for(const e of body.children)if(e.name==='Civil turbofan nacelle')fuse(e);
 for(const w of wheels)fuse(w);for(const f of fans)fuse(f);fuse(gear);fuse(stairs);fuse(body,[fuselage,gateDoor,...seats]);for(const q of queue)fuse(q.person);}
 return {root,body,fuselage,gear,wheels,fans,gateDoor,stairs,queue,seats,lastRollTime:null,rollAngle:0,fanAngle:0};
}
/** Parts that never move against each other, made into one piece per material: a jet is a few draw calls instead of eighty. */
function fuse(group,keep=[]){
 const by=new Map();
 for(const o of group.children)if(o.isMesh&&!o.isInstancedMesh&&!keep.includes(o)&&!o.children.length){const l=by.get(o.material)??by.set(o.material,[]).get(o.material);l.push(o);}
 for(const [mat,l] of by){if(l.length<2)continue;
  const geo=mergeGeometries(l.map(o=>{o.updateMatrix();const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();for(const k of Object.keys(g.attributes))if(k!=='position'&&k!=='normal')g.deleteAttribute(k);if(!g.attributes.normal)g.computeVertexNormals();return g.applyMatrix4(o.matrix);}));
  const m=new THREE.Mesh(geo,mat);m.name=[...new Set(l.map(o=>o.name).filter(Boolean))].join(' + ');m.userData.parts=l.map(o=>o.name);for(const o of l)group.remove(o);group.add(m);}
}
function pivot(parent){const g=new THREE.Group();parent.add(g);return g;}
const cutaway=new THREE.MeshLambertMaterial({color:0xd1e5ea,transparent:true,opacity:.22,depthWrite:false,side:THREE.FrontSide});
function jetPose(j,p,frame,t,cabin){
 const q=frame.toLocal(p.lat,p.lon);
 j.root.position.set(q.x,p.altitudeMSL,q.z);j.root.rotation.y=p.yaw;
 j.fuselage.material=cabin?cutaway:materials.white;
 j.body.rotation.x=-p.pitch;j.body.rotation.z=-p.bank;
 j.gear.visible=!!p.airport||p.phase==='On approach'||(p.phase==='Climbing'&&p.speed<105);
 // Integrate visible wheel travel about the lateral axle; no spinning about the vertical axis.
 const dt=j.lastRollTime===null?0:clamp(t-j.lastRollTime,0,.2);j.lastRollTime=t;
 const rolling=j.gear.visible&&!!p.airport;j.rollAngle=(j.rollAngle+(rolling?p.speed*dt/.44:0))%TAU;
 for(const wheel of j.wheels)wheel.rotation.x=j.rollAngle;
 const running=!['Boarding','Parked'].includes(p.phase);j.fanAngle=(j.fanAngle+dt*(running?18:0))%TAU;
 for(const fan of j.fans)fan.rotation.z=j.fanAngle;
 const boarding=p.phase==='Boarding'||p.phase==='Parked';
 j.stairs.visible=boarding;j.gateDoor.visible=!boarding;
 for(let i=0;i<JET.passengers;i++){
   const {person,legs}=j.queue[i];
   // Use the flight's boarding clock, not an unrelated looping sine. A passenger
   // travels all the way upstairs once, and travels down on arrival.
   const departing=p.phase==='Boarding', count=clamp(p.gateProgress??0)*JET.passengers;
   const movingIndex=departing?Math.floor(count):Math.ceil(count)-1;
   const offset=i-(boarding?movingIndex:p.passengers);
   j.seats[i].visible=i<(boarding?movingIndex:p.passengers);
   person.visible=boarding&&offset>=0;
   if(!person.visible)continue;
   const moving=offset===0&&(departing?count<JET.passengers:count>0);
   const fraction=departing?count-Math.floor(count):Math.ceil(count)-count;
   const u=moving?(departing?fraction:1-fraction):0;
   const x=-6.8+4.6*u;
   const stairY=Math.max(0,Math.min(3.44,.38+(x+5.89)*.34/.41));
   // A staggered ground queue stays off the narrow stair treads.
   person.position.set(x-offset*.79, moving?stairY:0,11.8+(moving?0:(offset%2)*.52));
   person.rotation.y=departing?Math.PI/2:-Math.PI/2;
   legs.forEach((l,k)=>l.rotation.x=moving?Math.sin(fraction*8*Math.PI+k*Math.PI)*.36:0);
 }
}
function insideAirportRing(x,z,ring){
 let inside=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){
  const p=ring[i],q=ring[j];if((p[1]>z)!==(q[1]>z)&&x<(q[0]-p[0])*(z-p[1])/(q[1]-p[1])+p[0])inside=!inside;
 }return inside;
}
function nearSegment(x,z,a,b){
 const dx=b[0]-a[0],dz=b[1]-a[1],den=dx*dx+dz*dz,t=den?clamp(((x-a[0])*dx+(z-a[1])*dz)/den):0;
 return Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t);
}
// Inferred landside/apron equipment placements. Keep the mapped taxi path,
// runway, boarding stand and terminal footprints clear.
export function apronSupportPositions(a){
 const [sx,sz]=a.ops.stand,[px,pz]=a.ops.push;
 const d=Math.hypot(px-sx,pz-sz)||1,ux=(px-sx)/d,uz=(pz-sz)/d;
 const out=[];
 for(const longitudinal of [-12,12,28])for(const side of [-1,1])for(const off of [25,35]){
  const x=sx+ux*longitudinal+side*uz*off,z=sz+uz*longitudinal-side*ux*off;
  if(!a.apron.some(r=>insideAirportRing(x,z,r)))continue;
  if(terminalRecords(a.id).some(r=>insideAirportRing(x,z,r.owner)))continue;
  if(a.runways.some(r=>nearSegment(x,z,r.a,r.b)<r.width/2+12))continue;
  if(a.taxi.some(r=>r.some((p,i)=>i>0&&nearSegment(x,z,r[i-1],p)<12)))continue;
  if(out.some(p=>Math.hypot(x-p.x,z-p.z)<14))continue;
  out.push({x,z,yaw:Math.atan2(ux,uz)});if(out.length===3)return out;
 }return out;
}
function supportEquipment(root,a){
 const grp=pivot(root);grp.name='Airport apron support equipment';
 const supports=apronSupportPositions(a);
 for(const [i,p] of supports.entries()){
  const cart=pivot(grp);cart.name=i===0?'Baggage tug':'Baggage cart';cart.position.set(p.x,0,p.z);cart.rotation.y=p.yaw;
  part(cart,cube,materials.metal,[1.9,.30,2.6],[0,.48,0]);
  part(cart,cube,i===0?materials.yellow:materials.white,[1.65,i===0?.65:1.05,2.2],[0,i===0?.88:1.1,0]);
  if(i===0)part(cart,cube,materials.glass,[1.4,.62,.55],[0,1.48,.48]);
  for(const x of [-.84,.84])for(const z of [-.87,.87]){
   const wheel=part(cart,wheelGeo,materials.dark,[.7,.65,.7],[x,.32,z]);wheel.rotation.z=Math.PI/2;
  }
  part(cart,cube,materials.lamp,[.23,.14,.1],[-.58,.9,1.15]);part(cart,cube,materials.lamp,[.23,.14,.1],[.58,.9,1.15]);
  fuse(cart);
  if(i===0){
   const pole=pivot(grp);pole.position.set(p.x+2.8,0,p.z);
   part(pole,cube,materials.metal,[.17,8,.17],[0,4,0]);part(pole,cube,materials.lamp,[.8,.22,.5],[0,8.1,0]);
   if(typeof document!=='undefined'){
    const canvas=document.createElement('canvas');canvas.width=512;canvas.height=128;const ctx=canvas.getContext('2d');
    if(ctx){
     ctx.fillStyle='#1d2630';ctx.fillRect(0,0,512,128);ctx.fillStyle='#ffc84c';ctx.fillRect(0,0,512,8);
     ctx.font='bold 50px system-ui';ctx.textBaseline='middle';ctx.fillText(a.id+'  '+String(a.gateRef??'GATE').slice(0,12),18,69,476);
     const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
     const sign=new THREE.Mesh(new THREE.PlaneGeometry(3.7,.93),new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide}));
     sign.position.set(0,3.0,0);sign.rotation.y=p.yaw;sign.name='Generated gate code sign';pole.add(sign);
    }
   }
  }
 }
 return grp;
}
function airportScene(a){
 const root=new THREE.Group();root.name='Airport '+a.id;
 const ribbons=new Map(),lights=new Map(Object.keys(airportLightMats).map(k=>[k,[]]));
 const addLight=(kind,x,z)=>{const points=lights.get(kind);if(points.length<5000)points.push([x,z]);};
 const ribbon=(_group,a,b,w,y,mat)=>{
   const l=distance(a,b);if(l<.2)return;
   if(!ribbons.has(mat))ribbons.set(mat,[]);
   ribbons.get(mat).push({w,l,x:(a[0]+b[0])/2,z:(a[1]+b[1])/2,y,yaw:Math.atan2(b[0]-a[0],b[1]-a[1])});
 };
 for(const ring of a.apron){
   const shape=new THREE.Shape();ring.forEach(([x,z],i)=>i?shape.lineTo(x,z):shape.moveTo(x,z));
   const geo=new THREE.ShapeGeometry(shape), mesh=new THREE.Mesh(geo,materials.apron);
   mesh.rotation.x=Math.PI/2;mesh.position.y=-.07;root.add(mesh);
 }
 for(const path of a.taxi){
  let nextLamp=12;
  for(let i=0;i+1<path.length;i++){
   ribbon(root,path[i],path[i+1],18,0,materials.taxi);
   ribbon(root,path[i],path[i+1],.27,.036,materials.yellow);
   const [a,b]=[path[i],path[i+1]],len=distance(a,b);
   if(len>1){const dx=(b[0]-a[0])/len,dz=(b[1]-a[1])/len;
    // Approximate lamp layout on the mapped centerlines, not surveyed fixtures.
    for(;nextLamp<len;nextLamp+=36){
     const d=nextLamp;
     const x=a[0]+dx*d,z=a[1]+dz*d;
     addLight('center',x,z);
     for(const side of [-1,1])addLight('taxi',x+side*dz*8.5,z-side*dx*8.5);
    }
   }
   nextLamp=Math.max(0,nextLamp-len);
  }
 }
 for(const r of a.runways){
   ribbon(root,r.a,r.b,r.width,.015,materials.asphalt);
   const len=distance(r.a,r.b), n=[(r.b[0]-r.a[0])/len,(r.b[1]-r.a[1])/len],p=(s,h)=>[r.a[0]+n[0]*s+n[1]*h,r.a[1]+n[1]*s-n[0]*h];
   for(const side of [-1,1])ribbon(root,p(0,side*(r.width/2-1)),p(len,side*(r.width/2-1)),.45,.047,materials.paint);
   for(let x=63;x<len-54;x+=67)ribbon(root,p(x,0),p(x+31,0),.72,.047,materials.paint);
   for(let x=12;x<len-12;x+=55)for(const side of [-1,1]){
    const [lx,lz]=p(x,side*(r.width/2-.65));addLight('runway',lx,lz);
   }
   for(const base of [8,len-42])for(let k=-3;k<=3;k++)if(k)ribbon(root,p(base,k*r.width/11),p(base+34,k*r.width/11),2.5,.049,materials.paint);
 }
 // Three instanced batches per airport keep nighttime detail cheap.
 const lamps=pivot(root);lamps.name='Generated airport night lights';lamps.visible=false;
 const lampPose=new THREE.Object3D();
 for(const [kind,points] of lights){
  if(!points.length)continue;
  const mesh=new THREE.InstancedMesh(airportLightGeo,airportLightMats[kind],points.length);mesh.name='Airport '+kind+' lights';
  const size=kind==='center'?.28:kind==='taxi'?.42:.55;
  points.forEach(([x,z],i)=>{lampPose.position.set(x,.10,z);lampPose.scale.set(size,.13,size);lampPose.updateMatrix();mesh.setMatrixAt(i,lampPose.matrix);});
  mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();lamps.add(mesh);
 }
 const shape=new THREE.Object3D();
 for(const [mat,parts] of ribbons){
   const mesh=new THREE.InstancedMesh(cube,mat,parts.length);
   parts.forEach(({x,y,z,w,l,yaw},i)=>{shape.position.set(x,y,z);shape.scale.set(w,.028,l);shape.rotation.y=yaw;shape.updateMatrix();mesh.setMatrixAt(i,shape.matrix);});
   mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();root.add(mesh);
 }
 const [x,z]=a.ops.door;
 // Only use the old concourse placeholder if no candidate footprint exists.
 if(!terminalRecords(a.id).length){
  part(root,cube,materials.glass,[25,6,12],[x,3,z]);
  part(root,cube,materials.metal,[25.3,.28,12.3],[x,6.15,z]);
 }
 supportEquipment(root,a);
 return root;
}
export class Aviation{
 constructor(scene,frame){
   this.root=new THREE.Group();this.root.name='Meridian civil aviation';scene.add(this.root);
   this.frame=frame;this.sim=new AirTraffic();this.jets=Array(CIRCUITS.length*2).fill(null);
   this.scenery=AIRPORTS.map(a=>({a,view:null}));
   this.now=[];this.nearby='';this.cullT=0;this.previewMode=null;
 }
 reset(frame){this.frame=frame;this.cullT=0;}
 preview(id,mode){
   this.previewMode=mode;this.previewAirport=id;
   const camera=this.sim.preview(id,mode);
   const phase={boarding:'Boarding',cabin:'Pushback',takeoff:'Takeoff roll',arrival:'On approach'}[mode];
   const target=this.sim.sample().find(p=>p.phase===phase&&(mode==='arrival'?p.to===id:p.from===id));
   this.watchTarget=target?.id??null;
   return camera;
 }
 trackCamera(dt,player,fs,aim,input){
   if(!this.watchTarget)return;
   if(input.throttle||input.strafe||input.lift||input.turn||input.mouseMoved||input.boost||input.toggleFly||input.jump||input.fire1||input.fire2||input.interact||input.grab||input.camera){
     this.watchTarget=null;return;
   }
   const plane=this.now.find(p=>p.id===this.watchTarget);
   if(!plane||haversine(player.lat,player.lon,plane.lat,plane.lon)>650){this.watchTarget=null;return;}
   const q=this.frame.toLocal(plane.lat,plane.lon),dx=q.x-fs.x,dz=q.z-fs.z;
   const yaw=Math.atan2(dx,-dz),pitch=Math.atan2(plane.altitudeMSL+4-fs.y,Math.max(1,Math.hypot(dx,dz)));
   const k=1-Math.exp(-12*dt);
   aim.yaw+=Math.atan2(Math.sin(yaw-aim.yaw),Math.cos(yaw-aim.yaw))*k;
   aim.pitch+=(pitch-aim.pitch)*k;
   aim.idle=0;
 }
 update(dt,player,sunElevation=1){
   this.sim.update(dt);this.now=this.sim.sample();this.nearby='';
   const local=this.now.find(p=>haversine(player.lat,player.lon,p.lat,p.lon)<4700);
   if(local)this.nearby=local.id+' '+local.from+' → '+local.to+' · '+local.phase+' · '+local.passengers+' aboard';
   for(let i=0;i<this.jets.length;i++){
     const p=this.now[i],near=haversine(player.lat,player.lon,p.lat,p.lon)<45000;
     let j=this.jets[i];
     if(!j&&near){j=this.jets[i]=makeAirliner(p.colors);this.root.add(j.root);}
     if(!j)continue;
     j.root.visible=near;
     if(near)jetPose(j,p,this.frame,this.sim.time,this.previewMode==='cabin'&&p.airport===this.previewAirport&&p.phase==='Pushback');
   }
   if((this.cullT-=dt)>0)return;
   this.cullT=.7;
   for(const rec of this.scenery){
     const {a}=rec,near=haversine(player.lat,player.lon,a.lat,a.lon)<18000;
     if(!rec.view&&near){rec.view=airportScene(a);this.root.add(rec.view);}
     if(!rec.view)continue;
     rec.view.visible=near;
     if(near){const q=this.frame.toLocal(a.lat,a.lon);rec.view.position.set(q.x,a.fieldHeight,q.z);rec.view.getObjectByName('Generated airport night lights').visible=sunElevation<.06;}
   }
 }
}
