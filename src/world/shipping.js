import { oceanSwell } from './water.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { haversine } from '../core/geo.js';
import { Shipping } from '../sim/shipping.js';

function vessel(route){
 const {kind,length:L,beam:W}=route,parts=[],barge=kind==='barge',ferry=kind==='ferry';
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
 }else if(ferry){
  const c=({EU310:0x345c83,EA420:0x2e7157,AF550:0x305c76,OC630:0xdaaa51,LA740:0x8f6e4b})[route.id]??0x305677;
  hull(0,0,W,L,3.5,c);
  const w=W*.88,len=L*.76;
  box(0,5.0,.2,w,3.15,len,0xf3efe4);
  box(0,7.1,.80,w*.88,1.04,len*.72,0xe5e5df);
  box(0,8.6,-L*.22,w*.65,2.1,L*.19,0xf4f0e9);
  box(0,8.75,-L*.32,w*.59,.9,.22,0x324a55);
  box(0,10.4,L*.04,.55,2.3,.56,0x565960);
  for(const side of [-1,1]){
    box(side*w*.5,5.75,.30,.13,1.07,len*.94,0x284855);
    for(let i=0;i<9;i++)box(side*w*.51,5.75,len*(i/10-.40),.14,1.19,.24,0xe0dad2);
    box(side*w*.47,7.64,L*.07,.12,.13,L*.51,0xc7c7bd);
    box(side*W*.50,7,-L*.14,.37,.42,.66,side<0?0xba423e:0x55a772);
  }
 }else{
  hull(0,0,W,L,7.8,0x24334a);
  hull(0,0,W*.985,L*.992,.45,0x8a3437);
  bridge(0,58,W*.85,8.0);
  box(0,9.7,-65,9,1.15,8,0x7a8e92);
 }
 const cols=[0xa14a3f,0x294b60,0x838b52,0xbaa480,0x95643b,0x506f7d,0x785d66];
 const rows=barge?5:9, stack=barge?2:3, across=barge?5:8;
 if(!ferry)for(let iz=0;iz<rows;iz++)for(let j=0;j<across;j++){
  const x=(j-(across-1)/2)*2.63,z=(iz-(rows-1)/2)*12.6+(barge?15:-6),h=(j*5+iz*7)%stack+1;
  for(let k=0;k<h;k++){
   const y=(barge?4.8:7.85)+1.27+2.59*k;
   box(x,y,z,2.48,2.50,12.25,cols[(iz*3+j+k*5)%cols.length]);
   box(x,y+.12,z+6.15,2.15,.20,.12,0x2f3033);
  }
 }
 if(!ferry){box(-W*.49,barge?6:9,barge?-44:-35,.46,.42,1.3,0xb93c42);
 box(W*.49,barge?6:9,barge?-44:-35,.46,.42,1.3,0x3da76c);}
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
 constructor(scene,frame,water = null){
  this.frame=frame;this.water=water;this.sim=new Shipping();this.t=0;this.nearby='';
  this.scene=scene;this.vessels=this.sim.routes.map(()=>null);
 }
 reset(frame){this.frame=frame;this.nearby='';for(const v of this.vessels)if(v)v.group.visible=false;}
 update(dt,hero){
  this.t+=dt;this.sim.tick(dt);
  let nearest=3200;this.nearby='';
  for(const [i,s] of this.sim.sample().entries()){
   const d=haversine(hero.lat,hero.lon,s.lat,s.lon);
   let v=this.vessels[i];
   if(!v&&d<25000){v=this.vessels[i]=vessel(this.sim.routes[i]);this.scene.add(v.group);}
   if(!v)continue;
   v.group.visible=d<25000;
   if(!v.group.visible)continue;
   const {x,z}=this.frame.toLocal(s.lat,s.lon);
   v.group.position.set(x,.23,z);v.group.rotation.y=-s.heading;
   const open=s.phase==='At sea'?1:.19;
   const w=oceanSwell(x,z,this.water?.time??this.t,this.water?.roughness??.3);
   const action=this.water?.response, swell=action?.height(x,z)??0;
   const xx=action?.height(x+2,z)??0, zz=action?.height(x,z+2)??0;
   w.dx+=(xx-swell)*.5;w.dz+=(zz-swell)*.5;
   const forwardX = Math.sin(s.heading), forwardZ = -Math.cos(s.heading);
   const pitch = w.dx*forwardX + w.dz*forwardZ, roll = w.dx*(-forwardZ) + w.dz*forwardX;
   v.hullMesh.position.y=(w.height + Math.sin(this.t*.91+i)*.058)*open+Math.min(3.8,Math.max(-.8,swell))*(.35+.65*open);
   v.hullMesh.rotation.x=Math.max(-.043, Math.min(.043,-pitch))*open;
   v.hullMesh.rotation.z=Math.max(-.057, Math.min(.057,roll))*open;
   v.wake.position.set(0,0,s.length*.48);
   v.wake.visible=s.speed>.7;v.wake.scale.z=Math.min(1,s.speed/6);
   v.foam.opacity=Math.min(.42,s.speed*.069)*(.87+Math.sin(this.t*1.4)*.1);
   if(d<nearest){nearest=d;this.nearby=s.name+' · '+s.phase+' · '+s.from+' → '+s.to;}
  }
 }
}
