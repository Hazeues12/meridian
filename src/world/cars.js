// Own-brand cars. Original in-world names and generic vehicle silhouettes; no real badges or copied identity.
// Bodies are a side profile extruded across the car's width, plus windows, lights and four wheels, built once per model and
// drawn instanced. Vertex colours mark which parts take the paint (white) and which stay dark (glass, tyres).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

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
  north:{pickup:2.1,suv:1.4,sedan:1.05,van:.85,hatch:.7,cityvan:.3},
  latin:{pickup:1.10,sedan:1.37,bus:2.0,taxi:1.65,hatch:2.7,cityvan:1.0},
  europe:{van:1.65,sedan:1.3,pickup:.22,taxi:1.10,bus:1.55,hatch:3.2,cityvan:1.4},
  africa:{van:2.1,pickup:1.6,bus:1.7,sedan:.93,hatch:2.1,cityvan:1.0},
  asia:{van:1.60,taxi:1.7,bus:1.9,pickup:.45,sedan:1.3,hatch:3.5,cityvan:2.6},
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

const GLASS = [0.06, 0.08, 0.1];
/** Wheel axle positions along the car (from the front bumper). */
export const axlesOf = (m) => (m.bus ? [1.9, m.L - 3.0] : m.truck ? [1.35, m.L - 1.6] : [m.L * 0.19, m.L * 0.81]);

