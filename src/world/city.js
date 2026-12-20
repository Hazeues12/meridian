// Streaming real-city renderer: one cell per loaded map tile (z14, about 1.5-2.4 km across), with buildings, roads, water and parks.
// Tiles arrive from WorldStream (network or the baked New York pack); cells build incrementally under a per-frame time budget so flying never hitches.
import * as THREE from 'three';
import { applyCurvature } from './terrain.js';
import { buildBuildings, buildRibbons, buildFlatPolys, roadYFor } from './citygeo.js';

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
  if (!gl_FrontFacing) diffuseColor.rgb *= 0.28; // the inside of a wall, seen through a hole
  if (uXray.w > 0.0) { // x-ray vision: screen-door dither away everything near the hero
    float xd = length(vWPos - uXray.xyz);
    if (xd < uXray.w) {
      float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      if (dither < (1.0 - xd / uXray.w) * 0.92 + 0.06) discard;
    }
  }
  vec3 wn = normalize(inverseTransformDirection(normal, viewMatrix));
  float wall = 1.0 - smoothstep(0.35, 0.6, abs(wn.y));
  if (wall > 0.0) {
    vec3 tng = normalize(vec3(-wn.z, 0.0, wn.x));
    vec2 cell = vec2(dot(vWPos, tng) / 3.6, vWPos.y / 3.4);
    vec2 f = fract(cell), id = floor(cell);
    float win = step(0.16, f.x) * step(f.x, 0.84) * step(0.2, f.y) * step(f.y, 0.8);
    float aa = 1.0 - smoothstep(0.12, 0.42, max(fwidth(cell.x), fwidth(cell.y)));
    win = mix(0.5, win, aa);
    float seed = h21(id + floor(vWPos.xz * 0.02));
    vec3 glass = mix(vec3(0.10, 0.15, 0.21), vec3(0.24, 0.33, 0.42), seed);
    float near = 1.0 - smoothstep(500.0, 2600.0, length(vWPos - cameraPosition));
    diffuseColor.rgb = mix(diffuseColor.rgb, glass, win * wall * 0.78 * near);
    float lit = step(0.52, seed) * win * wall * uNight * (0.35 + 0.65 * near);
    totalEmissiveRadiance += mix(vec3(1.0, 0.82, 0.5), vec3(0.75, 0.88, 1.0), fract(seed * 7.0)) * lit * 1.15;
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
  clear() { for (const k of [...this.recs.keys()]) this.removeTile(k); for (const v of this.holes.value) v.set(0, 0, 0, 0); this.holeN = 0; }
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
