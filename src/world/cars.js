// Own-brand cars. Original in-world names and generic vehicle silhouettes; no real badges or copied identity.
// Bodies are a side profile extruded across the car's width, plus windows, lights and four wheels, built once per model and
// drawn instanced. Vertex colours mark which parts take the paint (white) and which stay dark (glass, tyres).
import * as THREE from 'three';
import { mergeGeometries,mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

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

const GLASS = [0.08, 0.12, 0.16];
const DARK=[.065,.072,.085], CHROME=[.38,.42,.46];
/** Wheel axle positions along the car (from the front bumper). */
export const axlesOf = (m) => (m.bus ? [1.9, m.L - 3.0] : m.truck ? [1.35, m.L - 1.6] : [m.L * 0.19, m.L * 0.81]);

// Passenger vehicles narrow gradually over the beltline; commercial boxes retain
// their usable width. Changing the shell and windows together keeps surfaces flush.
export function sideWidth(m,y,z){
  const top=Math.max(...m.profile.map(p=>p[1])),base=m.profile[0][1];
  const commercial=m.bus||m.truck||m.id==='van'||m.id==='minibus'||m.id==='cityvan'||m.id==='armored';
  const belt=base+(top-base)*.53,t=Math.max(0,Math.min(1,(y-belt)/Math.max(.1,top-belt)));
  const end=Math.max(0,(Math.abs(z)-m.L*.39)/(m.L*.11));
  return m.w*.5*(1-(commercial?.035:.15)*t-(commercial?.025:.08)*Math.min(1,end));
}
function quad(points,rgb,reverse=false){
 const p=points,m=new THREE.BufferGeometry(),vertices=reverse?[p[0],p[2],p[1],p[0],p[3],p[2]]:[p[0],p[1],p[2],p[0],p[2],p[3]];
 m.setAttribute('position',new THREE.Float32BufferAttribute(vertices.flat(),3));m.computeVertexNormals();
 return colored(m,rgb);
}
function plate(w,h,d,x,y,z,rgb){const g=new THREE.BoxGeometry(w,h,d);g.translate(x,y,z);return colored(g,rgb);}
function yAt(m,z){
 for(let k=0;k<m.profile.length-1;k++){const [x,y]=m.profile[k],[xx,yy]=m.profile[k+1];if(z>=Math.min(x,xx)&&z<=Math.max(x,xx)&&x!==xx)return y+(yy-y)*(z-x)/(xx-x);}
 return Math.max(...m.profile.map(p=>p[1]));
}
export function wheelSocketsOf(m){
 const r=m.wheel,wy=r*Math.cos(Math.PI/14),a=axlesOf(m),zs=(m.L-.15)/m.L;
 return a.flatMap((z,i)=>[-1,1].map(side=>({x:side*(m.w/2-.10),y:wy,z:(z-m.L/2)*zs,front:i===0,side})));
}
/** Actual triangulated shell, neutral glass/trim and four independent wheel sockets.
 * The combined body/wheels remain available for offline previews and compatibility. */
export function buildCarGeometry(m){
 const r=m.wheel,arch=r*1.18,sockets=wheelSocketsOf(m),wy=sockets[0].y,axles=axlesOf(m),yb=m.profile[0][1],zs=(m.L-.15)/m.L;
 const shape=new THREE.Shape();
 m.profile.forEach(([z,y],k)=>k?shape.lineTo(z,y):shape.moveTo(z,y));
 for(const az of [...axles].reverse()){
   shape.lineTo(az+arch,yb);
   const theta=Math.asin(Math.max(-1,Math.min(1,(yb-wy)/arch)));
   shape.absarc(az,wy,arch,theta,Math.PI-theta,false);
 }
 shape.lineTo(0,yb);
 const bevel=Math.min(.085,m.w*.05);
 const raw=new THREE.ExtrudeGeometry(shape,{depth:m.w-2*bevel,bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel,bevelSegments:2,curveSegments:5});
 raw.rotateY(-Math.PI/2);raw.translate(m.w/2-bevel,0,-m.L/2);raw.scale(1,1,zs);
 const a=raw.attributes.position;
 for(let i=0;i<a.count;i++)a.setX(i,a.getX(i)*sideWidth(m,a.getY(i),a.getZ(i))/(m.w/2));
 raw.deleteAttribute('normal');raw.deleteAttribute('uv');const smoothed=mergeVertices(raw,1e-4);smoothed.computeVertexNormals();
 const shellParts=[colored(smoothed,[1,1,1])],trim=[],top=Math.max(...m.profile.map(p=>p[1])),belt=m.bus?1.22:m.truck?1.55:yb+(top-yb)*.53;
 const [g0,g1]=m.glass;
 const panes=m.bus?7:(m.id==='van'?1:m.id==='cityvan'||m.id==='minibus'?3:2);
 const border=.05;
 for(const side of [-1,1]){
   for(let k=0;k<panes;k++){
    const lo=g0+(g1-g0)*k/panes+border,hi=g0+(g1-g0)*(k+1)/panes-border;
    if(hi-lo<.08)continue;
    const roof=z=>Math.max(belt+.03,Math.min(yAt(m,z),m.truck?2.49:99)-.09);
    const p=(z,y)=>[side*(sideWidth(m,y,(z-m.L/2)*zs)+.018),y,(z-m.L/2)*zs];
    trim.push(quad([p(lo,belt),p(hi,belt),p(hi,roof(hi)),p(lo,roof(lo))],GLASS,side>0));
   }
   // A continuous rocker and individual door seam/handle details.
   trim.push(plate(.025,.055,m.L*.66,side*(sideWidth(m,yb+.10,0)+.013),yb+.10,0,DARK));
   const doorZ=(g0+g1)*.5-m.L*.5,doorY=(belt+yb)*.5;
   if(!m.truck&&!m.bus){
     trim.push(plate(.018,Math.max(.16,belt-yb-.13),.018,side*(sideWidth(m,doorY,doorZ)+.02),doorY,doorZ,DARK));
     trim.push(plate(.025,.035,.16,side*(sideWidth(m,belt-.12,doorZ-.22)+.02),belt-.12,doorZ-.22,CHROME));
     if(m.id!=='coupe'&&m.id!=='van')trim.push(plate(.025,.035,.16,side*(sideWidth(m,belt-.12,doorZ+.62)+.02),belt-.12,doorZ+.62,CHROME));
   }
   if(!m.bus){
     const x=side*(sideWidth(m,belt+.06,g0-m.L/2+.13)+.08);
     shellParts.push(plate(.18,.09,.13,x,belt+.06,g0-m.L/2+.13,[1,1,1]));
     trim.push(plate(.15,.075,.022,x,belt+.06,g0-m.L/2+.204,CHROME));
   }
 }
 // Windshields follow only real sloped panels. Quads face outward on both sides.
 if(!m.bus){
 for(let k=0;k<m.profile.length-1;k++){
   const [za,ya]=m.profile[k],[zb,yb2]=m.profile[k+1];
   const rising=yb2>ya+.18&&zb>za,falling=ya>yb2+.18&&zb>za;
   if(!(rising||falling)||Math.min(ya,yb2)<belt-.40||Math.max(ya,yb2)<belt+.08||(m.truck&&Math.max(za,zb)>2.35))continue;
   const lo=rising?[za,ya]:[zb,yb2],hi=rising?[zb,yb2]:[za,ya],dy=hi[1]-lo[1],dz=hi[0]-lo[0];
   const l=Math.max(lo[1]+.045,belt),h=hi[1]-.06;if(h-l<.06)continue;
   const p=(sign,y)=>{const z=(lo[0]+dz*(y-lo[1])/dy-m.L/2)*zs,L=Math.hypot(dy,dz),offset=bevel+.021;
      return [sign*Math.max(.12,sideWidth(m,y,z)-.095),y+Math.abs(dz)/L*offset,z+(rising?-1:1)*dy/L*offset];};
   trim.push(quad([p(-1,l),p(1,l),p(1,h),p(-1,h)],GLASS,rising));
 }
 }else{
   const h=m.bus?2.75:2.43, y=m.bus?1.35:1.7;
   trim.push(plate(m.w*.80,h-y,.022,0,(h+y)/2,-m.L/2-.035,GLASS));
 }
 // Front fascia, bumper inserts, fictional neutral number plates, lamp housings.
 const fy=Math.max(yb+.16,m.profile[1][1]-.14),ry=Math.max(yb+.16,m.profile[m.profile.length-2][1]-.22);
 const grilleY=Math.max(yb+.09,fy-.19);
 const nose=-m.L/2-.040,tail=m.L/2+.040;
 trim.push(plate(m.w*.53,.12,.035,0,grilleY,nose,DARK));
 for(let i=0;i<3;i++)trim.push(plate(m.w*.48,.017,.015,0,grilleY-.04+.04*i,nose-.024,CHROME));
 trim.push(plate(m.w*.83,.045,.045,0,yb+.045,nose+.018,DARK));
 trim.push(plate(m.w*.30,.075,.055,0,Math.max(yb+.095,grilleY-.10),nose-.024,[.76,.78,.76]));
 trim.push(plate(m.w*.30,.075,.045,0,Math.max(yb+.11,ry-.15),tail+.010,[.77,.78,.76]));
 const lights=[];
 for(const side of [-1,1]){
   const x=side*(m.w*.5-.28),lw=Math.min(.34,m.w*.23);
   trim.push(plate(lw,.12,.052,x,fy,nose,[.75,.78,.80]));
   trim.push(plate(lw,.13,.052,x,ry,tail,[.62,.055,.04]));
   lights.push({x,y:fy,z:nose-.032,w:lw,kind:'front'},{x,y:ry,z:tail+.032,w:lw,kind:'rear'});
 }
 if(m.service==='police')trim.push(plate(m.w*.74,.15,.32,0,top+.07,-.15,[.16,.23,.32]));
 if(m.roofSign)trim.push(plate(.7,.18,.28,0,top+.09,.3,[.94,.91,.84]));
 const shell=mergeGeometries(shellParts);
 const trimG=mergeGeometries(trim);trimG.computeVertexNormals();
 const body=mergeGeometries([shell,trimG]);
 // Single hub-centred wheel unit; spokes rotate independently. The old static
 // merged 4-wheel assembly is retained for distant LOD and test/export compatibility.
 const tire=new THREE.CylinderGeometry(r,r,.27,12);tire.rotateZ(Math.PI/2);
 const hub=new THREE.CylinderGeometry(r*.60,r*.60,.285,10);hub.rotateZ(Math.PI/2);
 const wheelParts=[colored(tire,[.04,.04,.048]),colored(hub,[.12,.14,.16])];
 for(const side of [-1,1]){
   const x=side*.148;
   for(let i=0;i<5;i++){const angle=i*Math.PI*2/5;
    const spoke=new THREE.BoxGeometry(.02,r*.50,.035);spoke.translate(x,r*.20,0);spoke.rotateX(angle);wheelParts.push(colored(spoke,[.65,.67,.70]));}
   const cap=new THREE.CylinderGeometry(r*.17,r*.17,.02,8);cap.rotateZ(Math.PI/2);cap.translate(x,0,0);wheelParts.push(colored(cap,CHROME));
 }
 const unit=mergeGeometries(wheelParts);unit.computeVertexNormals();
 // Low-cost static wheel for distant traffic, no spokes allocation or transform.
 const farUnit=mergeGeometries(wheelParts.slice(0,2));
 const wheels=mergeGeometries(sockets.map(o=>farUnit.clone().translate(o.x,o.y,o.z)));
 return {body,shell,trim:trimG,wheels,wheelUnit:unit,wheelSockets:sockets,lights};
}
