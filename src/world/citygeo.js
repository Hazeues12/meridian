import {roofingAt} from '../data/roofing.js';
import {relicAt, stoneTown, oldQuarter,houseHabit,habitWalls,wallsAt,roofsAt,wallOf,toLinear} from '../data/walls.js';
import {sourceLinearColor,roofColors,facadeColors,ROOF} from '../data/building-architecture.js';
import {roofHeightAt} from '../data/building-roofs.js';
import {signedArea} from '../data/building-rings.js';
import {markingCode} from '../data/road-local.js';
import {causewayLift} from './miami-causeways.js';
import { WATER } from '../data/water-types.js';
// Pure geometry builders for the city (typed arrays out, no THREE): buildings, road ribbons, draped polygons.
// All positions are written relative to a cell center (cx, cz) so Float32 stays precise far from the origin.
import earcut from 'earcut';
import { hiddenTo, nestOf } from '../sim/buildings.js';
import { rowPlan, rowColour, rowSeed, wallsOf, glassTower } from './row-plan.js';
import { planarGround,rectClip,surfaceTriangles,roofKernel,rectLine,ROAD_DRAW_ORDER,roadLift } from './surface-mesh.js';

export const CELL = 1024;
const ROAD_W = { 1: 16, 2: 11, 3: 9, 4: 7.5, 5: 6, 6: 4.5, 7: 3.6, 9: 1.9, 8: 2.8, 10: 12 };
const ROAD_C = { 1: [46, 46, 50], 2: [50, 50, 54], 3: [54, 54, 58], 4: [58, 58, 62], 5: [62, 62, 65], 6: [70, 70, 73], 7: [102, 88, 67], 9: [115, 101, 81], 8: [74, 66, 60], 10: [98, 84, 68] };
const PARK_C = [[64, 112, 52], [78, 128, 60], [38, 84, 44], [214, 196, 150]]; // park, grass, wood, sand
const WATER_C = [22, 74, 112];

const hash = (a) => { let h = (a | 0) * 2654435761 >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; h ^= h >>> 13; return (h >>> 0) / 4294967296; };

// ---------- 2D helpers ----------
/** Sutherland–Hodgman clip of a flat [x,z,...] ring to an axis-aligned window. */
export function clipRing(ring, x0, z0, x1, z1) {
  let pts = Array.from(ring);
  const pass = (inside, inter) => {
    const out = [];
    const n = pts.length / 2;
    for (let i = 0; i < n; i++) {
      const j = (i + n - 1) % n;
      const ax = pts[2 * j], az = pts[2 * j + 1], bx = pts[2 * i], bz = pts[2 * i + 1];
      const ia = inside(ax, az), ib = inside(bx, bz);
      if (ib) { if (!ia) out.push(...inter(ax, az, bx, bz)); out.push(bx, bz); } else if (ia) out.push(...inter(ax, az, bx, bz));
    }
    pts = out;
  };
  pass((x) => x >= x0, (ax, az, bx, bz) => [x0, az + ((bz - az) * (x0 - ax)) / (bx - ax)]);
  if (pts.length >= 6) pass((x) => x <= x1, (ax, az, bx, bz) => [x1, az + ((bz - az) * (x1 - ax)) / (bx - ax)]);
  if (pts.length >= 6) pass((x, z) => z >= z0, (ax, az, bx, bz) => [ax + ((bx - ax) * (z0 - az)) / (bz - az), z0]);
  if (pts.length >= 6) pass((x, z) => z <= z1, (ax, az, bx, bz) => [ax + ((bx - ax) * (z1 - az)) / (bz - az), z1]);
  return pts.length >= 6 ? pts : [];
}

/** Split triangles (6 floats each) at their longest edge until every edge <= maxEdge. */
export function tessellate(tris, maxEdge) { const s = tessellateSteps(tris, maxEdge); let r; do r = s.next(); while (!r.done); return r.value; }
/** Halve the longest edge until none is longer than maxEdge. Pauses now and then, for lakes the size of a county. */
export function* tessellateSteps(tris, maxEdge) {
  const m2 = maxEdge * maxEdge, S = Array.from(tris); let out = new Float32Array(Math.max(1024, tris.length * 4)), n = 0, tick = 0;
  while (S.length) {
    if (++tick % 3000 === 0) yield;
    const cz = S.pop(), cx = S.pop(), bz = S.pop(), bx = S.pop(), az = S.pop(), ax = S.pop(), p = (bx - ax) ** 2 + (bz - az) ** 2, q = (cx - bx) ** 2 + (cz - bz) ** 2, r = (ax - cx) ** 2 + (az - cz) ** 2;
    if (p >= q && p >= r) { if (p > m2) { const x = (ax + bx) / 2, z = (az + bz) / 2; S.push(ax, az, x, z, cx, cz, x, z, bx, bz, cx, cz); continue; } }
    else if (q >= r) { if (q > m2) { const x = (bx + cx) / 2, z = (bz + cz) / 2; S.push(bx, bz, x, z, ax, az, x, z, cx, cz, ax, az); continue; } }
    else if (r > m2) { const x = (cx + ax) / 2, z = (cz + az) / 2; S.push(cx, cz, x, z, bx, bz, x, z, ax, az, bx, bz); continue; }
    if (n + 6 > out.length) { const o = out; out = new Float32Array(o.length * 2); out.set(o); }
    out[n++] = ax; out[n++] = az; out[n++] = bx; out[n++] = bz; out[n++] = cx; out[n++] = cz;
  }
  return out.slice(0, n);
}

// ---------- buildings ----------
export function paletteColor(i, h, col) {
  if (col) {
    let r = (col >> 16) & 255, g = (col >> 8) & 255, b = col & 255;
    const l = (r + g + b) / 3; // tame extremes: pure white/black OSM tags look wrong under flat shading
    const k = l > 215 ? 215 / l : l < 55 ? 1 + (55 - l) / 55 : 1;
    return [Math.min(255, r * k), Math.min(255, g * k), Math.min(255, b * k)];
  }
  const u = hash(i * 3 + 1), v = hash(i * 7 + 5);
  const lerp = (a, b, t) => a.map((x, k) => x + (b[k] - x) * t);
  let p;
  if (h < 25) p = [[140, 78, 62], [118, 92, 76], [168, 148, 118], [140, 140, 138], [198, 188, 162]][(u * 5) | 0];
  else if (h < 90) p = [[158, 158, 162], [184, 168, 142], [128, 76, 64], [108, 134, 158], [172, 166, 156]][(u * 5) | 0];
  else p = [[96, 132, 168], [140, 152, 168], [56, 76, 102], [196, 188, 168], [110, 124, 138]][(u * 5) | 0];
  return lerp(p, [p[1], p[2], p[0]], v * 0.18);
}

