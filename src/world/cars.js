// Own-brand cars. Original in-world names and generic vehicle silhouettes; no real badges or copied identity.
// Bodies are smooth skins (carbody.js) shaped from each model's side profile, built once per model and
// drawn instanced. Vertex colours mark which parts take the paint (white) and which stay dark (glass, tyres).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { loftBody,indexed,GLASS,DARK,CHROME,TAIL,AMBER,carMaterials } from './carbody.js';
export { carMaterials };

// profile: [z, y] points from the front bumper to the rear, along the top, in metres (z forward is negative, as in the game: cars face -z)
export const CAR_MODELS = [
  { id: 'sedan', brand: 'Corvane', model: 'Glovebox GT', w: 1.84, L: 4.75, wheel: 0.34, weight: 34,
    profile: [[0, 0.32], [0, 0.72], [0.95, 0.86], [1.75, 0.92], [2.45, 1.42], [3.45, 1.44], [4.15, 0.98], [4.75, 0.9], [4.75, 0.32]], glass: [1.85, 4.05] },
  { id: 'suv', brand: 'Ridgeway', model: 'Curb Everest', w: 1.96, L: 4.85, wheel: 0.38, weight: 26,
    profile: [[0, 0.42], [0, 0.95], [0.85, 1.1], [1.45, 1.18], [1.95, 1.74], [4.55, 1.76], [4.85, 1.52], [4.85, 0.42]], glass: [1.6, 4.65] },
  { id: 'pickup', brand: 'Halvorsen', model: 'Load of It', w: 2.0, L: 5.6, wheel: 0.4, weight: 14,
    profile: [[0, 0.45], [0, 1.0], [1.15, 1.16], [1.75, 1.2], [2.2, 1.86], [3.35, 1.88], [3.5, 1.2], [5.6, 1.2], [5.6, 0.45]], glass: [1.85, 3.4] },
  { id: 'van', brand: 'Kestrel', model: 'Van Intended', w: 2.0, L: 5.4, wheel: 0.36, weight: 9,
    profile: [[0, 0.38], [0, 1.0], [0.55, 1.25], [1.15, 2.28], [5.4, 2.32], [5.4, 0.38]], glass: [0.7, 1.7] },
  { id: 'taxi', brand: 'Sunline', model: 'Be There-ish', w: 1.84, L: 4.75, wheel: 0.34, weight: 9, paint: 0xf2c12e,
    profile: [[0, 0.32], [0, 0.72], [0.95, 0.86], [1.75, 0.92], [2.45, 1.42], [3.45, 1.44], [4.15, 0.98], [4.75, 0.9], [4.75, 0.32]], glass: [1.85, 4.05], roofSign: true },
  { id:'hatch',brand:'Wren',model:'Pocketline',w:1.68,L:3.85,wheel:.30,weight:6,
    profile:[[0,.31],[0,.70],[.55,.80],[1.05,.92],[1.57,1.47],[3.2,1.48],[3.85,.88],[3.85,.31]],glass:[1.15,3.4] },
  { id:'cityvan',brand:'Bento',model:'Parcelgo',w:1.49,L:3.40,wheel:.27,weight:3,
    profile:[[0,.30],[0,.72],[.32,.82],[.65,1.65],[3.1,1.68],[3.4,1.52],[3.4,.30]],glass:[.5,3.1] },
  { id:'coupe',brand:'Aureline',model:'Slipstream',w:1.91,L:4.39,wheel:.34,weight:3,
    profile:[[0,.29],[0,.61],[.74,.72],[1.45,.86],[2.02,1.20],[2.85,1.24],[3.56,.91],[4.39,.78],[4.39,.29]],glass:[1.51,3.49] },
  { id:'wagon',brand:'Fieldwell',model:'Wayfarer',w:1.82,L:4.67,wheel:.33,weight:4,
    profile:[[0,.32],[0,.72],[.88,.89],[1.38,.96],[1.91,1.50],[4.25,1.51],[4.67,1.25],[4.67,.32]],glass:[1.46,4.44] },
  { id:'minibus',brand:'Mercurial',model:'Hopalong',w:1.94,L:5.25,wheel:.36,weight:4,
    profile:[[0,.37],[0,.93],[.44,1.12],[.90,2.08],[4.99,2.12],[5.25,1.96],[5.25,.37]],glass:[.70,4.97] },
  { id: 'truck', brand: 'Haulmark', model: 'Haul of Fame', w: 2.45, L: 8.4, wheel: 0.48, weight: 2, paint: 0xf1f0ec, mainRoadsOnly: true,
    profile: [[0, 0.55], [0, 1.45], [0.55, 1.6], [1.05, 2.55], [2.3, 2.6], [2.45, 2.6], [2.45, 3.6], [8.4, 3.6], [8.4, 0.55]], glass: [0.7, 2.2], truck: true },
  { id: 'bus', brand: 'Metrolux', model: 'Missed It', w: 2.55, L: 12.2, wheel: 0.5, weight: 3, paint: 0x2f6fb3, mainRoadsOnly: true,
    profile: [[0, 0.45], [0, 2.9], [0.3, 3.05], [12.2, 3.05], [12.2, 0.45]], glass: [0.15, 11.9], bus: true },
];
// Original game services. No real badges, unit markings, or operational data.
export const POLICE = { ...CAR_MODELS[1], id:'patrol', brand:'Meridian City', model:'Patrol', paint:0xeaf0f9, service:'police' };
export const RELIEF = { ...CAR_MODELS.find(m=>m.id==='truck'), id:'relief', brand:'Meridian Guard', model:'Relief truck', paint:0x858a66, service:'relief' };
export const ARMORED = { id: 'armored', brand: 'Bastion', model: 'Vault', w: 2.3, L: 6.2, wheel: 0.45, paint: 0x5b6148,
  profile: [[0, 0.5], [0, 1.3], [0.7, 1.5], [1.2, 2.5], [6.2, 2.55], [6.2, 0.5]], glass: [0.8, 1.15] };

