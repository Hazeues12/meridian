// Draws the Traffic sim with instanced meshes, and gives cars near the hero a physics body so they can be grabbed, thrown, burned and frozen.
import * as THREE from 'three';
import { Ragdoll, J as RJ } from '../sim/ragdoll.js';
import { CAR_MODELS, ARMORED, POLICE, RELIEF, SERVICE_PAINT, carGeometry, pickCar, carMaterials } from './cars.js';
const TRUCK = CAR_MODELS.find((m) => m.id === 'truck'), BUS=CAR_MODELS.find(m=>m.id==='bus');
import { buildPersonParts, lookOf, PeopleMesh, peopleMaterials } from './people.js';
import { LOW_POWER, LIGHT, TOUCH } from '../core/device.js';
import { AvatarCrowd, AvatarLibrary, poolFor, whoIs } from './avatars.js';

import { vehicleHit, vehicleWeight } from '../sim/breakables.js';

const FROST = [0.62, 0.85, 1.1];
const PC_LIGHT = LOW_POWER && !TOUCH;
const BODY_NEAR = 85, BODY_FAR = 115, BODY_CAP = 30;
function crumpledFront(geometry,model){
 const g=geometry.clone(),p=g.attributes.position;
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i),nose=Math.max(0,Math.min(1,(-z-model.L*.22)/(model.L*.28)));
  const side=Math.max(0,Math.min(1,.54-x/model.w));
  if(nose)p.setXYZ(i,x+.085*nose,y+nose*(.13-side*.37),z+nose*(.10+.37*side));
 }
 g.computeVertexNormals();g.computeBoundingSphere();return g;
}

