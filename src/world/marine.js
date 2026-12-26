import * as THREE from 'three';
import { AQUATIC_HABITATS } from '../data/aquatic-habitats.js';
import { haversine } from '../core/geo.js';
import { mulberry32 } from '../core/rng.js';
import { aquaticAssets, makeAquaticRig, poseAquatic } from './aquatic-models.js';
import { oceanSwell } from './water.js';
const fish = new Set(['clownfish','perch','sardine','mackerel']);
const isWaterSurfaceAnimal = id=>!fish.has(id);

export function swimPath(id, t, phase=0){
 const school=fish.has(id), local=id==='clownfish', slow=id==='turtle';
 const a=(id==='humpback'?.17:local?.64:school?.48:slow?.30:.53)*t+phase;
 const x=(id==='humpback'?6:local?1.3:school?2.35:slow?2.75:3.25)*Math.cos(a);
 const y=(school?.32:.54)*Math.sin(2*a+phase)+(local?.12:school?.39:.2);
 const z=(id==='humpback'?4.2:local?1.06:school?1.5:slow?1.72:2.5)*Math.sin(a);
 const dx=-(id==='humpback'?6:local?1.3:school?2.35:slow?2.75:3.25)*Math.sin(a);
 const dz=(id==='humpback'?4.2:local?1.06:school?1.5:slow?1.72:2.5)*Math.cos(a);
 return {x,y,z,yaw:Math.atan2(dx,dz)};
}

function decorate(s,site,assets,lowPower) {
 const rng=mulberry32(site.id.split('').reduce((a,c)=>a+c.charCodeAt(0),121));
 const leaves=[], coral=site.id==='reef', leaf=site.type==='lake'||site.id==='cape'||site.id==='canyon';
 const solid=(geo,c,x,y,z)=>{const m=new THREE.Mesh(geo,assets.mat(c));m.position.set(x,y,z);s.add(m);return m};
 const floor=solid(new THREE.PlaneGeometry(100,100),site.bed,0,-1.4,0);floor.rotation.x=-Math.PI/2;
 const bedClock={value:0}, floorMat=assets.mat(site.bed).clone();
 floor.material=floorMat;
 floorMat.onBeforeCompile=sh=>{
  sh.uniforms.bedClock=bedClock;
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 bedP;').replace('#include <begin_vertex>','#include <begin_vertex>\nbedP=position.xy;');
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 bedP; uniform float bedClock;')
   .replace('#include <color_fragment>',`#include <color_fragment>
    float grain=fract(sin(dot(floor(bedP*43.0),vec2(12.9898,78.233)))*43758.5453);
    float sand=sin(bedP.y*10.0+sin(bedP.x*2.8)+sin(bedP.y*1.75)*1.9);
    float caustic=sin(bedP.x*7.1+sin(bedP.y*4.9-bedClock*.82))+sin(bedP.y*7.0+sin(bedP.x*4.1+bedClock*.67));
    float lightMap=pow(clamp((caustic+1.7)*.27,0.0,1.0),5.0);
    diffuseColor.rgb*=.82+.12*grain+.13*sand+lightMap*${site.type==='river'?'0.13':site.id==='reef'?'0.68':'0.35'};`);
 };
 floorMat.customProgramCacheKey=()=> 'marine-bed-'+site.type+(site.id==='reef'?'-clear':'');
 const peb=new THREE.IcosahedronGeometry(.72,0), stalk=new THREE.CylinderGeometry(.031,.058,1,5);
 for(let i=0;i<(lowPower?28:48);i++){
  const a=rng()*Math.PI*2,d=Math.sqrt(rng())*13,x=Math.cos(a)*d,z=Math.sin(a)*d;
  const rock=solid(peb,i%2?site.bed:0x75806d,x,-1.36,z);
  rock.rotation.y=rng()*7; rock.scale.set(.44+rng(),.25+rng()*.54,.5+rng()*.62);
  if(coral&&i%2===0){
   const hue=[0xca6b58,0xc78e55,0x866683,0x8aa371][i%4];
   for(let j=0;j<4;j++){
    const c=solid(stalk,hue,x+(j-1.5)*.116,-.94,z+(.5-rng())*.21);
    c.scale.set(1,.55+rng()*1.24,1);c.rotation.z=(j-1.5)*.31;
    const bud=solid(assets.ball,hue,c.position.x-.16*c.rotation.z,c.position.y+c.scale.y*.49,c.position.z);bud.scale.set(.11,.15,.12);
   }
  }else if(leaf&&i%2===0){
   for(let j=0;j<3;j++){
    const m=solid(stalk,i%3?0x526d38:0x677539,x+j*.105,-1,z);
    m.scale.set(1.8,.66+rng()*1.72,.68);
    leaves.push([m,(rng()-.5)*.72,rng()*7]);
   }
  }
 }
 if(site.id==='canyon'||site.id==='cape'||site.id==='kerama'||site.id==='peniche') for(let i=0;i<8;i++){
  const cliff=solid(peb,i%2?0x4f5e54:0x5d6255,-7+i*1.5,-.5,-6-Math.sin(i)*1.3);
  cliff.scale.set(1.25+rng(),1.3+rng()*1.6,1.1+rng()*.8);
  cliff.rotation.set(.12*i,.52*i,.19*i);
 }
 if(coral)for(const [x,z] of [[-.85,.63],[1.04,-.42]]){
  const mound=solid(assets.ball,0x9d7558,x,-1.21,z);mound.scale.set(.5,.22,.42);
  for(let i=0;i<15;i++){
   const q=i*2.39996, radius=(i%5)*.076;
   const m=solid(stalk,i%2?0xc78c66:0xd8aa80,x+radius*Math.cos(q),-.97+(i%4)*.039,z+radius*Math.sin(q));
   m.scale.set(1,.34+(i%4)*.088,1);
   leaves.push([m,.30*Math.cos(q),q]);
  }
 }
 const motes=Float32Array.from({length:3*(lowPower?100:230)},(_,i)=>i%3===1 ? rng()*6-1 : (rng()-.5)*27);
 const geo=new THREE.BufferGeometry();
 geo.setAttribute('position',new THREE.BufferAttribute(motes,3));
 const dots=new THREE.Points(geo,new THREE.PointsMaterial({color:0xbbdfd3,size:.041,transparent:true,opacity:.50,depthWrite:false}));
 s.add(dots);
 return {leaves,dots,bedClock,dispose(){floorMat.dispose();floor.geometry.dispose();peb.dispose();stalk.dispose();geo.dispose();dots.material.dispose()}};
}

