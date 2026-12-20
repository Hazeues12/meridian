import * as THREE from 'three';
import { mulberry32, hash2 } from '../core/rng.js';
import { haversine } from '../core/geo.js';
import { WILDLIFE_SITES } from '../data/wildlife-sites.js';

const palette={
 deer:{coat:0x946a4e, trim:0xcaa688,dark:0x43322b},
 sika:{coat:0xa57858, trim:0xe1b997,dark:0x48312c},
 guanaco:{coat:0xaf7950, trim:0xe9d9bd,dark:0x6d6258},
 sheep:{coat:0xe7e2d2, trim:0x696058,dark:0x38322d},
 zebra:{coat:0xf3eee1, trim:0xd2ccc0,dark:0x262626},
 kangaroo:{coat:0x83756b, trim:0xb1a195,dark:0x51433d},
 gull:{coat:0xe9e8e3, trim:0x9fa4ad,dark:0x383e44},
};
const ALLOW_RADIUS=1400, TURN_RATE=2.5;
const unit=(node, geo, mat, sx,sy,sz,x,y,z)=>{
 const m=new THREE.Mesh(geo,mat);m.scale.set(sx,sy,sz);m.position.set(x,y,z);node.add(m);return m;
};
const pivot=(node,x,y,z)=>{const o=new THREE.Group();o.position.set(x,y,z);node.add(o);return o;};
export function wildlifeAssets() {
 const ball=new THREE.SphereGeometry(1,7,5), cone=new THREE.ConeGeometry(1,2,5);
 const mats=new Map();
 const mat=color=>{if(!mats.has(color)) mats.set(color,new THREE.MeshLambertMaterial({color}));return mats.get(color);};
 // Ellipsoid back stripes: actual thin surface bands, no texture downloads.
 const bands=[];
 for(const [idx,z] of [-.78,-.55,-.32,-.08,.17,.41,.66].entries()){
   const v=(z,a)=>{const r=Math.sqrt(1-z*z)*1.025;return [Math.cos(a)*r,Math.sin(a)*r,z];};
   for(let i=0;i<12;i++){
     const a=i*Math.PI/6,b=(i+1)*Math.PI/6;
     const phase=t=>z+.026*Math.sin(t*3+idx);
     const z0=phase(a)-.041,z1=phase(a)+.041,z2=phase(b)-.041,z3=phase(b)+.041;
     bands.push(...v(z0,a),...v(z2,b),...v(z1,a),...v(z1,a),...v(z2,b),...v(z3,b));
   }
 }
 const stripes=new THREE.BufferGeometry();
 stripes.setAttribute('position',new THREE.Float32BufferAttribute(bands,3));stripes.computeVertexNormals();
 const striped=mat(palette.zebra.dark);striped.side=THREE.DoubleSide;
 return {ball,cone,mat,stripes,dispose(){ball.dispose();cone.dispose();stripes.dispose();for(const m of mats.values())m.dispose();}};
}