export class CrowdView {
  constructor(scene, traffic, physics, bus, fx, maxCars = 320, maxPeds = 620) {
    this.traffic = traffic; this.physics = physics; this.bus = bus; this.fx = fx; this.maxCars = maxCars; this.maxPeds = maxPeds;
    this.scene=scene;this.visible=true;
    // one instanced mesh per car model (own brands, see cars.js); paint comes from the instance colour
    // glossy paint and glass that reflect the sky (the renderer keeps carMat.envMap current); tyres and rims stay matte
    const mats = carMaterials(); this.carMat = mats.shell;
    this.wheelMat = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true });
    // Glass, rims, fascia and lamps use neutral materials rather than inheriting body paint.
    this.trimMat = mats.trim;
    this.wheelDetailCap=LIGHT?10:LOW_POWER?24:48;
    // Model definitions are immediately available, but a fresh world has no
    // traffic yet. Allocate its real meshes only when a model actually appears.
    this.carModels=[...CAR_MODELS,ARMORED,POLICE,RELIEF].map(m=>({m,n:0,nIntact:0,nDent:0,nLight:0,nFar:0,nNear:0}));
    this.carById = new Map(this.carModels.map((c) => [c.m.id, c]));
    // people: one jointed body in a detailed mesh close by and a light one further off; separate pieces only for those knocked limp
    const ppl = peopleMaterials(); this.nearCap = LIGHT ? 26 : LOW_POWER ? 60 : 190; this.people = [new PeopleMesh(this.nearCap, 0, ppl), new PeopleMesh(maxPeds, 1, ppl)]; for (const q of this.people) scene.add(q.mesh);
    // photographed people, once their files have arrived; the jointed bodies above stand in until then and wherever they cannot be loaded
    if (typeof document !== 'undefined' && typeof createImageBitmap === 'function') { this.library = new AvatarLibrary(globalThis.__MERIDIAN_BASE__ ?? document.baseURI, { half: LOW_POWER }); this.avatars = new AvatarCrowd(this.library, scene, { first: TOUCH ? 1 : 0, caps: LOW_POWER ? [10, 24, 40] : [22, 40, 60], shadow: !TOUCH }); this.many = TOUCH ? 6 : PC_LIGHT ? 12 : 99; }
    const maxRag = 64;
    const P = this.person = buildPersonParts(), pm = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true });
    this.pedParts = { body: new THREE.InstancedMesh(P.body, pm, maxRag), head: new THREE.InstancedMesh(P.head, pm, maxRag), armL: new THREE.InstancedMesh(P.arm, pm, maxRag), armR: new THREE.InstancedMesh(P.arm, pm, maxRag), legL: new THREE.InstancedMesh(P.leg, pm, maxRag), legR: new THREE.InstancedMesh(P.leg, pm, maxRag) };
    this.pedMesh = { get count() { return this.of.people[0].mesh.count + this.of.people[1].mesh.count + this.of.pedParts.body.count + (this.of.avatars?.drawn ?? 0); }, of: this }; // how many are drawn
    for (const m of Object.values(this.pedParts)) { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; m.castShadow = true; scene.add(m); }
    const thG = new THREE.BoxGeometry(1, 1, 1); this.threatMesh = new THREE.InstancedMesh(thG, new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x330808 }), 40);
    this.threatMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.threatMesh.frustumCulled = false; this.threatMesh.count = 0; scene.add(this.threatMesh);
    const dbG = new THREE.DodecahedronGeometry(1, 0); this.debrisMesh = new THREE.InstancedMesh(dbG, new THREE.MeshLambertMaterial({ color: 0xbdb7ac, emissive: 0x2e2b27, flatShading: true }), 160); // concrete chunks
    this.debrisMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.debrisMesh.frustumCulled = false; this.debrisMesh.count = 0; scene.add(this.debrisMesh);
    this.signalMesh=new THREE.InstancedMesh(new THREE.BoxGeometry(.57,.12,.23),new THREE.MeshBasicMaterial({color:0xffffff}),24);
    this.signalMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.signalMesh.frustumCulled=false;this.signalMesh.count=0;scene.add(this.signalMesh);
    this.carLampMesh=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial({color:0xffffff}),this.wheelDetailCap*8);
    this.carLampMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.carLampMesh.frustumCulled=false;this.carLampMesh.count=0;scene.add(this.carLampMesh);
    this.group = [...Object.values(this.pedParts), ...this.people.map((q) => q.mesh), this.threatMesh, this.debrisMesh, this.signalMesh,this.carLampMesh];
    this._syncVisibility();
    this._j = new THREE.Matrix4(); this._r = new THREE.Matrix4();this._wr=new THREE.Matrix4();this._wl=new THREE.Matrix4();this._ws=new THREE.Vector3();
    this._anchor=new THREE.Vector3(); this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(0, 0, 0, 'YXZ'); this._s = new THREE.Vector3(1, 1, 1); this._p = new THREE.Vector3(); this._c = new THREE.Color();
    this.bodies = new Map(); // agent -> physics body
    bus.on('power:grab', ({ body }) => { const a = body.data?.agent; if (a) { a.detached = true; a.speed = 0; } });
    // a struck person goes limp: hit by a car, a falling block, a shockwave or a thrown object
    bus.on('ped:struck', ({ agent: a, vel }) => this.ragdoll(a, vel));
    bus.on('body:hit', ({ body, hp, by }) => { const a = body.data?.agent;
      if(!a||a.dead)return;
      if(hp<=0)this.destroy(a,by);
      else if(hp<(a.bodyMax??120)*.55&&!a.scuffed){a.scuffed=true;this.fx.emit('spark',[a.x,a.y+.75,a.z],6,[0,1,0],1.5);} });
    bus.on('body:frozen', ({ body }) => { const a = body.data?.agent; if (a && !a.detached) a.frozenT = 8; });
  }

  _ensureModel(cm){
    if(cm.g)return;
    const m=cm.m,g=carGeometry(m),cap=m.service||m.id==='armored'?24:this.maxCars;
    Object.assign(cm,{g,mesh:new THREE.InstancedMesh(g.shell,this.carMat,cap),dent:new THREE.InstancedMesh(crumpledFront(g.shell,m),this.carMat,cap),
      trim:new THREE.InstancedMesh(g.trim,this.trimMat,cap),dentTrim:new THREE.InstancedMesh(crumpledFront(g.trim,m),this.trimMat,cap),
      far:new THREE.InstancedMesh(g.shellFar,this.carMat,cap),farTrim:new THREE.InstancedMesh(g.trimFar,this.trimMat,cap),
      wheels:new THREE.InstancedMesh(g.wheels,this.wheelMat,cap),wheelUnit:new THREE.InstancedMesh(g.wheelUnit,this.wheelMat,this.wheelDetailCap*4)});
    for(const mesh of [cm.mesh,cm.dent,cm.trim,cm.dentTrim,cm.far,cm.farTrim,cm.wheels,cm.wheelUnit]){
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.frustumCulled=false;mesh.count=0;mesh.visible=false;
      mesh.castShadow=mesh!==cm.trim&&mesh!==cm.dentTrim&&mesh!==cm.wheelUnit;
      this.scene.add(mesh);this.group.push(mesh);
    }
  }
  _syncVisibility(){for(const m of this.group)m.visible=this.visible&&m.count>0;}
  setVisible(v) { this.visible=!!v;this._syncVisibility(); }

  assignCar(a) {
    const T=this.traffic;
    return a.car ||= a.armored ? { model: ARMORED, paint: ARMORED.paint } : a.service==='police' ? {model:POLICE,paint:SERVICE_PAINT[a.profile?.style]?.[0]??POLICE.paint} : a.service==='relief' ? {model:RELIEF,paint:SERVICE_PAINT[a.profile?.style]?.[1]??RELIEF.paint} : a.bus ? {model:BUS,paint:BUS.paint} : a.truck ? { model: TRUCK, paint: [0xf1f0ec, 0xd9d6cf, 0x9b2423, 0x234a86][a.id % 4] } : pickCar(a.id, T.cls[T.segPoly[a.v]] ?? 5,a.profile?.style,a.profile?.id);
  }

  ensureBody(a) {
    if(a.body && this.physics.bodies.includes(a.body))return a.body;
    const m=this.assignCar(a).model,hp=a.hp??120;
    const b=this.physics.add({pos:[a.x,a.y,a.z],radius:2.1,mass:40*Math.sqrt(vehicleWeight(m)/1480),groundRadius:.75,kind:'car',hp,data:{agent:a,incident:a.incident},bounce:.19});
    a.body=b;a.bodyMax=hp;if(b)b.pinned=true;return b;
  }

  shove(a,s) {
    const m=this.assignCar(a).model,force=s.f*Math.sqrt(1480/vehicleWeight(m));
    if(force<2.6)return;
    const result=vehicleHit(a,force*3.65),b=this.ensureBody(a);
    if(b){
      const pinned=b.pinned;
      if(pinned){b.vx=(a.hx||0)*a.speed;b.vz=(a.hz||0)*a.speed;}
      b.pinned=false;b.asleep=false;b.sleepT=0;
      this.physics.impulse(b,[s.x*force*b.m,force*.66*b.m,s.z*force*b.m]);
      b.rollV=(b.rollV||0)+(s.x*.75+s.z*.43)*force*.12;
      b.pitchV=(b.pitchV||0)+s.z*force*.075;
      a.detached=true;a.speed=0;
    }
    if(result==='wreck')this.destroy(a,'blast');
    else if(result==='dent'){a.scuffed=true;this.fx.emit('spark',[a.x,a.y+.85,a.z],6,[0,2,0],1.4);}
  }

  destroy(a, by = 'hero') {
    if(a.dead)return;
    this.assignCar(a);
    const from=a.body;
    this.breakables?.wreck(a,from,by);
    if(from)this.physics.remove(from);
    const pt=[a.x,a.y+1,a.z], hot=by==='heat'||by==='blast';
    a.burning=hot;a.body=null;a.dead=true;a.speed=0;a.deadT=0;a.detached=true;
    if(hot){this.fx.emit('boom',pt,3,[0,3,0],1.8);this.fx.emit('fire',pt,8,[0,5,0],1.4);}
    else this.fx.emit('spark',pt,19,[0,4,0],1.9);
    this.fx.emit('smoke',[a.x,a.y+2,a.z],6,[0,4,0],1.65);
    this.bus.emit('material:break',{kind:hot?'blast':'metal',point:pt});
    if(!a.yard)this.bus.emit('collateral',{kind:'vehicle',civilians:a.occupants,pos:[a.x,a.y,a.z],by});
  }

  ragdoll(a, vel, y = null) {
    if (a.rag || this.traffic.peds.reduce((n, q) => n + (q.rag ? 1 : 0), 0) >= 60) return;
    const look = a.look || (a.look = lookOf(a.id)), sp = Math.hypot(...vel);
    a.rag = new Ragdoll(a.x, y ?? (this.env ? this.env.groundAt(a.x, a.z) : a.y), a.z, a.hx || 0, a.hz || -1, look.scale, vel);
    a.detached = true; a.speed = 0; a.ragT = 0;
    if (sp > 11 && !a.dead) { a.dead = true; this.bus.emit('collateral', { kind: 'person', civilians: 1, pos: [a.x, a.y, a.z], by: 'hero' }); } // a blow that hard is usually fatal
  }

  update(dt, hero) {
    const T = this.traffic, phys = this.physics;
    for (const b of phys.bodies) { // a thrown or tumbling car (or anything heavy) bowls people over
      if (b.kind === 'debris' || b.data?.agent?.yard || b.asleep || b.pinned) continue; const sp = Math.hypot(b.vx, b.vy, b.vz); if (sp < 7) continue;
      for (const a of T.peds) { if (a.rag) continue; const dx = a.x - b.x, dz = a.z - b.z, dy = (a.y || 0) + 1 - b.y; if (dx * dx + dz * dz + dy * dy < (b.r + 0.8) ** 2) this.ragdoll(a, [b.vx * 0.8, Math.abs(sp) * 0.3, b.vz * 0.8]); }
    }
    for (const a of T.peds) if (a.rag) { a.rag.step(dt, this.env || { groundAt: () => 0 }); const c = a.rag.centre(); a.x = c[0]; a.z = c[2]; a.ragT += dt; if (a.rag.asleep && a.ragT > 40 && !a.dead) { a.rag = null; a.detached = false; } }
    // physics bodies for the nearest cars
    const near = [];
    for (const a of T.cars) {
      if(a.yard&&!a.dead&&!a.detached){this.ensureBody(a);continue;}
      if (a.detached) { const b = a.body; if (b) {
        if(!phys.bodies.includes(b)&&!a.driven){a.body=null;a.gone=true;continue;}
        const air=b.y-this.env.groundAt(b.x,b.z)-.76;
        if(!b.pinned){b.roll=(b.roll||0)+(b.rollV||0)*dt;b.pitch=(b.pitch||0)+(b.pitchV||0)*dt;
          const damp=Math.exp(-dt*(air>.2?.55:8));b.rollV=(b.rollV||0)*damp;b.pitchV=(b.pitchV||0)*damp;
          if(air<.2){b.roll*=damp;b.pitch*=damp;}}
        a.x = b.x; a.y = b.y; a.z = b.z; const sp = Math.hypot(b.vx, b.vz); if (sp > 3) { a.hx = b.vx / sp; a.hz = b.vz / sp; } if (b.asleep) a.sleepAge = (a.sleepAge || 0) + dt; else a.sleepAge = 0; if (a.sleepAge > 20 || b.y < -50) { phys.remove(b); a.gone = true; } } continue; }
      const d = Math.hypot(a.x - hero.x, a.z - hero.z);
      if (d < BODY_NEAR && !a.dead) near.push([d, a]); else if (d > BODY_FAR && a.body) { phys.remove(a.body); a.body = null; }
    }
    near.sort((p, q) => p[0] - q[0]);
    for (let i = 0; i < near.length; i++) {
      const a = near[i][1];
      if (i >= BODY_CAP) { if (a.body) { phys.remove(a.body); a.body = null; } continue; }
      if (!a.body||!phys.bodies.includes(a.body)) this.ensureBody(a);
      else if (a.body.pinned) { a.body.x = a.x; a.body.y = a.y; a.body.z = a.z; }
    }
    // a dead car keeps burning for a while
    for (const a of T.cars) if (a.dead && a.burning && a.deadT < 12 && Math.random() < dt * 5) { this.fx.emit('fire', [a.x, a.y + 1, a.z], 1, [0, 4, 0], 1.2); this.fx.emit('smoke', [a.x, a.y + 1.8, a.z], 1, [0, 5, 0], 1.2); }
    for (let i = T.cars.length - 1; i >= 0; i--) if (T.cars[i].gone) T.cars.splice(i, 1);
    this._draw(dt,hero);
  }

  /** Body parts placed between ragdoll joints. */
  _drawRag(a, k, look) {
    const R = a.rag, PP = this.pedParts, P = this.person, sc = look.scale, M = this._rm || (this._rm = { m: new THREE.Matrix4(), x: new THREE.Vector3(), y: new THREE.Vector3(), z: new THREE.Vector3(), o: new THREE.Vector3(), a: new THREE.Vector3(), b: new THREE.Vector3() });
    const v = (i, out) => out.set(R.p[3 * i], R.p[3 * i + 1], R.p[3 * i + 2]);
    const place = (mesh, origin, yAxis, xHint, jointY) => { // part's local y along yAxis, joint at local height jointY sits on origin
      M.y.copy(yAxis).normalize(); M.x.copy(xHint).addScaledVector(M.y, -xHint.dot(M.y)); if (M.x.lengthSq() < 1e-6) M.x.set(1, 0, 0); M.x.normalize(); M.z.crossVectors(M.x, M.y);
      M.o.copy(origin).addScaledVector(M.y, -jointY * sc);
      M.m.makeBasis(M.x.multiplyScalar(sc), M.y.clone().multiplyScalar(sc), M.z.multiplyScalar(sc)); M.m.setPosition(M.o); mesh.setMatrixAt(k, M.m);
    };
    const pel = v(RJ.pelvis, new THREE.Vector3()), neck = v(RJ.neck, new THREE.Vector3()), shL = v(RJ.shL, new THREE.Vector3()), shR = v(RJ.shR, new THREE.Vector3()), right = shR.clone().sub(shL);
    place(PP.body, pel, neck.clone().sub(pel), right, 0.93);
    place(PP.head, neck, v(RJ.head, M.a).clone().sub(neck), right, 1.48);
    const limb = (mesh, from, to) => { const f = v(from, new THREE.Vector3()); place(mesh, f, f.clone().sub(v(to, M.b)), right, 0); };
    limb(PP.armL, RJ.shL, RJ.handL); limb(PP.armR, RJ.shR, RJ.handR); limb(PP.legL, RJ.hipL, RJ.footL); limb(PP.legR, RJ.hipR, RJ.footR);
    const c = this._c; c.setHex(look.top); PP.body.setColorAt(k, c); PP.armL.setColorAt(k, c); PP.armR.setColorAt(k, c);
    c.setHex(look.skin); PP.head.setColorAt(k, c); c.setHex(look.bottom); PP.legL.setColorAt(k, c); PP.legR.setColorAt(k, c);
  }

  _limpFrames(R, sc) { // six pieces: trunk, head, arms, legs, each hung from its joint
    const F = (this._lf ??= Array.from({ length: 6 }, () => new THREE.Matrix4())), v = (i) => new THREE.Vector3(R.p[3 * i], R.p[3 * i + 1], R.p[3 * i + 2]), o = v(RJ.pelvis), right = v(RJ.shR).sub(v(RJ.shL)), x = new THREE.Vector3(), z = new THREE.Vector3();
    [[RJ.pelvis, RJ.neck, 1], [RJ.neck, RJ.head, 1], [RJ.shL, RJ.handL], [RJ.shR, RJ.handR], [RJ.hipL, RJ.footL], [RJ.hipR, RJ.footR]].forEach(([a, b, up], i) => { const at = v(a), y = up ? v(b).sub(at) : at.clone().sub(v(b)); if (y.lengthSq() < 1e-8) y.set(0, 1, 0); y.normalize(); x.copy(right).addScaledVector(y, -right.dot(y)); if (x.lengthSq() < 1e-6) x.set(1, 0, 0).addScaledVector(y, -y.x); x.normalize(); z.crossVectors(x, y); F[i].makeBasis(x.multiplyScalar(sc), y.multiplyScalar(sc), z.multiplyScalar(sc)).setPosition(at.sub(o)); });
    return [F, o];
  }
  /** Who this agent looks like, if that person's files are here. */
  _person(a, look) { if (!this.avatars) return null; const P = (this.pools ??= new Map()), r = this.region ?? 0; let pool = P.get(r); if (!pool) P.set(r, (pool = poolFor(r, this.many))); if (a.faceR !== r || a.faceL !== look) { a.faceR = r; a.faceL = look; a.face = a.suspect ? 'M18' : whoIs(a.id, look, pool); } return this.library.want(a.face); }

  _draw(dt=1/60,hero={x:0,y:0,z:0}) {
    const T = this.traffic, m = this._m, q = this._q, e = this._e, p = this._p, s = this._s, c = this._c;
    for(const cm of this.carModels)cm.n=cm.nLight=cm.nIntact=cm.nDent=cm.nFar=cm.nNear=0;
    const nearest=new Set(T.cars.filter(a=>!a.hidden&&!a.dead&&Math.hypot(a.x-hero.x,(a.y||0)-(hero.y||0),a.z-hero.z)<105)
      .map(a=>[a,Math.hypot(a.x-hero.x,a.z-hero.z)]).sort((a,b)=>a[1]-b[1]).slice(0,this.wheelDetailCap).map(a=>a[0]));
    let lights=0,lamps=0,modelsBuilt=0;
    const night=(this.night??(T.hour<6||T.hour>19?1:0))>.25;
    for(const a of T.cars){
      if(a.hidden||a.dead&&this.breakables)continue;
      this.assignCar(a);
      let cm=a.armored?this.carById.get('armored'):this.carById.get(a.car.model.id);
      if(!cm)continue;
      if(!cm.g){
        if(a.driven||modelsBuilt<(this.modelBuildBudget??Infinity)){this._ensureModel(cm);modelsBuilt++;}
        else{cm=this.carModels.find(q=>q.g&&q.n<q.mesh.instanceMatrix.count&&!q.m.service);if(!cm)continue;}
      }
      if(cm.n>=cm.mesh.instanceMatrix.count)continue;
      const last=a._visualCar,yaw=Math.atan2(a.hx||0,-(a.hz??-1)),move=last?Math.hypot(a.x-last.x,a.z-last.z):0;
      const signed=last?(a.x-last.x)*(a.hx||0)+(a.z-last.z)*(a.hz??-1):0;
      const turn=last?Math.atan2(Math.sin(yaw-last.yaw),Math.cos(yaw-last.yaw)):0,plausible=move<12&&dt>0;
      a._visualCar={x:a.x,y:a.y,z:a.z,yaw};
      if(plausible&&move>.005&&!a.dead&&!a.body?.asleep)a.wheelRoll=((a.wheelRoll??0)-signed/cm.m.wheel)%(Math.PI*2);
      const steer=a.driven?(a.visualSteer??0):plausible&&move>.035?Math.max(-.58,Math.min(.58,Math.atan2(turn*2.7,move))):0;
      a.wheelSteer=(a.wheelSteer??0)+(steer-(a.wheelSteer??0))*Math.min(1,dt*8);
      const slope=last&&plausible&&move>.07&&!a.detached?Math.max(-.20,Math.min(.20,Math.atan2(a.y-last.y,move))):0;
      a.visualPitch=(a.visualPitch??0)+(slope-(a.visualPitch??0))*Math.min(1,dt*4);
      const bank=a.driven?(a.visualBank??0):Math.max(-.13,Math.min(.13,(a.wheelSteer??0)*Math.min(.55,(a.speed??0)*.021)));
      e.set(a.body?.pitch??(a.driven?a.drivePitch??0:a.visualPitch),-yaw,a.body?.roll??bank);q.setFromEuler(e);
      p.set(0,-.75,0).applyQuaternion(q).add(this._anchor.set(a.x,a.y,a.z));m.compose(p,q,s);
      const light=!a.scuffed&&!nearest.has(a),shell=a.scuffed?cm.dent:light?cm.far:cm.mesh,trim=a.scuffed?cm.dentTrim:light?cm.farTrim:cm.trim,j=a.scuffed?cm.nDent++:light?cm.nLight++:cm.nIntact++;
      shell.setMatrixAt(j,m);trim.setMatrixAt(j,m);
      if(a.dead)c.setHex(0x1a1a1a);else if(a.scuffed)c.setHex(a.car.paint).multiplyScalar(.58);else if(a.frozenT>0)c.setHex(0xa9d8f0);else c.setHex(a.car.paint);
      shell.setColorAt(j,c);cm.n++;
      if(nearest.has(a)){
        for(const w of cm.g.wheelSockets){
          this._j.makeTranslation(w.x,w.y,w.z);
          if(w.front)this._r.makeRotationY(-(a.wheelSteer??0));else this._r.identity();
          this._wr.makeRotationX(a.wheelRoll??0);
          this._j.multiply(this._r).multiply(this._wr).premultiply(m);
          cm.wheelUnit.setMatrixAt(cm.nNear++,this._j);
        }
        if(!a.dead&&!a.frozenT){
          const braking=a.driven?!!a.braking:(a.speed??0)>.4&&(a.target??0)<(a.speed??0)-.3||((a.stopT??0)>0);
          for(const lamp of cm.g.lights){
            if(lamps>=this.carLampMesh.instanceMatrix.count||(!night&&(lamp.kind==='front'||!braking)))continue;
            this._j.makeScale(lamp.w*.8,lamp.h*.7,.02);this._j.setPosition(lamp.x,lamp.y,lamp.z);this._j.premultiply(m);
            this.carLampMesh.setMatrixAt(lamps,this._j);
            this.carLampMesh.setColorAt(lamps++,c.setHex(lamp.kind==='front'?0xfff1ce:braking?0xff3228:0xae231a));
          }
        }
      }else cm.wheels.setMatrixAt(cm.nFar++,m);
      if(a.service==='police'&&!a.dead&&!a.detached&&lights<22){
        for(const [x,color] of [[-.33,0xb64447],[.33,0x3976c2]]){
          this._j.makeTranslation(x,1.90,-.15).premultiply(m);
          this.signalMesh.setMatrixAt(lights,this._j);this.signalMesh.setColorAt(lights++,c.setHex(color));
        }
      }
    }
    for(const cm of this.carModels){
      if(!cm.g)continue;
      cm.mesh.count=cm.trim.count=cm.nIntact;cm.dent.count=cm.dentTrim.count=cm.nDent;cm.far.count=cm.farTrim.count=cm.nLight;
      cm.wheels.count=cm.nFar;cm.wheelUnit.count=cm.nNear;
      for(const m of [cm.mesh,cm.dent,cm.trim,cm.dentTrim,cm.far,cm.farTrim,cm.wheels,cm.wheelUnit]){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;}
    }
    this.signalMesh.count=lights;this.signalMesh.instanceMatrix.needsUpdate=true;if(this.signalMesh.instanceColor)this.signalMesh.instanceColor.needsUpdate=true;
    this.carLampMesh.count=lamps;this.carLampMesh.instanceMatrix.needsUpdate=true;if(this.carLampMesh.instanceColor)this.carLampMesh.instanceColor.needsUpdate=true;
    let k = 0, near = 0, far = 0; const PP = this.pedParts, [close, light] = this.people, reach = LIGHT ? 14 : LOW_POWER ? 20 : 34;
    const AV = this.avatars, eye = this.view; AV?.begin();
    for (const a of T.peds) {
      if (near + far + k + (AV?.drawn ?? 0) >= this.maxPeds) break;
      const age = a.citizen?.age ?? 0; if (!a.look || a.lookAge !== age) { a.look = lookOf(a.id, age); a.lookAge = age; }
      const look = a.look, run = a.panicT > 0; const face = this._person(a, look), size = face ? 1.735 * look.scale / face.tall : 1; if (a.rag) { if (face) { const [F, o] = this._limpFrames(a.rag, size); if (AV.putLimp(face, a, F, o, size)) continue; } if (k < 64) this._drawRag(a, k++, look); continue; }
      const v = a.dead || a.frozenT > 0 ? 0 : a.speed ?? 0, want = v > 0.2 ? Math.min(1, 0.45 + v * 0.42) : 0; a.stride = (a.stride ?? want) + (want - (a.stride ?? want)) * Math.min(1, dt * 6); a.step = ((a.step ?? a.phase ?? a.id) + v * dt * (run ? 3.1 : 5.6) / look.scale) % 6283.18; // feet keep pace with the ground
      e.set(0, -Math.atan2(a.hx, -a.hz), 0); q.setFromEuler(e); p.set(a.x, a.y, a.z);
      if (face) {
        const dx = a.x - hero.x, dz = a.z - hero.z, d = Math.hypot(dx, dz); if (eye && d > 12 && (a.x - eye.x) * eye.dx + (a.z - eye.z) * eye.dz < -4) continue; // well behind the camera
        s.setScalar(size); m.compose(p, q, s); s.set(1, 1, 1); if (AV.put(face, a, m, { v, scale: size, dt, lod: d < (LOW_POWER ? 9 : 16) ? 0 : d < (LOW_POWER ? 30 : 48) ? 1 : 2, still: a.dead || a.frozenT > 0, tint: a.frozenT > 0 ? FROST : null, chat: a.talkT > 0 ? 'talk' : '' })) continue;
      }
      s.setScalar(look.scale); m.compose(p, q, s); s.set(1, 1, 1);
      const tint = a.frozenT > 0 ? 0xa9d8f0 : 0, L = a.suspect ? (a.darkLook ??= { ...look, top: 0x17171b, coat: 0x17171b, bottom: 0x1d1d22, flags: (look.flags & ~7) | 5 }) : look;
      if (near < this.nearCap && Math.hypot(a.x - hero.x, a.z - hero.z) < reach) close.put(near++, m, L, a.step, a.stride, run ? 1 : 0, tint); else light.put(far++, m, L, a.step, a.stride, run ? 1 : 0, tint);
    }
    close.done(near); light.done(far); AV?.end(this.visible);
    for (const mesh of Object.values(PP)) { mesh.count = k; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; }
    let th = 0; // threat machines (drones, rogue mech) come straight from their physics bodies
    for (const b of this.physics.bodies) {
      if (b.kind !== 'threat' || b.hp <= 0 || th >= 40 || b.data?.hidden) continue; // villains draw themselves (world/villainview.js)
      const mech = b.data?.mech, w = mech ? b.r * 1.5 : b.r * 1.6, h = mech ? b.r * 3.2 : b.r * 0.9;
      e.set(0, mech ? 0 : performance.now() * 0.004 + b.data.phase, 0); q.setFromEuler(e); p.set(b.x, b.y - (mech ? b.r * 0.4 : 0), b.z); s.set(w, h, w); m.compose(p, q, s); s.set(1, 1, 1);
      this.threatMesh.setMatrixAt(th, m); c.setHex(b.data?.color ?? 0x802020); this.threatMesh.setColorAt(th, c); th++;
    }
    let db = 0; const now = performance.now() * 0.001; // rubble: tumble while moving, settle, and clear away after half a minute
    for (const b of this.physics.bodies) {
      if (b.kind !== 'debris') continue;
      b.born ??= now; if (now - b.born > 30) { b.dead = true; continue; }
      if (db >= 160) continue;
      b.spin = (b.spin ?? b.id * 1.7) + Math.hypot(b.vx, b.vz) * 0.02;
      e.set(b.spin, b.spin * 0.7, b.id); q.setFromEuler(e); p.set(b.x, b.y, b.z); s.setScalar(b.r * 0.7); m.compose(p, q, s); s.set(1, 1, 1);
      this.debrisMesh.setMatrixAt(db++, m);
    }
    for (let i = this.physics.bodies.length - 1; i >= 0; i--) if (this.physics.bodies[i].dead && this.physics.bodies[i].kind === 'debris') this.physics.remove(this.physics.bodies[i]);
    this.debrisMesh.count = db; this.debrisMesh.instanceMatrix.needsUpdate = true;
    this.threatMesh.count = th; this.threatMesh.instanceMatrix.needsUpdate = true; if (this.threatMesh.instanceColor) this.threatMesh.instanceColor.needsUpdate = true;
    this._syncVisibility();
  }
}
