import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { haversine } from '../core/geo.js';
import { Shipping } from '../sim/shipping.js';

function vessel(kind){
 const parts=[], barge=kind==='barge';
 const L=barge?107:164,W=barge?19:25;
 const paint=(raw,color,x,y,z)=>{
  const g=raw.index?raw.toNonIndexed():raw;
  if(g!==raw)raw.dispose();
  g.translate(x,y,z);
  const n=g.attributes.position.count, c=new THREE.Color(color), colors=new Float32Array(n*3);
  for(let i=0;i<n;i++)c.toArray(colors,i*3);
  g.setAttribute('color',new THREE.BufferAttribute(colors,3));parts.push(g);
 };
 const box=(x,y,z,w,h,l,c)=>paint(new THREE.BoxGeometry(w,h,l),c,x,y,z);
 const hull=(x,z,w,l,deck,color)=>{
  const sections=[[-.50,.10],[-.43,.60],[-.30,.96],[-.21,1],[.36,1],[.49,.76],[.50,.55]];
  const g=new THREE.Shape();
  sections.forEach(([a,b],i)=>i?g.lineTo(z+a*l,x+b*w*.5):g.moveTo(z+a*l,x+b*w*.5));
  sections.toReversed().forEach(([a,b])=>g.lineTo(z+a*l,x-b*w*.5));
  g.closePath();
  const geo=new THREE.ExtrudeGeometry(g,{depth:deck+3,bevelEnabled:true,bevelSegments:1,bevelSize:.23,bevelThickness:.28,curveSegments:1});
  geo.rotateX(-Math.PI/2);geo.rotateY(-Math.PI/2); // the shape x axis becomes +z, its y axis +x
  paint(geo,color,0,-3,0);
 };
 const bridge=(x,z,w,base)=>{
  box(x,base+1.5,z,w,3,9,0xe9edf1);
  box(x,base+4.2,z-1.4,w*.94,2.6,5.6,0xf7f2e5);
  box(x,base+4.55,z-4.24,w*.89,.96,.15,0x213e51);
  box(x,base+6.35,z,w*.75,.35,4,0xc2d3db);
  box(x+w*.21,base+8.5,z+3.4,1.8,6,1.6,0x383f4b);
  box(x-w*.19,base+8,z-1.5,.28,4,.28,0xe7e5c8);
  box(x-w*.19,base+9.1,z-1.5,3,.16,.16,0xe7e5c8);
 };
 if(barge){
  hull(0,-40,8.5,27,3,0x5a2531); bridge(0,-39,7,3);
  hull(0,16,19,75,4.8,0x634949);
  const line=new THREE.CylinderGeometry(.12,.12,12,5);line.rotateX(Math.PI/2);paint(line,0xc5b9a1,0,2.6,-22);
 }else{
  hull(0,0,W,L,7.8,0x24334a);
  hull(0,0,W*.985,L*.992,.45,0x8a3437);
  bridge(0,58,W*.85,8.0);
  box(0,9.7,-65,9,1.15,8,0x7a8e92);
 }
 const cols=[0xa14a3f,0x294b60,0x838b52,0xbaa480,0x95643b,0x506f7d,0x785d66];
 const rows=barge?5:9, stack=barge?2:3, across=barge?5:8;
 for(let iz=0;iz<rows;iz++)for(let j=0;j<across;j++){
  const x=(j-(across-1)/2)*2.63,z=(iz-(rows-1)/2)*12.6+(barge?15:-6),h=(j*5+iz*7)%stack+1;
  for(let k=0;k<h;k++){
   const y=(barge?4.8:7.85)+1.27+2.59*k;
   box(x,y,z,2.48,2.50,12.25,cols[(iz*3+j+k*5)%cols.length]);
   box(x,y+.12,z+6.15,2.15,.20,.12,0x2f3033);
  }
 }
 box(-W*.49,barge?6:9,barge?-44:-35,.46,.42,1.3,0xb93c42);
 box(W*.49,barge?6:9,barge?-44:-35,.46,.42,1.3,0x3da76c);
 const hullMesh=new THREE.Mesh(mergeGeometries(parts),new THREE.MeshStandardMaterial({vertexColors:true,roughness:.77,metalness:.17}));
 parts.forEach(g=>g.dispose());
 const wake=new THREE.Group();
 const foam=new THREE.MeshBasicMaterial({color:0xa8dce1,transparent:true,opacity:.33,depthWrite:false,side:THREE.DoubleSide});
 for(const side of [-1,1]){
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute([
    side*W*.20,0,0,side*W*.88,0,L*.76,side*W*.57,0,L*.76,
    side*W*.20,0,0,side*W*.23,0,0,side*W*.88,0,L*.76],3));
  wake.add(new THREE.Mesh(g,foam));
 }
 const group=new THREE.Group();group.add(hullMesh,wake);
 return {group,hullMesh,wake,foam};
}

export class ShippingView {
 constructor(scene,frame){
  this.frame=frame;this.sim=new Shipping();this.t=0;this.nearby='';
  this.vessels=this.sim.routes.map(route=>{const v=vessel(route.kind);scene.add(v.group);v.group.visible=false;return v;});
 }
 reset(frame){this.frame=frame;this.nearby='';for(const v of this.vessels)v.group.visible=false;}
 update(dt,hero){
  this.t+=dt;this.sim.tick(dt);
  let nearest=3200;this.nearby='';
  for(const [i,s] of this.sim.sample().entries()){
   const v=this.vessels[i],d=haversine(hero.lat,hero.lon,s.lat,s.lon);
   v.group.visible=d<25000;
   if(!v.group.visible)continue;
   const {x,z}=this.frame.toLocal(s.lat,s.lon);
   v.group.position.set(x,.23,z);v.group.rotation.y=-s.heading;
   // Subtle inertia and an expanding wake. The waterline stays at sea level.
   const open=s.phase==='At sea'?1:.19;
   v.hullMesh.position.y=Math.sin(this.t*.91+i)*open*.16;
   v.hullMesh.rotation.x=Math.sin(this.t*.85+i)*open*.0065;
   v.hullMesh.rotation.z=Math.sin(this.t*1.12+i)*open*.014;
   v.wake.position.set(0,0,s.length*.48);
   v.wake.visible=s.speed>.7;v.wake.scale.z=Math.min(1,s.speed/6);
   v.foam.opacity=Math.min(.42,s.speed*.069)*(.87+Math.sin(this.t*1.4)*.1);
   if(d<nearest){nearest=d;this.nearby=s.name+' · '+s.phase+' · '+s.from+' → '+s.to;}
  }
 }
}
