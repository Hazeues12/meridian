// The inside of the car you are driving, for the driver's-seat view: dashboard with gauges, steering wheel that turns with
// your steering, seats, centre console, door cards, pillars and roof frame. Sized from the car model (width and length).
import * as THREE from 'three';

export function cabinPlacement(model={},width=1.85){
 const id=model.id??'',s=width/1.85;
 const big=model.truck||model.bus||id==='relief';
 const tall=big ? .48 : ['suv','pickup','patrol'].includes(id) ? .22 : ['van','minibus','cityvan'].includes(id) ? .12 : 0;
 const forward=big?Math.max(0,(model.L??6)/2-1.55):id==='van'||id==='minibus'?Math.max(0,(model.L??5)/2-1.8):0;
 return {s,tall,forward};
}

export class CarInterior {
  constructor(scene) {
    this.group = new THREE.Group(); this.group.visible = false; scene.add(this.group);
    const mat = (c, r = 0.8) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: 0.05 });
    const dark = mat(0x1d1f23), trim = mat(0x34373d), seatM = mat(0x2a2c31, 0.95), glow = new THREE.MeshBasicMaterial({ color: 0x9fd8ff });
    const box = (w, h, d, m, x, y, z, rx = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.x = rx; this.group.add(o); return o; };
    // car frame: x right, y up, z backward (forward is -z); the driver sits on the left
    this.dash = box(1.5, 0.22, 0.5, dark, 0, 0.95, -0.95, -0.25);
    box(1.52, 0.06, 0.25, trim, 0, 1.07, -1.15);                       // top of the dash under the windscreen
    this.gauges=[box(0.42, 0.14, 0.04, mat(0x0b0c0e, 0.4), -0.37, 1.02, -0.74, -0.35)]; // instrument cluster
    for (const x of [-0.47, -0.27]) { const g = new THREE.Mesh(new THREE.RingGeometry(0.035, 0.05, 20), glow); g.position.set(x, 1.03, -0.715); g.rotation.x = -0.35; this.group.add(g); this.gauges.push(g); } // speedo and rev counter rings
    this.needles=[];
    for(const x of [-.47,-.27]){
      const pivot=new THREE.Group();pivot.position.set(x,1.03,-.706);pivot.rotation.x=-.35;
      const n=new THREE.Mesh(new THREE.BoxGeometry(.007,.040,.008),new THREE.MeshBasicMaterial({color:0xff7944}));
      n.position.y=.018;pivot.add(n);this.group.add(pivot);this.needles.push(pivot);
    }
    box(0.22, 0.3, 0.6, trim, 0, 0.62, -0.35);                         // centre console
    box(0.18, 0.12, 0.02, mat(0x101418, 0.3), 0, 0.95, -0.72, -0.4);     // infotainment screen
    this.wheel = new THREE.Group(); this.wheel.position.set(-0.37, 0.98, -0.6); this.wheel.rotation.x = -0.45; this.group.add(this.wheel);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.018, 8, 28), dark); this.wheel.add(rim);
    for (const a of [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3]) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.02), trim); s.position.set(Math.cos(a - Math.PI / 2) * 0.08, Math.sin(a - Math.PI / 2) * 0.08, 0); s.rotation.z = a - Math.PI / 2; this.wheel.add(s); }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 12), trim); hub.rotation.x = Math.PI / 2; this.wheel.add(hub);
    for (const x of [-0.37, 0.37]) { box(0.5, 0.12, 0.5, seatM, x, 0.45, 0.05); box(0.5, 0.65, 0.12, seatM, x, 0.78, 0.33, 0.12); box(0.26, 0.18, 0.1, seatM, x, 1.2, 0.38, 0.1); } // seats and headrests
    box(1.4, 0.1, 0.5, seatM, 0, 0.45, 1.1); box(1.4, 0.55, 0.12, seatM, 0, 0.75, 1.35, 0.1); // back bench
    for (const s of [-1, 1]) {
      box(0.06, 0.5, 1.9, trim, s * 0.78, 0.72, 0.1);                   // door cards
      const ap = box(0.06, 0.06, 0.75, dark, s * 0.72, 1.28, -0.85, 0.85); // A-pillars, raked like a windscreen
      box(0.06, 0.06, 1.7, dark, s * 0.7, 1.45, 0.25);                  // roof rails
      box(0.05, 0.42, 0.06, dark, s * 0.72, 1.22, 0.35);                // B-pillars
      void ap;
    }
    box(1.44, 0.04, 1.9, mat(0x3b3e44, 0.95), 0, 1.5, 0.25);           // headliner
    box(0.2, 0.05, 0.08, dark, 0, 1.43, -0.55);                        // mirror
    this.paint = new THREE.MeshStandardMaterial({ color: 0x888888, roughness: 0.3, metalness: 0.5 });
    box(1.7, 0.06, 1.35, this.paint, 0, 0.98, -1.95, 0.08);             // bonnet, sloping down to the nose
    for (const s of [-1, 1]) box(0.08, 0.2, 1.35, this.paint, s * 0.86, 0.9, -1.95);   // wings
    box(1.5, 0.05, 0.08, dark, 0, 1.5, -1.0);                          // top of the windscreen frame
  }

  /** Place it on the car (x, ground y, z, yaw, steer), scaled to the model's width (m). */
  update(v,width=1.85,paint=null,side=-1,model={id:v.model}) {
    if (paint != null) this.paint.color.setHex(paint);
    const g=this.group,{s,tall,forward}=cabinPlacement(model,width),hx=Math.sin(v.yaw),hz=-Math.cos(v.yaw);
    g.position.set(v.x+hx*forward,v.y+tall,v.z+hz*forward);g.rotation.set(0,-v.yaw,0);g.scale.setScalar(s);
    this.wheel.position.x=.37*side;
    for(let i=0;i<this.gauges.length;i++)this.gauges[i].position.x=(i===0?.37:i===1?.47:.27)*side;
    for(let i=0;i<this.needles.length;i++){
      const needle=this.needles[i];needle.position.x=(i===0?.47:.27)*side;
      const speed=Math.abs(v.v??0),ratio=i===0?speed/Math.max(1,v.spec?.top??55):Math.min(1,speed/24+(v.skid??0)*.15);
      needle.rotation.z=2.25-4.5*Math.max(0,Math.min(1,ratio));
    }
    this.wheel.rotation.z = -v.steer * 7; // a steering ratio of about 14:1 with the wheel's own lock
  }
  /** Where the driver's eyes are, and where they look. */
  eye(v,width=1.85,side=-1,model={id:v.model}) {
    const {s,tall,forward}=cabinPlacement(model,width), hx = Math.sin(v.yaw), hz = -Math.cos(v.yaw), rx = Math.cos(v.yaw), rz = Math.sin(v.yaw);
    return { p: [v.x + rx * 0.37 * s * side + hx*(forward-.08), v.y+tall+1.2*s, v.z + rz * 0.37 * s * side+hz*(forward-.08)], look: [v.x+hx*(20+forward), v.y+tall+.9, v.z+hz*(20+forward)] };
  }
}
