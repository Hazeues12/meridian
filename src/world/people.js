// Low-poly people for the crowds: torso, head, two arms and two legs as separate instanced parts, so limbs can swing.
// Each part's origin is its joint (shoulder or hip), which makes the swing a plain rotation. Clothing and skin come from instance colours.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const hash = (n) => { const s = Math.sin(n * 91.7 + 17.3) * 43758.5453; return s - Math.floor(s); };
const pick = (list, r) => list[Math.floor(r * list.length) % list.length];

// A broad range of real skin tones, and everyday clothes
export const SKIN = [0xf1c9a5, 0xe0ac86, 0xc68a62, 0xa86c45, 0x8d5532, 0x6b3e25, 0x4a2a19, 0xf3d2b8];
const TOPS = [0xe8e6e1, 0x1d1f24, 0x2c4a7a, 0x8f2b2b, 0x3f6b46, 0x6e6e72, 0xc9b27a, 0x5b3f6e, 0xd77f3c, 0x9ab7d3, 0xb33b5a];
const BOTTOMS = [0x2a3448, 0x1a1a1e, 0x4b5160, 0xb7a685, 0x39404d, 0x5e4a3a];
const vc = (g, rgb) => { const n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.set(rgb, i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g.index ? g.toNonIndexed() : g; };

/** Part geometries, each with its joint at the origin. A person is about 1.72 m tall with feet at y = 0. */
export function buildPersonParts() {
  const torso = new THREE.CapsuleGeometry(0.17, 0.42, 3, 8); torso.scale(1, 1, 0.65); torso.translate(0, 1.2, 0);
  const hips = new THREE.SphereGeometry(0.16, 8, 6); hips.scale(1.05, 0.6, 0.7); hips.translate(0, 0.93, 0);
  const body = mergeGeometries([vc(torso, [1, 1, 1]), vc(hips, [0.55, 0.55, 0.6])]);
  const headS = new THREE.SphereGeometry(0.105, 10, 8); headS.scale(0.95, 1.12, 1.02); headS.translate(0, 1.6, 0);
  const hair = new THREE.SphereGeometry(0.11, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5); hair.translate(0, 1.615, 0.012);
  const neck = new THREE.CylinderGeometry(0.045, 0.05, 0.1, 6); neck.translate(0, 1.48, 0);
  const head = mergeGeometries([vc(headS, [1, 1, 1]), vc(hair, [0.18, 0.13, 0.1]), vc(neck, [1, 1, 1])]); // hair is darkened skin colour: always reads as hair
  const arm = new THREE.CapsuleGeometry(0.048, 0.5, 2, 6); arm.translate(0, -0.3, 0); const hand = new THREE.SphereGeometry(0.05, 6, 4); hand.translate(0, -0.6, 0);
  const armG = mergeGeometries([vc(arm, [1, 1, 1]), vc(hand, [0.95, 0.78, 0.66])]);
  const leg = new THREE.CapsuleGeometry(0.068, 0.72, 2, 6); leg.translate(0, -0.42, 0); const shoe = new THREE.BoxGeometry(0.1, 0.07, 0.24); shoe.translate(0, -0.85, -0.04);
  const legG = mergeGeometries([vc(leg, [1, 1, 1]), vc(shoe, [0.12, 0.12, 0.13])]);
  for (const g of [body, head, armG, legG]) g.computeVertexNormals();
  return { body, head, arm: armG, leg: legG, shoulder: [0.23, 1.42], hip: [0.09, 0.9] };
}

/** Deterministic look for a pedestrian id: clothes, skin, height. */
export function lookOf(id) {
  return { top: pick(TOPS, hash(id)), bottom: pick(BOTTOMS, hash(id + 0.31)), skin: pick(SKIN, hash(id + 0.77)), scale: 0.9 + hash(id + 0.13) * 0.18 };
}