const FACADE_LINEAR = Object.fromEntries(Object.entries(facadeColors).map(([k, c]) => [k, toLinear(c)]));
/** The colour of a building's walls: its own mapped colour or material first, then an audited district, then what walls are really like in that part of the world. */
/** One triangle, wound to face up and away from the building's middle. Drawing both windings would lay two faces in one plane, and they flicker. */
function outFace(pos, idx, ni, a, b, c, mx, mz) {
  const P = (k) => [pos[3 * k], pos[3 * k + 1], pos[3 * k + 2]], [A, B, C] = [P(a), P(b), P(c)], u = B.map((v, k) => v - A[k]), w = C.map((v, k) => v - A[k]), nx = u[1] * w[2] - u[2] * w[1], ny = u[2] * w[0] - u[0] * w[2], nz = u[0] * w[1] - u[1] * w[0], ox = (A[0] + B[0] + C[0]) / 3 - mx, oz = (A[2] + B[2] + C[2]) / 3 - mz, up = Math.abs(ny) > 1e-6 * Math.hypot(nx, ny, nz) ? ny : nx * ox + nz * oz;
  idx[ni] = a; idx[ni + 1] = up >= 0 ? b : c; idx[ni + 2] = up >= 0 ? c : b; return ni + 3;
}
/** An outline moved into the building's own solid, each edge by its own distance (0 where it leans on a neighbour). Null when the shape is too fine for it. */
export function insetRing(rr, d, solidLeft) {
  const m = rr.length / 2, out = new Array(2 * m), E = []; for (let j = 0; j < m; j++) { const k = (j + 1) % m, dx = rr[2 * k] - rr[2 * j], dz = rr[2 * k + 1] - rr[2 * j + 1], L = Math.hypot(dx, dz); if (L < 0.35) return null; const g = solidLeft ? 1 : -1; E.push([dx / L, dz / L, -dz / L * g, dx / L * g, d[j]]); }
  for (let j = 0; j < m; j++) { const a = E[(j + m - 1) % m], b = E[j], x = rr[2 * j], z = rr[2 * j + 1], cr = a[0] * b[1] - a[1] * b[0]; let px, pz;
    if (Math.abs(cr) < 0.09) { const q = Math.max(a[4], b[4]); px = x + b[2] * q; pz = z + b[3] * q; } else { const ax = x + a[2] * a[4], az = z + a[3] * a[4], bx = x + b[2] * b[4], bz = z + b[3] * b[4], t = ((bx - ax) * b[1] - (bz - az) * b[0]) / cr; px = ax + a[0] * t; pz = az + a[1] * t; }
    if (Math.hypot(px - x, pz - z) > 9) return null; out[2 * j] = px; out[2 * j + 1] = pz; }
  for (let j = 0; j < m; j++) { const k = (j + 1) % m; if ((out[2 * k] - out[2 * j]) * E[j][0] + (out[2 * k + 1] - out[2 * j + 1]) * E[j][1] < 0.25) return null; }
  return out;
}
/** Does another building stand against this spot at height y? Works on the live index and on the worker's bare copy of a tile. */
function leansOn(index, memo, self, x, z, y) {
  let C = memo.cells; if (!C) { C = memo.cells = new Map(); for (let i = 0; i < index.vn.length; i++) { if (!index.alive[i] || index.vn[i] < 3) continue; const b = 4 * i; for (let u = Math.floor(index.bb[b] / 48); u <= Math.floor(index.bb[b + 2] / 48); u++) for (let v = Math.floor(index.bb[b + 1] / 48); v <= Math.floor(index.bb[b + 3] / 48); v++) { const k = u * 65536 + v, l = C.get(k); if (l) l.push(i); else C.set(k, [i]); } } }
  for (const i of C.get(Math.floor(x / 48) * 65536 + Math.floor(z / 48)) ?? []) { const b = 4 * i; if (i === self || x < index.bb[b] || x > index.bb[b + 2] || z < index.bb[b + 1] || z > index.bb[b + 3] || index.top[i] < y || index.bot[i] > y) continue; const o = index.vo[i], n = index.vn[i]; let c = false; for (let p = 0, q = n - 1; p < n; q = p++) { const az = index.xz[2 * (o + p) + 1], bz = index.xz[2 * (o + q) + 1]; if ((az > z) !== (bz > z) && x < ((index.xz[2 * (o + q)] - index.xz[2 * (o + p)]) * (z - az)) / (bz - az) + index.xz[2 * (o + p)]) c = !c; } if (c) return true; }
  return false;
}
/** 1: Paris, grey zinc and slate mansards. 2: the tiled street blocks of old Europe. 0: flat roofs. */
export const blockRoof = (lat, lon) => (lat > 48.8 && lat < 48.915 && lon > 2.22 && lon < 2.44 ? 1 : lat > 43.3 && lat < 60.5 && lon > -5 && lon < 27 && !(lat > 49.9 && lon < 1.9) || lat > 40.5 && lat <= 43.3 && lon > 8 && lon < 24 ? 2 : 0);
/** What a building is known by: where it stands. Its slot in memory changes every visit, and its paint must not. */
export function placeId(index, i, frame) {
  if (!frame) return (index.slotBase ?? 0) + i;
  const b = 4 * i, whole = index.kin?.get(i), ll = whole ? frame.toLL(whole[0], whole[1]) : frame.toLL((index.bb[b] + index.bb[b + 2]) * .5, (index.bb[b + 1] + index.bb[b + 3]) * .5);
  return (Math.round(ll.lat * 2e4) * 31 + Math.round(ll.lon * 2e4) * 17) | 0;
}
/** Mappers write 'blue' or 'green' for a faintly tinted wall, and a whole block came out in poster paint. Brick reds and yellows stay as they are. */
const weathered = (c) => { const m = Math.max(...c), n = Math.min(...c); if (!m || c[0] === m || (m - n) / m < 0.56) return c; const k = 0.38 * m / (m - n), lift = m < 40 ? 1.25 : 1; return c.map((v) => Math.min(235, (m - (m - v) * k) * lift)); };
export function wallColour(index, i, id, height, arch, local, seed, walls) {
  const own = sourceLinearColor(arch?.[3]); if (own) return weathered(own);
  if (index.col[i]) return weathered(toLinear(paletteColor(id, height, index.col[i])));
  const m = FACADE_LINEAR[arch?.[5]]; if (m) return m.map((v) => Math.min(235, v * (0.88 + 0.24 * hash(id * 5 + 3))));
  if (local) return local.walls[Math.floor(hash(seed + 19) * local.walls.length)];
  const u = hash(id * 3 + 1), v = hash(id * 7 + 5), glass = height >= 90 ? 0.62 : height >= 45 ? 0.24 : 0; // tall towers are mostly glass and metal wherever they stand
  if (!walls || hash(id * 11 + 2) < glass) return paletteColor(id, Math.max(height, 90), 0).map((x) => 255 * (x / 255) ** 1.7);
  return wallOf(walls, u, v);
}

/** Extruded footprints for the given building ids. Output is indexed, shared top/bottom rings (flat shading uses derivatives). */
// Roof colours: asphalt shingles across most of the US; clay and concrete tile in the hot south (Florida, the Gulf, the Southwest)
const SHINGLE = [[74, 74, 76], [58, 60, 64], [90, 70, 54], [107, 102, 96], [77, 85, 96], [62, 52, 46]], TILE = [[166, 90, 60], [184, 111, 74], [196, 160, 120], [150, 76, 54]];
/** Style of a building from what is known about it (inferred: the map has no architecture data). 0 general, 1 warehouse or factory, 2 house. */
export function styleOf(h, area) { return area > 2500 && h < 16 ? 1 : h <= 12 && area >= 35 && area <= 420 ? 2 : 0; }

