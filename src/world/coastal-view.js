import * as THREE from 'three';
import { CURV } from './terrain.js';
const vert=`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 aFlood; varying vec3 vFlood, vWorld;
void main(){
 vFlood=aFlood;
 vec4 p=modelMatrix*vec4(position,1.);vec2 d=p.xz-cameraPosition.xz;p.y-=dot(d,d)*${CURV.toExponential(4)};
 vWorld=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;
 #include <logdepthbuf_vertex>
}`;
const frag=`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uT,uNight;varying vec3 vFlood,vWorld;
void main(){
 #include <logdepthbuf_fragment>
 if(vFlood.x<.035)discard;
 vec2 p=vWorld.xz;
 vec2 flow=vFlood.yz;
 float turb=sin(dot(p,vec2(.85,.37))-uT*(1.8+length(flow)*.93)+sin(dot(p,vec2(.16,.39))-uT*.47)*1.5);
 float rim=(1.-smoothstep(.16,.68,vFlood.x))*smoothstep(.56,.97,turb);
 float fres=pow(1.-abs(normalize(cameraPosition-vWorld).y),3.);
 vec3 base=mix(vec3(.12,.159,.117),vec3(.32,.49,.51),.32+.52*fres)+turb*.025+rim*.23;
 gl_FragColor=vec4(base*(1.-.60*uNight),smoothstep(.035,.24,vFlood.x)*(.51+.37*smoothstep(.26,1.8,vFlood.x)));
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;

export class CoastalView {
 constructor(scene,night){
  this.scene=scene;this.mat=new THREE.ShaderMaterial({vertexShader:vert,fragmentShader:frag,side:THREE.DoubleSide,transparent:true,depthWrite:false,uniforms:{uT:{value:0},uNight:night}});
  this.mesh=null;this.grid=null;this.rev=-1;
 }
 reset(){if(this.mesh){this.scene.remove(this.mesh);this.mesh.geometry.dispose()}this.mesh=null;this.grid=null;this.rev=-1}
 update(data){
  this.mat.uniforms.uT.value=data.time;
  const g=data.grid;
  if(!g){if(this.mesh)this.reset();return;}
  if(this.grid!==g){
   this.reset();this.grid=g;
   const pos=new Float32Array(g.size*3), wet=new Float32Array(g.size*3), ids=[];
   for(let j=0;j<g.n;j++)for(let i=0;i<g.n;i++){
    const q=j*g.n+i;pos[q*3]=g.x0+i*g.cell;pos[q*3+2]=g.z0+j*g.cell;
    if(i+1<g.n&&j+1<g.n)ids.push(q,q+g.n,q+1,q+1,q+g.n,q+g.n+1);
   }
   const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(pos,3).setUsage(THREE.DynamicDrawUsage));
   geo.setAttribute('aFlood',new THREE.BufferAttribute(wet,3).setUsage(THREE.DynamicDrawUsage));geo.setIndex(ids);
   this.mesh=new THREE.Mesh(geo,this.mat);this.mesh.frustumCulled=false;this.mesh.renderOrder=4;this.mesh.name='coastal inundation';this.scene.add(this.mesh);
  }
  if(this.rev===data.revision)return;
  this.rev=data.revision;
  const p=this.mesh.geometry.attributes.position,w=this.mesh.geometry.attributes.aFlood;
  for(let k=0;k<g.size;k++){
   const depth=g.depth[k], sea=g.sea[k];
   p.array[k*3+1]=g.floor[k]+depth+.11;
   w.setXYZ(k,sea?Math.min(.33,depth*.22):depth,g.dx[k],g.dz[k]);
  }
  p.needsUpdate=true;w.needsUpdate=true;this.mesh.visible=g.wet>0;
 }
}
