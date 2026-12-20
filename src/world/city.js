// Streaming real-city renderer: one cell per loaded map tile (z14, about 1.5-2.4 km across), with buildings, roads, water and parks.
// Tiles arrive from WorldStream (network or the baked New York pack); cells build incrementally under a per-frame time budget so flying never hitches.
import * as THREE from 'three';
import { applyCurvature } from './terrain.js';
import { buildBuildings, buildRibbons, buildFlatPolys, roadYFor } from './citygeo.js';
import earcut from 'earcut';

const STOREY = 3.4, MAX_INTERIORS = 4;

import { LOW_POWER } from '../core/device.js';
export const NEAR = LOW_POWER ? 1300 : 2200, FAR = LOW_POWER ? 4000 : 7000; // detail-0 radius / outer load radius (meters); phones load far less

const WINDOWS_VERT_DECL = 'varying vec3 vWPos;';
export const MAX_HOLES = 24;
const WINDOWS_FRAG_DECL = `varying vec3 vWPos; uniform float uNight; uniform vec4 uXray; uniform vec4 uHoles[${MAX_HOLES}];
float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }`;
const WINDOWS_FRAG_BODY = `
{
  { // holes the hero punched through walls: cut them out, scorch the rim
    float rim = 0.0;
    for (int k = 0; k < ${MAX_HOLES}; k++) { vec4 hh = uHoles[k]; if (hh.w <= 0.0) continue; float d = length(vWPos - hh.xyz) / hh.w; if (d < 1.0) discard; rim = max(rim, 1.0 - smoothstep(1.0, 1.5, d)); }
    diffuseColor.rgb *= 1.0 - 0.75 * rim;
  }
  { // walls right in front of the camera fade out instead of the camera jumping around them
    float cd = length(vWPos - cameraPosition);
    if (cd < 3.5) { float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); if (dither < 1.0 - cd / 3.5) discard; }
  }
  if (!gl_FrontFacing) diffuseColor.rgb = vec3(0.58, 0.56, 0.52); // the inside of an outer wall: plain plaster, no windows drawn on it
  if (uXray.w > 0.0) { // x-ray vision: screen-door dither away everything near the hero
    float xd = length(vWPos - uXray.xyz);
    if (xd < uXray.w) {
      float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      if (dither < (1.0 - xd / uXray.w) * 0.92 + 0.06) discard;
    }
  }
  vec3 wn = normalize(inverseTransformDirection(normal, viewMatrix));
  float wall = gl_FrontFacing ? 1.0 - smoothstep(0.35, 0.6, abs(wn.y)) : 0.0; // windows and rooms only on the outside
  if (wall > 0.0) {
    vec3 tng = normalize(vec3(-wn.z, 0.0, wn.x));
    vec2 cell = vec2(dot(vWPos, tng) / 3.6, vWPos.y / 3.4);
    vec2 f = fract(cell), id = floor(cell);
    float win = step(0.16, f.x) * step(f.x, 0.84) * step(0.2, f.y) * step(f.y, 0.8);
    float aa = 1.0 - smoothstep(0.12, 0.42, max(fwidth(cell.x), fwidth(cell.y)));
    win = mix(0.5, win, aa);
    float seed = h21(id + floor(vWPos.xz * 0.02));
    vec3 glass = mix(vec3(0.10, 0.15, 0.21), vec3(0.24, 0.33, 0.42), seed);
    float camD = length(vWPos - cameraPosition), near = 1.0 - smoothstep(500.0, 2600.0, camD);
    vec3 lightCol = mix(vec3(1.0, 0.82, 0.5), vec3(0.75, 0.88, 1.0), fract(seed * 7.0));
    float isLit = step(0.52, seed);
    vec3 pane = glass, glow = lightCol;
    if (camD < 450.0 && win > 0.5) {
      // interior mapping: trace the view ray into a box-shaped room behind this window (3.6 m wide, 3.4 m tall, 4.5 m deep)
      vec3 V = normalize(vWPos - cameraPosition);
      vec3 d = vec3(dot(V, tng) / 3.6 / 0.68, V.y / 3.4 / 0.6, dot(V, -wn) / 4.5);
      if (d.z > 0.001) {
        vec2 w = vec2((f.x - 0.16) / 0.68, (f.y - 0.2) / 0.6);
        float tx = d.x > 0.0 ? (1.0 - w.x) / d.x : (d.x < 0.0 ? -w.x / d.x : 1e9);
        float ty = d.y > 0.0 ? (1.0 - w.y) / d.y : (d.y < 0.0 ? -w.y / d.y : 1e9);
        float tz = 1.0 / d.z, t = min(tx, min(ty, tz));
        vec3 hp = vec3(w, 0.0) + d * t;
        float r1 = h21(id * 1.7 + 3.1), r2 = h21(id * 2.3 + 9.4);
        vec3 wallC = mix(vec3(0.82, 0.78, 0.70), vec3(0.62, 0.68, 0.74), r1);
        vec3 floorC = mix(vec3(0.42, 0.30, 0.20), vec3(0.36, 0.37, 0.40), step(0.5, r2));
        vec3 room;
        if (t == tz) { room = wallC * 0.85; if (hp.y < 0.32 && abs(hp.x - 0.5) < 0.28 + 0.15 * r2) room = vec3(0.22, 0.18, 0.15); } // back wall, often a desk or sofa
        else if (t == ty) room = d.y < 0.0 ? floorC : vec3(0.9, 0.9, 0.88);                                                         // floor / ceiling
        else room = wallC * 0.95;                                                                                                   // side walls
        room *= 1.0 - 0.45 * clamp(t * d.z, 0.0, 1.0); // deeper is darker
        float fres = pow(1.0 - clamp(dot(-V, wn), 0.0, 1.0), 3.0);
        pane = mix(room * (0.55 + 0.45 * isLit * uNight), glass * 1.6, 0.25 + 0.6 * fres); // the room, behind a reflective pane
        float r3 = h21(id * 3.9 + 1.3); // blinds or curtains in about a third of windows, drawn part-way down
        if (r3 > 0.62 && w.y > 1.0 - (0.25 + 0.6 * fract(r3 * 13.0))) { vec3 bc = mix(vec3(0.86, 0.84, 0.78), vec3(0.55, 0.42, 0.33), step(0.85, r3)); pane = bc * (0.8 + 0.2 * step(0.5, fract(w.y * 18.0))); glow = bc * lightCol; }
        glow = room * lightCol * 1.3;
      }
    }
    diffuseColor.rgb = mix(diffuseColor.rgb, pane, win * wall * 0.85 * near);
    float lit = isLit * win * wall * uNight * (0.35 + 0.65 * near);
    totalEmissiveRadiance += glow * lit * 1.15;
  }
}`;

