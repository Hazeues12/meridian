// Connects the Director's rules to the live world (buildings, traffic, physics, effects). Kept thin on purpose: all rules live in incidents.js.
import { chicagoBridgeSite } from './chicago-run.js';
import { INCIDENT_TYPES } from './incidents.js';
import { makeCrimeAdapter } from './crime-adapter.js';

const WEIGHTS = { fire: 3, crash: 3, collapse: 1.4, hostage: 1.4, armored: 1.4, villain: 1, flood: 1, storm: 0.5, tanks: 0.8 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function makeIncidentAdapter(game) {
  const { buildings: B, damage: D, physics: P, fx, bus } = game;
  // traffic is rebuilt as the hero moves, so always read the current one
  const city = (x, z) => game.stream.hasCity(x, z, 600);
  const groundAt = (x, z) => game.env.groundAt(x, z);

  function nearestRoad(x, z, R = 450) { // nearest vertex of a drivable main street, through the traffic grid
    let best = -1, bd = Infinity;
    for (let gx = Math.floor((x - R) / 128); gx <= Math.floor((x + R) / 128); gx++) for (let gz = Math.floor((z - R) / 128); gz <= Math.floor((z + R) / 128); gz++) {
      for (const v of game.traffic.grid.get(gx * 65537 + gz) || []) {
        if (game.traffic.cls[game.traffic.segPoly[v]] > 3) continue;
        const d = Math.hypot(game.traffic.rv[2 * v] - x, game.traffic.rv[2 * v + 1] - z); if (d < bd) { bd = d; best = v; }
      }
    }
    return best;
  }
  function nearestBuilding(x, z) { const i = pickBuilding(x, z, 380, 18, 180); return i >= 0 ? i : pickBuilding(x, z, 750, 6, 90); } // low towns have fires and collapses too
  function pickBuilding(x, z, R, low, floor) { // a mid-rise or tower that is intact and not already burning
    let best = -1, bd = Infinity; const bb = B.bb;
    B.queryRadius(x, z, R, (i) => {
      if (!B.alive[i] || D.burning.has(i) || D.collapsed.has(i)) return;
      const h = B.top[i] - B.base[i], w = bb[4 * i + 2] - bb[4 * i], l = bb[4 * i + 3] - bb[4 * i + 1];
      if (h < low || h > 150 || w * l < floor) return;
      const d = Math.hypot((bb[4 * i] + bb[4 * i + 2]) / 2 - x, (bb[4 * i + 1] + bb[4 * i + 3]) / 2 - z); if (d < bd) { bd = d; best = i; }
    });
    return best;
  }
  function accessPoint(i, x, z) {
    const [minX, minZ, maxX, maxZ] = B.bb.subarray(i * 4, i * 4 + 4);
    // The incident's fire/actors belong to the structure. Evacuation happens outside it.
    for (const gap of [8, 16, 24]) {
      for (const [px, pz] of [[x, maxZ + gap], [maxX + gap, z], [x, minZ - gap], [minX - gap, z]]) {
        const py = groundAt(px, pz);
        if (Number.isFinite(py) && landAt(px, pz) && B.containsAt(px, py + 2, pz) < 0 && B.containsAt(px, py + 12, pz) < 0) return { x: px, y: py, z: pz };
      }
    }
    return null;
  }
  /** A storm surge on the real coast: the terrain flood model (sim/coastal.js) pushes sea water inland over the real ground. Returns where, or null if there is no sea within a couple of km. */
  function surgeNear(x, z, amp, label) {
    const C = game.coastal; if (!C || C.event?.hold) return null;
    for (const r of [0, 450, 900, 1500, 2300]) for (let k = 0; k < (r ? 8 : 1); k++) {
      const a = (k / 8) * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      if (landAt(px, pz) && C.start(px, pz, amp, label)) { C.hold(amp); return { x: px, z: pz }; }
    }
    return null;
  }
  const landAt = (x, z) => { const ll = game.frame.toLL(x, z); return game.hf.isLand(ll.lat, ll.lon); };
  const killCheck = (b) => { // a destroyed machine goes out with a bang and leaves the physics world
    if (b.dead || b.hp > 0) return;
    b.dead = true; fx.emit('boom', [b.x, b.y, b.z], b.data?.mech ? 10 : 3, [0, 4, 0], b.data?.mech ? 12 : 3); fx.emit('smoke', [b.x, b.y, b.z], 8, [0, 6, 0], 4); P.remove(b);
  };

  const crime = makeCrimeAdapter(game, { surgeNear: (...a) => surgeNear(...a) }), C = (inc) => crime.handles(inc.type);
  return {
    crime,
    findSite(kind, x, z) {
      if(kind==='chicagoBridge')return chicagoBridgeSite(game.traffic,x,z);
      if (kind === 'building' || kind === 'road') { // these need streamed buildings and roads near the spot
        if (!city(x, z)) return null;
        let homes = 0; B.queryRadius(x, z, 260, (i) => { if (B.alive[i]) homes++; }); if (homes < 6) return null; // no muggings or pileups on an empty cliff top: it takes people
        if (kind === 'building') {
          const i = nearestBuilding(x, z); if (i < 0) return null; const bb = B.bb;
          const bx = (bb[4 * i] + bb[4 * i + 2]) / 2, bz = (bb[4 * i + 1] + bb[4 * i + 3]) / 2;
          const access = accessPoint(i, bx, bz);
          return access ? { x: bx, z: bz, y: B.base[i] + (B.top[i] - B.base[i]) * 0.7, gy: B.base[i], id: i, access } : null;
        }
        const v = nearestRoad(x, z); if (v < 0) return null;
        const px = game.traffic.rv[2 * v], pz = game.traffic.rv[2 * v + 1], gy = groundAt(px, pz);
        return { x: px, z: pz, y: gy + 2, gy, v };
      }
      for (let r = 0; r <= 4000; r += 500) for (let k = 0; k < (r ? 8 : 1); k++) { // land: spiral outward until we are not in the sea
        const a = (k / 8) * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
        if (landAt(px, pz)) { const gy = groundAt(px, pz); return { x: px, z: pz, y: gy + 2, gy }; }
      }
      return null;
    },
    nameOf(x, z) { return game.placeName(x, z); },
    pickType(x, z, ids, rng) {
      const here = city(x, z), ok = ids.filter((id) => here || INCIDENT_TYPES[id].site === 'land'); // building/road incidents need a loaded city nearby
      let tot = 0; for (const id of ok) tot += WEIGHTS[id] || 1;
      let r = rng() * tot; for (const id of ok) { r -= WEIGHTS[id] || 1; if (r <= 0) return id; }
      return ok[0] ?? null;
    },
    begin(inc, rt, T) {
      if (inc.type === 'storm') { const p = surgeNear(rt.site.x, rt.site.z, 4.5, 'Storm surge'); if (p) { rt.coastal = true; rt.amp = 4.5; Object.assign(rt.site, { x: p.x, z: p.z, gy: groundAt(p.x, p.z), y: groundAt(p.x, p.z) + 2 }); } } // inland, the old sheet of water stands in (world/floodview.js)
      if (C(inc)) { crime.begin(inc, rt, T); fx.emit('spark', [rt.site.x, rt.site.y, rt.site.z], 6, [0, 6, 0], 2); return; }
      const s = rt.site, rng = game.rng;
      switch (inc.type) {
        case 'bridge': {
          // Two stationary traffic actors at different points on the mapped deck.
          const T=game.traffic;
          for(const [off,dir] of [[0,s.dir],[.17,-s.dir]]){
            const a=T.spawn('car',s.v);
            T._place(a,s.v,clamp(s.u+off,.17,.86),dir);
            Object.assign(a,{incident:inc.id,bridgeHold:true,stopT:10000,speed:0,occupants:2});
            T.cars.push(a);rt.objects.push(a);
          }
          break;
        }
        case 'fire': D.damage(s.id, D.maxHp(s.id) * 0.55); bus.emit('building:burning', { id: s.id }); break;
        case 'collapse': rt.maxHpBefore = D.maxHp(s.id); D.hp.set(s.id, rt.maxHpBefore * 0.3); break; // cracked, not burning
        case 'crash': {
          const n = 3 + Math.floor(rng() * 3);
          for (let k = 0; k < n; k++) { const a = game.traffic.spawn('car', s.v); a.incident = inc.id; a.stopT = 1e9; a.speed = 0; a.dead = true; a.deadT = 100; game.traffic.cars.push(a); rt.objects.push(a); }
          break;
        }
        case 'hostage':
          for (let k = 0; k < 3; k++) { const b = P.add({ pos: [s.x, s.y + 14, s.z], radius: 1.6, mass: 30, kind: 'threat', hp: 160, data: { incident: inc.id, drone: true, phase: k * 2.1, color: 0xff3030 } }); if (b) { b.pinned = true; rt.objects.push(b); } }
          rt.maxThreat = Math.max(1, rt.objects.length); break;
        case 'villain': {
          const b = P.add({ pos: [s.x, s.gy + 8, s.z], radius: 6, mass: 900, kind: 'threat', hp: 1000, data: { incident: inc.id, mech: true, color: 0x6b1d1d } });
          if (b) { b.pinned = true; rt.objects.push(b); rt.stomp = 0; } rt.maxThreat = 1000; break;
        }
        case 'armored': {
          const a = game.traffic.spawn('car', s.v); Object.assign(a, { incident: inc.id, armored: true, base: 26, speed: 20, hp: 700, color: 5, occupants: 0 }); game.traffic.cars.push(a); rt.objects.push(a); rt.maxThreat = 700; break;
        }
        case 'tanks': rt.objects.push(...game.armor.spawn(s.x, s.z, 3, Math.random, inc.id)); rt.maxThreat = 100; break;
        default: break; // flood and storm water is drawn by world/floodview.js
      }
      fx.emit('spark', [s.x, s.y, s.z], 12, [0, 6, 0], 3);
    },
    tick(inc, rt, dt, hero, input) {
      if (rt.coastal) game.coastal.hold(Math.max(0.8, rt.amp * (inc.status === 'open' ? Math.max(0.15, inc.hazard / 100) : 0.15))); // freezing it back lowers the water
      if (C(inc)) return crime.tick(inc, rt, dt, hero, input);
      const s = rt.site, t = inc.t;
      if(inc.type==='bridge'){
        if(inc.hazard>0&&!rt.secured&&Math.floor(t*2)!==Math.floor((t-dt)*2))fx.emit('spark',[s.x,s.y+.2,s.z],2,[0,1,0],.36);
        if(inc.hazard<=0&&!rt.secured){rt.secured=true;game.ui?.toast('Vehicles secured. Keep holding Rescue to get everyone out.',3);}
        return;
      }
      switch (inc.type) {
        case 'crash':
          for (const a of rt.objects) if (Math.random() < dt * 3) { fx.emit('fire', [a.x, a.y + 1, a.z], 1, [0, 4, 0], 1); fx.emit('smoke', [a.x, a.y + 2, a.z], 1, [0, 5, 0], 1.5); }
          break;
        case 'collapse':
          if (Math.random() < dt * 4) fx.emit('dust', [s.x + (Math.random() - 0.5) * 20, s.y, s.z + (Math.random() - 0.5) * 20], 3, [0, 3, 0], 5);
          break;
        case 'hostage':
          for (const b of rt.objects) { killCheck(b); if (b.dead) continue; const p = b.data.phase + t * 0.9; b.x = s.x + Math.cos(p) * 16; b.z = s.z + Math.sin(p) * 16; b.y = s.y + 12 + Math.sin(p * 2) * 3; }
          break;
        case 'villain': {
          const m = rt.objects[0]; if (!m) break; killCheck(m); if (m.dead) break;
          const dx = hero.x - m.x, dz = hero.z - m.z, d = Math.hypot(dx, dz) || 1;
          if (d > 40) { m.x += (dx / d) * 5.5 * dt; m.z += (dz / d) * 5.5 * dt; }
          m.y = groundAt(m.x, m.z) + m.r + Math.sin(t * 5) * 0.4; s.x = m.x; s.z = m.z; s.gy = groundAt(m.x, m.z); s.y = s.gy + 8;
          rt.stomp += dt;
          if (rt.stomp > 2.4) { // it flattens whatever is near while it advances on the hero
            rt.stomp = 0; const i = nearestBuilding(m.x, m.z, 30); if (i >= 0) D.damage(i, 1100, [m.x, m.y, m.z]);
            fx.emit('dust', [m.x, m.y - 5, m.z], 18, [0, 4, 0], 8); bus.emit('hero:impact', { point: [m.x, m.y - 5, m.z], speed: 0 });
          }
          break;
        }
        case 'tanks': { const live = rt.objects.filter((u) => u.state !== 'destroyed'); if (live.length) { s.x = live.reduce((q, u) => q + u.x, 0) / live.length; s.z = live.reduce((q, u) => q + u.z, 0) / live.length; s.gy = groundAt(s.x, s.z); s.y = s.gy + 3; } break; }
        case 'armored': {
          const a = rt.objects[0]; if (!a) break;
          if (a.body) a.hp = a.body.hp; // damage dealt to its physics body persists when the body is released
          if (!a.dead) { s.x = a.x; s.z = a.z; s.y = a.y + 2; s.gy = a.y; }
          break;
        }
        default: break;
      }
    },
    threatHazard(inc, rt) {
      if (C(inc)) return crime.threatHazard(inc, rt);
      if (inc.type === 'hostage') return clamp((100 * rt.objects.filter((b) => b.hp > 0).length) / rt.maxThreat, 0, 100);
      if (inc.type === 'villain') { const m = rt.objects[0]; return m ? clamp((100 * m.hp) / rt.maxThreat, 0, 100) : 0; }
      if (inc.type === 'armored') { const a = rt.objects[0]; if (!a || a.dead) return 0; return clamp((100 * (a.body ? a.body.hp : a.hp)) / rt.maxThreat, 0, 100); }
      if (inc.type === 'tanks') return game.armor.threat(inc.id);
      return inc.hazard;
    },
    rescued(inc, rt) { if(inc.type==='bridge'){const a=rt.objects.find(o=>o.occupants>0);if(a)a.occupants--;} if (C(inc)) crime.rescued(inc, rt); const s = rt.site; fx.emit('spark', [s.x, s.y, s.z], 10, [0, 8, 0], 2); },
    failed(inc, rt) {
      if (C(inc)) return crime.failed(inc, rt);
      if ((inc.type === 'fire' || inc.type === 'collapse') && rt.buildingId != null && D.collapsed.has(rt.buildingId)) { inc.hazard = Math.max(inc.hazard, 1); return true; }
      if (inc.type === 'armored') { const a = rt.objects[0]; return !!a && !a.dead && Math.hypot(a.x - game.fs.x, a.z - game.fs.z) > 2200; }
      return false;
    },
    consequence(inc, rt) {
      if (C(inc)) return crime.consequence(inc, rt);
      const s = rt.site;
      if ((inc.type === 'fire' || inc.type === 'collapse') && rt.buildingId != null) D.collapse(rt.buildingId, null);
      else if (inc.type === 'crash') for (const a of rt.objects) fx.emit('boom', [a.x, a.y + 1, a.z], 3, [0, 4, 0], 4);
      else if (inc.type === 'villain' || inc.type === 'hostage') fx.emit('boom', [s.x, s.y, s.z], 4, [0, 4, 0], 8);
    },
    end(inc, rt) {
      if (rt.coastal) game.coastal.release();
      if (C(inc)) return crime.end(inc, rt);
      if (inc.type === 'tanks') { const keep = game.armor.driving; for (const u of rt.objects) if (u !== keep) game.armor.remove(u); rt.objects = []; return; }
      for (const o of rt.objects) {
        if (o.kind === 'threat') { P.remove(o); continue; }
        if (o.kind === 'car') { o.incident = null; o.bridgeHold=false; o.stopT = 0; o.armored = false; } // wrecks time out and leave; the truck just drives on as traffic
      }
      if ((inc.type === 'collapse' || inc.type === 'fire') && rt.buildingId != null && !D.collapsed.has(rt.buildingId)) D.hp.set(rt.buildingId, Math.max(D.hpOf(rt.buildingId), (rt.maxHpBefore ?? D.maxHp(rt.buildingId)) * 0.6));
    },
    isBurning: (id) => D.burning.has(id),
  };
}