// how common each paint colour is on American roads (white, black, grey, silver lead by a wide margin)
const PAINT = [[0xeeeeea, 25], [0x16181d, 21], [0x6d7075, 18], [0xb9bcc0, 10], [0x9b2423, 9], [0x234a86, 9], [0x5b4636, 3], [0x2f5a3c, 2], [0xc98a27, 2], [0x7a1f4f, 1]];
const pickW = (list, r, wOf) => { let t = 0; for (const x of list) t += wOf(x); let v = r * t; for (const x of list) { v -= wOf(x); if (v <= 0) return x; } return list[0]; };
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

/** Deterministic model and paint for a traffic agent (id), given the class of road it is on. */
const FLEETS={
  north:{pickup:2.1,suv:1.4,sedan:1.05,van:.85,hatch:.7,cityvan:.3,coupe:1.4,wagon:.8,minibus:.7},
  latin:{pickup:1.10,sedan:1.37,bus:2.0,taxi:1.65,hatch:2.7,cityvan:1.0},
  europe:{van:1.65,sedan:1.3,pickup:.22,taxi:1.10,bus:1.55,hatch:3.2,cityvan:1.4,coupe:1.3,wagon:2.8,minibus:1.7},
  africa:{van:2.1,pickup:1.6,bus:1.7,sedan:.93,hatch:2.1,cityvan:1.0,minibus:4.4,coupe:.25},
  asia:{van:1.60,taxi:1.7,bus:1.9,pickup:.45,sedan:1.3,hatch:3.5,cityvan:2.6,minibus:2.8,wagon:1.3},
  pacific:{pickup:1.35,suv:1.5,sedan:.85},
};
const TAXI_PAINT={north:0xf2c12e,latin:0xe0bd55,europe:0x282d37,asia:0x556a91,africa:0xe2d9cb,pacific:0xe5d6bf};
// Fictional paint and fleet mixes, selected by gameplay region, not vehicle registration statistics.
export const SERVICE_PAINT={
 north:[0xeaf0f9,0x858a66],latin:[0x83a9b5,0x818363],europe:[0xbad0e6,0x849277],
 africa:[0xe0d9c4,0xa3976a],asia:[0x8c9aaa,0x79826b],pacific:[0xd6c985,0x868365],
};
export function pickCar(id, roadClass = 5, style = 'global', country=0) {
  const ok = CAR_MODELS.filter((m) => !m.mainRoadsOnly || roadClass <= 2);
  const m = pickW(ok, hash(id), x=>x.weight*(FLEETS[style]?.[x.id]??1)*(country===392?(x.id==='cityvan'?3.2:x.id==='hatch'?1.7:x.id==='pickup'?.35:1):country===356?(x.id==='hatch'?1.8:x.id==='cityvan'?1.5:1):1));
  return { model: m, paint: (m.id==='taxi'?TAXI_PAINT[style]:undefined) ?? m.paint ?? pickW(PAINT, hash(id + 0.5), (x) => x[1])[0] };
}
export const carName = (m) => `${m.brand} ${m.model}`;