function buildingMaterial(night, xray, holes) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide }); // double-sided so a hole shows the inside, not the sky
  applyCurvature(m);
  const curv = m.onBeforeCompile;
  m.onBeforeCompile = (shader, r) => {
    curv(shader, r);
    shader.uniforms.uNight = night; shader.uniforms.uXray = xray; shader.uniforms.uHoles = holes;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n' + WINDOWS_VERT_DECL)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + WINDOWS_FRAG_DECL)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + WINDOWS_FRAG_BODY);
  };
  m.customProgramCacheKey = () => 'cityb';
  return m;
}

// Floor slabs inside a broken-into building: concrete on top, lighter ceiling below, cut away around the hero and the wall holes.
function interiorMaterial(holes, hero) {
  const m = new THREE.MeshLambertMaterial({ color: 0x8a847b, side: THREE.DoubleSide });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uHoles = holes; shader.uniforms.uHero = hero;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWPos; uniform vec3 uHero; uniform vec4 uHoles[${MAX_HOLES}];`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if (length(vWPos - uHero) < 4.0) discard; // never a slab across the hero's face
      for (int k = 0; k < ${MAX_HOLES}; k++) { vec4 hh = uHoles[k]; if (hh.w > 0.0 && length(vWPos - hh.xyz) < hh.w * 1.4) discard; }
      if (!gl_FrontFacing) diffuseColor.rgb = vec3(0.86, 0.85, 0.82); // ceiling
      diffuseColor.rgb *= 0.75 + 0.25 * fract(sin(dot(floor(vWPos.xz / 1.2), vec2(12.9898, 78.233))) * 43758.5453); // floor tiles`);
  };
  m.customProgramCacheKey = () => 'interior';
  return m;
}

