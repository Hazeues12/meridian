// Walkable interiors. On foot, press E at a building's wall (or land inside one you broke into) to step in.
// Each storey is generated from the real footprint: an outer wall with windows, a corridor down the long axis,
// rooms off it through doorways, a stairwell at the corridor's end, furniture by building type, lights and people.
// You walk it in first person; stairs (Space up / C down) change storey. People trapped by an emergency are inside:
// hold E next to one to carry them out. E by the outer wall leaves on the ground floor; F (fly) leaves through a window.
import { nearerGLSL } from '../core/depth.js';
import * as THREE from 'three';
import earcut from 'earcut';
import {airportHallLayout,airportEntryPoint} from './airport-hall.js';
import {PeopleMesh,lookOf} from './people.js';
import {seedOf} from '../data/businesses.js';
import {placeIndoor,indoorPose,indoorContact,indoorMoveClear} from '../sim/indoor-citizens.js';

export const STOREY = 3.4;
const EYE = 1.62, BODY = 0.35, WALK = 4.2, RUN = 7.5, WALL_T = 0.14, DOOR = 1.3, CORR = 2.4;
const hash = (n) => { n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };

/** Lay out one storey of building i: walls as world-space segments, rooms, stair zone, furniture and people spots. Pure (testable). */
// What stands where in each kind of place. Open rooms have no partitions; the rest keep the corridor and doors.
export const OPEN = new Set(['fastfood', 'restaurant', 'cafe', 'bar', 'market', 'clothes', 'shop', 'pharmacy', 'bank', 'salon', 'garage', 'gym', 'library', 'museum', 'theatre', 'worship']);
const FIT = { // [what fills the floor, spacing along, spacing across, who stands around (0..1)]
  fastfood: ['booth', 3.4, 3.2, 0.5], restaurant: ['dining', 3.6, 3.4, 0.55], cafe: ['dining', 3, 2.8, 0.45], bar: ['stool', 2.4, 2.6, 0.5], market: ['shelf', 4.4, 2.6, 0.3], clothes: ['rail', 3.4, 2.8, 0.3], shop: ['shelf', 4.4, 3, 0.25], pharmacy: ['shelf', 4, 2.6, 0.25],
  bank: ['seat', 3.2, 3.6, 0.35], salon: ['chair', 2.6, 3, 0.5], garage: ['lift', 7, 6.5, 0.3], gym: ['treadmill', 2.6, 3, 0.45], library: ['books', 4, 2.4, 0.2], museum: ['exhibit', 5, 5, 0.35], theatre: ['row', 6.6, 1.4, 0.6], worship: ['pew', 5.4, 1.6, 0.25],
  hospital: ['ward', 3.4, 3.4, 0.5], school: ['pupil', 1.9, 1.9, 0.7], hotel: ['bed', 4.5, 4.5, 0.4],
};
export function layoutStorey(I, i, storey, room = null, near = null, stableKey = null) {
  const layoutSeed=stableKey==null?i:seedOf(String(stableKey)); if(stableKey!=null&&room!=='airport') near=null;
  const open = storey === 0 && OPEN.has(room), fitted = FIT[room] && (open || storey === 0 || ['hospital', 'school', 'hotel', 'museum', 'library'].includes(room)) ? room : null;
  const o = I.vo[i], n = I.vn[i], pts = [];
  for (let k = 0; k < n; k++) pts.push([I.xz[2 * (o + k)], I.xz[2 * (o + k) + 1]]);
  let mx = 0, mz = 0; for (const p of pts) { mx += p[0]; mz += p[1]; } mx /= n; mz /= n;
  let sxx = 0, szz = 0, sxz = 0; for (const p of pts) { const dx = p[0] - mx, dz = p[1] - mz; sxx += dx * dx; szz += dz * dz; sxz += dx * dz; }
  const ang = 0.5 * Math.atan2(2 * sxz, sxx - szz), ux = Math.cos(ang), uz = Math.sin(ang);
  const toW = (u, v) => [mx + ux * u - uz * v, mz + uz * u + ux * v], toL = (x, z) => { const dx = x - mx, dz = z - mz; return [dx * ux + dz * uz, -dx * uz + dz * ux]; };
  let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (const p of pts) { const [u, v] = toL(p[0], p[1]); a0 = Math.min(a0, u); a1 = Math.max(a1, u); b0 = Math.min(b0, v); b1 = Math.max(b1, v); }
  const inside = (u, v) => I._pip(i, ...toW(u, v));
  if(room==='airport'){const hall=airportHallLayout({I,i,pts,toW,toL,inside,ang,a0,a1,b0,b1,near});if(hall)return hall;}
  const floorY = I.base[i] + storey * STOREY, h = I.top[i] - I.base[i];
  const office = h > 20 || (a1 - a0) * (b1 - b0) > 1500;
  const walls = [], rooms = [], seg = (ua, va, ub, vb, keep) => { if (open && !keep) return; // keep only the parts of a wall that stand inside the footprint
    const L = Math.hypot(ub - ua, vb - va), steps = Math.max(1, Math.ceil(L / 0.8));
    let start = null;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps, u = ua + (ub - ua) * t, v = va + (vb - va) * t, ok = s < steps && inside(u + (ub - ua) / steps / 2, v + (vb - va) / steps / 2);
      if (ok && start === null) start = t; if (!ok && start !== null) { walls.push([...toW(ua + (ub - ua) * start, va + (vb - va) * start), ...toW(u, v)]); start = null; }
    }
  };
  const W = b1 - b0, hasCorr = W > 9, vc = (b0 + b1) / 2, uc = (a0 + a1) / 2;
  if (W > 24) { // a big floor plate: open plan around a central core (stairs, lifts, washrooms), desks or living spaces in a grid
    const cu0 = uc - 6, cu1 = uc + 6, cv0 = vc - 4, cv1 = vc + 4, stair = { u0: cu0 + 0.4, u1: cu0 + 5, v0: cv0 + 0.4, v1: cv1 - 0.4 };
    seg(cu0, cv0, cu1, cv0); seg(cu1, cv0, cu1, cv1); seg(cu1, cv1, cu0, cv1); seg(cu0, cv1, cu0, (cv0 + cv1) / 2 + DOOR); seg(cu0, (cv0 + cv1) / 2 - DOOR, cu0, cv0); // core, its door facing the stairs
    seg(cu0 + 5.4, cv0, cu0 + 5.4, cv1);
    for (let u = a0; u < a1; u += 7) for (let v = b0; v < b1; v += 7) { const r = { u0: u, u1: u + 7, v0: v, v1: v + 7 }; if (!(u + 7 > cu0 - 1 && u < cu1 + 1 && v + 7 > cv0 - 1 && v < cv1 + 1)) rooms.push(r); }
    return furnish({ stair, rooms: rooms.sort((p, q) => Math.hypot((p.u0 + p.u1) / 2 - uc, (p.v0 + p.v1) / 2 - vc) - Math.hypot((q.u0 + q.u1) / 2 - uc, (q.v0 + q.v1) / 2 - vc)).slice(0, 140) });
  }
  const stair = { u0: a1 - 5, u1: a1 - 0.6, v0: hasCorr ? vc - CORR / 2 : b0 + 0.6, v1: hasCorr ? vc + CORR / 2 : b0 + 3 };
  // rooms along the long axis, both sides of the corridor (or one open row in a narrow building)
  const rw = office ? 6 : 4.5, cuts = []; for (let u = a0 + rw; u < stair.u0 - 1.5; u += rw * (0.85 + 0.3 * hash(layoutSeed + Math.round(u * 7)))) cuts.push(u);
  const sides = hasCorr ? [[b0, vc - CORR / 2, vc - CORR / 2], [vc + CORR / 2, b1, vc + CORR / 2]] : [[b0, b1, null]];
  for (const [s0, s1, wallV] of sides) {
    let prev = a0;
    for (const u of [...cuts, stair.u0]) {
      if (wallV !== null) { const d = (prev + u) / 2; seg(prev, wallV, d - DOOR / 2, wallV); seg(d + DOOR / 2, wallV, u, wallV); }
      if (u < stair.u0) seg(u, s0, u, s1);
      rooms.push({ u0: prev, u1: u, v0: s0, v1: s1 }); prev = u;
    }
  }
  seg(stair.u0, stair.v0 - (hasCorr ? 0 : 0), stair.u0, hasCorr ? b0 : stair.v1); // the stairwell's side wall (open to the corridor)
  return furnish({ stair, rooms });
  function furnish({ stair, rooms }) {
  // furniture and people, room by room
  const furn = [], people = [];
  if (fitted) return fitOut(furn, people, stair, rooms);
  rooms.forEach((r, k) => {
    const cu = (r.u0 + r.u1) / 2, cv = (r.v0 + r.v1) / 2, s = layoutSeed * 977 + storey * 131 + k * 17;
    if (!inside(cu, cv)) return;
    if (office) {
      for (let du = -1; du <= 1; du += 2) for (let dv = -1; dv <= 1; dv += 2) { const u = cu + du * Math.min(1.4, (r.u1 - r.u0) / 4), v = cv + dv * Math.min(1.2, (r.v1 - r.v0) / 4); if (inside(u, v)) furn.push({ kind: 'desk', at: toW(u, v), rot: ang }); }
    } else {
      const pick = hash(s) * 4 | 0; furn.push({ kind: ['bed', 'sofa', 'table', 'kitchen'][pick], at: toW(cu, cv), rot: ang + (hash(s + 1) < 0.5 ? 0 : Math.PI / 2) });
    }
    const nP = Math.floor(hash(s + 3) * (office ? 3 : 2.2));
    for (let p = 0; p < nP; p++) { const u = r.u0 + 0.8 + (r.u1 - r.u0 - 1.6) * hash(s + 5 + p), v = r.v0 + 0.8 + (r.v1 - r.v0 - 1.6) * hash(s + 9 + p); if (inside(u, v)) people.push({ at: toW(u, v), yaw: hash(s + 11 + p) * 6.28, shirt: hash(s + 13 + p) }); }
  });
  return done(furn, people, stair, rooms);
  }
  function done(furn, people, stair, rooms, counter = null) { return { i, storey, floorY, top: I.top[i], storeys: storeysOf(h), ring: pts, walls, rooms, stair, toW, toL, inside, office, room: fitted, counter, people: people.slice(0, 90), furn: furn.slice(0, 420).map((f,k)=>stableKey==null?f:{...f,id:`${stableKey}:floor:${storey}:layout:${fitted??'room'}:object:${k}`}), ang, entry: null }; }
  /** A shop, ward, classroom or hall: a counter by the door (or an altar, stage or board at the far end) and rows of the right thing. */
  function fitOut(furn, people, stair, rooms) {
    const [kind, su, sv, busy] = FIT[fitted], clear = (u, v, m) => inside(u, v) && inside(u + m, v) && inside(u - m, v) && inside(u, v + m) && inside(u, v - m) && !(u > stair.u0 - 1.4 && u < stair.u1 + 1 && v > stair.v0 - 1.2 && v < stair.v1 + 1.2);
    let counter = null; const [nu, nv] = near ? toL(near[0], near[1]) : [a0 + 2, (b0 + b1) / 2], front = !['theatre', 'worship', 'school', 'hospital'].includes(fitted);
    if (storey === 0) { // the counter: a few steps in from where you came through the door; the altar, stage or desk: at the end
      let best = 1e9; for (let u = a0 + 2; u < a1 - 1; u += 1) for (let v = b0 + 1.6; v < b1 - 1; v += 1) { if (!clear(u, v, 1.3)) continue; const d = front ? Math.abs(Math.hypot(u - nu, v - nv) - 4.5) : (u - a0) * 0.6 + Math.abs(v - (b0 + b1) / 2); if (d < best) { best = d; counter = { u, v }; } }
      if (counter) { counter.at = toW(counter.u, counter.v); furn.push({ kind: { worship: 'altar', theatre: 'stage', school: 'board', garage: 'bench', museum: 'counter' }[fitted] || 'counter', at: counter.at, rot: 0, room: fitted }); // its back shelf points away from the door, square with the walls
        const [cx, cz] = counter.at, [dx, dz] = near ? [cx - near[0], cz - near[1]] : [-ux, -uz], turn = Math.round((Math.atan2(-dx, dz) - ang) / (Math.PI / 2)) * (Math.PI / 2) + ang; furn.at(-1).rot = turn; people.push({ at: [cx - Math.sin(turn) * 0.8, cz + Math.cos(turn) * 0.8], yaw: turn, shirt: 0.5, staff: true }); }
    }
    const spots = []; let n = 0; for (let u = a0 + 1.4; u < a1 - 1; u += su) for (let v = b0 + 1.2; v < b1 - 0.9; v += sv) {
      if (!clear(u, v, Math.min(1, su / 3)) || (counter && Math.abs(u - counter.u) < 2.4 && Math.abs(v - counter.v) < 2.6) || (near && Math.hypot(u - nu, v - nv) < 1.8) || n++ > 4000) continue; spots.push([u, v, n]); }
    if (near) spots.sort((p, q) => Math.hypot(p[0] - nu, p[1] - nv) - Math.hypot(q[0] - nu, q[1] - nv));
    for (const [u, v, n] of spots.slice(0, kind === 'shelf' || kind === 'books' ? 130 : 260)) { const s = layoutSeed * 977 + storey * 131 + n * 17;
      furn.push({ kind, at: toW(u, v), rot: ang, tone: hash(s) }); if (hash(s + 3) < busy * 0.5) people.push({ at: toW(u + (hash(s + 4) - 0.5) * 0.8, v + sv * 0.42), yaw: hash(s + 11) * 6.28, shirt: hash(s + 13) });
    }
    return done(furn, people, stair, rooms, counter);
  }
}