export class MarineView {
 constructor(scene,frame,isLand,lowPower=false){
  this.world=scene;this.frame=frame;this.isLand=isLand;this.lowPower=lowPower;
  this.assets=null;this.surface=null;this.active=null;this.t=0;this.heading=.62;this.zoom=7.2;
 }
 reset(frame){this.frame=frame;if(this.surface)this.surface.rig.root.visible=false;}
 _assets(){return this.assets??=aquaticAssets()}
 enter(site) {
  this.leave();
  const scene=new THREE.Scene(), camera=new THREE.PerspectiveCamera(49,1,.09,65);
  scene.background=new THREE.Color(site.mist);
  scene.fog=new THREE.FogExp2(site.mist,site.id==='solimoes'||site.id==='negro'?.122:site.id==='reef'?.045:.073);
  const sky=new THREE.HemisphereLight(0xbcf3f3,0x47564b,2.1);
  const sun=new THREE.DirectionalLight(0xe5f8dd,2.1);sun.position.set(-4,9,-2);
  scene.add(sky,sun);
  const decoration=decorate(scene,site,this._assets(),this.lowPower);
  const rigs=[];
  for(const id of site.animal){
   const n=fish.has(id)?(this.lowPower?6:12):id==='dusky'?3:1;
   for(let i=0;i<n;i++){const r=makeAquaticRig(id,this._assets());scene.add(r.root);rigs.push({r,id,i})}
  }
  this.active={site,scene,camera,decoration,rigs};
  this.heading=.62;this.zoom=site.id==='greatlakes'?5.5:site.id==='kerama'?15.8:7.1;
  return this.active;
 }
 leave(){this.active?.decoration.dispose();this.active=null}
 orbit(dx){this.heading+=dx*.012}
 stepDive(dt,renderer,draw=true){
  this.t+=dt;
  const a=this.active;if(!a)return;
  const {camera,scene,decoration,rigs,site}=a;
  const t=this.t;
  for(const {r,id,i} of rigs){
   const school=fish.has(id);
   const phase=school?0:(i*.67+(id===site.animal[0]?0:2.9));
   const p=swimPath(id,t,phase);
   const spread=school?.27:id==='dusky'?.68:0;
   r.root.position.set(p.x+((i%4)-1.4)*spread,p.y+(Math.floor(i/4)-.5)*spread,p.z+Math.sin(i*2.4)*spread);
   r.root.rotation.y=p.yaw;
   poseAquatic(r,t,i*.81);
  }
  for(const [m,a0,phase] of decoration.leaves)m.rotation.z=a0+.20*Math.sin(t*.97+phase);
  decoration.dots.rotation.y=t*.031;decoration.bedClock.value=t;
  const w=renderer.domElement.clientWidth,h=renderer.domElement.clientHeight;
  const aspect=w/Math.max(1,h);
  camera.aspect=aspect||1;camera.updateProjectionMatrix();
  const zoom=this.zoom*(aspect<.8?1.18:1);
  camera.position.set(zoom*Math.sin(this.heading),1.65,zoom*Math.cos(this.heading));camera.lookAt(0,.23,0);
  if(draw){renderer.screen?.begin();renderer.render(scene,camera);renderer.screen?.end();}
 }
 updateSurface(dt,hero,water){
  if(this.active)return;
  this.t+=dt;
  let site=null, distance=1500;
  for(const s of AQUATIC_HABITATS){
   // Show the occasional air-breathing animal near curated saltwater sites.
   if(s.type!=='sea')continue;
   const d=haversine(hero.lat,hero.lon,s.lat,s.lon);
   if(d<distance){site=s;distance=d}
  }
  if(!site){if(this.surface)this.surface.rig.root.visible=false;return}
  const id=site.animal.find(isWaterSurfaceAnimal);
  if(!id)return;
  if(this.surface?.id!==id){
   if(this.surface)this.world.remove(this.surface.rig.root);
   this.surface={id,rig:makeAquaticRig(id,this._assets())};this.world.add(this.surface.rig.root);
  }
  const a=this.t*.12, pt=this.frame.toLocal(site.lat,site.lon), x=pt.x+28*Math.cos(a),z=pt.z+28*Math.sin(a);
  const {lat,lon}=this.frame.toLL(x,z), phase=(.5+.5*Math.sin(this.t*.31))**5;
  const r=this.surface.rig;r.root.visible=phase>.17&&!this.isLand(lat,lon);
  r.root.position.set(x,oceanSwell(x,z,water.time,water.roughness).height-.32+phase*.42,z);
  r.root.rotation.y=-a;poseAquatic(r,this.t);
 }
}