export function createWildlifeRig(kind,assets){
 const {ball,cone,mat,stripes}=assets, c=palette[kind], root=new THREE.Group(), torso=pivot(root,0,0,0);
 const ell=(parent,color,sx,sy,sz,x,y,z)=>unit(parent,ball,mat(color),sx,sy,sz,x,y,z);
 const tip=(parent,color,sx,sy,sz,x,y,z)=>unit(parent,cone,mat(color),sx,sy,sz,x,y,z);
 const legs=[], wings=[];
 let face=null,tail=null;
 if(kind==='gull'){
   ell(torso,c.coat,.14,.13,.36,0,0,0);ell(torso,c.coat,.12,.12,.16,0,.07,.28);
   ell(torso,0xe4a93f,.055,.039,.13,0,.055,.43);
   ell(torso,c.coat,.15,.035,.20,0,.015,-.32);
   for(const side of [-1,1]){
     const w=pivot(torso,side*.10,.045,0);wings.push(w);
     ell(w,c.trim,.41,.037,.16,side*.32,0,-.03).rotation.y=side*.16;
     ell(w,c.dark,.25,.025,.105,side*.70,0,-.16).rotation.y=side*.35;
   }
 } else if(kind==='kangaroo'){
   ell(torso,c.coat,.27,.50,.27,0,.71,-.1).rotation.x=-.3;
   ell(torso,c.trim,.21,.39,.20,0,.79,.075);
   face=pivot(torso,0,1.14,.14);
   ell(face,c.coat,.15,.18,.21,0,0,.14);ell(face,c.trim,.10,.082,.145,0,-.065,.29);
   tail=ell(torso,c.coat,.095,.08,.62,0,.34,-.54);tail.rotation.x=-.32;
   for(const side of [-1,1]){
     ell(face,c.coat,.048,.16,.061,side*.10,.19,.08).rotation.z=-side*.22;
     ell(face,c.dark,.027,.026,.024,side*.109,.028,.225);
     const l=pivot(torso,side*.17,.52,-.12);legs.push(l);
     ell(l,c.coat,.12,.27,.15,0,-.15,-.037);ell(l,c.dark,.081,.055,.235,0,-.48,.16);
     ell(torso,c.coat,.05,.20,.07,side*.17,.79,.19).rotation.x=-.6;
   }
 }else{
   const heavy=kind==='sheep', zebra=kind==='zebra',guanaco=kind==='guanaco',sika=kind==='sika';
   const H=heavy?.63:zebra?1.05:guanaco?1.04:sika?.80:.92, body=heavy?.56:zebra?.83:guanaco?.68:.62,w=heavy?.37:zebra?.35:.24;
   const color=c.coat, y=H+.13;
   ell(torso,color,w,heavy?.36:.32,body,0,y,0);
   if(guanaco)ell(torso,c.trim,w*.90,.22,body*.90,0,y-.12,0);
   if(sika)for(const sign of [-1,1])for(let i=0;i<6;i++){
     const z=(i-2.5)*.135;ell(torso,0xe6ceaa,.019,.025,.038,sign*w*.86,y+.159+Math.sin(i)*.046,z);
   }
   if(zebra)unit(torso,stripes,mat(c.dark),w,.32,body,0,y,0);
   if(heavy)for(const dx of [-.25,0,.25])for(const z of [-.32,0,.3])ell(torso,color,.18,.20,.24,dx,y+.17,z);
   ell(torso,heavy?c.trim:color,w*.64,(guanaco?.51:H*.36),guanaco?.14:.21,0,y+(guanaco?.49:.22),body*.68).rotation.x=guanaco?.17:.52;
   if(zebra)ell(torso,c.dark,.073,.32,.16,0,y+.32,body*.50).rotation.x=.35;
   face=pivot(torso,0,y+(guanaco?.88:.38),body*.77);
   ell(face,heavy||guanaco?c.dark:color,w*.61,.16,.22,0,0,.15);
   ell(face,c.trim,w*.50,.092,.16,0,-.064,.30);
   ell(face,c.dark,w*.44,.046,.060,0,-.053,.402);
   for(const side of [-1,1]){
     ell(face,heavy?c.dark:color,.055,guanaco?.19:.13,.045,side*.13,.12,.058).rotation.z=-side*(heavy?.95:.46);
     ell(face,c.dark,.023,.022,.02,side*w*.54,.045,.21);
   }
   tail=ell(torso,heavy?color:c.dark,.052,heavy?.078:.16,.06,0,y-.12,-body*.92).rotateX(zebra?-.25:-.7);
   for(const front of [-1,1]) for(const side of [-1,1]){
     const l=pivot(torso,side*w*.64,H,front*body*.62);legs.push(l);
     ell(l,color,heavy?.079:.070,H*.32,.083,0,-H*.26,0);
     if(zebra)for(const band of [.32,.58,.76])ell(l,c.dark,.066,.036,.071,0,-H*band,0);
     ell(l,heavy?c.dark:c.trim,.049,H*.30,.052,0,-H*.68,0);
     ell(l,c.dark,.062,.064,.091,0,-H+.06,.02);
   }
   if(kind==='deer'||sika){
     for(const side of [-1,1]){
       tip(face,0xd1b99a,.035,.22,.034,side*.077,.30,.052).rotation.z=-side*(sika?.24:.36);
       tip(face,0xd1b99a,.025,.13,.026,side*.14,.30,.11).rotation.x=.72;
     }
   }
 }
 root.name='Wildlife: '+kind;root.userData.species=kind;
 return {root,torso,face,legs,wings,tail,kind};
}

export function poseWildlife(rig,t,speed,seed){
 const {kind,torso,face,legs,wings,tail}=rig;
 const phase=t*(kind==='kangaroo'?9:kind==='gull'?5:7)+seed;
 if(kind==='gull'){
   const flap=Math.sin(phase)*(.38+.28*Math.sin(t*.9+seed)**2);
   wings.forEach((w,i)=>{w.rotation.z=(i?1:-1)*flap;});
   return;
 }
 if(kind==='kangaroo'){
   const hop=Math.max(0,Math.sin(phase));
   torso.position.y=.42*hop;torso.rotation.x=.24*hop;
   legs.forEach(l=>{l.rotation.x=-.65*hop+.16;});
   tail.rotation.x=-.32-.22*hop;return;
 }
 torso.position.y=.028*Math.abs(Math.sin(phase))*Math.min(1,speed);
 legs.forEach((l,i)=>{l.rotation.x=Math.sin(phase+((i===0||i===3)?0:Math.PI))*.27*Math.min(1,speed);});
 face.rotation.x=.065*Math.sin(t*1.3+seed)+ (kind==='sheep' ? .23*Math.max(0,Math.sin(t*.5+seed))**3 : 0);
 tail.rotation.z=.26*Math.sin(t*3+seed);
}

