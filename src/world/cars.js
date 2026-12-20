// Own-brand cars. Every make and model here is invented, so nothing is anyone's trademark.
// Bodies are a side profile extruded across the car's width, plus windows, lights and four wheels, built once per model and
// drawn instanced. Vertex colours mark which parts take the paint (white) and which stay dark (glass, tyres).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// profile: [z, y] points from the front bumper to the rear, along the top, in metres (z forward is negative, as in the game: cars face -z)
export const CAR_MODELS = [
  { id: 'sedan', brand: 'Corvane', model: 'Aria', w: 1.84, L: 4.75, wheel: 0.34, weight: 34,
    profile: [[0, 0.32], [0, 0.72], [0.95, 0.86], [1.75, 0.92], [2.45, 1.42], [3.45, 1.44], [4.15, 0.98], [4.75, 0.9], [4.75, 0.32]], glass: [1.85, 4.05] },
  { id: 'suv', brand: 'Ridgeway', model: 'Summit', w: 1.96, L: 4.85, wheel: 0.38, weight: 26,
    profile: [[0, 0.42], [0, 0.95], [0.85, 1.1], [1.45, 1.18], [1.95, 1.74], [4.55, 1.76], [4.85, 1.52], [4.85, 0.42]], glass: [1.6, 4.65] },
  { id: 'pickup', brand: 'Halvorsen', model: 'Trailhand', w: 2.0, L: 5.6, wheel: 0.4, weight: 14,
    profile: [[0, 0.45], [0, 1.0], [1.15, 1.16], [1.75, 1.2], [2.2, 1.86], [3.35, 1.88], [3.5, 1.2], [5.6, 1.2], [5.6, 0.45]], glass: [1.85, 3.4] },
  { id: 'van', brand: 'Kestrel', model: 'Courier', w: 2.0, L: 5.4, wheel: 0.36, weight: 9,
    profile: [[0, 0.38], [0, 1.0], [0.55, 1.25], [1.15, 2.28], [5.4, 2.32], [5.4, 0.38]], glass: [0.7, 1.7] },
  { id: 'taxi', brand: 'Sunline', model: 'Cab', w: 1.84, L: 4.75, wheel: 0.34, weight: 9, paint: 0xf2c12e,
    profile: [[0, 0.32], [0, 0.72], [0.95, 0.86], [1.75, 0.92], [2.45, 1.42], [3.45, 1.44], [4.15, 0.98], [4.75, 0.9], [4.75, 0.32]], glass: [1.85, 4.05], roofSign: true },
  { id: 'bus', brand: 'Metrolux', model: 'City 40', w: 2.55, L: 12.2, wheel: 0.5, weight: 3, paint: 0x2f6fb3, mainRoadsOnly: true,
    profile: [[0, 0.45], [0, 2.9], [0.3, 3.05], [12.2, 3.05], [12.2, 0.45]], glass: [0.15, 11.9], bus: true },
];
export const ARMORED = { id: 'armored', brand: 'Bastion', model: 'Vault', w: 2.3, L: 6.2, wheel: 0.45, paint: 0x5b6148,
  profile: [[0, 0.5], [0, 1.3], [0.7, 1.5], [1.2, 2.5], [6.2, 2.55], [6.2, 0.5]], glass: [0.8, 1.15] };

// how common each paint colour is on American roads (white, black, grey, silver lead by a wide margin)
const PAINT = [[0xeeeeea, 25], [0x16181d, 21], [0x6d7075, 18], [0xb9bcc0, 10], [0x9b2423, 9], [0x234a86, 9], [0x5b4636, 3], [0x2f5a3c, 2], [0xc98a27, 2], [0x7a1f4f, 1]];
const pickW = (list, r, wOf) => { let t = 0; for (const x of list) t += wOf(x); let v = r * t; for (const x of list) { v -= wOf(x); if (v <= 0) return x; } return list[0]; };
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

