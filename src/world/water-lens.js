// One transparent screen quad: no second world render or framebuffer readback.
import * as THREE from 'three';
export class WaterLens {
 constructor(){
  this.scene=new THREE.Scene();
  this.camera=new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const u=this.u={uWet:{value:0},uFilm:{value:0},uSplash:{value:0},uLine:{value:0},
   uPitch:{value:0},uTime:{value:0},uAspect:{value:1},uTint:{value:new THREE.Color(0x209697)}};
  const mat=new THREE.ShaderMaterial({
   uniforms:u,transparent:true,depthWrite:false,depthTest:false,toneMapped:false,
   vertexShader:`varying vec2 q;void main(){q=uv;gl_Position=vec4(position.xy,0.,1.);}`,
   fragmentShader:`varying vec2 q;uniform float uWet,uFilm,uSplash,uLine,uPitch,uTime,uAspect;uniform vec3 uTint;
    float hash(float i){return fract(sin(i*97.31)*43758.54);}
    void main(){
     vec2 xy=(q-.5)*vec2(uAspect,1.);
     float vignette=smoothstep(.23,.87,length(xy*vec2(.74,1.)));
     float waterline=.50-uPitch*.68+(uWet-.5)*.34;
     float lensWave=sin(q.x*20.+uTime*5.5)*.007+sin(q.x*38.-uTime*4.0)*.003;
     float dd=abs(q.y-waterline-lensWave);
     float seam=exp(-dd*89.)*uLine*(.22+uSplash*.35);
     float soft=exp(-dd*15.)*uLine*.115;
     float ring=0.,fall=0.;
     for(int j=0;j<7;j++){
      float fj=float(j)+1.;
      vec2 center=vec2((hash(fj)-.5)*uAspect,.54-hash(fj+16.)*.83-fract(uTime*.17+hash(fj+3.))*.19);
      vec2 p=(xy-center)/vec2(.79,1.6);float rad=.012+.027*hash(fj+8.);
      float d=length(p);
      ring=max(ring,exp(-abs(d-rad)*650.)*(.37+.63*smoothstep(-.05,.09,p.y))*uFilm);
      fall=max(fall,(1.-smoothstep(rad*.31,rad,d))*uFilm);
     }
     float stripes=(.5+.5*sin(q.x*43.+q.y*31.+uTime*4.2+sin(q.y*28.-uTime*2.)))*uSplash;
     float mist=uWet*(.035+vignette*.16)+uSplash*(.08+stripes*.16)+soft+fall*.15;
     vec3 col=mix(uTint,vec3(.71,.95,.98),clamp(seam*.85+ring*.63+stripes*.32,0.,1.));
     gl_FragColor=vec4(col,clamp(mist+seam*.71+ring*.46,0.,.76));
     #include <colorspace_fragment>
    }`
  });
  const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),mat);quad.frustumCulled=false;this.scene.add(quad);
 }
 render(renderer,cam,s){
  if(!s||!(s.blend||s.splash||s.film||s.line))return;
  const u=this.u;
  u.uWet.value=s.blend;u.uFilm.value=s.film;u.uSplash.value=s.splash;u.uLine.value=s.line;
  u.uPitch.value=Math.asin(Math.max(-1,Math.min(1,2*(cam.quaternion.w*cam.quaternion.x-cam.quaternion.y*cam.quaternion.z))));
  u.uAspect.value=cam.aspect;u.uTime.value=s.age;
  if(s.tint)u.uTint.value.copy(s.tint);
  const old=renderer.autoClear;renderer.autoClear=false;
  renderer.render(this.scene,this.camera);renderer.autoClear=old;
 }
}