export function buildBuildings(index, ids, { cx, cz, frame, districts = [] }) {
  // What walls and roofs are like here, asked every 200 m: an old quarter is far smaller than a map tile.
  const zones = new Map(), zoneAt = (x, z) => {
    const key = Math.floor(x / 200) * 65536 + Math.floor(z / 200); let q = zones.get(key); if (q) return q;
    const at = frame?.toLL(x, z); if (!at) q = { old: 0, roofs: null, walls: null, stone: 0, pitched: false, habit: 0 };
    else { const stone = stoneTown(at.lat, at.lon), habit = houseHabit(at.lat, at.lon); q = { old: oldQuarter(at.lat, at.lon), roofs: roofsAt(at.lat, at.lon) ?? roofingAt(at.lat, at.lon), block: blockRoof(at.lat, at.lon), walls: wallsAt(at.lat, at.lon), relic: relicAt(at.lat, at.lon), stone, pitched: oldQuarter(at.lat, at.lon) > 0 || at.lat > 41 || at.lat < -33 || habit === 1, habit: stone ? 0 : habit }; }
    zones.set(key, q); return q;
  };
  if (index.nest && ids.length) index.nest(ids[0]); else if (index.slotBase != null && !index.nested?.size) index.nested = nestOf(index, 0, index.vo.length);
  let maxV = 0, maxI = 0;
  for (const i of ids) {
    const n = index.vn[i];
    if (!index.alive[i] || n < 3) continue;
    const holes=index.courtyards?.get(i)??[],hn=holes.reduce((sum,r)=>sum+r.length/2,0);
    const plan=index.roofPlans?.get(i),ex=index.exact?.get(i);if(ex)for(const p of ex.parts){maxV+=p.tri.length/3;maxI+=p.tri.length/3;}
    maxV += 9 * n + 9*hn + 12 + (plan?6*n*(plan.cuts.length-1)+3*plan.triangles.length:0); maxI += 18 * n + 3 * (n - 2) + 15*hn + 6*holes.length + 24+(plan?6*n*(plan.cuts.length-1)+3*plan.triangles.length:0); // room for a pitched or hipped roof
  }
  const pos = new Float32Array(maxV * 3), col = new Uint8Array(maxV * 3), idx = new Uint32Array(maxI), bh = new Float32Array(maxV * 3), wl = new Uint16Array(maxV * 4); // wl: how far along its wall and how long the wall is (2 cm steps), then the front's plan (row-plan.js)
  // bh: building base y, height and style, for facades and roofs
  const ranges = new Uint32Array(ids.length * 2);
  let nv = 0, ni = 0;
  const ring = [], beside = {};
  for (let k = 0; k < ids.length; k++) {
    const i = ids[k],originalId=placeId(index,i,frame);
    const o = index.vo[i], n = index.vn[i];
    if (!index.alive[i] || n < 3) continue;
    const start = ni;
    const top = index.top[i], bury = hiddenTo(index, i), bot = index.bot[i], low = bury > bot ? bury - .05 : bot; if (bury === Infinity) continue; // low: where its walls come out of the block it stands in
    // footprint box, to decide on a pitched roof: houses whose footprint is close to a rectangle get a gable along their long side
    let area0 = 0; for (let j = 0; j < n; j++) { const a = 2 * (o + j), b = 2 * (o + ((j + 1) % n)); area0 += index.xz[a] * index.xz[b + 1] - index.xz[b] * index.xz[a + 1]; } area0 = Math.abs(area0) / 2;
    const holeRings=index.courtyards?.get(i)??[],arch=index.architecture?.get(i),plan=index.roofPlans?.get(i);
    const height = top - bot, style = holeRings.length ? 0 : styleOf(height, area0);
    const b0 = i * 4, xMid = (index.bb[b0] + index.bb[b0 + 2]) * 0.5, zMid = (index.bb[b0 + 1] + index.bb[b0 + 3]) * 0.5;
    const { roofs: LOCAL_ROOFS, walls: WALLS, stone: STONE, pitched: PITCHED, habit: HABIT, old: OLD, relic: RELIC, block: BLOCK } = zoneAt(xMid, zMid);
    const local=districts.find(d=>height<(d.maxHeight??22)&&area0<(d.maxArea??1600)&&(d.x-xMid)**2+(d.z-zMid)**2<=d.radius**2);
    const trad=OLD&&height<(OLD===1?12.8:OLD===2?8.6:9.8)&&area0<1500?OLD:0,material=RELIC?14:trad?10+trad:arch?.[5]||local?.material||(STONE&&height<34&&hash(originalId*13+4)<.86?(STONE===1?4:STONE===3?1:2):0)||0,timber=!material&&HABIT&&height<10.5&&area0<420&&!local&&hash(originalId*17+9)<.72?HABIT:0;
    const facadeStyle=style+(material||timber)*.01;
    const mappedRoofColor=RELIC?toLinear(RELIC):sourceLinearColor(arch?.[2])??roofColors[arch?.[4]]??null;
    const roofStyle=RELIC?facadeStyle:style+(20+(arch?.[4]??0))*.01;
    const taggedRoof=!!(arch?.[0]||mappedRoofColor),paintRoof=taggedRoof||!!local?.flatRoofs;
    const ll = frame && (local || style === 2) ? frame.toLL(xMid,zMid) : null;
    // Geographic seed, not the index slot (which changes on tile reload).
    const seed = originalId;
    // Keep the existing warm-climate exception local to southern US homes;
    // latitude alone used to assign this palette to the entire Southern Hemisphere.
    const usSouth = ll && ll.lat >= 24 && ll.lat <= 31.5 && ll.lon >= -115 && ll.lon <= -80;
    const roofs = local?.roofs ?? (usSouth && hash(seed) < .6 ? TILE : LOCAL_ROOFS ?? SHINGLE);
    const roofColor = RELIC?toLinear(RELIC):trad?[[62,64,68],[70,71,74],[56,58,62],[78,80,84]][Math.floor(hash(seed+7)*4)]:mappedRoofColor??(taggedRoof&&!plan?[137,135,130]:roofs[Math.floor(hash(seed+7)*roofs.length)]);
    const front=index.fronts?.get(i),rseed=front&&frame?(q=>rowSeed(q.lat,q.lon))(frame.toLL(xMid,zMid)):0,lay=front&&frame&&style!==1&&material!==6&&!glassTower(front,top-index.base[i])?rowPlan(front,top-(index.base?.[i]??bot),rseed):null,by=index.minh?.[i]>0?bot:index.base?.[i]??bot,bhh=top-by;
    const ex=index.exact?.get(i);
    if(ex){ // the surveyed shape as it is: walls in the building's colour, sloping roofs in the local roofing, flat ones left to the shader
      const own=!RELIC&&(index.col[i]||sourceLinearColor(arch?.[3])),wc=lay&&!own?toLinear(rowColour(lay)):RELIC&&!own?toLinear(RELIC):wallColour(index,i,originalId,height,arch,local,seed,WALLS),base=index.base[i],deep=Math.min(0,index.bot[i]-base);
      for(const p of ex.parts){const T=p.tri,home=p.use===1||(!p.use&&p.h<11),fs=(p.use===6?1:home?2:0)+material*.01,lp=front&&frame&&p.use!==6&&material!==6&&!glassTower(front,p.h)?rowPlan(front,p.h,rseed):null,plan2=p.use!==6&&(lp||p.h<55)?wallsOf(T):null;for(let t=0;t<T.length;t+=9){const W=plan2&&plan2.of[t/9]>=0?plan2.walls[plan2.of[t/9]]:null;
        const ux=T[t+3]-T[t],uy=T[t+4]-T[t+1],uz=T[t+5]-T[t+2],vx=T[t+6]-T[t],vy=T[t+7]-T[t+1],vz=T[t+8]-T[t+2],nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,up=ny/(Math.hypot(nx,ny,nz)||1),roof=up>.35,rgb=roof&&up<.985&&p.h<(LOCAL_ROOFS?40:26)?roofColor:wc;
        for(let q=0;q<9;q+=3){const v=nv++,y=T[t+q+1];pos.set([p.x+T[t+q]-cx,base+(y<.05?deep:y),p.z+T[t+q+2]-cz],v*3);col.set(rgb,v*3);bh.set([base,p.h,fs],v*3);if(W)wl.set([Math.max(0,Math.min(65535,Math.round((-W.nz*T[t+q]+W.nx*T[t+q+2]-W.u0)*50))),Math.min(65535,Math.round(W.L*50)),lp?lp.code:7,lp?lp.look:0],v*4);else if(lp)wl.set([65535,0,0,0],v*4);idx[ni++]=v;}}}
      ranges[2*k]=start;ranges[2*k+1]=ni-start;continue;
    }
    let gable = null, hip=null;
    if (style === 2 && !taggedRoof) {
      let mx = 0, mz = 0; for (let j = 0; j < n; j++) { mx += index.xz[2 * (o + j)]; mz += index.xz[2 * (o + j) + 1]; } mx /= n; mz /= n;
      let sxx = 0, szz = 0, sxz = 0; for (let j = 0; j < n; j++) { const dx = index.xz[2 * (o + j)] - mx, dz = index.xz[2 * (o + j) + 1] - mz; sxx += dx * dx; szz += dz * dz; sxz += dx * dz; }
      const ix = (j)=>2*(o+j), at=(j)=>[index.xz[ix(j)],index.xz[ix(j)+1]];
      let axis=0, longest=0;
      for(let j=0;j<n;j++){const a=at(j),b=at((j+1)%n),d=Math.hypot(b[0]-a[0],b[1]-a[1]);if(d>longest){longest=d;axis=Math.atan2(b[1]-a[1],b[0]-a[0]);}}
      const ang = n===4?axis:0.5 * Math.atan2(2 * sxz, sxx - szz), ux = Math.cos(ang), uz = Math.sin(ang);
      let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
      for (let j = 0; j < n; j++) { const dx = index.xz[2 * (o + j)] - mx, dz = index.xz[2 * (o + j) + 1] - mz, u = dx * ux + dz * uz, v = -dx * uz + dz * ux; a0 = Math.min(a0, u); a1 = Math.max(a1, u); b0 = Math.min(b0, v); b1 = Math.max(b1, v); }
      const fill = area0 / ((a1 - a0) * (b1 - b0));
      if(fill>.45&&(fill<=.82||PITCHED&&!(n===4&&fill>=.988))){
        const outline=Array.from({length:n},(_,j)=>at(j)),core=roofKernel(outline);
        const rh=Math.min(Math.tan(.5)*(b1-b0)*.4,(top-bot)*.4);
        if(core&&rh>.8)hip={rh,mx:core[0]-cx,mz:core[1]-cz,k:.3,col:roofColor};
      }
      // The bounding rectangle may span courtyards or overhang clipped footprints.
      // Only an actual four-sided rectangle gets a generated gable.
      if (n===4&&fill>=.988) {
        const halfShort = (b1 - b0) / 2, rh = Math.min(Math.tan(0.55) * halfShort, (top - bot) * 0.45); // a pitch of about 30 degrees
        const c = (u, v) => [mx + ux * u - uz * v - cx, mz + uz * u + ux * v - cz];
        const E = trad ? .85 : .38, U = trad ? .3 : .1, drop = E * rh / Math.max(.5, halfShort); // eaves stand out from the walls and hang a little below their tops
        gable = { rh, mx, mz, drop, eaves: [c(a0 - U, b0 - E), c(a1 + U, b0 - E), c(a1 + U, b1 + E), c(a0 - U, b1 + E)], verge: [c(a0 - U, (b0 + b1) / 2), c(a1 + U, (b0 + b1) / 2)], corners: [c(a0, b0), c(a1, b0), c(a1, b1), c(a0, b1)], ridge: [c(a0, (b0 + b1) / 2), c(a1, (b0 + b1) / 2)], col: roofColor };
      }
    }
    // four corners of one wall, its own so that windows can be measured from its end
    const side=(v,xa,za,xb,zb,y0,y1,lo,hi)=>{const L=Math.hypot(xb-xa,zb-za),q=Math.min(65535,Math.round(L*50)),on=lay||(height<55&&style!==1)?1:0;for(let c=0;c<4;c++){const k=v+c,far=c===1||c===2,up=c>1;pos[3*k]=far?xb:xa;pos[3*k+1]=up?y1:y0;pos[3*k+2]=far?zb:za;col.set(up?hi:lo,3*k);bh[3*k]=by;bh[3*k+1]=bhh;bh[3*k+2]=facadeStyle;if(on){wl[4*k]=far?q:0;wl[4*k+1]=q;wl[4*k+2]=lay?lay.code:7;wl[4*k+3]=lay?lay.look:0;}}};
    const wallTop = gable ? top-gable.rh : hip?top-hip.rh:top;
    const [r, g, b] = !RELIC && lay && !index.col[i] && !sourceLinearColor(arch?.[3]) ? toLinear(rowColour(lay)) : timber && !index.col[i] && !sourceLinearColor(arch?.[3]) ? habitWalls(timber)[Math.floor(hash(originalId * 3 + 1) * 8)] : RELIC ? toLinear(RELIC) : wallColour(index, i, originalId, height, arch, local, seed, WALLS), dim = lay ? .9 : .72;
    if(plan){
      const roofRgb=mappedRoofColor??roofColor,wallRgb=[r,g,b];
      const V=(x,y,z,rgb,styleCode)=>{const v=nv++;if(V.on){const t=V.on,q=Math.min(65535,Math.round(t[2]*50));wl.set([Math.min(q,Math.round(Math.hypot(x-t[0],z-t[1])*50)),q,lay?lay.code:7,lay?lay.look:0],v*4);}pos.set([x-cx,y,z-cz],v*3);col.set(rgb,v*3);bh.set([by,bhh,styleCode],v*3);idx[ni++]=v;};
      const outer=Array.from(index.xz.subarray(2*o,2*(o+n))),positive=signedArea(outer)>0;
      const wall=(a,b2)=>{
        const A=[a[0],low,a[1]],B=[b2[0],low,b2[1]],C=[b2[0],roofHeightAt(plan,...b2)??plan.eave,b2[1]],D=[a[0],roofHeightAt(plan,...a)??plan.eave,a[1]];
        for(const p of positive?[A,C,B,A,D,C]:[A,B,C,A,C,D])V(...p,wallRgb,facadeStyle);
      };
      for(let j=0;j<n;j++){const k=(j+1)%n,a=[outer[2*j],outer[2*j+1]],b2=[outer[2*k],outer[2*k+1]],C=plan.cuts,_=V.on=lay||(height<55&&style!==1)?[...a,Math.hypot(b2[0]-a[0],b2[1]-a[1])]:null,at=t=>[a[0]+(b2[0]-a[0])*t,a[1]+(b2[1]-a[1])*t];for(let q=1;q<C.length;q++)if(C[q]-C[q-1]>.002)wall(at(C[q-1]),at(C[q]));}
      V.on=null;for(const t of plan.triangles)for(let v=0;v<9;v+=3)V(t[v],t[v+1],t[v+2],roofRgb,roofStyle);
      ranges[2*k]=start;ranges[2*k+1]=ni-start;continue;
    }
    if (BLOCK && !RELIC && !taggedRoof && !gable && !hip && !trad && style !== 1 && material !== 6 && height > (BLOCK === 1 ? 11 : 8.5) && height < (BLOCK === 1 ? 36 : 30) && area0 > 45 && area0 < 7000 && (index.minh?.[i] ?? 0) < 1 && hash(originalId * 23 + 11) < (BLOCK === 1 ? .92 : .82)) { // the sloped roof round a street block: steep zinc and slate in Paris, tiles elsewhere; straight up where it meets the house next door
      const rings = [Array.from(index.xz.subarray(2 * o, 2 * (o + n))), ...holeRings], deep = BLOCK === 1 ? 1.75 : 3.1, rise = BLOCK === 1 ? 3.1 : 2.1, mid = top - rise * .5, inner = [], party = [];
      for (let q = 0; q < rings.length && inner; q++) { const rr = rings[q], m = rr.length / 2, left = (signedArea(rr) > 0) !== (q > 0), d = []; for (let j = 0; j < m; j++) { const j2 = (j + 1) % m, dx = rr[2 * j2] - rr[2 * j], dz = rr[2 * j2 + 1] - rr[2 * j + 1], L = Math.hypot(dx, dz) || 1, g = left ? 1 : -1; d.push(leansOn(index, beside, i, (rr[2 * j] + rr[2 * j2]) / 2 + dz / L * g * .6, (rr[2 * j + 1] + rr[2 * j2 + 1]) / 2 - dx / L * g * .6, mid) ? 0 : deep); } const r2 = insetRing(rr, d, left); if (!r2) { inner.length = 0; break; } inner.push(r2); party.push(d); }
      if (inner.length === rings.length && Math.abs(signedArea(inner[0])) > area0 * .3) {
        const eave = top - rise, flat = [], holesAt = [], zinc = BLOCK === 1 ? toLinear([[112, 120, 128], [124, 131, 137], [98, 106, 115], [88, 93, 102]][Math.floor(hash(originalId * 7 + 3) * 4)]) : roofColor, slope = BLOCK === 1 ? toLinear([[118, 125, 136], [130, 136, 145], [104, 110, 122]][Math.floor(hash(originalId * 5 + 1) * 3)]) : roofColor;
        for (let q = 0; q < rings.length; q++) { const rr = rings[q], r2 = inner[q], m = rr.length / 2, flip = (signedArea(rr) > 0) !== (q > 0); if (q) holesAt.push(flat.length / 2);
          for (let j = 0; j < m; j++) { const j2 = (j + 1) % m, A = [rr[2 * j] - cx, rr[2 * j + 1] - cz], B = [rr[2 * j2] - cx, rr[2 * j2 + 1] - cz], C = [r2[2 * j2] - cx, r2[2 * j2 + 1] - cz], D = [r2[2 * j] - cx, r2[2 * j + 1] - cz], up = party[q][j] === 0; flat.push(D[0], D[1]);
            let v = nv; side(v, A[0], A[1], B[0], B[1], Math.min(low, eave), eave, [r * dim, g * dim, b * dim], [r, g, b]); nv += 4; const order = flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]; for (const c of order) idx[ni++] = v + c;
            v = nv; side(v, A[0], A[1], B[0], B[1], eave, top, up ? [r, g, b] : slope, up ? [r, g, b] : slope); nv += 4; for (const [c, P] of [[2, C], [3, D]]) { pos[3 * (v + c)] = P[0]; pos[3 * (v + c) + 2] = P[1]; } for (let c = 0; c < 4; c++) bh[3 * (v + c) + 2] = up ? facadeStyle : BLOCK === 1 ? style + .15 : style + .4; for (const c of order) idx[ni++] = v + c; } }
        const cap = nv; for (let j = 0; j < flat.length / 2; j++) { const v = nv++; pos.set([flat[2 * j], top, flat[2 * j + 1]], 3 * v); col.set(zinc, 3 * v); bh.set([by, bhh, BLOCK === 1 ? roofStyle : style + .4], 3 * v); }
        const tri = earcut(flat, holesAt, 2); for (let t = 0; t < tri.length; t += 3) { let a = tri[t], b2 = tri[t + 1], c = tri[t + 2]; if ((flat[2 * b2 + 1] - flat[2 * a + 1]) * (flat[2 * c] - flat[2 * a]) - (flat[2 * b2] - flat[2 * a]) * (flat[2 * c + 1] - flat[2 * a + 1]) < 0) [b2, c] = [c, b2]; for (const v of [a, b2, c]) idx[ni++] = cap + v; }
        ranges[2 * k] = start; ranges[2 * k + 1] = ni - start; continue;
      }
    }
    if(holeRings.length){
      // Closed exterior walls, reversed inner walls, and a genuinely open roof.
      // Keep the same building slot/range so destruction and selection still work.
      const outer=Array.from(index.xz.subarray(2*o,2*(o+n))),rings=[outer,...holeRings];
      const flat=[],offsets=[];
      for(let q=0;q<rings.length;q++){
        const rr=rings[q],m=rr.length/2;
        if(q)offsets.push(flat.length/2);
        const positive=signedArea(rr)>0,flip=q? !positive:positive;
        for(let j=0;j<m;j++){
          const j2=(j+1)%m,v=nv;flat.push(rr[2*j]-cx,rr[2*j+1]-cz);
          side(v,rr[2*j]-cx,rr[2*j+1]-cz,rr[2*j2]-cx,rr[2*j2+1]-cz,low,top,[r*dim,g*dim,b*dim],[r,g,b]);nv+=4;
          for(const c of flip?[0,2,1,0,3,2]:[0,1,2,0,2,3])idx[ni++]=v+c;
        }
      }
      const cap=nv;for(let j=0;j<flat.length/2;j++){const v=nv++;pos.set([flat[2*j],top,flat[2*j+1]],3*v);col.set(paintRoof?mappedRoofColor??roofColor:[r,g,b],3*v);bh.set([by,bhh,paintRoof?roofStyle:facadeStyle],3*v);}
      const tri=earcut(flat,offsets,2);
      for(let t=0;t<tri.length;t+=3){
        let a=tri[t],b2=tri[t+1],c=tri[t+2];
        const ux=flat[2*b2]-flat[2*a],uz=flat[2*b2+1]-flat[2*a+1],vx=flat[2*c]-flat[2*a],vz=flat[2*c+1]-flat[2*a+1];
        if(uz*vx-ux*vz<0)[b2,c]=[c,b2];
        for(const v of [a,b2,c])idx[ni++]=cap+v;
      }
      ranges[2*k]=start;ranges[2*k+1]=ni-start;
      continue;
    }
    ring.length = 0;
    let S = 0;
    for (let j = 0; j < n; j++) {
      const x = index.xz[2 * (o + j)] - cx, z = index.xz[2 * (o + j) + 1] - cz;
      ring.push(x, z);
      const x2 = index.xz[2 * (o + ((j + 1) % n))] - cx, z2 = index.xz[2 * (o + ((j + 1) % n)) + 1] - cz;
      S += x * z2 - x2 * z;
    }
    for (let j = 0; j < n; j++) {
      const j2 = (j + 1) % n, v = nv + 4 * j; side(v, ring[2 * j], ring[2 * j + 1], ring[2 * j2], ring[2 * j2 + 1], Math.min(low, wallTop), wallTop, [r * dim, g * dim, b * dim], [r, g, b]);
      for (const c of S < 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) idx[ni++] = v + c;
    }
    if (gable) { // the roof: two slopes up to the ridge, and a gable triangle at each end in the wall colour
      const e = wallTop, t = top, [p0, p1, p2, p3] = gable.corners, [r0, r1] = gable.ridge, rc = gable.col;
      const V = (p, y, c) => { const k = nv + 4 * n + (V.k = (V.k || 0) + 1) - 1; pos[3 * k] = p[0]; pos[3 * k + 1] = y; pos[3 * k + 2] = p[1]; col[3 * k] = c[0]; col[3 * k + 1] = c[1]; col[3 * k + 2] = c[2]; bh[3 * k] = by; bh[3 * k + 1] = bhh; bh[3 * k + 2] = V.z; return k; }; V.z = style + 0.4;
      const [o0, o1, o2, o3] = gable.eaves, el = e - gable.drop, q0 = V(o0, el, rc), q1 = V(o1, el, rc), q2 = V(o2, el, rc), q3 = V(o3, el, rc), s0 = V(gable.verge[0], t + .02, rc), s1 = V(gable.verge[1], t + .02, rc); V.z = facadeStyle;
      const w = [r, g, b], g0 = V(p0, e, w), g3 = V(p3, e, w), gs0 = V(r0, t, w), g1 = V(p1, e, w), g2 = V(p2, e, w), gs1 = V(r1, t, w);
      const quad = (a, b2, c2, d2) => { ni = outFace(pos, idx, ni, a, b2, c2, gable.mx - cx, gable.mz - cz); ni = outFace(pos, idx, ni, a, c2, d2, gable.mx - cx, gable.mz - cz); };
      quad(q0, q1, s1, s0); quad(q3, q2, s1, s0);
      ni = outFace(pos, idx, ni, g0, g3, gs0, gable.mx - cx, gable.mz - cz); ni = outFace(pos, idx, ni, g1, g2, gs1, gable.mx - cx, gable.mz - cz);
      ranges[2 * k] = start; ranges[2 * k + 1] = ni - start;
      nv += 4 * n + V.k;
      continue;
    }
    if (hip) { // slopes from the wall tops up to the inner outline, then a small flat cap
      const rc = hip.col, base = nv + 4 * n;
      for (let j = 0; j < n; j++) {
        const x = ring[2 * j], z = ring[2 * j + 1], ix = hip.mx + (x - hip.mx) * hip.k, iz = hip.mz + (z - hip.mz) * hip.k;
        const out = Math.hypot(x - hip.mx, z - hip.mz) || 1, E = trad ? .8 : .36, ox = x + (x - hip.mx) / out * E, oz = z + (z - hip.mz) / out * E, oy = wallTop - E * hip.rh / Math.max(1, out * (1 - hip.k));
        for (const [k2, px, py, pz] of [[base + j, ox, oy, oz], [base + n + j, ix, top, iz]]) { pos[3 * k2] = px; pos[3 * k2 + 1] = py; pos[3 * k2 + 2] = pz; col[3 * k2] = rc[0]; col[3 * k2 + 1] = rc[1]; col[3 * k2 + 2] = rc[2]; bh[3 * k2] = by; bh[3 * k2 + 1] = bhh; bh[3 * k2 + 2] = style + 0.4; }
      }
      for (let j = 0; j < n; j++) {
        const j2 = (j + 1) % n, a = base + j, b2 = base + j2, c2 = base + n + j2, d2 = base + n + j;
        ni = outFace(pos, idx, ni, a, b2, c2, hip.mx, hip.mz); ni = outFace(pos, idx, ni, a, c2, d2, hip.mx, hip.mz);
      }
      const tri = earcut(ring, null, 2); // same triangles as the full outline, on the shrunken copy
      for (let t = 0; t < tri.length; t += 3) {
        let a = tri[t], bb = tri[t + 1], c = tri[t + 2];
        const ux = ring[2 * bb] - ring[2 * a], uz = ring[2 * bb + 1] - ring[2 * a + 1], vx = ring[2 * c] - ring[2 * a], vz = ring[2 * c + 1] - ring[2 * a + 1];
        if (uz * vx - ux * vz < 0) { const tmp = bb; bb = c; c = tmp; }
        idx[ni++] = base + n + a; idx[ni++] = base + n + bb; idx[ni++] = base + n + c;
      }
      ranges[2 * k] = start; ranges[2 * k + 1] = ni - start;
      nv += 6 * n;
      continue;
    }
    const roofBase=nv+4*n;
    for(let j=0;j<n;j++){const v=roofBase+j;pos.set([ring[2*j],top,ring[2*j+1]],3*v);col.set(paintRoof?mappedRoofColor??roofColor:[r,g,b],3*v);bh.set([by,bhh,paintRoof?roofStyle:facadeStyle],3*v);}
    const tri = earcut(ring, null, 2);
    for (let t = 0; t < tri.length; t += 3) {
      let a = tri[t], bb = tri[t + 1], c = tri[t + 2];
      const ux = ring[2 * bb] - ring[2 * a], uz = ring[2 * bb + 1] - ring[2 * a + 1];
      const vx = ring[2 * c] - ring[2 * a], vz = ring[2 * c + 1] - ring[2 * a + 1];
      if (uz * vx - ux * vz < 0) { const tmp = bb; bb = c; c = tmp; }
      idx[ni++] = roofBase + a; idx[ni++] = roofBase + bb; idx[ni++] = roofBase + c;
    }
    ranges[2 * k] = start; ranges[2 * k + 1] = ni - start;
    nv += 5*n;
  }
  return { pos: pos.slice(0, nv * 3), col: col.slice(0, nv * 3), idx: idx.slice(0, ni), ranges, bh: bh.slice(0, nv * 3), wl: wl.slice(0, nv * 4) };
}