/** Deterministic model and paint for a traffic agent (id), given the class of road it is on. */
export function pickCar(id, roadClass = 5) {
  const ok = CAR_MODELS.filter((m) => !m.mainRoadsOnly || roadClass <= 2);
  const m = pickW(ok, hash(id), (x) => x.weight);
  return { model: m, paint: m.paint ?? pickW(PAINT, hash(id + 0.5), (x) => x[1])[0] };
}
export const carName = (m) => `${m.brand} ${m.model}`;

function colored(geo, rgb) {
  const n = geo.attributes.position.count, c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { c[3 * i] = rgb[0]; c[3 * i + 1] = rgb[1]; c[3 * i + 2] = rgb[2]; }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  if (geo.index) geo = geo.toNonIndexed();
  geo.deleteAttribute('uv');
  return geo;
}

/** One model's geometry: centred on the car, wheels on y = 0, facing -z. */
export function buildCarGeometry(m) {
  const shape = new THREE.Shape(m.profile.map(([z, y]) => new THREE.Vector2(z, y)));
  const body = new THREE.ExtrudeGeometry(shape, { depth: m.w, bevelEnabled: false, curveSegments: 1 });
  body.rotateY(-Math.PI / 2); body.translate(m.w / 2, 0, -m.L / 2); // profile x -> z (front bumper at -L/2), extrusion -> x, centred
  const parts = [colored(body, [1, 1, 1])];
  // side windows: a dark band along the greenhouse, just proud of the body on both sides
  const [g0, g1] = m.glass, top = Math.max(...m.profile.map((p) => p[1]));
  const gH = m.bus ? 1.15 : Math.max(0.35, (top - 0.95) * 0.78), gY = m.bus ? 1.55 : top - gH / 2 - 0.08;
  for (const sx of [-1, 1]) { const gl = new THREE.BoxGeometry(0.02, gH, g1 - g0); gl.translate(sx * (m.w / 2 + 0.01), gY + (m.bus ? 0.5 : 0), g0 + (g1 - g0) / 2 - m.L / 2); parts.push(colored(gl, [0.09, 0.11, 0.14])); }
  if (!m.bus) { // windscreen and rear window as thin dark slabs across the car
    const ws = new THREE.BoxGeometry(m.w * 0.86, gH * 0.9, 0.04); ws.translate(0, gY, g0 - m.L / 2 + 0.12); parts.push(colored(ws, [0.09, 0.11, 0.14]));
  }
  // lights
  for (const sx of [-1, 1]) {
    const hl = new THREE.BoxGeometry(0.38, 0.12, 0.04); hl.translate(sx * (m.w / 2 - 0.3), m.profile[1][1] - 0.12, -m.L / 2 - 0.02); parts.push(colored(hl, [1.6, 1.55, 1.3]));
    const tl = new THREE.BoxGeometry(0.34, 0.12, 0.04); tl.translate(sx * (m.w / 2 - 0.28), m.profile[m.profile.length - 2][1] - 0.18, m.L / 2 + 0.02); parts.push(colored(tl, [1.2, 0.12, 0.1]));
  }
  if (m.roofSign) { const sg = new THREE.BoxGeometry(0.7, 0.18, 0.28); sg.translate(0, top + 0.09, 0.3); parts.push(colored(sg, [1.4, 1.35, 1.2])); }
  // wheels: two axles, inset from the ends
  const r = m.wheel, axles = m.bus ? [1.9, m.L - 3.0] : [m.L * 0.2, m.L * 0.8];
  for (const az of axles) for (const sx of [-1, 1]) {
    const wh = new THREE.CylinderGeometry(r, r, 0.26, 10); wh.rotateZ(Math.PI / 2); wh.translate(sx * (m.w / 2 - 0.08), r * Math.cos(Math.PI / 10), az - m.L / 2); // a 10-sided wheel: its flat bottom sits on the road
    parts.push(colored(wh, [0.06, 0.06, 0.07]));
  }
  const g = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)));
  g.computeVertexNormals();
  return g;
}
