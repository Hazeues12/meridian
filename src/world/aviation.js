import * as THREE from 'three';
import {AIRPORTS,CIRCUITS,AirTraffic,JET} from '../sim/aviation.js';
import {clamp,distance,lerp} from '../sim/aviation-path.js';
import {haversine} from '../core/geo.js';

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
const part=(p,g,m,s,pos)=>{
 const o=new THREE.Mesh(g,m);o.scale.set(...s);o.position.set(...pos);p.add(o);return o;
};
function section(parent,points,mat){
 const v=points.flat(), ids=[];for(let i=1;i+1<points.length;i++)ids.push(0,i,i+1);
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.setIndex(ids);g.computeVertexNormals();
 const m=new THREE.Mesh(g,mat);parent.add(m);return m;
}
function tube(){
 const v=[],i=[], rings=[[-18.8,.11,.07],[-16.6,.84,.71],[-12.8,1.75,1.62],[-9.6,1.95,1.92],[12.8,1.95,1.92],[15.5,1.63,1.64],[17.7,.80,1.02],[18.8,.06,.29]];
 for(const [z,rx,ry] of rings)for(let k=0;k<18;k++){const t=k/18*2*Math.PI;v.push(rx*Math.cos(t),3.84+ry*Math.sin(t),z);}
 for(let k=0;k+1<rings.length;k++)for(let j=0;j<18;j++){
  const a=k*18+j,b=k*18+(j+1)%18;i.push(a,b,b+18,a,b+18,a+18);
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.setIndex(i);g.computeVertexNormals();return g;
}
const tubeGeometry=tube();
export function makeAirliner(colors){
 const blue=colors?material(colors[0]):materials.blue, accent=colors?material(colors[1]):materials.accent;
 blue.side=accent.side=THREE.DoubleSide;
 const root=new THREE.Group(), body=new THREE.Group();root.add(body);
 // Neutral, fictional Meridian Air livery; one world unit is one metre.
 const fuselage=part(body,tubeGeometry,materials.white,[1,1,1],[0,0,0]);
 section(body,[[0,4.5,-12.7],[0,10,-15.4],[0,10,-17.2],[0,4.3,-18]],blue);
 for(const side of [-1,1]){
   section(body,[[side*1.45,3.5,5.4],[side*JET.wingspan/2,4.5,-5.6],[side*JET.wingspan/2,4.5,-7.1],[side*2,3.55,-4.5]],materials.white);
   section(body,[[side*17.85,4.5,-5.7],[side*17.90,5.55,-6.3],[side*17.9,5.55,-7.4],[side*17.85,4.50,-7.1]],blue);
   section(body,[[side*.5,4.7,-12.5],[side*5.8,5.0,-16.4],[side*5.8,5.0,-17.5],[side*.6,4.6,-16.8]],accent);
   const engine=part(body,cone,blue,[1.15,3.35,1.15],[side*5.65,2.37,2.1]);engine.rotation.x=Math.PI/2;
   const inlet=part(body,cone,materials.dark,[.9,.09,.9],[side*5.65,2.37,3.8]);inlet.rotation.x=Math.PI/2;
   part(body,ball,side<0?materials.red:materials.green,[.20,.14,.29],[side*17.9,4.65,-6]);
   const deck=part(body,cube,materials.glass,[.14,.63,2.3],[side*.99,4.63,15.15]);deck.rotation.y=side*.30;
   for(let j=0;j<26;j++){
     const z=11.9-j*.92;
     part(body,cube,blue,[.055,.18,.34],[side*1.945,3.95,z]);
     part(body,cube,materials.glass,[.059,.40,.37],[side*1.93,4.23,z]);
   }
 }
 const gear=pivot(body), wheels=[];
 for(const [x,z] of [[-.98,-.4],[.98,-.4],[0,12.3]]){
   part(gear,cube,materials.metal,[.19,1.72,.21],[x,1.25,z]);
   for(const dx of [-.16,.16]){
     const w=part(gear,cone,materials.dark,[.44,.22,.44],[x+dx,.44,z]);w.rotation.z=Math.PI/2;wheels.push(w);
   }
 }
 const gateDoor=part(body,cube,blue,[.09,1.16,.70],[-1.93,3.90,11.8]);
 const stairs=pivot(body);
 for(let i=0;i<10;i++)part(stairs,cube,materials.metal,[.43,.18,1.10],[-2.2-i*.41,3.35-i*.34,11.8]);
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
 return {root,body,fuselage,gear,wheels,gateDoor,stairs,queue,seats};
}
function pivot(parent){const g=new THREE.Group();parent.add(g);return g;}
const cutaway=new THREE.MeshLambertMaterial({color:0xd1e5ea,transparent:true,opacity:.22,depthWrite:false,side:THREE.FrontSide});
function jetPose(j,p,frame,t,cabin){
 const q=frame.toLocal(p.lat,p.lon);
 j.root.position.set(q.x,p.altitudeMSL,q.z);j.root.rotation.y=p.yaw;
 j.fuselage.material=cabin?cutaway:materials.white;
 j.body.rotation.x=-p.pitch;j.body.rotation.z=-p.bank;
 j.gear.visible=!!p.airport||p.phase==='On approach'||(p.phase==='Climbing'&&p.speed<105);
 for(const wheel of j.wheels)wheel.rotation.y=t*p.speed*.12;
 const boarding=p.phase==='Boarding'||p.phase==='Parked';
 j.stairs.visible=boarding;j.gateDoor.visible=!boarding;
 for(let i=0;i<JET.passengers;i++){
   const {person,legs}=j.queue[i],active=i>=p.passengers;
   j.seats[i].visible=i<p.passengers;
   person.visible=boarding&&active;
   if(!person.visible)continue;
   const offset=i-p.passengers,u=offset===0?((t*(p.phase==='Parked'?.72:.65))%1):0;
   person.position.set(-7+4.7*u-offset*.78,Math.max(0,3.35*u-.04),11.8+(offset%2)*.44);
   person.rotation.y=Math.PI/2;
   legs.forEach((l,k)=>l.rotation.x=offset===0?Math.sin(t*9+k*Math.PI)*.43:0);
 }
}
function airportScene(a){
 const root=new THREE.Group();root.name='Airport '+a.id;
 const ribbons=new Map();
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
 for(const path of a.taxi)for(let i=0;i+1<path.length;i++){
   ribbon(root,path[i],path[i+1],18,0,materials.taxi);
   ribbon(root,path[i],path[i+1],.27,.036,materials.yellow);
 }
 for(const r of a.runways){
   ribbon(root,r.a,r.b,r.width,.015,materials.asphalt);
   const len=distance(r.a,r.b), n=[(r.b[0]-r.a[0])/len,(r.b[1]-r.a[1])/len],p=(s,h)=>[r.a[0]+n[0]*s+n[1]*h,r.a[1]+n[1]*s-n[0]*h];
   for(const side of [-1,1])ribbon(root,p(0,side*(r.width/2-1)),p(len,side*(r.width/2-1)),.45,.047,materials.paint);
   for(let x=63;x<len-54;x+=67)ribbon(root,p(x,0),p(x+31,0),.72,.047,materials.paint);
   for(const base of [8,len-42])for(let k=-3;k<=3;k++)if(k)ribbon(root,p(base,k*r.width/11),p(base+34,k*r.width/11),2.5,.049,materials.paint);
 }
 const shape=new THREE.Object3D();
 for(const [mat,parts] of ribbons){
   const mesh=new THREE.InstancedMesh(cube,mat,parts.length);
   parts.forEach(({x,y,z,w,l,yaw},i)=>{shape.position.set(x,y,z);shape.scale.set(w,.028,l);shape.rotation.y=yaw;shape.updateMatrix();mesh.setMatrixAt(i,shape.matrix);});
   mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();root.add(mesh);
 }
 const [x,z]=a.ops.door;
 // Compact concourse stand-in by the mapped gate; no real airline branding.
 part(root,cube,materials.glass,[25,6,12],[x,3,z]);
 part(root,cube,materials.metal,[25.3,.28,12.3],[x,6.15,z]);
 for(let i=-2;i<=2;i++)part(root,cube,materials.lamp,[.6,.35,12.4],[x+i*5,3.4,z]);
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
 preview(id,mode){this.previewMode=mode;this.previewAirport=id;return this.sim.preview(id,mode);}
 update(dt,player){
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
     if(near){const q=this.frame.toLocal(a.lat,a.lon);rec.view.position.set(q.x,a.fieldHeight,q.z);}
   }
 }
}
