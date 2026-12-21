import * as THREE from 'three';
import { aquaticHabitat,waterPalette } from '../data/aquatic-habitats.js';
import { aquaticAssets,makeAquaticRig,poseAquatic } from './aquatic-models.js';

export const FLIGHT_DIVE_SITES=[
 {id:'atlantic',name:'Atlantic: offshore practice',lat:40.35,lon:-73.72},
 {id:'pacific',name:'Pacific: deep water',lat:34.13,lon:-120.72},
 {id:'reef',name:'Great Barrier Reef: coastal dive',lat:-16.844,lon:146.235},
];

export class UnderwaterWorld {
 constructor(scene,sky,frame,lowPower){
  this.scene=scene;this.sky=sky;this.frame=frame;this.lowPower=lowPower;this.active=false;this.t=0;
  this.group=new THREE.Group();scene.add(this.group);
  this.group.visible=false;this.fog=new THREE.Color();
  const mat=new THREE.ShaderMaterial({
   uniforms:{uT:{value:0},uTint:{value:new THREE.Color(0x80e5e8)}},
   transparent:true,depthWrite:false,side:THREE.DoubleSide,
   vertexShader:`
    varying vec2 uv0;
    #include <common>
    #include <logdepthbuf_pars_vertex>
    void main(){uv0=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      #include <logdepthbuf_vertex>
    }`,
   fragmentShader:`varying vec2 uv0;uniform float uT;uniform vec3 uTint;
    #include <common>
    #include <logdepthbuf_pars_fragment>
    void main(){
    #include <logdepthbuf_fragment>
    vec2 p=uv0-.5;float f=length(p);float v=sin(p.x*420.+sin(p.y*230.+uT*.8)+uT*1.7)*.5+.5;
    float glint=pow(v,6.)*.20;
    gl_FragColor=vec4(uTint*(.53+glint),(.18+glint)*(1.-smoothstep(.19,.47,f)));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`});
  this.ceiling=new THREE.Mesh(new THREE.PlaneGeometry(240,240),mat);this.ceiling.rotation.x=-Math.PI/2;
  this.group.add(this.ceiling);
  this.fishGroup=new THREE.Group();this.group.add(this.fishGroup);
  this.agents=[];this.site=null;
 }
 reset(frame){this.frame=frame;this.group.visible=false;this.site=null;for(const a of this.agents)this.fishGroup.remove(a.rig.root);this.agents.length=0}
 _site(site){
  for(const a of this.agents)this.fishGroup.remove(a.rig.root);
  this.agents.length=0;this.site=site;
  if(!site)return;
  this.assets??=aquaticAssets();
  const kinds=site.animal.filter(x=>x!=='humpback');
  for(let i=0;i<(this.lowPower?4:8);i++){
   const id=kinds[i%kinds.length];if(!id)continue;
   const rig=makeAquaticRig(id,this.assets);this.fishGroup.add(rig.root);this.agents.push({rig,id,phase:i*2.4});
  }
 }
 update(dt,cam,hero,fs,water,env,power) {
  this.t+=dt;const bed=cam.y<-.4?env.oceanBed?.(cam.x,cam.z):null;
  this.active=bed!=null;this.group.visible=this.active;
  this.sky.dome.visible=!this.active;
  this.scene.background=this.active?this.fog:null;
  water.playerResponse(power,this.active);
  if(!this.active)return;
  const d=-cam.y, palette=waterPalette(hero.lat,hero.lon,'sea');
  this.fog.setHex(palette.deep).multiplyScalar(.86/(1+d/175));
  this.scene.fog.color.copy(this.fog);
  this.scene.fog.density=.007+Math.min(.065,d*.00047);
  this.sky.hemi.color.setHex(0x87cbd3);this.sky.hemi.groundColor.setHex(0x4a6062);
  this.sky.sun.intensity*=1/(1+d*.038);
  this.ceiling.visible=d<110;
  this.ceiling.position.set(cam.x,0.09,cam.z);this.ceiling.material.uniforms.uT.value=this.t;
  const h=aquaticHabitat(hero.lat,hero.lon,'sea'), site=d<62?h:null;
  if(this.site!==site)this._site(site);
  if(!site)return;
  // Nearby habitat fish are bounded in their geographic zone, not attached to the camera.
  const origin=this.frame.toLocal(site.lat,site.lon);
  const offset=Math.hypot(fs.x-origin.x,fs.z-origin.z);
  this.fishGroup.visible=offset<205;
  for(const a of this.agents){
   const phase=this.t*.32+a.phase;
   const x=origin.x+Math.cos(phase)*15,z=origin.z+Math.sin(phase)*18;
   const floor=env.oceanBed(x,z);
   const y=Math.max((floor??0)+1,-7+Math.sin(phase*1.7)*1.9);
   const delta=Math.hypot(fs.x-x,fs.z-z), near=delta<19&&fs.hSpeed>26;
   const f=near?Math.min(5,(19-delta)*.32):0, dx=(x-fs.x)/(delta||1),dz=(z-fs.z)/(delta||1);
   a.rig.root.position.set(x+f*dx,y,z+f*dz);
   a.rig.root.rotation.y=near?Math.atan2(dx,dz):Math.atan2(-Math.sin(phase),Math.cos(phase));
   a.rig.root.visible=floor!=null&&y<-.7;poseAquatic(a.rig,this.t*(near?1.55:1),a.phase);
  }
 }
}