export function habitatNear(lat,lon){
 return WILDLIFE_SITES.find(s=>haversine(lat,lon,s.lat,s.lon)<=ALLOW_RADIUS)??null;
}

export class Wildlife {
 constructor(scene,frame,{groundAt,isLand,clear=()=>true,cap=5}){
   this.root=new THREE.Group();this.root.name='Regional wildlife';scene.add(this.root);
   this.assets=wildlifeAssets();this.frame=frame;this.groundAt=groundAt;this.isLand=isLand;this.clear=clear;this.cap=cap;this.items=[];this.t=0;
 }
 reset(frame){this.frame=frame;this.site=null;this.items=[];this.root.clear();this.recheck=0;}
 _groundOK(x,z){
   const q=this.frame.toLL(x,z), y=this.groundAt(x,z);
   return Number.isFinite(y)&&y>1&&this.isLand(q.lat,q.lon)&&this.clear(x,y+.5,z)&&Math.abs(this.groundAt(x+2,z)-y)<1.6&&Math.abs(this.groundAt(x,z+2)-y)<1.6;
 }
 _spawn(site){
   this.items=[];this.root.clear();this.site=site;
   const p=this.frame.toLocal(site.lat,site.lon), rng=mulberry32(hash2(Math.round(site.lat*1e4),Math.round(site.lon*1e4)));
   for(let i=0;i<this.cap;i++){
     let x,z,ok=false;
     for(let k=0;k<16;k++){
       x=p.x+(rng()-.5)*48;z=p.z+(rng()-.5)*42;
       if(site.species==='gull'||this._groundOK(x,z)){ok=true;break;}
     }
     if(!ok)continue;
     const rig=createWildlifeRig(site.species,this.assets), radius=22+rng()*24, seed=rng()*6.28;
     const size=.83+rng()*.30;rig.root.scale.setScalar(size);
     rig.root.position.set(x,this.groundAt(x,z),z);this.root.add(rig.root);
     this.items.push({rig,x,z,homeX:x,homeZ:z,radius,seed,heading:seed});
   }
 }
 update(dt,hero){
   this.t+=dt;
   if((this.recheck=(this.recheck??0)-dt)<=0){
     this.recheck=.8;
     const site=habitatNear(hero.lat,hero.lon);
     if(!site){if(this.site)this.reset(this.frame);return;}
     if(site!==this.site||!this.items.length)this._spawn(site);
   }
   for(const o of this.items){
     const {rig,seed}=o,speed=rig.kind==='kangaroo'?2.9:rig.kind==='gull'?5:rig.kind==='zebra'?1.65:1.15;
     if(rig.kind==='gull'){
       const a=this.t*speed/o.radius+seed;
       o.x=o.homeX+Math.sin(a)*o.radius;o.z=o.homeZ+Math.cos(a)*o.radius;
       rig.root.position.set(o.x,Math.max(0,this.groundAt(o.x,o.z))+18+seed+2*Math.sin(a*2),o.z);
       rig.root.rotation.set(.05,Math.PI/2+a,-.18);
     }else{
       let target=seed+this.t*.12;
       if(Math.hypot(o.x-o.homeX,o.z-o.homeZ)>27) target=Math.atan2(o.homeX-o.x,o.homeZ-o.z);
       const delta=Math.atan2(Math.sin(target-o.heading),Math.cos(target-o.heading));
       o.heading+=Math.max(-dt*TURN_RATE,Math.min(dt*TURN_RATE,delta));
       const x=o.x+Math.sin(o.heading)*speed*dt, z=o.z+Math.cos(o.heading)*speed*dt;
       if(this._groundOK(x,z)){o.x=x;o.z=z;}else o.heading+=Math.PI*.36;
       const y=this.groundAt(o.x,o.z);rig.root.visible=this.clear(o.x,y+.5,o.z);
       rig.root.position.set(o.x,y,o.z);rig.root.rotation.y=o.heading;
     }
     poseWildlife(rig,this.t,speed,seed);
   }
 }
 get nearby(){return this.items.some(o=>o.rig.root.visible)?this.site?.label:null;}
 dispose(){this.root.removeFromParent();this.root.clear();this.assets.dispose();}
}