function colored(geo, rgb) {
  const g = geo.index ? geo.toNonIndexed() : geo, n = g.attributes.position.count, c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { c[3 * i] = rgb[0]; c[3 * i + 1] = rgb[1]; c[3 * i + 2] = rgb[2]; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.deleteAttribute('uv'); g.deleteAttribute('uv1'); g.deleteAttribute('uv2');
  return g;
}

/** Wheel axle positions along the car (from the front bumper). */
export const axlesOf = (m) => (m.bus ? [1.9, m.L - 3.0] : m.truck ? [1.35, m.L - 1.6] : [m.L * 0.19, m.L * 0.81]);

export function wheelSocketsOf(m){
 const r=m.wheel,wy=r,a=axlesOf(m),zs=1;
 return a.flatMap((z,i)=>[-1,1].map(side=>({x:side*(m.w/2-.125),y:wy,z:(z-m.L/2)*zs,front:i===0,side})));
}
const built=new Map();
/** One set of shapes per model, shared by the traffic and the parked cars. */
export function carGeometry(m){let g=built.get(m);if(!g)built.set(m,(g=buildCarGeometry(m)));return g;}
/** The smooth body (carbody.js), its glass, lamps and fittings, four independent wheels, and a light copy for traffic further off. */
export function buildCarGeometry(m){
 const r=m.wheel,sockets=wheelSocketsOf(m),wy=sockets[0].y,axles=axlesOf(m),B=loftBody(m,axles,wy,0),F=loftBody(m,axles,wy,1),{lay,side,zz}=B;
 const flat=g=>{const q=g.index?g.toNonIndexed():g;for(const k of ['uv','uv1','uv2'])q.deleteAttribute(k);return q;};
 const box=(w,h,d,x,y,z,rgb)=>colored(new THREE.BoxGeometry(w,h,d).translate(x,y,z),rgb), ball=(w,h,d,x,y,z,rgb)=>colored(new THREE.SphereGeometry(.5,8,6).scale(w,h,d).translate(x,y,z),rgb);
 const paint=[flat(B.shell)],trim=[flat(B.trim)],far=[flat(F.shell)],farTrim=[flat(F.trim)],W=[1,1,1];
 // seams: a thin line that follows the curve of the side
 const seam=(z,y0,y1)=>{for(const s of [-1,1]){const n=4,p=[];for(let k=0;k<n;k++){const a=y0+(y1-y0)*k/n,b=y0+(y1-y0)*(k+1)/n,A=side(a,z)+.004,C=side(b,z)+.004,q=[[s*A,a,zz(z)-.006],[s*A,a,zz(z)+.006],[s*C,b,zz(z)+.006],[s*C,b,zz(z)-.006]];for(const i of [0,1,2,0,2,3])p.push(...q[i]);}
   const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.computeVertexNormals();trim.push(colored(g,DARK));}};
 const belt=z=>lay.belt(z),car=!m.bus&&!m.truck,rows=m.id==='coupe'||m.id==='pickup'||m.id==='van'?1:2,z0=lay.cowl[0]+.2,z1=m.id==='pickup'?lay.deck[0]-.06:rows===2?Math.min(lay.back[0]+.1,axles[1]-r*.55):lay.front[0]+(lay.back[0]-lay.front[0])*(m.id==='van'?.16:.86);
 const split=B.pillars[0]??(z0+z1)/2;
 if(car){const low=lay.sill+.09;for(const z of rows===2?[z0,split,z1]:[z0,z1])seam(z,low,belt(z)-.015);
  for(const z of rows===2?[split-.17,z1-.2]:[z1-.2])for(const s of [-1,1]){const y=belt(z)-.13;trim.push(box(.022,.028,.17,s*(side(y,z)+.012),y,zz(z),CHROME));}
  if(m.id!=='van'&&m.id!=='pickup')seam(Math.min(lay.cowl[0]-.02,1.6),belt(1)-.12,belt(1)-.02);}
 if(!m.bus)for(const s of [-1,1]){const z=lay.cowl[0]+(m.truck?.35:.3),y=belt(z)+(m.truck?.32:.075),x=s*(side(belt(z)-.02,z)+(m.truck?.08:.1));
  paint.push(ball(.2,m.truck?.34:.13,.12,x,y,zz(z),W));trim.push(box(.15,m.truck?.26:.085,.012,x,y,zz(z)+.052,CHROME),box(.11,.025,.05,x-s*.09,y-.05,zz(z),DARK));}
 const nose=zz(0),tail=m.L/2,f=B.ring(0),t=B.ring(lay.L);
 const plateY=(f[2][1]+f[3][1])/2;trim.push(box(m.w*.27,.09,.014,0,plateY,nose-.012,[.8,.81,.78]),box(m.w*.27,.09,.014,0,m.truck?.75:(t[3][1]+t[4][1])/2-.02,tail+.012,[.8,.81,.78]));
 trim.push(ball(.11,.075,.03,0,(f[4][1]+f[5][1])/2,nose-.012,CHROME)); // a plain oval, nobody's badge
 for(let k=1;k<4&&!m.bus;k++){const y=f[3][1]+(f[4][1]-f[3][1])*k/4;trim.push(box(f[3][0]*1.16,.012,.014,0,y,nose-.008,CHROME));}
 if(!m.bus&&!m.truck)for(const s of [-1,1])trim.push(box(.62,.012,.02,s*.3,belt(lay.cowl[0])+.045,zz(lay.cowl[0]+.04),DARK)); // wipers
 if(['suv','wagon','patrol'].includes(m.id))for(const s of [-1,1])trim.push(box(.035,.04,lay.back[0]-lay.front[0]-.3,s*(lay.W*.62),lay.top+.055,zz((lay.back[0]+lay.front[0])/2),CHROME));
 if(m.truck){const a=2.42,b=m.L,h=3.6,w=m.w,g=new THREE.BoxGeometry(w,h-1.0,b-a).translate(0,(h+1.0)/2,(a+b)/2-m.L/2);paint.push(colored(g,W));far.push(colored(g.clone(),W));
  for(const [G,n] of [[trim,1],[farTrim,0]]){G.push(box(.9,.24,b-1.2,0,.82,(1.2+b)/2-m.L/2,DARK));if(n){for(const s of [-1,1]){G.push(box(.03,.05,b-a,s*w/2,1.03,(a+b)/2-m.L/2,CHROME),box(.03,.05,b-a,s*w/2,h-.03,(a+b)/2-m.L/2,CHROME),box(.06,.3,1.9,s*(w/2-.08),.72,3.6-m.L/2,DARK));}G.push(box(.02,h-1.15,.012,0,(h+1)/2,tail+.006,DARK),box(w*.96,.12,.05,0,.62,tail-.02,DARK));}}
  for(const s of [-1,1])trim.push(box(.3,.14,.03,s*(w/2-.3),1.1,tail+.015,TAIL));}
 if(m.bus){for(const [z,s] of [[.78,1],[6.4,1]])trim.push(box(.03,2.1,1.1,s*(lay.W+.004),1.5,z-m.L/2,GLASS),box(.04,2.1,.05,s*(lay.W+.008),1.5,z-m.L/2,CHROME));paint.push(box(1.7,.24,3.2,0,3.16,2.2,W),box(1.6,.2,1.8,0,3.14,-3,W));trim.push(box(1.7,.3,.03,0,2.82,nose-.012,DARK),box(1.4,.19,.03,0,2.82,nose-.02,AMBER));}
 if(m.service==='police'){trim.push(box(m.w*.7,.1,.3,0,lay.top+.1,-.15,[.16,.23,.32]));for(const s of [-1,1])trim.push(box(.012,.26,1.5,s*(side(.75,2.4)+.008),.75,zz(2.4),[.05,.09,.22]));}
 if(m.roofSign){trim.push(box(.72,.17,.26,0,lay.top+.12,.3,[.94,.91,.84]));farTrim.push(box(.72,.17,.26,0,lay.top+.12,.3,[.94,.91,.84]));}
 const join=l=>indexed(mergeGeometries(l.map(flat))),shell=join(paint),trimG=join(trim),shellFar=join(far),trimFar=join(farTrim),body=mergeGeometries([shell,trimG]);
 const lights=B.lights.map(l=>({...l}));if(m.truck)for(const s of [-1,1])lights.push({x:s*(m.w/2-.3),y:1.1,z:tail+.035,w:.3,h:.14,kind:'rear'});
 // Wheels: a rounded tyre, a recessed alloy with five twin spokes, a disc behind it. Distant cars share a plain set of four.
 const tyre=(n)=>{const w=.115,p=[[r*.64,-w*.8],[r*.7,-w],[r*.93,-w],[r,-w*.66],[r,w*.66],[r*.93,w],[r*.7,w],[r*.64,w*.8]];return colored(new THREE.LatheGeometry(p.map(([x,y])=>new THREE.Vector2(x,y)),n).rotateZ(Math.PI/2),[.03,.03,.034]);};
 const parts=[tyre(20),colored(new THREE.CylinderGeometry(r*.655,r*.655,.12,20,1,true).rotateZ(Math.PI/2),[.3,.31,.33]),colored(new THREE.CylinderGeometry(r*.5,r*.5,.03,14).rotateZ(Math.PI/2),[.2,.2,.21])];
 for(const s of [-1,1]){const heavy=m.bus||m.truck;for(let i=0;i<5;i++)for(const o of heavy?[0]:[-.17,.17])parts.push(colored(new THREE.BoxGeometry(.022,r*.6,r*(heavy?.3:.1)).translate(s*.085,r*.34,0).rotateX(i*Math.PI*2/5+o),[.6,.62,.65]));
  parts.push(colored(new THREE.CylinderGeometry(r*.16,r*.19,.03,10).rotateZ(Math.PI/2).translate(s*.09,0,0),CHROME));}
 const unit=mergeGeometries(parts.map(flat));
 const farUnit=mergeGeometries([colored(new THREE.CylinderGeometry(r,r,.23,12).rotateZ(Math.PI/2),[.035,.035,.04]),colored(new THREE.CylinderGeometry(r*.6,r*.6,.236,12).rotateZ(Math.PI/2),[.17,.175,.19])].map(flat));
 const wheels=mergeGeometries(sockets.map(o=>farUnit.clone().translate(o.x,o.y,o.z)));
 return {body,shell,trim:trimG,shellFar,trimFar,wheels,wheelUnit:unit,wheelSockets:sockets,lights};
}