// ---------- roads, bridges, bucketing ----------
const keyOf = (ix, iz) => `${ix},${iz}`;

/** Join bridge polylines that share endpoints into chains, ordered end to end. */
export function chainBridges(arrays) {
  const { r_flag: flag, r_vstart: vs, r_v: rv, r_bank: bank } = arrays;
  const P = flag.length;
  const modern=!!arrays.r_layer;
  const mode=p=>arrays.r_class?.[p]===8?'rail':arrays.r_class?.[p]===9?'foot':'road';
  const level=p=>modern?arrays.r_layer[p]:0, group=p=>modern?level(p)+':'+mode(p)+':':'';
  const q = (x,z,p) => group(p)+`${Math.round(x * 2)},${Math.round(z * 2)}`;
  const ends = new Map(); // key -> [poly ids]
  const bridges = [];
  for (let p = 0; p < P; p++) {
    if (flag[p] !== 1 || bank?.[p]) continue; // ramps are not decks
    bridges.push(p);
    for (const v of [vs[p], vs[p + 1] - 1]) { const k = q(rv[2 * v], rv[2 * v + 1],p); (ends.get(k) ?? ends.set(k, []).get(k)).push({p,v}); }
  }
  function matches(p,v){
    const x=rv[2*v],z=rv[2*v+1],rows=[];
    const ix=Math.round(x*2),iz=Math.round(z*2),keys=modern?[-1,0,1].flatMap(i=>[-1,0,1].map(j=>group(p)+(ix+i)+','+(iz+j))):[q(x,z,p)];
    for(const k of keys)for(const o of ends.get(k)??[]){
      if(modern&&Math.hypot(rv[2*o.v]-x,rv[2*o.v+1]-z)>.12)continue;
      if(!rows.some(r=>r.p===o.p&&r.v===o.v))rows.push(o);
    }return rows;
  }
  const seen = new Set();
  const chains = [];
  const walk = (p0, startAtFirst) => {
    const ids = [], s = [];
    let p = p0, forward = startAtFirst, acc = 0, lx = 0, lz = 0, first = true;
    for (;;) {
      seen.add(p);
      const a = vs[p], b = vs[p + 1];
      const order = []; for (let v = a; v < b; v++) order.push(v);
      if (!forward) order.reverse();
      for (const v of order) {
        const x = rv[2 * v], z = rv[2 * v + 1];
        if (!first) acc += Math.hypot(x - lx, z - lz);
        first = false; lx = x; lz = z;
        ids.push(v); s.push(acc);
      }
      const endV = order[order.length - 1];
      const here = matches(p,endV); if (here.length > 2) break; // a junction in the air: every arm is a bridge of its own
      const nexts = here.filter(o=>o.p!==p&&!seen.has(o.p));
      if (nexts.length !== 1) break;
      const c=nexts[0];forward=c.v===vs[c.p];p=c.p;
    }
    const xz = new Float32Array(ids.length * 2);
    ids.forEach((v, k) => { xz[2 * k] = rv[2 * v]; xz[2 * k + 1] = rv[2 * v + 1]; });
    chains.push({ ids, s: Float32Array.from(s), len: acc, xz });
  };
  for (const p of bridges) { // chain ends first
    if (seen.has(p)) continue;
    if(matches(p,vs[p]).length!==2)walk(p,true);
    else if(matches(p,vs[p+1]-1).length!==2)walk(p,false);
  }
  for (const p of bridges) if (!seen.has(p)) walk(p, true); // loops / junctions
  return chains;
}