/** Push a circle at (x, z) out of wall segments. Returns the corrected point. */
/** Storeys in a building of height h (a 7 m house has two). */
export const storeysOf = (h) => Math.max(1, Math.round((h - 0.5) / STOREY));

export function collide(x, z, walls, r = BODY) {
  for (let pass = 0; pass < 2; pass++) for (const [ax, az, bx, bz] of walls) {
    const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
    const px = ax + dx * t, pz = az + dz * t, ex = x - px, ez = z - pz, d = Math.hypot(ex, ez), m = r + WALL_T / 2;
    if (d < m) { if (d < 1e-6) { const L = Math.sqrt(L2); x = px - (dz / L) * m; z = pz + (dx / L) * m; continue; } x = px + (ex / d) * m; z = pz + (ez / d) * m; } // standing exactly on the line: step off it sideways
  }
  return [x, z];
}

const FLOOR = { airport:[.70,.73,.75], fastfood: [0.78, 0.76, 0.72], market: [0.8, 0.81, 0.8], hospital: [0.74, 0.82, 0.82], school: [0.66, 0.58, 0.44], bank: [0.6, 0.57, 0.52], garage: [0.42, 0.43, 0.44], gym: [0.25, 0.27, 0.3], museum: [0.5, 0.38, 0.27], theatre: [0.36, 0.12, 0.14], worship: [0.58, 0.54, 0.48], bar: [0.3, 0.2, 0.14], hotel: [0.5, 0.2, 0.2], clothes: [0.84, 0.82, 0.78] };
const WOOD = [0.5, 0.35, 0.22], DARK = [0.13, 0.14, 0.16], STEEL = [0.62, 0.65, 0.68], WHITE = [0.9, 0.9, 0.88], hue = (t, k = 0) => [0.35 + 0.5 * Math.abs(Math.sin(t * 9 + k)), 0.3 + 0.5 * Math.abs(Math.sin(t * 17 + k * 2 + 1)), 0.3 + 0.5 * Math.abs(Math.sin(t * 29 + k * 3 + 2))];
// b(across, up, along, width, height, depth, colour): boxes in the thing's own frame
const FURN = {
  airport_checkin:(t,b)=>{b(0,0,0,4.4,.95,.9,[.22,.32,.46]);b(0,.95,0,4.6,.10,1.05,WHITE);for(const x of [-1.3,1.3]){b(x,1.05,-.18,.45,.4,.08,DARK);b(x,1.0,0,.27,.06,.24,STEEL);}b(-1.9,0,.74,.45,.55,.48,DARK);},
  airport_seating:(t,b)=>{for(let k=-3;k<=3;k++){const x=k*.60;b(x,.43,0,.55,.08,.48,[.20,.30,.40]);b(x,.49,-.24,.55,.47,.08,[.20,.30,.40]);if(k%2===0)b(x,0,0,.075,.43,.09,STEEL);}b(0,.25,0,4.42,.07,.10,STEEL);},
  airport_info:(t,b)=>{b(0,0,0,2.6,1.05,1.05,[.18,.43,.58]);b(0,1.05,0,2.8,.08,1.15,WHITE);b(0,1.13,-.25,.55,.35,.08,DARK);},
  airport_baggage:(t,b)=>{b(0,0,0,6.6,.42,3.0,STEEL);b(0,.42,0,6.4,.10,2.8,DARK);b(0,.52,0,3.8,.65,1.1,[.65,.70,.73]);for(let j=-2;j<=2;j++){const x=j*1.1;b(x,.52,j%2?.93:-.93,.7,.42,.38,hue(t+j*.15));}},
  airport_kiosk:(t,b)=>{b(0,0,0,.68,1.45,.6,[.60,.67,.70]);b(0,1.02,-.32,.45,.36,.04,[.12,.40,.65]);b(0,.82,-.36,.33,.06,.10,DARK);},
  airport_board:(t,b)=>{for(const x of [-1.35,1.35])b(x,0,0,.10,2.6,.1,STEEL);b(0,1.82,0,3.2,.92,.16,[.06,.09,.14]);},
  airport_planter:(t,b)=>{b(0,0,0,1.2,.45,1.2,[.55,.55,.56]);for(const x of [-.25,0,.25])b(x,.45,0,.28,.68,.45,[.16,.37,.22]);},

  counter: (t, b) => { b(0, 0, 0, 3.2, 1.02, 0.7, [0.42, 0.3, 0.2]); b(0, 1.02, 0, 3.4, 0.06, 0.85, [0.82, 0.8, 0.76]); b(0.9, 1.08, 0, 0.42, 0.34, 0.3, DARK); b(-0.8, 1.08, 0, 0.7, 0.3, 0.4, [0.75, 0.86, 0.9]); b(0, 0, 1.5, 3.4, 2.1, 0.35, [0.32, 0.25, 0.2]); for (let k = 0; k < 4; k++) b(-1.2 + k * 0.8, 1.2, 1.3, 0.5, 0.3, 0.2, hue(k * 0.3)); },
  booth: (t, b) => { b(0, 0, 0, 1.2, 0.74, 0.75, WHITE); for (const s of [-1, 1]) { b(0, 0, s * 0.8, 1.25, 0.45, 0.5, hue(t)); b(0, 0.45, s * 1.02, 1.25, 0.6, 0.12, hue(t)); } b(0.2, 0.74, 0, 0.35, 0.04, 0.28, [0.55, 0.3, 0.22]); },
  dining: (t, b) => { b(0, 0.68, 0, 0.95, 0.05, 0.95, WOOD); b(0, 0, 0, 0.12, 0.7, 0.12, DARK); for (const [x, z] of [[-0.85, 0], [0.85, 0], [0, 0.85], [0, -0.85]]) { b(x, 0, z, 0.42, 0.45, 0.42, WOOD); b(x * 1.22, 0.45, z * 1.22, z ? 0.42 : 0.06, 0.45, z ? 0.06 : 0.42, WOOD); } b(0.15, 0.73, 0.1, 0.24, 0.03, 0.24, WHITE); },
  stool: (t, b) => { b(0, 0, 0, 0.7, 1.05, 0.7, [0.3, 0.2, 0.13]); for (const s of [-0.7, 0.7]) { b(s, 0, 0, 0.1, 0.7, 0.1, STEEL); b(s, 0.7, 0, 0.36, 0.08, 0.36, [0.45, 0.14, 0.12]); } b(0.1, 1.05, 0, 0.1, 0.26, 0.1, [0.2, 0.45, 0.3]); },
  shelf: (t, b) => { b(0, 0, 0, 3.2, 1.75, 0.1, [0.7, 0.71, 0.72]); for (const y of [0.1, 0.65, 1.2]) for (const s of [-1, 1]) { b(0, y - 0.04, s * 0.26, 3.2, 0.04, 0.42, STEEL); for (let k = 0; k < 6; k++) b(-1.35 + k * 0.54, y, s * 0.26, 0.42, 0.26 + 0.14 * ((k * 7 + y * 10) % 3) / 2, 0.3, hue(t + y, k)); } },
  rail: (t, b) => { b(0, 1.45, 0, 1.9, 0.04, 0.04, STEEL); for (const s of [-0.95, 0.95]) b(s, 0, 0, 0.05, 1.5, 0.05, STEEL); for (let k = 0; k < 11; k++) b(-0.85 + k * 0.17, 0.55, 0, 0.09, 0.88, 0.45, hue(t + k * 0.03, k % 3)); },
  seat: (t, b) => { for (const s of [-0.6, 0, 0.6]) { b(s, 0.4, 0, 0.5, 0.07, 0.48, [0.2, 0.3, 0.42]); b(s, 0.47, -0.24, 0.5, 0.45, 0.06, [0.2, 0.3, 0.42]); } b(0, 0.2, 0, 1.8, 0.05, 0.06, STEEL); },
  chair: (t, b) => { b(0, 0, 0, 0.3, 0.45, 0.3, STEEL); b(0, 0.45, 0, 0.62, 0.14, 0.6, hue(t)); b(0, 0.6, -0.3, 0.62, 0.65, 0.12, hue(t)); b(0, 0.9, 1.1, 0.95, 1.2, 0.04, [0.72, 0.84, 0.9]); b(0, 0.75, 1.0, 1.1, 0.06, 0.35, WHITE); },
  lift: (t, b) => { for (const s of [-1.5, 1.5]) b(s, 0, 0, 0.3, 2.6, 0.4, [0.75, 0.55, 0.12]); b(0, 1.3, 0, 1.8, 0.5, 4.3, hue(t)); b(0, 1.8, -0.2, 1.6, 0.48, 2.2, [0.25, 0.3, 0.34]); for (const x of [-0.85, 0.85]) for (const z of [-1.35, 1.35]) b(x, 1.05, z, 0.22, 0.6, 0.6, DARK); },
  bench: (t, b) => { b(0, 0, 0, 3, 0.9, 0.7, [0.35, 0.36, 0.38]); b(0, 1.2, 0.4, 3, 1, 0.05, [0.5, 0.52, 0.5]); for (let k = 0; k < 6; k++) b(-1.2 + k * 0.48, 1.35 + (k % 2) * 0.3, 0.34, 0.08, 0.42, 0.05, STEEL); },
  treadmill: (t, b) => { b(0, 0.1, 0, 0.7, 0.14, 1.8, DARK); for (const s of [-0.34, 0.34]) b(s, 0.2, 0.8, 0.06, 1.1, 0.06, STEEL); b(0, 1.25, 0.8, 0.7, 0.3, 0.08, [0.2, 0.5, 0.6]); },
  books: (t, b) => { b(0, 0, 0, 3, 2.1, 0.08, WOOD); for (let y = 0; y < 5; y++) for (const s of [-1, 1]) { b(0, y * 0.42, s * 0.16, 3, 0.03, 0.28, WOOD); for (let k = 0; k < 9; k++) b(-1.35 + k * 0.33, y * 0.42 + 0.03, s * 0.16, 0.3, 0.26 + 0.08 * ((k + y) % 3) / 2, 0.2, hue(t + y * 0.2, k).map((q) => q * 0.75)); } },
  exhibit: (t, b) => { b(0, 0, 0, 1.1, 0.95, 1.1, WHITE); b(0, 0.95, 0, 0.35, 0.4 + t * 0.6, 0.35, t > 0.5 ? [0.6, 0.42, 0.2] : [0.4, 0.5, 0.45]); b(0, 1.0 + 0.4 + t * 0.6, 0, 0.55, 0.12, 0.3, t > 0.5 ? [0.6, 0.42, 0.2] : [0.4, 0.5, 0.45]); b(0, 0.6, 0.56, 0.4, 0.2, 0.02, DARK); },
  row: (t, b) => { for (let k = 0; k < 9; k++) { const x = -2.4 + k * 0.6; b(x, 0.38, 0, 0.52, 0.12, 0.5, [0.55, 0.1, 0.14]); b(x, 0.45, -0.26, 0.52, 0.62, 0.1, [0.5, 0.09, 0.13]); } },
  stage: (t, b) => { b(0, 0, -0.5, 8, 0.7, 3, WOOD); b(0, 0.7, -1.9, 8, 2.3, 0.1, [0.92, 0.92, 0.9]); for (const s of [-4, 4]) b(s, 0, -0.6, 0.7, 3, 2.6, [0.5, 0.08, 0.12]); },
  pew: (t, b) => { b(0, 0.4, 0, 4.2, 0.06, 0.42, WOOD); b(0, 0.4, -0.22, 4.2, 0.55, 0.06, WOOD); for (const s of [-2.1, 0, 2.1]) b(s, 0, 0, 0.07, 0.9, 0.45, WOOD); },
  altar: (t, b) => { b(0, 0, 0, 5, 0.25, 2.6, [0.7, 0.66, 0.6]); b(0, 0.25, 0, 2.2, 1, 0.8, [0.86, 0.83, 0.76]); for (const s of [-0.8, 0.8]) { b(s, 1.25, 0, 0.08, 0.4, 0.08, WHITE); b(s, 1.65, 0, 0.05, 0.09, 0.05, [2.2, 1.6, 0.6]); } b(0, 0.25, -1.1, 3, 2.4, 0.1, [0.6, 0.46, 0.24]); },
  ward: (t, b) => { b(0, 0.35, 0, 0.95, 0.3, 2, WHITE); b(0, 0.65, -0.75, 0.6, 0.1, 0.35, [0.95, 0.95, 0.97]); b(0, 0.66, 0.3, 0.97, 0.06, 1.3, [0.55, 0.75, 0.82]); for (const s of [-0.5, 0.5]) b(s, 0.3, 0, 0.04, 0.6, 1.9, STEEL); b(0.95, 0, -0.8, 0.05, 1.7, 0.05, STEEL); b(0.95, 1.4, -0.8, 0.16, 0.24, 0.06, [0.8, 0.9, 0.95]); b(-1, 0, -0.75, 0.5, 0.75, 0.45, WOOD); },
  pupil: (t, b) => { b(0, 0.66, 0.2, 0.7, 0.05, 0.5, [0.72, 0.56, 0.36]); for (const s of [-0.3, 0.3]) b(s, 0, 0.2, 0.04, 0.66, 0.4, STEEL); b(0, 0.4, -0.35, 0.4, 0.05, 0.4, [0.2, 0.42, 0.55]); b(0, 0.45, -0.54, 0.4, 0.4, 0.04, [0.2, 0.42, 0.55]); },
  board: (t, b) => { b(0, 0.9, -0.9, 3.6, 1.2, 0.06, [0.12, 0.28, 0.2]); b(0, 0, 0, 1.6, 0.76, 0.7, WOOD); b(0.4, 0.76, 0, 0.3, 0.2, 0.3, [0.7, 0.2, 0.16]); },
};

