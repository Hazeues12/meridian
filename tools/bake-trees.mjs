// Grows the game's trees with EZ-Tree (MIT, Daniel Greenheck) and packs them small: node tools/bake-trees.mjs
// Each tree is scaled to one unit tall. Wood is a mesh; leaves are clump cards kept as a centre, two directions and a size (see src/world/tree-kit.js).
import { build } from 'esbuild'; import fs from 'node:fs'; import * as THREE from 'three';
const el = () => ({ addEventListener() {}, removeEventListener() {}, setAttribute() {}, style: {} }); globalThis.document = { createElementNS: el, createElement: el };
await build({ entryPoints: ['node_modules/@dgreenheck/ez-tree/src/lib/index.js'], bundle: true, format: 'esm', outfile: 'node_modules/.cache/ez.mjs', external: ['three'], logLevel: 'error', plugins: [{ name: 'nopic', setup(b) { b.onLoad({ filter: /\.(png|jpg)$/ }, () => ({ contents: 'export default ""', loader: 'js' })); } }] });
const { Tree } = await import('../node_modules/.cache/ez.mjs');
// [name, preset, seed, changes, card size as a share of height, leaf cell]
const slim = { levels: 2, children: { 0: 8, 1: 4 }, sections: { 0: 5, 1: 2, 2: 1 }, segments: { 0: 5, 1: 3, 2: 3 } };
const LIST = [
  ['broad0', 'Oak Medium', 35729, { ...slim, start: { 1: 0.34, 2: 0.2 }, length: { 0: 30, 1: 21, 2: 11 }, radius: { 0: 1.5, 1: 0.7, 2: 0.6 }, angle: { 1: 58, 2: 50 } }, 3, 0.23, 0],
  ['broad1', 'Ash Medium', 4120, { ...slim, children: { 0: 9, 1: 3 }, start: { 1: 0.3, 2: 0.15 }, length: { 0: 34, 1: 17, 2: 10 }, radius: { 0: 1.3, 1: 0.6, 2: 0.6 }, angle: { 1: 44, 2: 42 } }, 3, 0.22, 1],
  ['broad2', 'Aspen Medium', 77, { ...slim, children: { 0: 10, 1: 3 }, start: { 1: 0.26, 2: 0.25 }, length: { 0: 38, 1: 12, 2: 8 }, radius: { 0: 1.0, 1: 0.55, 2: 0.6 }, angle: { 1: 60, 2: 45 } }, 3, 0.18, 0],
  ['cherry0', 'Oak Small', 912, { ...slim, children: { 0: 7, 1: 5 }, start: { 1: 0.3, 2: 0.2 }, length: { 0: 17, 1: 18, 2: 10 }, radius: { 0: 1.3, 1: 0.6, 2: 0.55 }, angle: { 1: 62, 2: 48 } }, 3, 0.23, 1],
  ['gum0', 'Ash Large', 208, { ...slim, children: { 0: 6, 1: 3 }, start: { 1: 0.48, 2: 0.45 }, length: { 0: 42, 1: 17, 2: 9 }, radius: { 0: 1.2, 1: 0.6, 2: 0.6 }, angle: { 1: 40, 2: 45 } }, 3, 0.15, 1],
  ['pine0', 'Pine Medium', 13977, { levels: 1, children: { 0: 38 }, sections: { 0: 5, 1: 2 }, segments: { 0: 5, 1: 3 } }, 3, 0.17, 2],
  ['pine1', 'Pine Medium', 5521, { levels: 1, children: { 0: 32 }, sections: { 0: 5, 1: 2 }, segments: { 0: 5, 1: 3 } }, 3, 0.19, 2],
  ['brush0', 'Bush 1', 9, { levels: 1, children: { 0: 7 }, sections: { 0: 2, 1: 2 }, segments: { 0: 3, 1: 3 } }, 3, 0.5, 0],
];
const out = {}; const b64 = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');
for (const [name, preset, seed, ch, count, card, cell] of LIST) {
  const t = new Tree(); t.loadPreset(preset); const o = t.options; o.seed = seed; for (const k in ch) typeof ch[k] === 'object' ? Object.assign(o.branch[k], ch[k]) : (o.branch[k] = ch[k]); o.leaves.count = count; o.bark.textured = false; o.leaves.billboard = 'single'; o.leaves.sizeVariance = 0.25; t.generate();
  const P = t.branchesMesh.geometry.attributes.position.array, I = t.branchesMesh.geometry.index.array, L = t.leavesMesh.geometry.attributes.position.array; let H = 0; for (let i = 1; i < P.length; i += 3) H = Math.max(H, P[i]);
  const v = (i) => new THREE.Vector3(L[i], L[i + 1], L[i + 2]), leaf = []; for (let i = 0; i < L.length; i += 12) { const a = v(i), b = v(i + 3), c = v(i + 6), up = a.clone().sub(b), rt = c.clone().sub(b), s = up.length(); leaf.push([b.add(c).multiplyScalar(0.5).addScaledVector(up, cell === 2 ? 0 : 0.2), rt.normalize(), up.normalize(), s / o.leaves.size]); }
  for (const l of leaf) H = Math.max(H, l[0].y + card * H * 0.3); const K = 30000 / H * 0.98, c = (n) => Math.max(-32000, Math.min(32000, Math.round(n)));
  const pos = Int16Array.from(P, (n) => c(n * K)), idx = Uint16Array.from(I), lf = new Int16Array(leaf.length * 10); leaf.forEach(([p, r, u, s], i) => lf.set([p.x * K, p.y * K, p.z * K, r.x * 1000, r.y * 1000, r.z * 1000, u.x * 1000, u.y * 1000, u.z * 1000, s * card * 30000].map(c), i * 10));
  out[name] = { cell, wood: b64(pos), index: b64(idx), leaves: b64(lf) }; console.log(name, 'wood tris', idx.length / 3, 'cards', leaf.length, 'bytes', JSON.stringify(out[name]).length);
}
fs.writeFileSync('src/data/tree-shapes.js', "// Trees grown by tools/bake-trees.mjs with EZ-Tree (MIT, Daniel Greenheck), one unit tall: wood mesh and leaf cards, 16-bit.\nexport const TREE_SHAPES = " + JSON.stringify(out) + ';\n');