function flatMaterial() {
  return applyCurvature(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
}

function concat(parts) {
  let nv = 0, ni = 0, nr = 0;
  for (const p of parts) { nv += p.pos.length; ni += p.idx ? p.idx.length : 0; nr += p.ranges ? p.ranges.length : 0; }
  const pos = new Float32Array(nv), col = new Uint8Array(nv), idx = new Uint32Array(ni), ranges = new Uint32Array(nr);
  let vo = 0, io = 0, ro = 0;
  for (const p of parts) {
    pos.set(p.pos, vo); col.set(p.col, vo);
    if (p.idx) { for (let k = 0; k < p.idx.length; k++) idx[io + k] = p.idx[k] + vo / 3; }
    if (p.ranges) { for (let k = 0; k < p.ranges.length; k += 2) { ranges[ro + k] = p.ranges[k] + io; ranges[ro + k + 1] = p.ranges[k + 1]; } ro += p.ranges.length; }
    vo += p.pos.length; io += p.idx ? p.idx.length : 0;
  }
  return { pos, col, idx, ranges };
}

export class City {
  constructor(scene, index, groundAt, nightUniform) {
    this.scene = scene; this.index = index; this.groundAt = groundAt;
    this.group = new THREE.Group(); scene.add(this.group);
    this.xray = { value: new THREE.Vector4(0, 0, 0, 0) }; // xyz = centre, w = radius (0 = off)
    this.holes = { value: Array.from({ length: MAX_HOLES }, () => new THREE.Vector4(0, 0, 0, 0)) }; this.holeN = 0;
    this.matB = buildingMaterial(nightUniform, this.xray, this.holes);
    this.matF = flatMaterial();
    this.hero = { value: new THREE.Vector3(0, -1e6, 0) };
    this.matI = interiorMaterial(this.holes, this.hero);
    this.interiors = new Map(); // building id -> mesh of real floor slabs (buildings the hero broke into)
    this.recs = new Map();  // tile key -> {key, tile, blk, b:{x0,z0,x1,z1,cx,cz,r}, segs, roadY, cell, task}
    this.active = true;
    this.stats = { cells: 0, tris: 0 };
  }

  setVisible(v) { this.group.visible = v; this.active = v; }

  /** A tile's data is indexed and ready to draw. b: its local bounds. */
  addTile(key, tile, blk, b) {
    const a = tile.arrays, segs = [];
    for (let p = 0; p + 1 < a.r_vstart.length; p++) for (let v = a.r_vstart[p]; v + 1 < a.r_vstart[p + 1]; v++) segs.push(v);
    const rec = { key, tile, blk, b, segs, roadY: roadYFor(a, this.groundAt), cell: null, task: null };
    this.removeTile(key);
    this.recs.set(key, rec);
    return rec;
  }
  removeTile(key) { const r = this.recs.get(key); if (!r) return; this._dropCell(r); r.task = null; this.recs.delete(key); }
  clear() { for (const i of [...this.interiors.keys()]) this._dropInterior(i); for (const k of [...this.recs.keys()]) this.removeTile(k); for (const v of this.holes.value) v.set(0, 0, 0, 0); this.holeN = 0; }
  /** Give building i real floors (one slab per 3.4 m storey), so breaking in means flying between storeys, not into an empty shell. */
  showInterior(i) {
    const I = this.index;
    if (this.interiors.has(i) || !I.valid[i]) return;
    const o = I.vo[i], n = I.vn[i], ring = [];
    for (let k = 0; k < n; k++) ring.push(I.xz[2 * (o + k)], I.xz[2 * (o + k) + 1]);
    const tri = earcut(ring, null, 2); if (!tri.length) return;
    const levels = Math.max(0, Math.min(160, Math.floor((I.top[i] - I.base[i] - 1) / STOREY)));
    const pos = new Float32Array(tri.length * 3 * levels), cx = (I.bb[4 * i] + I.bb[4 * i + 2]) / 2, cz = (I.bb[4 * i + 1] + I.bb[4 * i + 3]) / 2;
    let q = 0;
    for (let L = 1; L <= levels; L++) {
      const y = I.base[i] + L * STOREY;
      for (let t = 0; t < tri.length; t += 3) for (const k of [tri[t], tri[t + 2], tri[t + 1]]) { pos[q++] = ring[2 * k] - cx; pos[q++] = y; pos[q++] = ring[2 * k + 1] - cz; }
    }
    if (!levels) return;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, this.matI); m.position.set(cx, 0, cz); m.matrixAutoUpdate = false; m.updateMatrix(); m.frustumCulled = false;
    this.group.add(m); this.interiors.set(i, m);
    if (this.interiors.size > MAX_INTERIORS) { const [first] = this.interiors.keys(); this._dropInterior(first); }
  }
  _dropInterior(i) { const m = this.interiors.get(i); if (!m) return; this.group.remove(m); m.geometry.dispose(); this.interiors.delete(i); }
  /** Keep interiors in step with the world: drop them when their building falls or its tile unloads. */
  tickInteriors(hx, hy, hz) {
    this.hero.value.set(hx, hy, hz);
    for (const i of [...this.interiors.keys()]) if (!this.index.alive[i] || !this.index.valid[i]) this._dropInterior(i);
  }

  /** Punch a round hole (radius r) at a point on a wall. The oldest hole closes when there are more than MAX_HOLES. */
  addHole(p, r) { this.holes.value[this.holeN++ % MAX_HOLES].set(p[0], p[1], p[2], r); }

  *_build(rec, detail) {
    const { cx, cz, x0, z0, x1, z1, r } = rec.b, a = rec.tile.arrays, I = this.index;
    const all = []; for (let i = rec.blk.start; i < rec.blk.start + rec.blk.n; i++) if (I.valid[i]) all.push(i);
    const ids = detail === 0 ? all : all.filter((i) => { const b = 4 * i; return I.top[i] - I.bot[i] >= 36 || (I.bb[b + 2] - I.bb[b]) * (I.bb[b + 3] - I.bb[b + 1]) >= 1500; });
    const parts = [];
    for (let s = 0; s < ids.length; s += 350) { parts.push(buildBuildings(I, ids.slice(s, s + 350), { cx, cz })); yield; }
    const bgeo = parts.length ? concat(parts) : null;
    const group = new THREE.Group();
    const mk = (geo, mat, indexed) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(geo.pos, 3));
      g.setAttribute('color', new THREE.BufferAttribute(geo.col, 3, true));
      if (indexed) g.setIndex(new THREE.BufferAttribute(geo.idx, 1));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 150, 0), r);
      const m = new THREE.Mesh(g, mat);
      m.position.set(cx, 0, cz); m.matrixAutoUpdate = false; m.updateMatrix();
      group.add(m);
      return m;
    };
    const cell = { detail, group, ranges: null, slot: null, orig: null, bMesh: null };
    if (bgeo && bgeo.idx.length) { cell.bMesh = mk(bgeo, this.matB, true); cell.ranges = bgeo.ranges; cell.slot = new Map(ids.map((id, k) => [id, k])); }
    yield;
    if (rec.segs.length) { const rg = buildRibbons(a, rec.segs, { cx, cz, groundAt: this.groundAt, roadY: rec.roadY, detail }); if (rg.idx.length) mk(rg, this.matF, true).renderOrder = 1; }
    yield;
    const all2 = (prefix) => { const n = a[prefix + '_poly'].length - 1, o = []; for (let k = 0; k < n; k++) o.push(k); return o; };
    const pw = all2('p');
    if (pw.length) { const pg = buildFlatPolys(a, 'p', pw, { cx, cz, x0, z0, x1, z1, groundAt: this.groundAt, lift: 0.1, maxEdge: detail === 0 ? 40 : 110, flat: false }); if (pg.pos.length) mk(pg, this.matF, false); }
    yield;
    const ww = all2('w'); // draped, not flat: lakes and rivers inland sit well above sea level
    if (ww.length) { const wg = buildFlatPolys(a, 'w', ww, { cx, cz, x0, z0, x1, z1, groundAt: this.groundAt, lift: 0.13, maxEdge: detail === 0 ? 60 : 160, flat: false }); if (wg.pos.length) mk(wg, this.matF, false); }
    return cell;
  }

  _dropCell(rec) {
    const c = rec.cell; if (!c) return;
    this.group.remove(c.group);
    c.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    rec.cell = null;
  }

  /** Build or refresh cells around (hx,hz) within the time budget. Returns the number of cells still being built. */
  update(hx, hz, budgetMs = 6) {
    if (!this.active) return 0;
    const t0 = performance.now();
    const work = [];
    for (const rec of this.recs.values()) {
      const d = Math.hypot(rec.b.cx - hx, rec.b.cz - hz) - rec.b.r * 0.5;
      if (d > FAR + 1500) { if (rec.cell) this._dropCell(rec); rec.task = null; continue; }
      if (d > FAR) continue;
      let detail = d < NEAR ? 0 : 1;
      const cur = rec.cell;
      if (cur) { if (cur.detail === 0 && d < NEAR + 600) detail = 0; if (cur.detail === 1 && d > NEAR - 300) detail = 1; }
      if (cur && cur.detail === detail) { rec.task = null; continue; }
      if (!rec.task || rec.task.detail !== detail) rec.task = { gen: this._build(rec, detail), detail };
      work.push({ rec, d });
    }
    work.sort((a, b) => a.d - b.d);
    for (const { rec } of work) {
      for (;;) {
        const r2 = rec.task.gen.next();
        if (r2.done) {
          this._dropCell(rec);
          rec.cell = r2.value; this.group.add(rec.cell.group); rec.task = null;
          for (const id of rec.cell.slot ? rec.cell.slot.keys() : []) if (!this.index.alive[id]) this._hideIn(rec.cell, id);
          break;
        }
        if (performance.now() - t0 > budgetMs) return work.length;
      }
    }
    let pending = 0; for (const r of this.recs.values()) if (r.task) pending++;
    return pending;
  }

  /** Build everything near (hx,hz) now (teleport / tests). */
  flush(hx, hz) { let n = 1, g = 0; while (n && g++ < 400) n = this.update(hx, hz, 1e9); }

  _recOf(i) { for (const r of this.recs.values()) if (i >= r.blk.start && i < r.blk.start + r.blk.n) return r; return null; }
  _hideIn(cell, i) {
    const k = cell.slot?.get(i);
    if (k === undefined) return;
    const idx = cell.bMesh.geometry.index;
    if (!cell.orig) cell.orig = idx.array.slice();
    const s = cell.ranges[2 * k], n = cell.ranges[2 * k + 1];
    idx.array.fill(0, s, s + n); idx.needsUpdate = true;
  }
  /** Remove a building's mesh (its index range is collapsed to degenerate triangles). */
  hide(i) { this.index.kill(i); const c = this._recOf(i)?.cell; if (c) this._hideIn(c, i); }
  show(i) {
    this.index.revive(i);
    const c = this._recOf(i)?.cell; const k = c?.slot?.get(i);
    if (k === undefined || !c.orig) return;
    const idx = c.bMesh.geometry.index;
    idx.array.set(c.orig.subarray(c.ranges[2 * k], c.ranges[2 * k] + c.ranges[2 * k + 1]), c.ranges[2 * k]); idx.needsUpdate = true;
  }
}