/** Deck height per chain vertex: ground at both ends plus an arch that scales with the span. */
export function bridgeProfile(chain, groundAt) {
  const n = chain.ids.length;
  const y = new Float32Array(n);
  const L = Math.max(chain.len, 1);
  const g = (k) => Math.max(0, groundAt(chain.xz[2 * k], chain.xz[2 * k + 1])) + 0.22;
  const first = groundAt.geo?.(chain.xz[0],chain.xz[1]);
  const last = groundAt.geo?.(chain.xz[2*n-2],chain.xz[2*n-1]);
  const route = first?.route && first.route===last?.route ? first.route : null;
  const y0 = g(0), y1 = g(n - 1);
  const peak = Math.min(45, Math.max(4, L * 0.03));
  for (let k = 0; k < n; k++) {
    const u = chain.s[k] / L;
    y[k] = y0 + (y1 - y0) * u + (route ? causewayLift(route,L,Math.min(chain.s[k],L-chain.s[k]),(first.lon+last.lon)/2) : peak * Math.pow(Math.max(0, Math.sin(Math.PI * u)), 0.8));
  }
  return y;
}

/** Spatial buckets (1024 m cells): road segments, water polygons, park polygons. Also caches bridge chains. */
export function bucketCells(arrays) {
  const { r_class: cls, r_vstart: vs, r_v: rv } = arrays;
  const roads = new Map();
  const add = (map, key, val) => { const a = map.get(key); if (a) a.push(val); else map.set(key, [val]); };
  for (let p = 0; p < cls.length; p++) {
    for (let v = vs[p]; v + 1 < vs[p + 1]; v++) {
      const mx = (rv[2 * v] + rv[2 * v + 2]) / 2, mz = (rv[2 * v + 1] + rv[2 * v + 3]) / 2;
      add(roads, keyOf(Math.floor(mx / CELL), Math.floor(mz / CELL)), v);
    }
  }
  const polyBuckets = (prefix) => {
    const m = new Map();
    const poly = arrays[prefix + '_poly'], ringS = arrays[prefix + '_ring'], pv = arrays[prefix + '_v'];
    for (let k = 0; k < poly.length - 1; k++) {
      const r = poly[k];
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (let v = ringS[r]; v < ringS[r + 1]; v++) { const x = pv[2 * v], z = pv[2 * v + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
      for (let iz = Math.floor(z0 / CELL); iz <= Math.floor(z1 / CELL); iz++) for (let ix = Math.floor(x0 / CELL); ix <= Math.floor(x1 / CELL); ix++) add(m, keyOf(ix, iz), k);
    }
    return m;
  };
  let roadYCache = null;
  const chains = chainBridges(arrays);
  return {
    roads, chains,
    water: polyBuckets('w'), parks: polyBuckets('p'),
    roadY(groundAt) {
      if (roadYCache) return roadYCache;
      const nV = rv.length / 2;
      const y = new Float32Array(nV);
      for (let v = 0; v < nV; v++) y[v] = Math.max(0, groundAt(rv[2 * v], rv[2 * v + 1])) + 0.22;
      for (const c of chains) { const prof = bridgeProfile(c, groundAt); c.ids.forEach((v, k) => { y[v] = prof[k]; }); }
      roadYCache = y;
      return y;
    },
  };
}

/** Road surface height per vertex for one tile's roads: ground plus bridge decks arched over their span. */
export function roadYFor(arrays, groundAt) {
  const rv = arrays.r_v, nV = rv.length / 2, y = new Float32Array(nV);
  for (let v = 0; v < nV; v++) y[v] = Math.max(0, groundAt(rv[2 * v], rv[2 * v + 1])) + 0.22;
  for (const c of chainBridges(arrays)) { const prof = bridgeProfile(c, groundAt); c.ids.forEach((v, k) => { y[v] = prof[k]; }); }
  return y;
}

/** Half the drawn width of a road piece. */
export function halfWidth(a, p) { const c = a.r_class[p], form = a.r_form?.[p] ?? 0, lanes = a.r_lanes?.[p] ?? 0; return lanes && c < 6 ? Math.min(16, (lanes * 3.3 + (form === 1 ? 2.4 : 0.7)) * 0.5) : form === 3 ? 2.8 : form === 1 && a.r_dir?.[p] ? 6.9 : (ROAD_W[c] || 6) * 0.5; }
function polyOf(vs, v) { // binary search: polyline containing global vertex v
  let lo = 0, hi = vs.length - 2;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (vs[mid] <= v) lo = mid; else hi = mid - 1; }
  return lo;
}

/** Rounded joined road surfaces. At-grade vertices follow the terrain's actual triangles. */
// Reuse the same deterministic sort for every road strip of a tile.
export function orderedRoadSegments(arrays,segs){return segs.slice().sort((a,b)=>ROAD_DRAW_ORDER.indexOf(arrays.r_class[polyOf(arrays.r_vstart,b)])-ROAD_DRAW_ORDER.indexOf(arrays.r_class[polyOf(arrays.r_vstart,a)]));}
/** All at once. The game itself takes ribbonSteps a little at a time, so that a dense block never holds up a frame. */
export function buildRibbons(...a) { const g = ribbonSteps(...a); for (;;) { const r = g.next(); if (r.done) return r.value; } }
export function* ribbonSteps(arrays, segs, { cx, cz, groundAt, roadY, detail=0, surfaceStep=0, bounds=null, bridgeBedAt=null, noPier=null, yellowCenter=false, shared=null, countryId=0,ordered=null }){
 const {r_class:cls,r_flag:flag,r_vstart:vs,r_v:rv}=arrays, pos=[],col=[],idx=[],paint=[],deckPos=[],deckCol=[],deckIdx=[];
 const at=(v)=>[rv[v*2],rv[v*2+1]], diff=(a,b)=>[b[0]-a[0],b[1]-a[1]];
 const dir=(a,b)=>{const d=diff(a,b),l=Math.hypot(...d);return l>.045?d.map(x=>x/l):null;};
 const terrain=shared??(surfaceStep?planarGround(surfaceStep,groundAt):groundAt);let built=0;
 const pts=new Map(), endpoints=new Map(), bridgeTips=new Map(), supports=new Set(),piers=[];
 const key=(x,z)=>Math.round(x*20)+','+Math.round(z*20);
 function vertex(p,y,rgb,P=pos,C=col){const k=P.length/3;P.push(p[0]-cx,y,p[1]-cz);C.push(...rgb);return k;}
 function add(poly,h,rgb,step,style=null){
  const p=bounds?rectClip(poly,bounds.x0,bounds.z0,bounds.x1,bounds.z1):poly;
  surfaceTriangles(p,step,(a,b,c)=>{
   for(const q of [a,b,c]){idx.push(vertex(q,h(...q),rgb));paint.push(...(style?style(q):[0,0,0,0]));}
  });
 }
 function fas(a,b,h,rgb){
  if(bounds){const f=rectLine(a,b,bounds);if(!f)return;[a,b]=f;}
  const ya=h(...a),yb=h(...b);
  const n=deckPos.length/3, gray=rgb.map(v=>Math.max(18,v*.68));
  [[a,ya],[b,yb],[b,yb-.65],[a,ya-.65]].forEach(([p,y])=>vertex(p,y,gray,deckPos,deckCol));
  deckIdx.push(n,n+1,n+2,n,n+2,n+3,n,n+2,n+1,n,n+3,n+2);
 }
 function pier(x,z,h,base,dir,w,R=0,D=0){
  const n=deckPos.length/3,r=R||Math.min(1.05,w*.22),d=D||Math.min(1.35,w*.27);
  const rgb=[83,82,76],u=dir[0],v=dir[1];
  for(const ly of [base,h])for(const [a,b] of [[-d,-r],[-d,r],[d,r],[d,-r]])
    vertex([x+a*u-b*v,z+a*v+b*u],ly,rgb,deckPos,deckCol);
  for(let i=0;i<4;i++){const j=(i+1)%4;deckIdx.push(n+i,n+j,n+4+j,n+i,n+4+j,n+4+i,n+i,n+4+j,n+j,n+i,n+4+i,n+4+j);}
 }
 function ends(v,d,w,from,to){
  const u=at(v),n=[-d[1],d[0]];
  const last=from>=0?dir(at(from),u):null,next=to>=0?dir(u,at(to)):null;
  const k=last&&next?dir([0,0],[last[0]+next[0],last[1]+next[1]]):null;
  if(k){
   const q=[-k[1],k[0]],l=Math.max(.76,n[0]*q[0]+n[1]*q[1]);
   if(l>.761)return q.map(x=>x*w/l);
  }
  return n.map(x=>x*w);
 }
 // A box along an edge a-b: parapets, kerb rails and girders. y0/y1 are offsets from the deck; in/out are metres from the edge toward the middle.
 function along(a,b,h,n,y0,y1,s0,s1,rgb){
  if(bounds){const f=rectLine(a,b,bounds);if(!f)return;[a,b]=f;}
  const k=deckPos.length/3,ya=h(...a),yb=h(...b);
  for(const [p,y] of [[a,ya],[b,yb]])for(const [s,o] of [[s0,y0],[s0,y1],[s1,y1],[s1,y0]])vertex([p[0]+n[0]*s,p[1]+n[1]*s],y+o,rgb,deckPos,deckCol);
  for(let i=0;i<4;i++){const j=(i+1)%4;deckIdx.push(k+i,k+j,k+4+j,k+i,k+4+j,k+4+i,k+i,k+4+j,k+j,k+i,k+4+i,k+4+j);}
 }
 const bank=arrays.r_bank,xat=arrays.x_at??[],grid=new Map(); // bridge pieces in a grid: a parapet must not run across a lane that joins
 const cellKey=(x,z)=>Math.floor(x/40)+','+Math.floor(z/40);
 if(detail===0&&bank)for(const v of segs){const p=polyOf(vs,v);if(flag[p]!==1)continue;const w=halfWidth(arrays,p),a=at(v),b=at(v+1),r={p,a,b,w,y:roadY?.[v]??0};
  const ks=new Set([cellKey(...a),cellKey(...b),cellKey((a[0]+b[0])/2,(a[1]+b[1])/2)]);for(const k of ks){const l=grid.get(k);if(l)l.push(r);else grid.set(k,[r]);}}
 const open=(x,z,y,p)=>{const X=Math.floor(x/40),Z=Math.floor(z/40);for(let i=X-1;i<=X+1;i++)for(let j=Z-1;j<=Z+1;j++)for(const r of grid.get(i+','+j)??[]){
  if(r.p===p||Math.abs(r.y-y)>1.6)continue;const dx=r.b[0]-r.a[0],dz=r.b[1]-r.a[1],t=Math.max(0,Math.min(1,((x-r.a[0])*dx+(z-r.a[1])*dz)/(dx*dx+dz*dz||1)));if(Math.hypot(r.a[0]+dx*t-x,r.a[1]+dz*t-z)<r.w-.35)return true;}return false;};
 const nearCrossing=(x,z)=>{for(let i=0;i<xat.length;i+=4)if(xat[i+2]>2&&Math.abs(xat[i]-x)<8&&Math.abs(xat[i+1]-z)<8)return true;return false;};

 // Canonical duplicate segments are drawn once. Wider roads carry their own stable
 // material and layer, so strings of tiny segments no longer flicker at the junction.
 const order=ordered??orderedRoadSegments(arrays,segs);
 for(const v of order){
  const p=polyOf(vs,v),c=cls[p],bridge=flag[p]===1;
  if(c===8&&(arrays.r_rail?.[p]&7)===4)continue; // tram rails lie in the street: world/trains.js draws them
  if(detail>0&&!bridge)continue; // distant terrain has its own road paint, not floating vector sheets
  const a=at(v),b=at(v+1);
  // Normal road polygons, junction discs and bounded miters cannot reach a
  // strip more than 24 m away (max modeled half-width 16 m). Bridge joins and
  // supports keep the entire original geometry path.
  if(bounds&&!bridge&&(Math.max(a[0],b[0])<bounds.x0-24||Math.min(a[0],b[0])>bounds.x1+24||Math.max(a[1],b[1])<bounds.z0-24||Math.min(a[1],b[1])>bounds.z1+24))continue;
  if(++built%10===0)yield;
  const d=dir(a,b);if(!d)continue;
  const ka=key(...a),kb=key(...b),sig=(ka<kb?ka+'|'+kb:kb+'|'+ka)+'/'+(bridge?1:0)+'/'+(arrays.r_layer?.[p]??0)+(bridge&&roadY?'/'+Math.round((roadY[v]+roadY[v+1])*5)/10:'');
  if(pts.has(sig))continue;pts.set(sig,true);
  const form=arrays.r_form?.[p]??0,surface=arrays.r_surface?.[p]??0,oneWay=!!arrays.r_dir?.[p];
  const lanes=arrays.r_lanes?.[p]??0;
  const w=halfWidth(arrays,p);
  const rgb=surface===2?[108,94,75]:surface===3?[101,101,98]:ROAD_C[c]||[60,60,64];
  const aOff=ends(v,d,w,v>vs[p]?v-1:-1,v+1),bOff=ends(v+1,d,w,v,v+2<vs[p+1]?v+2:-1);
  const cross=(pt,n,s)=>[pt[0]+n[0]*s,pt[1]+n[1]*s],q=[cross(a,aOff,-1),cross(a,aOff,1),cross(b,bOff,1),cross(b,bOff,-1)];
  const [dx,dz]=diff(a,b),len2=dx*dx+dz*dz;
  const h=bridge?(x,z)=>{
   const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/len2));
   return (roadY?.[v]??groundAt(...a))*(1-t)+(roadY?.[v+1]??groundAt(...b))*t+.03;
  }:(x,z)=>terrain(x,z)+roadLift(c);
  const basePaint=markingCode({c,form,surface,lanes,oneWay,direction:arrays.r_dir?.[p]??1,id:countryId,yellow:yellowCenter});
  const marks=detail===0&&basePaint>0,half=Math.max(.3,w);
  const n=[-d[1],d[0]],orientation=d[0]<-.02||Math.abs(d[0])<.02&&d[1]<0?-1:1;
  const style=marks?pt=>[(pt[0]-a[0])*n[0]+(pt[1]-a[1])*n[1],
       (pt[0]*d[0]+pt[1]*d[1])*orientation,basePaint+.1*Math.min(9,lanes||(c===1?3:2)),half]:null;
  add(q,h,rgb,bridge?0:surfaceStep,style);
  if(bridge){
   // Separate mapped ways can meet on a curve. Seal only equal-height
   // abutting decks; never weld a ramp to a different level at a crossing.
   for(const [pt,k,along,off] of [[a,ka,d,aOff],[b,kb,d.map(x=>-x),bOff]]){
    const items=bridgeTips.get(k)??[];
    items.push({pt,w,c,y:h(...pt),along,off});bridgeTips.set(k,items);
   }
   const isBank=bank?.[p]===1,rock=c===9?[104,100,92]:form===1||form===2?[92,98,66]:[134,131,123];
   for(const [i,j,sd] of [[0,3,1],[2,1,-1]]){
    const a=q[i],b=q[j];
    if(isBank){ // a ramp: earth sides on main roads, a wall in town, down to the ground
     let A=a,B=b;if(bounds){const f=rectLine(a,b,bounds);if(!f)continue;[A,B]=f;}
     const ya=h(...A),yb=h(...B),ga=terrain(...A),gb=terrain(...B);if(ya-ga<.12&&yb-gb<.12)continue;
     const sl=form===1||form===2?1.1:.06,oa=-sd*Math.max(0,ya-ga)*sl,ob=-sd*Math.max(0,yb-gb)*sl,k=deckPos.length/3;
     vertex(A,ya,rock,deckPos,deckCol);vertex(B,yb,rock,deckPos,deckCol);
     const fb=[B[0]+n[0]*ob,B[1]+n[1]*ob],fa=[A[0]+n[0]*oa,A[1]+n[1]*oa];
     vertex(fb,Math.min(yb,terrain(...fb))-.4,rock.map(v=>v*.86),deckPos,deckCol);vertex(fa,Math.min(ya,terrain(...fa))-.4,rock.map(v=>v*.86),deckPos,deckCol);
     deckIdx.push(k,k+1,k+2,k,k+2,k+3,k,k+2,k+1,k,k+3,k+2);
    }else fas(a,b,h,rgb);
    if(detail===0&&bank){
     const m=[(a[0]+b[0])/2,(a[1]+b[1])/2],y=h(...m),lift=y-terrain(...m);
     if((isBank?lift>1.4:true)&&!open(m[0],m[1],y,p)){
      if(c===9||isBank&&(form===1||form===2)){along(a,b,h,n,.5,.62,0,sd*.07,[150,152,150]);along(a,b,h,n,c===9?1.02:.68,c===9?1.1:.8,0,sd*.07,[150,152,150]);}
      else if(c<=5)along(a,b,h,n,-.02,.86,0,sd*.28,[172,169,160]);
     }
    }
   }
   if(isBank)continue;
   const floor=bounds?rectClip(q,bounds.x0,bounds.z0,bounds.x1,bounds.z1):q;
   surfaceTriangles(floor,0,(a,b,c)=>{
    const i=deckPos.length/3;for(const p of [a,c,b])vertex(p,h(...p)-.65,[50,49,48],deckPos,deckCol);
    deckIdx.push(i,i+1,i+2);
   });
   if(detail===0&&bank&&w>2){const deep=Math.min(2.6,.9+w*.09),sb=w>7?[-.62,0,.62]:[-.55,.55];for(const k of sb){const e=w*k; // girders under the deck
     along([a[0]+n[0]*e,a[1]+n[1]*e],[b[0]+n[0]*e,b[1]+n[1]*e],h,n,-.65-deep*.6,-.64,-.35,.35,[96,95,90]);}}
   // Ordinary beam bridges: the piers are engineering guesses, not surveyed. Place a few
   // supports only under high road decks, on a world-aligned spacing that survives streaming.
   if(detail===0&&(c<=5||c===8)&&supports.size<(bank?260:72)){
    const k=Math.abs(dx)>=Math.abs(dz)?0:1, span=b[k]-a[k];
    for(let mark=Math.ceil(Math.min(a[k],b[k])/61)*61;mark<Math.max(a[k],b[k]);mark+=61){
     const t=(mark-a[k])/span;if(t<.025||t>.975)continue;
     const x=a[0]+dx*t,z=a[1]+dz*t,g=terrain(x,z),top=h(x,z)-.5;
     if(top-g<2.35||bounds&&(x<bounds.x0||x>=bounds.x1||z<bounds.z0||z>=bounds.z1))continue;
     const supportKey=Math.round(x/18)+','+Math.round(z/18);
     if(supports.has(supportKey)||bank&&(nearCrossing(x,z)||noPier?.(x,z)))continue;supports.add(supportKey);
     const bed=bridgeBedAt?.(x,z);
     const foot=Number.isFinite(bed)?Math.max(g-32,Math.min(g,bed))-.25:g-.25;
     if(!bank)pier(x,z,top,foot,d,w);
     else{piers.push([x,z,foot,top,d[0],d[1],w]);const cap=Math.min(top-.3,top-.5),n=[-d[1],d[0]],s=w*.5; // a crossbeam on one or two columns
      pier(x,z,cap,cap-1.1,d,w,w*.86,.8);
      if(w<5)pier(x,z,cap-1.05,foot,d,w,Math.min(1,w*.3),.7);else for(const k of w>10?[-1,0,1]:[-1,1])pier(x+n[0]*s*k,z+n[1]*s*k,cap-1.05,foot,d,w,.75,.75);}
    }
   }
  }else for(const [pt,k] of [[a,ka],[b,kb]]){
   let l=endpoints.get(k);if(!l){l={pt,w,c,d:[]};endpoints.set(k,l);}
   if(w>l.w){l.w=w;l.c=c;}
   l.d.push(k===ka?d:d.map(x=>-x));
  }
 }
 for(const {pt,w,c,d} of endpoints.values()){
  if(++built%24===0)yield;
  const x=pt[0],z=pt[1],onEdge=bounds&&Math.min(x-bounds.x0,bounds.x1-x,z-bounds.z0,bounds.z1-z)<.10;
  const straight=d.length===2&&d[0][0]*d[1][0]+d[0][1]*d[1][1]<-.90;
  if(straight||onEdge)continue;
  const cap=d.length===1?.74:1;
  const poly=Array.from({length:8},(_,i)=>[x+Math.cos(i*Math.PI/4)*w*cap,z+Math.sin(i*Math.PI/4)*w*cap]);
  add(poly,(x,z)=>terrain(x,z)+roadLift(c),ROAD_C[c]||[60,60,64],surfaceStep);
 }
 for(const items of bridgeTips.values()){
  if(items.length!==2)continue;
  const [A,B]=items, [x,z]=A.pt;
  const dot=A.along[0]*B.along[0]+A.along[1]*B.along[1];
  if(dot<-.992||dot>.65||Math.abs(A.y-B.y)>.16||Math.abs(A.w-B.w)>2||
    bounds&&Math.min(x-bounds.x0,bounds.x1-x,z-bounds.z0,bounds.z1-z)<.10)continue;
  // Join the outer corners only; no full circular plate at each vertex.
  const turn=A.along[0]*B.along[1]-A.along[1]*B.along[0],sgn=turn>0?-1:1;
  const exterior=(tip,sign)=>{
   const d=tip.off,o=tip.along;
   const toward=o[0]*d[1]-o[1]*d[0];
   return tip.pt.map((v,i)=>v+d[i]*sign*Math.sign(toward));
  };
  const left=exterior(A,sgn),right=exterior(B,-sgn);
  add([A.pt,left,right],(px,pz)=>{
   const dl=Math.hypot(px-left[0],pz-left[1]),dr=Math.hypot(px-right[0],pz-right[1]);
   return (A.y*dr+B.y*dl)/Math.max(.0001,dl+dr)+.002;
  },ROAD_C[A.c]||[60,60,64],0);
 }
 const buffers=(p,c,i)=>({pos:Float32Array.from(p),col:Uint8Array.from(c),idx:Uint32Array.from(i)});
 return {...buffers(pos,col,idx),roadPaint:Float32Array.from(paint),piers,deck:buffers(deckPos,deckCol,deckIdx)};
}