/** One model's geometry: { body, wheels }, centred on the car, wheels on y = 0, facing -z. Body takes the paint; wheels never do. */
export function buildCarGeometry(m) {
  const r = m.wheel, arch = r * 1.18, wy = r * Math.cos(Math.PI / 12), axles = axlesOf(m);
  const yb = m.profile[0][1];
  // side profile: across the top from the front bumper to the rear, then back along the bottom with an arch over each wheel
  const shape = new THREE.Shape();
  m.profile.forEach(([z, y], k) => (k ? shape.lineTo(z, y) : shape.moveTo(z, y)));
  for (const az of [...axles].reverse()) { shape.lineTo(az + arch, yb); shape.absarc(az, wy, arch, Math.asin(Math.min(1, (yb - wy) / arch)), Math.PI - Math.asin(Math.min(1, (yb - wy) / arch)), false); }
  shape.lineTo(0, yb);
  const bev = Math.min(0.09, m.w * 0.04);
  const body = new THREE.ExtrudeGeometry(shape, { depth: m.w - 2 * bev, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 2, curveSegments: 6 });
  body.rotateY(-Math.PI / 2); body.translate(m.w / 2 - bev, 0, -m.L / 2); // profile x -> z (front bumper at -L/2), extrusion -> x, centred
  const parts = [colored(body, [1, 1, 1])];
  // side glass shaped like the roofline: the profile above the belt line, inset a little
  const top = Math.max(...m.profile.map((p) => p[1])), belt = m.bus ? 1.15 : m.truck ? 1.55 : yb + (top - yb) * 0.55;
  const [g0, g1] = m.glass, win = new THREE.Shape(), pts = [];
  const yAt = (z) => { for (let k = 0; k + 1 < m.profile.length; k++) { const [za, ya] = m.profile[k], [zb, yc] = m.profile[k + 1]; if (z >= Math.min(za, zb) && z <= Math.max(za, zb) && za !== zb) return ya + (yc - ya) * ((z - za) / (zb - za)); } return top; };
  for (let k = 0; k <= 12; k++) { const z = g0 + ((g1 - g0) * k) / 12; pts.push([z, Math.min(yAt(z), m.truck ? 2.5 : 9) - 0.07]); }
  win.moveTo(g0 + 0.05, belt); pts.forEach(([z, y]) => win.lineTo(z, Math.max(belt + 0.05, y))); win.lineTo(g1 - 0.05, belt);
  for (const sx of [-1, 1]) {
    const wg = new THREE.ShapeGeometry(win); wg.rotateY(-Math.PI / 2 * sx); wg.translate(sx * (m.w / 2 + 0.012), 0, sx > 0 ? -m.L / 2 : -m.L / 2);
    if (sx < 0) { wg.scale(1, 1, -1); wg.translate(0, 0, -m.L); } // mirror so both sides read front-to-back
    parts.push(colored(wg, GLASS));
  }
  if (!m.bus) { // windscreen and rear window lie on the sloped parts of the roofline, just proud of the body
    const hw = m.w / 2 - 0.12;
    for (let k = 0; k + 1 < m.profile.length; k++) {
      const [za, ya] = m.profile[k], [zb, yb2] = m.profile[k + 1];
      const rising = yb2 > ya + 0.25 && zb > za, falling = ya > yb2 + 0.25 && zb > za;
      if (!(rising || falling) || Math.min(ya, yb2) < belt - 0.35 || Math.max(ya, yb2) > (m.truck ? 2.7 : 9)) continue;
      if (rising && za > m.L * 0.6) continue; // the truck's box face is not glass
      const lo = rising ? [za, ya] : [zb, yb2], hi = rising ? [zb, yb2] : [za, ya];
      const y0 = Math.max(lo[1], belt) + 0.04, y1 = hi[1] - 0.06, t0 = (y0 - lo[1]) / (hi[1] - lo[1]), t1 = (y1 - lo[1]) / (hi[1] - lo[1]);
      const z0 = lo[0] + (hi[0] - lo[0]) * t0, z1 = lo[0] + (hi[0] - lo[0]) * t1;
      const dz = z1 - z0, dy = y1 - y0, L = Math.hypot(dz, dy), nz = (rising ? -dy : dy) / L * 0.015, ny = Math.abs(dz) / L * 0.015;
      const P = (x, y, z) => [x, y + ny, z - m.L / 2 + nz];
      const q = [P(-hw, y0, z0), P(hw, y0, z0), P(hw, y1, z1), P(-hw, y1, z1)];
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3], ...q[0], ...q[2], ...q[1], ...q[0], ...q[3], ...q[2]]), 3));
      g.computeVertexNormals(); parts.push(colored(g, GLASS));
    }
  }
  if (m.bus) { const band = new THREE.BoxGeometry(m.w + 0.03, 1.0, m.L * 0.9); band.translate(0, 1.85, 0.1); parts.push(colored(band, GLASS)); }
  // lights, mirrors, roof sign
  for (const sx of [-1, 1]) {
    const hl = new THREE.BoxGeometry(0.36, 0.11, 0.05); hl.translate(sx * (m.w / 2 - 0.32), m.profile[1][1] - 0.14, -m.L / 2 - 0.02); parts.push(colored(hl, [1.7, 1.65, 1.4]));
    const tl = new THREE.BoxGeometry(0.32, 0.13, 0.05); tl.translate(sx * (m.w / 2 - 0.28), m.profile[m.profile.length - 2][1] - 0.22, m.L / 2 + 0.02); parts.push(colored(tl, [1.3, 0.1, 0.08]));
    if (!m.bus) { const mi = new THREE.BoxGeometry(0.18, 0.1, 0.12); mi.translate(sx * (m.w / 2 + 0.08), belt + 0.06, g0 - m.L / 2 + 0.15); parts.push(colored(mi, [1, 1, 1])); }
  }
  if(m.service==='police'){
    const bar=new THREE.BoxGeometry(m.w*.74,.15,.32);
    bar.translate(0,top+.07,-.15);parts.push(colored(bar,[.16,.23,.32]));
  }
  if (m.roofSign) { const sg = new THREE.BoxGeometry(0.7, 0.18, 0.28); sg.translate(0, top + 0.09, 0.3); parts.push(colored(sg, [1.4, 1.35, 1.2])); }
  const bodyG = mergeGeometries(parts); bodyG.computeVertexNormals();
  // wheels: dark tyres with a silver rim on the outside face
  const wparts = [];
  for (const az of axles) for (const sx of [-1, 1]) {
    const ty = new THREE.CylinderGeometry(r, r, 0.27, 14); ty.rotateZ(Math.PI / 2); ty.translate(sx * (m.w / 2 - 0.1), wy, az - m.L / 2); wparts.push(colored(ty, [0.05, 0.05, 0.055]));
    const rim = new THREE.CylinderGeometry(r * 0.62, r * 0.62, 0.02, 10); rim.rotateZ(Math.PI / 2); rim.translate(sx * (m.w / 2 + 0.035), wy, az - m.L / 2); wparts.push(colored(rim, [0.72, 0.73, 0.75]));
  }
  const wheelG = mergeGeometries(wparts); wheelG.computeVertexNormals();
  return { body: bodyG, wheels: wheelG };
}