export class InteriorMode {
  constructor(scene, buildings) {
    this.scene = scene; this.B = buildings; this.active = false; this.group = new THREE.Group(); this.group.name = 'interior'; scene.add(this.group);
    this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
    const lift = (m) => { m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <logdepthbuf_vertex>', '#include <logdepthbuf_vertex>\n' + nearerGLSL('0.96')); }; m.customProgramCacheKey = () => 'inside'; return m; }; lift(this.mat); // on a slope the ground outside is higher than the floor: the room always wins
    this.glass = new THREE.MeshStandardMaterial({ color: 0x9fc4dd, transparent: true, opacity: 0.18, roughness: 0.05, metalness: 0.4, side: THREE.DoubleSide, depthWrite: false });
    this.lamp = new THREE.PointLight(0xfff0dc, 0, 14, 1.4); this.hemi = new THREE.HemisphereLight(0xf2eee6, 0xb4aca0, 0); this.group.add(this.lamp, this.hemi);
    this.fire = new THREE.PointLight(0xff6a2a, 0, 25, 1.2); this.group.add(this.fire);
    this.pos = { x: 0, z: 0 }; this.t = 0; this.trapped = []; this.hold = 0;
  }

  /** Step in: building i at the storey nearest height y, standing at (x, z) or the nearest spot inside. */
  enter(i, x, y, z, trappedCount = 0, shop = null, occupied = null) {
    this.shop = shop; this.door = [x, z]; this.buyT = 0; this.item = 0;
    const I = this.B; if (!I.valid[i]) return false;
    const storey = shop?.room==='airport'?0:Math.max(0, Math.min(storeysOf(I.top[i] - I.base[i]) - 1, Math.floor((y - I.base[i]) / STOREY)));
    this.occupied?.release(); this.occupied=occupied; this.incidentAuthority=trappedCount>0; this.building = i; this.trappedLeft = trappedCount; this._build(storey);
    let p = this.L.entry??[x,z]; if (!I._pip(i, p[0], p[1])) { const [cx, cz] = this.L.toW(...this._centreOfRoom()); p = [cx, cz]; }
    [this.pos.x, this.pos.z] = collide(p[0], p[1], this.L.walls); this.active = true; this.t = 0;
    return true;
  }
  leave() { this.active = false; this.occupied?.release(); this.occupied=null; this._clear(); this.lamp.intensity = 0; this.hemi.intensity = 0; this.fire.intensity = 0; }

  _centreOfRoom() { const r = this.L.rooms.find((q) => this.L.inside((q.u0 + q.u1) / 2, (q.v0 + q.v1) / 2)) || this.L.rooms[0]; return r ? [(r.u0 + r.u1) / 2, (r.v0 + r.v1) / 2] : [0, 0]; }
  _clear() {
    for (const c of [...this.group.children]) if(c.isMesh){this.group.remove(c);c.geometry.dispose();if(c.userData.airportOwned){c.material.map?.dispose();c.material.dispose();c.customDepthMaterial?.dispose();}}
    this.airportActors=null;this.airportBoard=null;this.indoorActors=null;this.indoorRows=[];this.nearCitizen=null;this.occupied?.release();
  }

  _build(storey) {
    this._clear();
    const L = this.L = layoutStorey(this.B, this.building, storey, this.shop?.room, this.door, this.occupied?.key), y = L.floorY, H = L.ceiling??STOREY - 0.25;
    const pos = [], col = [], push = (x, yy, z, c) => { pos.push(x, yy, z); col.push(...c); };
    const quad = (a, b, c, d, cl) => { for (const p of [a, b, c, a, c, d]) push(p[0], p[1], p[2], cl); };
    const box = (cx, cy, cz, sx, sy, sz, rot, cl) => { // an oriented box
      const cs = Math.cos(rot), sn = Math.sin(rot), P = (dx, dy, dz) => [cx + dx * cs - dz * sn, cy + dy, cz + dx * sn + dz * cs];
      const X = sx / 2, Z = sz / 2, v = [P(-X, 0, -Z), P(X, 0, -Z), P(X, 0, Z), P(-X, 0, Z), P(-X, sy, -Z), P(X, sy, -Z), P(X, sy, Z), P(-X, sy, Z)];
      const sh = (k) => cl.map((q) => q * k);
      quad(v[4], v[5], v[6], v[7], cl); quad(v[0], v[1], v[5], v[4], sh(0.8)); quad(v[1], v[2], v[6], v[5], sh(0.7)); quad(v[2], v[3], v[7], v[6], sh(0.8)); quad(v[3], v[0], v[4], v[7], sh(0.7));
    };
    // floor and ceiling from the real footprint
    const ring=L.ring.flat(),holes=[];for(const r of L.holes??[]){holes.push(ring.length/2);ring.push(...r.flat());}const tri = earcut(ring, holes, 2), floorC = FLOOR[L.room] ?? (L.office ? [0.55, 0.56, 0.58] : [0.62, 0.48, 0.34]), ceilC = [0.9, 0.9, 0.88];
    for (let t = 0; t < tri.length; t += 3) for (const [yy, c] of [[y, floorC], [y + H, ceilC]]) for (const k of [tri[t], tri[t + 1], tri[t + 2]]) push(ring[2 * k], yy, ring[2 * k + 1], c);
    // outer walls: solid below the sill and above the head, mullions between windows
    const wallC = L.office ? [0.82, 0.83, 0.84] : [0.86, 0.8, 0.7], glassQ = [];const sill=L.room==='airport'?.28:.9,head=L.room==='airport'?H-.35:2.4;
    for (let k = 0; k < L.ring.length; k++) {
      const [ax, az] = L.ring[k], [bx, bz] = L.ring[(k + 1) % L.ring.length], len = Math.hypot(bx - ax, bz - az);
      quad([ax, y, az], [bx, y, bz], [bx, y + sill, bz], [ax, y + sill, az], wallC); quad([ax, y + head, az], [bx, y + head, bz], [bx, y + H, bz], [ax, y + H, az], wallC);
      const nm = Math.max(1, Math.floor(len / 1.6));
      for (let m = 0; m <= nm; m++) { const t = m / nm, px = ax + (bx - ax) * t, pz = az + (bz - az) * t, dx = (bx - ax) / len * 0.12, dz = (bz - az) / len * 0.12; quad([px - dx, y + sill, pz - dz], [px + dx, y + sill, pz + dz], [px + dx, y + head, pz + dz], [px - dx, y + head, pz - dz], wallC); }
      glassQ.push([ax, az, bx, bz]);
    }
    // partitions
    const partC = L.office ? [0.78, 0.8, 0.83] : [0.88, 0.84, 0.76];
    for (const [ax, az, bx, bz] of L.walls) { const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz); if (l < 0.2) continue; box((ax + bx) / 2, y, (az + bz) / 2, l, H, WALL_T, Math.atan2(dz, dx), partC); }
    // the stairwell: a flight going up (and one down, unless on the ground floor)
    const S = L.stair, steps = L.room==='airport'?0:10;
    for (let k = 0; k < steps; k++) { const u = S.u0 + 0.3 + (S.u1 - S.u0 - 0.6) * (k / steps), [sx, sz] = L.toW(u, (S.v0 + S.v1) / 2); box(sx, y, sz, (S.u1 - S.u0) / steps, (k + 1) * (H / steps) * 0.5, (S.v1 - S.v0) * 0.45, L.ang, [0.6, 0.6, 0.62]); }
    // furniture
    for (const f of L.furn) {
      const [x, z] = f.at;
      if (FURN[f.kind]) { const cs = Math.cos(f.rot), sn = Math.sin(f.rot); FURN[f.kind](f.tone ?? 0.5, (dx, dy, dz, sx, sy, sz, c) => box(x + dx * cs - dz * sn, y + dy, z + dx * sn + dz * cs, sx, sy, sz, f.rot, c)); }
      else if (f.kind === 'desk') { box(x, y, z, 1.6, 0.74, 0.8, f.rot, [0.55, 0.45, 0.34]); box(x, y + 0.74, z - 0.2, 0.55, 0.38, 0.06, f.rot, [0.12, 0.13, 0.15]); box(x + 0.1, y, z + 0.7, 0.5, 0.48, 0.5, f.rot, [0.2, 0.22, 0.26]); }
      else if (f.kind === 'bed') { box(x, y, z, 2.0, 0.5, 1.6, f.rot, [0.85, 0.85, 0.9]); box(x - 0.85, y, z, 0.15, 1.0, 1.6, f.rot, [0.45, 0.32, 0.22]); }
      else if (f.kind === 'sofa') { box(x, y, z, 2.1, 0.45, 0.9, f.rot, [0.35, 0.42, 0.55]); box(x, y, z - 0.4, 2.1, 0.85, 0.2, f.rot, [0.33, 0.4, 0.52]); box(x, y, z + 1.4, 1.1, 0.42, 0.6, f.rot, [0.4, 0.3, 0.22]); }
      else if (f.kind === 'table') { box(x, y, z, 1.4, 0.75, 0.9, f.rot, [0.5, 0.36, 0.24]); for (const d of [-0.9, 0.9]) box(x + d, y, z, 0.45, 0.46, 0.45, f.rot, [0.4, 0.3, 0.2]); }
      else { box(x, y, z, 2.4, 0.9, 0.62, f.rot, [0.8, 0.8, 0.78]); box(x, y + 1.5, z - 0.1, 2.4, 0.7, 0.35, f.rot, [0.7, 0.55, 0.4]); }
    }
    // ceiling lights
    for (const r of L.rooms) { const [x, z] = L.toW((r.u0 + r.u1) / 2, (r.v0 + r.v1) / 2); if (L.inside((r.u0 + r.u1) / 2, (r.v0 + r.v1) / 2)) box(x, y + H - 0.04, z, 1.2, 0.03, 0.3, L.ang, [2.2, 2.2, 2.0]); }
    // people (and the trapped, standing by the windows furthest from the stairs)
    this.trapped = [];
    const person = (x, z, yaw, shirt, cl) => { box(x, y, z, 0.32, 0.85, 0.22, yaw, [0.22, 0.24, 0.3]); box(x, y + 0.85, z, 0.42, 0.62, 0.26, yaw, cl || [0.3 + shirt * 0.6, 0.35 + (1 - shirt) * 0.4, 0.55 - shirt * 0.3]); box(x, y + 1.47, z, 0.2, 0.24, 0.22, yaw, [0.78, 0.62, 0.5]); };
    if(!this.occupied) for (const p of L.people) person(p.at[0], p.at[1], p.yaw, p.shirt);
    // the trapped wait in the rooms furthest from the stairs, a few per floor until everyone is placed
    const want = Math.min(this.trappedLeft, 6), [su,sv]=L.room==='airport'?L.toL(...L.entry):[(S.u0+S.u1)/2,(S.v0+S.v1)/2];
    const far = L.rooms.filter((r) => L.inside((r.u0 + r.u1) / 2, (r.v0 + r.v1) / 2)).sort((a, b) => Math.hypot((b.u0 + b.u1) / 2 - su, (b.v0 + b.v1) / 2 - sv) - Math.hypot((a.u0 + a.u1) / 2 - su, (a.v0 + a.v1) / 2 - sv));
    for (let k = 0; k < far.length && this.trapped.length < want; k++) { const r = far[k], [x, z] = L.toW((r.u0 + r.u1) / 2, (r.v0 + r.v1) / 2); this.trapped.push({ x, z }); }
    this._trappedMesh();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, this.mat); m.frustumCulled = false; this.group.add(m);
    const gp = []; for (const [ax, az, bx, bz] of glassQ) for (const p of [[ax, y + sill, az], [bx, y + sill, bz], [bx, y + head, bz], [ax, y + sill, az], [bx, y + head, bz], [ax, y + head, az]]) gp.push(...p);
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3)); gg.computeVertexNormals(); const gm = new THREE.Mesh(gg, this.glass); gm.frustumCulled = false; this.group.add(gm);
    this.walls = [...L.walls,...(L.obstacleWalls??[])];for(const r of [L.ring,...(L.holes??[])])for(let k=0;k<r.length;k++)this.walls.push([...r[k],...r[(k+1)%r.length]]);
    if(L.room==='airport')this._makeAirportActors(L);
    else if(this.occupied&&!this.incidentAuthority){this.indoorActors=new PeopleMesh(24,0);this.indoorActors.mesh.userData.airportOwned=true;this.indoorActors.mesh.name='Fictional residents';this.indoorActors.mesh.castShadow=false;this.group.add(this.indoorActors.mesh);this._updateIndoor();}
  }
  _updateIndoor(){
    const C=this.occupied,P=this.indoorActors,L=this.L;if(!C||!P)return;
    this.indoorRows=placeIndoor(L,C.roster(L),24,C.memory?.()); C.claim(this.indoorRows);
    this.indoorRows.forEach(a=>{a.look=lookOf(a.seed,a.p.age);});this.indoorRefresh=1;
    this._poseIndoor();
  }
  _poseIndoor(){
    const C=this.occupied,P=this.indoorActors;if(!C||!P)return;
    const O=this.indoorObject??=new THREE.Object3D(),concern=C.concerned?.()??false;
    this.indoorRows.forEach((a,k)=>{
      const p=indoorPose(a,this.t,concern),look=a.look;if(this.active&&!indoorMoveClear([a.renderX??a.x,a.renderZ??a.z],[p.x,p.z],[this.pos])){p.x=a.renderX??a.x;p.z=a.renderZ??a.z;p.stride=0;}a.renderX=p.x;a.renderZ=p.z;O.position.set(p.x,a.y,p.z);O.rotation.set(0,p.yaw,0);O.scale.setScalar(look.scale);O.updateMatrix();
      P.put(k,O.matrix,look,p.phase,p.stride,0);
    });P.done(this.indoorRows.length);
  }
  _makeAirportActors(L){
    const paths=L.paths??[],count=paths.length;
    const actor=(geom,color)=>{
      const mesh=new THREE.InstancedMesh(geom,new THREE.MeshStandardMaterial({color,roughness:.8}),count);
      mesh.userData.airportOwned=true;mesh.frustumCulled=false;this.group.add(mesh);return mesh;
    };
    if(count){
      const people=new PeopleMesh(count,0),bag=actor(new THREE.BoxGeometry(.35,.52,.27),0x4a525d);
      people.mesh.userData.airportOwned=true;people.mesh.castShadow=false;people.mesh.name='Airport passengers';
      this.group.add(people.mesh);
      const airportSeed=String(this.shop?.airport??'AP').split('').reduce((v,c)=>v*31+c.charCodeAt(0),0);
      const looks=paths.map((p,i)=>{const l=lookOf(Math.abs(airportSeed)*.01+i*31+7);l.flags&=~32;return l;});
      this.airportActors={paths,people,looks,head:people.mesh,bag,o:new THREE.Object3D()};
      this._updateAirportActors(0);
    }
    const f=L.furn.find(p=>p.kind==='airport_board');
    if(f&&typeof document!=='undefined'){
      const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=320;const ctx=canvas.getContext('2d');
      if(ctx){
        const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;
        const board=new THREE.Mesh(new THREE.PlaneGeometry(3.08,.85),new THREE.MeshBasicMaterial({map:tex,side:THREE.DoubleSide}));
        board.userData.airportOwned=true;board.name='Simulated flight information';
        board.position.set(f.at[0]-Math.sin(f.rot)*.105,L.floorY+2.28,f.at[1]-Math.cos(f.rot)*.105);board.rotation.y=-f.rot;
        this.group.add(board);this.airportBoard={canvas,ctx,tex,last:''};
        this._updateAirportBoard([]);
      }
    }
  }
  _updateAirportActors(t){
    const A=this.airportActors;if(!A)return;const y=this.L.floorY,O=A.o;
    const pose=(mesh,i,x,y,z,yaw,rx=0,scale=1)=>{O.position.set(x,y,z);O.rotation.set(rx,yaw,0);O.scale.setScalar(scale);O.updateMatrix();mesh.setMatrixAt(i,O.matrix);};
    A.paths.forEach((p,i)=>{
      const dx=p.b[0]-p.a[0],dz=p.b[1]-p.a[1],length=Math.hypot(dx,dz)||1,cycle=(t*p.speed/length+p.offset*2)%2,u=cycle<=1?cycle:2-cycle,dir=cycle<=1?1:-1;
      const x=p.a[0]+dx*u,z=p.a[1]+dz*u,yaw=Math.atan2(-dx*dir,-dz*dir),sx=Math.cos(yaw),sz=-Math.sin(yaw),phase=t*8.5+p.offset*14;
      const look=A.looks[i];
      O.position.set(x,y,z);O.rotation.set(0,yaw,0);O.scale.setScalar(look.scale);O.updateMatrix();
      A.people.put(i,O.matrix,look,phase,.74,0);
      pose(A.bag,i,x+sx*.43,y+.31,z+sz*.43,yaw,0,p.bag?1:.001);
    });
    A.people.done(A.paths.length);A.bag.instanceMatrix.needsUpdate=true;
  }
  _updateAirportBoard(flights){
    const B=this.airportBoard;if(!B)return;
    const rows=flights.slice(0,2).map(p=>[p.id,p.from+' → '+p.to,p.phase,p.passengers]);
    const key=JSON.stringify(rows);if(B.last===key)return;B.last=key;
    const c=B.ctx;c.fillStyle='#0c1a2b';c.fillRect(0,0,1024,320);c.fillStyle='#ffd36b';c.font='bold 48px system-ui';c.fillText('MERIDIAN  ·  SIMULATED FLIGHTS',28,56);
    c.fillStyle='#a8bad0';c.font='31px system-ui';c.fillText('FLIGHT          ROUTE            STATUS',28,112);
    c.font='bold 38px monospace';
    rows.forEach((r,i)=>{c.fillStyle=i%2?'#afe0cf':'#f1f4ff';c.fillText(r[0]+'   '+r[1]+'   '+r[2],28,175+i*62,970);});
    if(!rows.length){c.fillStyle='#b9c8d8';c.font='34px system-ui';c.fillText('Flight information updates in flight mode.',28,190);}
    B.tex.needsUpdate=true;
  }

  _trappedMesh() {
    if (this.trapMesh) { this.group.remove(this.trapMesh); this.trapMesh.geometry.dispose(); }
    const pos = [], y = this.L.floorY;
    for (const p of this.trapped) { const g = new THREE.CapsuleGeometry(0.22, 1.1, 3, 8); g.translate(p.x, y + 0.8, p.z); const a = g.toNonIndexed().attributes.position.array; for (let k = 0; k < a.length; k++) pos.push(a[k]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    this.trapMesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xff7043, emissive: 0x7a1d00, emissiveIntensity: 0.6 })); this.trapMesh.frustumCulled = false; this.group.add(this.trapMesh);
  }

  /** One frame inside. inp: game input snapshot; aim: {yaw, pitch}. Returns events: [{kind:'exit'|'rescue'|'storey'|'fly'}]. */
  step(dt, inp, aim, opts = {}) {
    const ev = []; if (!this.active) return ev;
    this.t += dt; const L = this.L; if(this.indoorActors){if((this.indoorRefresh-=dt)<=0)this._updateIndoor();else this._poseIndoor();}
    if(L.room==='airport'){this._updateAirportActors(this.t);this._updateAirportBoard(opts.airportFlights??[]);}
    // walk, relative to where you look
    const f = [Math.sin(aim.yaw), -Math.cos(aim.yaw)], r = [Math.cos(aim.yaw), Math.sin(aim.yaw)], sp = inp.boost || inp.run ? RUN : WALK;
    let vx = (f[0] * (inp.throttle || 0) + r[0] * (inp.strafe || 0)) * sp, vz = (f[1] * (inp.throttle || 0) + r[1] * (inp.strafe || 0)) * sp;
    const prior=[this.pos.x,this.pos.z];const next=collide(this.pos.x+vx*dt,this.pos.z+vz*dt,this.walls);
    if(this.B._pip(L.i,...next)&&indoorMoveClear(prior,next,this.indoorRows??[]))[this.pos.x,this.pos.z]=next;else [this.pos.x,this.pos.z]=prior;
    // stairs: in the stairwell, Space climbs and C goes down a storey
    const [u, v] = L.toL(this.pos.x, this.pos.z), S = L.stair, onStair = u > S.u0 && u < S.u1 && v > S.v0 - 0.5 && v < S.v1 + 0.5;
    this.onStair = onStair;
    if (onStair && (this._stairT = (this._stairT || 0) - dt) <= 0) {
      const dir = inp.lift > 0.5 || inp.jump ? 1 : inp.lift < -0.5 ? -1 : 0;
      if (dir && L.storey + dir >= 0 && L.storey + dir < L.storeys) { const keep = [this.pos.x, this.pos.z]; this._build(L.storey + dir); [this.pos.x, this.pos.z] = collide(...keep, this.walls); this._stairT = 0.6; ev.push({ kind: 'storey', storey: this.L.storey }); }
    }
    // trapped people: hold E beside one to carry them out
    let nearT = -1; this.trapped.forEach((p, k) => { if (Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 1.6) nearT = k; });
    this.nearTrapped = nearT >= 0;
    if (nearT >= 0 && inp.interactHeld) { this.hold += dt; if (this.hold > 1.2) { this.hold = 0; this.trapped.splice(nearT, 1); this.trappedLeft = Math.max(0, this.trappedLeft - 1); this._trappedMesh(); ev.push({ kind: 'rescue' }); } } else this.hold = 0;
    // leaving: E by an outer wall on the ground floor; F through a window on any floor
    let wallD = 1e9; for (let k = 0; k < L.ring.length; k++) { const [ax, az] = L.ring[k], [bx, bz] = L.ring[(k + 1) % L.ring.length], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((this.pos.x - ax) * dx + (this.pos.z - az) * dz) / (dx * dx + dz * dz || 1))); wallD = Math.min(wallD, Math.hypot(this.pos.x - ax - dx * t, this.pos.z - az - dz * t)); }
    this.byOuterWall = wallD < 1.2;
    // the counter: hold E to buy what they sell
    const C = L.counter, sell = this.shop?.items?.length && C && Math.hypot(C.at[0] - this.pos.x, C.at[1] - this.pos.z) < 2.9; this.atCounter = !!sell; this.buyT = Math.max(0, (this.buyT || 0) - dt);
    if (sell && inp.interactHeld && nearT < 0 && !this.buyT) { if ((this.hold2 = (this.hold2 || 0) + dt) > 0.5) { this.hold2 = 0; this.buyT = 1.6; ev.push({ kind: 'buy', item: this.item ?? 0 }); } } else if (!inp.interactHeld) { if (sell && this.hold2 > 0 && this.hold2 < 0.3 && this.shop.items.length > 1) { this.item = ((this.item ?? 0) + 1) % this.shop.items.length; ev.push({ kind: 'browse', item: this.item }); } this.hold2 = 0; } // a tap: the next thing on the shelf
    if (inp.interact && nearT < 0 && !sell && (this.byOuterWall||L.room==='airport') && L.storey === 0) ev.push({ kind: 'exit' });
    const nearCitizen=!sell&&nearT<0&&!(this.byOuterWall&&this.L.storey===0)&&!onStair&&this.indoorRows?.find(q=>indoorContact(this.L,q,this.pos.x,this.pos.z));
    this.nearCitizen=nearCitizen||null; if(inp.interact&&nearCitizen&&!ev.length)ev.push({kind:'occupant',seed:nearCitizen.seed,activity:this.occupied?.concerned()?'concerned after a fictional incident':nearCitizen.activity});
    if (inp.toggleFly) ev.push({ kind: 'fly' });
    // light: warm room light that follows you, daylight through the windows, firelight in a burning building
    this.lamp.position.set(this.pos.x, L.floorY + 2.6, this.pos.z); this.lamp.intensity = 2.2;
    this.hemi.intensity = 0.55 + (1 - (opts.night ?? 0)) * 0.3;
    this.fire.intensity = opts.burning ? 12 * (0.8 + 0.2 * Math.sin(this.t * 13) * Math.sin(this.t * 7.3)) : 0; this.fire.position.set(...L.toW(L.rooms[0] ? L.rooms[0].u0 + 1 : 0, 0).flatMap((q, k) => k ? [L.floorY + 1.5, q] : [q]));
    return ev;
  }

  /** Camera: eye height, looking where you aim. */
  eye() { return [this.pos.x, this.L.floorY + EYE, this.pos.z]; }
  get label() { const L = this.L; if(L?.room==='airport')return (this.shop?.airport??'Airport')+' public concourse · inferred layout · E: exit · F: fly out';return L ? `${this.shop && (L.room || L.storey === 0) ? this.shop.name : 'Inside'}${this.atCounter ? ((it) => ` · hold E: ${it.name}, ${it.left === 0 ? 'sold out' : it.tag ?? '$' + it.price.toFixed(2)}${this.shop.items.length > 1 ? ' · tap E: next' : ''}`)(this.shop.items[this.item ?? 0] ?? this.shop.items[0]) : ''} · floor ${L.storey + 1} of ${L.storeys}${this.onStair ? ' · stairs: Space up, C down' : ''}${this.nearTrapped ? ' · hold E to carry them out' : ''}${this.byOuterWall && L.storey === 0 ? ' · E: go outside' : ''}${this.nearCitizen?' · E: talk to resident':''} · F: fly out` : ''; }
}