// Unlike a river, a mapped ocean does not climb the elevation raster at the coast.
const polyHeight=(flat,wet,lift,ground,x,z)=>flat||wet?.type===WATER.OCEAN?lift:((wet?.surfaceAt?.(x,z))??(Math.max(0,ground())+lift));

/** Clip mapped water and land-use polygons; preserve interior rings. */
export function buildFlatPolys(...a) { const g = flatPolySteps(...a); for (;;) { const r = g.next(); if (r.done) return r.value; } }
export function* flatPolySteps(arrays, prefix, ids, { cx, cz, x0, z0, x1, z1, groundAt, lift, maxEdge, flat, waterAt, surfaceStep=0, shared=null }) {
  let built = 0;
  const poly = arrays[prefix + '_poly'], ringS = arrays[prefix + '_ring'], pv = arrays[prefix + '_v'], cls = arrays[prefix + '_cls'];
  const pos = [], col = [], water = waterAt ? [] : null;
  const terrain=shared??(surfaceStep?planarGround(surfaceStep,groundAt):groundAt);
  for (const k of ids) {
    const r = poly[k];
    const ring = [];
    for (let v = ringS[r]; v < ringS[r + 1]; v++) ring.push(pv[2 * v], pv[2 * v + 1]);
    if(surfaceStep){
      const hole=[];for(let h=r+1;h<poly[k+1];h++){hole.push(ring.length/2);for(let v=ringS[h];v<ringS[h+1];v++)ring.push(pv[v*2],pv[v*2+1]);}
      const tri=earcut(ring,hole,2),rgb=prefix==='w'?WATER_C:PARK_C[cls[k]]||PARK_C[0];
      let wet=null;
      if(waterAt&&tri.length){
        const of=ringS[r+1]-ringS[r];
        let l=Infinity,rr=-Infinity,b=Infinity,t=-Infinity;
        for(let v=0;v<of;v++){const x=ring[2*v],z=ring[2*v+1];l=Math.min(l,x);rr=Math.max(rr,x);b=Math.min(b,z);t=Math.max(t,z);}
        wet=waterAt(cls[k],(l+rr)*.5,(b+t)*.5,rr-l>t-b);
      }
      for(let i=0;i<tri.length;i+=3){
       const q=[tri[i],tri[i+1],tri[i+2]].map(v=>[ring[2*v],ring[2*v+1]]);
       if(Math.max(q[0][0],q[1][0],q[2][0])<=x0||Math.min(q[0][0],q[1][0],q[2][0])>=x1||Math.max(q[0][1],q[1][1],q[2][1])<=z0||Math.min(q[0][1],q[1][1],q[2][1])>=z1)continue;
       if(++built%12===0)yield;
       surfaceTriangles(rectClip(q,x0,z0,x1,z1),surfaceStep,(...t)=>{for(const [x,z] of t){
        pos.push(x-cx,polyHeight(flat,wet,lift,()=>terrain(x,z),x,z)+(prefix==='p'?.009*Math.min(4,cls[k]):0),z-cz);col.push(...rgb);
        if(water)water.push(wet?.type??2,wet?.flow?.[0]??0,wet?.flow?.[1]??1);
       } });
      }
      continue;
    }
    const c = clipRing(ring, x0, z0, x1, z1);
    if (c.length < 6) continue;
    const outerLength = c.length;
    const holes = [];
    if (waterAt) for (let h = r + 1; h < poly[k+1]; h++) {
      const raw = [];
      for (let v = ringS[h]; v < ringS[h+1]; v++) raw.push(pv[2*v], pv[2*v+1]);
      const hole = clipRing(raw, x0, z0, x1, z1);
      if (hole.length >= 6) { holes.push(c.length / 2); for (const n of hole) c.push(n); }
    }
    const tri = earcut(c, holes, 2);
    const flatTris = new Float32Array(tri.length * 2);
    for (let t = 0; t < tri.length; t++) { flatTris[2 * t] = c[2 * tri[t]]; flatTris[2 * t + 1] = c[2 * tri[t] + 1]; }
    const tess = flat ? flatTris : yield* tessellateSteps(flatTris, maxEdge);
    let wet = null;
    if (waterAt) {
      let wx = 0, wz = 0, minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (let j = 0; j < outerLength; j += 2) {
        wx += c[j]; wz += c[j + 1]; minX = Math.min(minX, c[j]); maxX = Math.max(maxX, c[j]);
        minZ = Math.min(minZ, c[j + 1]); maxZ = Math.max(maxZ, c[j + 1]);
      }
      wet = waterAt(cls[k], wx / (outerLength / 2), wz / (outerLength / 2), maxX-minX > maxZ-minZ);
    }
    const rgb = prefix === 'w' ? WATER_C : PARK_C[cls[k]] || PARK_C[0];
    for (let t = 0; t < tess.length; t += 6) {
      if (++built % 400 === 0) yield;
      let a = [tess[t], tess[t + 1]], b = [tess[t + 2], tess[t + 3]], d = [tess[t + 4], tess[t + 5]];
      if ((b[1] - a[1]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[1] - a[1]) < 0) { const tmp = b; b = d; d = tmp; }
      for (const q of [a, b, d]) {
        pos.push(q[0] - cx, polyHeight(flat,wet,lift,()=>groundAt(q[0],q[1]),q[0],q[1]), q[1] - cz);
        col.push(rgb[0], rgb[1], rgb[2]);
        if (wet) water.push(wet.type, wet.flow?.[0] ?? 0., wet.flow?.[1] ?? 1.);
      }
    }
  }
  return { pos: Float32Array.from(pos), col: Uint8Array.from(col), ...(water ? { water: Float32Array.from(water) } : {}) };
}
