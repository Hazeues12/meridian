// The 3D side of the crime ladder's new emergencies: thieves and muggers on foot, stolen cars, street fights,
// falling workers and the named villains. Plugged into incident-adapter.js; rules stay in incidents.js.
// Every contact with a person is graded by closing speed (sim/restraint.js): arrive slowly and nobody is hurt.
import { Ragdoll } from './ragdoll.js';
import { catchGrade, fallGrade } from './restraint.js';
import { VILLAIN } from '../data/villains.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hyp3 = (a, b, c) => Math.hypot(a, b, c);
export const CRIME_TYPES = ['snatch', 'joyride', 'mugging', 'carjack', 'brawl', 'falling'];
export const isVillainType = (t) => typeof t === 'string' && t.startsWith('v_');

export function makeCrimeAdapter(game, shared = {}) {
  const { buildings: B, damage: D, physics: P, fx, bus } = game;
  const T = () => game.traffic, groundAt = (x, z) => game.env.groundAt(x, z), hero = () => game.fs;
  const restraint = (kind, pos, extra = {}) => bus.emit('restraint', { kind, pos, ...extra });

  function footVertex(x, z, R = 260) {
    const tr = T(); let best = -1, bd = Infinity;
    for (let gx = Math.floor((x - R) / 128); gx <= Math.floor((x + R) / 128); gx++) for (let gz = Math.floor((z - R) / 128); gz <= Math.floor((z + R) / 128); gz++) {
      for (const v of tr.grid.get(gx * 65537 + gz) || []) {
        if (!tr.foot?.[tr.segPoly[v]]) continue;
        const d = Math.hypot(tr.rv[2 * v] - x, tr.rv[2 * v + 1] - z); if (d < bd) { bd = d; best = v; }
      }
    }
    return best;
  }
  function addPed(x, z, near = true) {
    const tr = T(), v = footVertex(x, z); let a;
    if (v >= 0) a = tr.spawn('ped', v);
    else { a = { kind: 'ped', id: 900000 + Math.floor(Math.random() * 99999), speed: 0, target: 0, base: 1.3, side: 1, panicT: 0, stopT: 0, frozenT: 0, dead: false, deadT: 0, detached: true, noRoad: true, hx: 0, hz: -1, phase: 0 }; }
    if (near || v < 0) { a.x = x; a.z = z; a.y = groundAt(x, z); }
    a.keep = true; a.phase ??= Math.random() * 6; tr.peds.push(a); return a;
  }
  const release = (a, remove = false) => { if (!a) return; a.keep = false; if (remove) { const k = T().peds.indexOf(a); if (k >= 0) T().peds.splice(k, 1); } else if (!a.rag) { a.detached = false; } };
  const relSpeed = (a, vx = 0, vz = 0, vy = 0) => { const f = hero(); return hyp3((f.vx || 0) - vx, (f.vy || 0) - vy, (f.vz || 0) - vz); };
  const near3 = (a, r, dy = 1) => { const f = hero(); return hyp3(f.x - a.x, f.y - ((a.y || 0) + dy), f.z - a.z) < r; };
  /** Did the hero pass within r of point p since last frame? (a fast hero covers metres per frame) */
  function swept(rt, p, r) {
    const f = hero(), q = rt.heroWas || [f.x, f.y, f.z]; rt.heroWas = [f.x, f.y, f.z];
    const d = [f.x - q[0], f.y - q[1], f.z - q[2]], L2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
    const t = L2 > 1e-9 ? clamp(((p[0] - q[0]) * d[0] + (p[1] - q[1]) * d[1] + (p[2] - q[2]) * d[2]) / L2, 0, 1) : 1;
    return hyp3(q[0] + d[0] * t - p[0], q[1] + d[1] * t - p[1], q[2] + d[2] * t - p[2]) < r;
  }
  /** Contact with a person on the ground: returns the grade and knocks them down unless it was gentle. */
  function contact(a) {
    const rel = relSpeed(a, (a.hx || 0) * (a.speed || 0), (a.hz || 0) * (a.speed || 0)), g = catchGrade(rel), f = hero();
    if (g !== 'clean') { const d = Math.hypot(a.x - f.x, a.z - f.z) || 1, k = g === 'rough' ? 8 : Math.min(30, rel * 0.5); bus.emit('ped:struck', { agent: a, vel: [((a.x - f.x) / d) * k, k * 0.4, ((a.z - f.z) / d) * k] }); }
    restraint(g, [a.x, a.y || 0, a.z], { rel }); return g;
  }
  function runFrom(a, rt, dt) { // keep a fleeing suspect running, and turn them away from the hero
    const f = hero(); a.panicT = 6; if (!a.noRoad) a.detached = false; rt.turnT = (rt.turnT || 0) - dt;
    const dx = f.x - a.x, dz = f.z - a.z;
    if (rt.turnT <= 0 && Math.hypot(dx, dz) < 90 && (a.hx || 0) * dx + (a.hz || 0) * dz > 0 && a.v != null) { rt.turnT = 2.5; a.side *= -1; T()._place(a, a.v, a.u, -a.dir); }
  }
  function stolenCar(inc, rt, s, base) {
    const tr = T(); if (s.v == null) return null;
    const a = tr.spawn('car', s.v); Object.assign(a, { incident: inc.id, stolen: true, base, speed: base * 0.8, hp: 420 }); tr.cars.push(a); rt.objects.push(a); return a;
  }
  function villainBody(inc, rt, s, V) {
    const hp = V.hp * (1 + 0.25 * (inc.power || 0));
    const b = P.add({ pos: [s.x, s.gy + 25, s.z], radius: V.id === 'basalt' ? 9 : V.id === 'mire' ? 3.5 : 2.2, mass: 400, kind: 'threat', hp, data: { incident: inc.id, villain: V.id, hidden: true, color: V.color, heatImmune: V.weak === 'impact' } });
    if (b) { b.pinned = true; rt.objects.push(b); rt.boss = b; rt.maxThreat = hp; }
    rt.home = { x: s.x, z: s.z }; rt.clock = 0; rt.ram = 0;
    return b;
  }
  const otherBuilding = (x, z, R, ok = () => true) => { let best = -1, bd = Infinity; B.queryRadius(x, z, R, (i) => { if (!B.alive[i] || D.collapsed.has(i) || game.director.ownsBuilding(i) || !ok(i)) return; const bb = B.bb, d = Math.hypot((bb[4 * i] + bb[4 * i + 2]) / 2 - x, (bb[4 * i + 1] + bb[4 * i + 3]) / 2 - z) + Math.random() * R * 0.6; if (d < bd) { bd = d; best = i; } }); return best; };
  const centreOf = (i) => { const bb = B.bb; return { x: (bb[4 * i] + bb[4 * i + 2]) / 2, z: (bb[4 * i + 1] + bb[4 * i + 3]) / 2 }; };

  const api = {
    handles: (type) => CRIME_TYPES.includes(type) || isVillainType(type),
    begin(inc, rt) {
      const s = rt.site, t = inc.type;
      if (t === 'snatch' || t === 'mugging') {
        const thief = rt.thief = addPed(s.x, s.z); thief.suspect = inc.id; thief.base = 2.9;
        if (t === 'mugging') { rt.victim = addPed(s.x + 1.2, s.z + 0.6); rt.victim.detached = true; thief.detached = true; rt.phase = 'threat'; rt.hurtAt = inc.timer * 0.5; } else rt.phase = 'run';
      } else if (t === 'joyride' || t === 'carjack') {
        const car = stolenCar(inc, rt, s, t === 'carjack' ? 30 : 24); rt.car = car; rt.grip = 0;
        if (t === 'carjack' && car) rt.victim = addPed(s.x + 3, s.z + 1);
        if (rt.victim) rt.victim.detached = true;
      } else if (t === 'brawl') {
        rt.fighters = []; for (let k = 0; k < inc.civilians; k++) { const a = Math.PI * 2 * k / inc.civilians, p = addPed(s.x + Math.cos(a) * 1.6, s.z + Math.sin(a) * 1.6); p.detached = true; p.hx = -Math.cos(a); p.hz = -Math.sin(a); rt.fighters.push(p); }
        rt.heat = 100;
      } else if (t === 'falling') {
        const i = rt.buildingId, bb = B.bb, top = B.top[i], base = B.base[i], cx = (bb[4 * i] + bb[4 * i + 2]) / 2, cz = (bb[4 * i + 1] + bb[4 * i + 3]) / 2;
        // hang the rig on a face with a clear drop to the street (no lower roof or neighbour in the way)
        const faces = [[cx, bb[4 * i + 3] + 2.5, 0, -1], [bb[4 * i + 2] + 2.5, cz, -1, 0], [cx, bb[4 * i + 1] - 2.5, 0, 1], [bb[4 * i] - 2.5, cz, 1, 0]];
        const [x, z] = faces.find(([fx, fz]) => B.topAt(fx, fz) < groundAt(fx, fz) + 1 && B.containsAt(fx, base + 2, fz) < 0) || faces[0], y = base + (top - base) * 0.85;
        const p = rt.person = addPed(x, z); p.detached = true; p.x = x; p.z = z; p.y = y; p.hx = 0; p.hz = -1;
        rt.hang = 10 + Math.random() * 8; rt.fallFrom = y;
      } else if (isVillainType(t)) {
        const V = VILLAIN[t.slice(2)]; villainBody(inc, rt, s, V); rt.V = V;
        game.ui?.toast(`${V.name}: "${V.taunt}"`, 5);
        if (V.id === 'stormbringer') game.weather?.force('storm', 900);
        if (V.id === 'undertow' && shared.surgeNear) { const p = shared.surgeNear(s.x, s.z, 5.5, 'Undertow'); if (p) { rt.coastal = true; rt.amp = 5.5; rt.home = { x: p.x, z: p.z }; } } // on a real coast he raises the sea itself
      }
    },
    tick(inc, rt, dt, hero_, input = {}) {
      const s = rt.site, t = inc.type, f = hero();
      if (t === 'snatch' || t === 'mugging') {
        const a = rt.thief; if (!a) return;
        if (rt.victim && rt.phase === 'threat') {
          a.x = rt.victim.x - 1.1; a.z = rt.victim.z - 0.5; a.hx = 1; a.hz = 0.4;
          if (Math.hypot(f.x - a.x, f.z - a.z) < 80) rt.phase = 'run';
          if (inc.timer < rt.hurtAt) { rt.phase = 'run'; if (!rt.victim.rag) { bus.emit('ped:struck', { agent: rt.victim, vel: [2, 3, 1] }); inc.lost = Math.min(inc.civilians, inc.lost + 1); } }
        }
        if (!rt.caught) {
          if (a.rag) { rt.caught = a.dead ? 'lethal' : 'rough'; restraint(rt.caught, [a.x, a.y, a.z]); }
          else if (a.bound) { rt.caught = 'clean'; restraint('clean', [a.x, a.y || 0, a.z]); } // webbed, shackled, held still or disarmed by a power: no one hurt
          else if (swept(rt, [a.x, (a.y || 0) + 1, a.z], 2.8)) rt.caught = contact(a);
          else if (rt.phase === 'run') runFrom(a, rt, dt);
          if (rt.caught) { a.detached = true; a.speed = 0; a.panicT = 0; inc.saved = Math.max(inc.saved, inc.civilians - inc.lost); }
        }
        if (!rt.caught && !T().peds.includes(a)) rt.lostTrack = true;
        s.x = a.x; s.z = a.z; s.gy = groundAt(a.x, a.z); s.y = s.gy + 2;
      } else if (t === 'joyride' || t === 'carjack') {
        const a = rt.car; if (!a) return;
        if (a.body) a.hp = a.body.hp;
        if (!rt.stopped) {
          if (a.dead || a.hp <= 0) { rt.stopped = 'force'; restraint('excessive', [a.x, a.y, a.z]); }
          else if (a.bound) { rt.stopped = 'clean'; restraint('clean', [a.x, a.y, a.z], { rel: 0 }); }
          else if (near3(a, 7, 0.5) && input.interactHeld) {
            rt.grip += dt; if (rt.grip >= 1.2) { const rel = relSpeed(a, a.hx * a.speed, a.hz * a.speed); rt.stopped = rel < 14 ? 'clean' : 'rough'; restraint(rt.stopped, [a.x, a.y, a.z], { rel }); }
          } else rt.grip = Math.max(0, rt.grip - dt);
          if (rt.stopped) { a.stopT = 1e9; a.target = 0; a.speed = 0; if (inc.civilians) inc.saved = inc.civilians; fx.emit('spark', [a.x, a.y + 1, a.z], 10, [0, 4, 0], 2); }
          else a.target = a.base;
        }
        if (!a.dead) { s.x = a.x; s.z = a.z; s.y = a.y + 2; s.gy = a.y; }
      } else if (t === 'brawl') {
        const fl = rt.fighters, sp = hyp3(f.vx || 0, f.vy || 0, f.vz || 0), dh = Math.hypot(f.x - s.x, f.z - s.z), dy = f.y - (s.gy ?? 0);
        if (!rt.slammed && dh < 12 && dy < 15 && sp > 25) { // came in like a missile
          rt.slammed = true; let worst = 'rough';
          for (const a of fl) if (!a.rag && Math.hypot(a.x - f.x, a.z - f.z) < 14) { const g = contact(a); if (g === 'lethal') worst = 'lethal'; }
          game._shockwave?.([f.x, f.y, f.z], 14, Math.min(16, sp * 0.3)); restraint(worst === 'lethal' ? 'lethal' : 'excessive', [f.x, f.y, f.z]);
        }
        if (dh < 30 && Math.abs(dy) < 20 && sp < 10) rt.heat = Math.max(0, rt.heat - 25 * dt); // just being there stops it
        for (const a of fl) {
          if (a.rag) { if (!a.counted) { a.counted = true; inc.lost = Math.min(inc.civilians - inc.saved, inc.lost + 1); } continue; }
          if (a.sent) continue;
          if (rt.heat > 40) { a.x += (Math.random() - 0.5) * dt * 2; a.z += (Math.random() - 0.5) * dt * 2; a.panicT = 1; a.speed = 0.8; } else { a.speed = 0; a.panicT = 0; }
        }
        if (Math.random() < dt * (rt.heat / 100) * 0.8) bus.emit('brawl:shout', { pos: [s.x, s.gy, s.z] });
      } else if (t === 'falling') {
        const a = rt.person; if (!a) return;
        if (rt.hang > 0) { rt.hang -= dt; a.x += Math.sin(inc.t * 3) * 0.002; if (rt.hang <= 0) { a.rag = new Ragdoll(a.x, a.y, a.z, 0, -1, 1, [0, 0, -0.5]); a.ragT = 0; rt.prev = a.rag.centre(); } }
        else if (a.rag && !rt.done) {
          const c = a.rag.centre(), v = rt.prev ? [(c[0] - rt.prev[0]) / Math.max(dt, 1e-3), (c[1] - rt.prev[1]) / Math.max(dt, 1e-3), (c[2] - rt.prev[2]) / Math.max(dt, 1e-3)] : [0, 0, 0]; rt.prev = c;
          rt.vfall = v;
          if (swept(rt, c, 3.2)) {
            const rel = hyp3((f.vx || 0) - v[0], (f.vy || 0) - v[1], (f.vz || 0) - v[2]), g = fallGrade(rel); restraint(g, c, { rel, fall: true });
            a.rag = null; if (g === 'lethal') { a.dead = true; inc.lost = 1; rt.done = true; } else { rt.carried = true; rt.hurt = g === 'rough'; }
          } else if (c[1] < groundAt(c[0], c[2]) + 0.7 && rt.fallFrom - c[1] > 6) { inc.lost = 1; a.dead = true; rt.done = true; }
        } else if (rt.carried) {
          a.x = f.x + 0.6; a.z = f.z; a.y = f.y - 1.3; a.detached = true;
          const top = B.topAt(f.x, f.z), floor = Math.max(groundAt(f.x, f.z), top <= f.y + 1 ? top : -Infinity), agl = f.y - floor, sp = hyp3(f.vx || 0, f.vy || 0, f.vz || 0);
          if ((agl < 3 || f.grounded) && sp < 5) { // on the ground or a roof, standing still: set them down
            rt.carried = false; rt.done = true; a.y = floor; inc.saved = 1; game.ui?.toast(rt.hurt ? 'Set down. They are shaken and hurt: catch more gently next time.' : 'Set down safely. Not a scratch.', 3); }
        }
        if (!rt.done || rt.carried) { s.x = a.rag ? a.rag.centre()[0] : a.x; s.z = a.rag ? a.rag.centre()[2] : a.z; }
        if (rt.hang > 0 && Math.random() < dt * 0.6) bus.emit('falling:cry', { pos: [a.x, a.y, a.z] });
      } else if (isVillainType(t)) api.villainTick(inc, rt, dt);
    },
    villainTick(inc, rt, dt) {
      const b = rt.boss, V = rt.V, f = hero(), s = rt.site; if (!b) return;
      rt.clock += dt;
      if (rt.coastal) game.coastal.hold(b.hp > 0 ? Math.max(1.2, rt.amp * b.hp / rt.maxThreat) : 0.6); // his water rises and falls with his strength
      if (b.hp <= 0) { if (!b.dead) { b.dead = true; fx.emit('boom', [b.x, b.y, b.z], 14, [0, 4, 0], 10); P.remove(b); game.ui?.toast(V.defeat, 5); for (const o of rt.objects) if (o !== b && o.kind === 'threat') o.hp = 0; } return; }
      api.bossPhases(inc, rt, dt);
      // frozen, held in a field or knocked powerless (an electromagnetic pulse): it stops flying; powerless, it falls
      if (b.frozen > 0 || b.powerless > 0) { b.frozen = Math.max(0, (b.frozen || 0) - dt); b.powerless = Math.max(0, (b.powerless || 0) - dt); if (b.powerless > 0) { b.pinned = false; b.asleep = false; } s.x = b.x; s.z = b.z; s.y = b.y; return; }
      // movement: hover near home, keep some distance, dodge when the hero closes in
      const dx = f.x - b.x, dz = f.z - b.z, d = Math.hypot(dx, dz) || 1;
      const orbit = rt.clock * 0.25, want = { x: rt.home.x + Math.cos(orbit) * 90, z: rt.home.z + Math.sin(orbit) * 90 };
      if (V.id === 'gridlock' && rt.roof != null) { const c = centreOf(rt.roof); want.x = c.x; want.z = c.z; }
      let mx = want.x - b.x, mz = want.z - b.z; const mm = Math.hypot(mx, mz) || 1;
      let speed = Math.min(14, mm);
      if (d < 50) { mx = -dx; mz = -dz; speed = 22; }
      if (V.id === 'basalt') { if (rt.walkTo == null || D.collapsed.has(rt.walkTo) || !B.alive[rt.walkTo]) rt.walkTo = otherBuilding(b.x, b.z, 500, (i) => B.top[i] - B.base[i] > 20); if (rt.walkTo >= 0) { const c = centreOf(rt.walkTo); mx = c.x - b.x; mz = c.z - b.z; speed = Math.min(9, Math.hypot(mx, mz)); } } // a giant walks; he does not run from you
      if (rt.phase === 3) speed *= 1.6;
      if (rt.vulnerable > 0) speed = 0; // stopped to roar, aim or spill: the opening
      const len = Math.hypot(mx, mz) || 1; b.x += (mx / len) * speed * dt; b.z += (mz / len) * speed * dt;
      const floor = V.id === 'gridlock' && rt.roof != null ? B.top[rt.roof] + 3 : V.id === 'basalt' ? groundAt(b.x, b.z) + b.r : V.id === 'mire' ? groundAt(b.x, b.z) + 3 : groundAt(b.x, b.z) + 18;
      b.y += (floor + Math.sin(rt.clock * 1.3) * 3 - b.y) * Math.min(1, dt * 2);
      s.x = b.x; s.z = b.z; s.gy = groundAt(b.x, b.z); s.y = b.y;
      // the hero flying into them
      rt.ram -= dt; const sp = hyp3(f.vx || 0, f.vy || 0, f.vz || 0);
      if (rt.ram <= 0 && sp > 30 && hyp3(f.x - b.x, f.y - b.y, f.z - b.z) < b.r + 2.5) {
        rt.ram = 0.6; const dmg = Math.min(900, sp * 4); b.hp -= dmg; bus.emit('body:hit', { body: b, by: 'impact', hp: b.hp }); bus.emit('hero:impact', { point: [b.x, b.y, b.z], speed: sp, boss: true });
        fx.emit('spark', [b.x, b.y, b.z], 20, [0, 6, 0], 4); b.x += (f.vx / sp) * 25; b.z += (f.vz / sp) * 25;
      }
      const every = (k, sec) => { rt[k] = (rt[k] ?? sec * 0.5) - dt; if (rt[k] <= 0) { rt[k] = sec; return true; } return false; };
      if (V.id === 'undertow' && every('w', 45)) { const a = Math.random() * 6.28, ll = game.frame.toLL(s.x + Math.cos(a) * 400, s.z + Math.sin(a) * 400); game.director.spawn('flood', ll.lat, ll.lon); }
      if (V.id === 'gridlock') {
        if (every('hop', 8)) rt.roof = otherBuilding(rt.home.x, rt.home.z, 400, (i) => B.top[i] - B.base[i] > 15);
        if (every('jam', 35)) { const a = Math.random() * 6.28, ll = game.frame.toLL(s.x + Math.cos(a) * 600, s.z + Math.sin(a) * 600); game.director.spawn('crash', ll.lat, ll.lon); T().panic([s.x, 0, s.z], 300); }
      }
      if (V.id === 'lodestar' && every('lift', 12)) { const i = otherBuilding(b.x, b.z, 250); if (i >= 0) { const c = centreOf(i); fx.emit('dust', [c.x, B.base[i] + 3, c.z], 40, [0, 8, 0], 14); D.collapse(i, [c.x, B.base[i] + (B.top[i] - B.base[i]) * 0.5, c.z]); bus.emit('collateral', { by: 'incident', pos: [c.x, 0, c.z], weight: 3, villain: true }); } }
      if (V.id === 'eclipse') { const inField = hyp3(f.x - b.x, f.y - b.y, f.z - b.z) < 250; game.heroicsShade = inField ? 1 : 0; if (inField) game.state.hero.energy = Math.max(0, game.state.hero.energy - 10 * dt); }
      if (V.id === 'swarm' && every('spawn', 6)) {
        let fallen = 0; for (const i of D.collapsed) { const c = centreOf(i); if (Math.hypot(c.x - b.x, c.z - b.z) < 400) fallen++; }
        const live = rt.objects.filter((o) => o !== b && o.kind === 'threat' && o.hp > 0).length, cap = 6 + Math.min(14, Math.floor(fallen / 2));
        for (let k = live; k < Math.min(cap, live + 3); k++) { const d2 = P.add({ pos: [b.x, b.y, b.z], radius: 1.2, mass: 25, kind: 'threat', hp: 120, data: { incident: inc.id, drone: true, phase: Math.random() * 6, color: 0x8fa07a } }); if (d2) { d2.pinned = true; rt.objects.push(d2); } }
      }
      if (V.id === 'swarm') for (const o of rt.objects) { if (o.frozen > 0 || o.powerless > 0) { o.frozen = Math.max(0, (o.frozen || 0) - dt); o.powerless = Math.max(0, (o.powerless || 0) - dt); if (o.powerless > 0) { o.pinned = false; o.asleep = false; } continue; } if (o === b || o.kind !== 'threat' || o.hp <= 0) { if (o.hp <= 0 && !o.dead && o !== b) { o.dead = true; fx.emit('boom', [o.x, o.y, o.z], 3, [0, 3, 0], 2); P.remove(o); } continue; } const p = o.data.phase + rt.clock * 1.4; o.x = b.x + Math.cos(p) * 22; o.z = b.z + Math.sin(p) * 22; o.y = b.y + Math.sin(p * 2) * 6; }
      if (V.id === 'stormbringer' && every('bolt', 6)) { const i = otherBuilding(b.x, b.z, 300); if (i >= 0) { const c = centreOf(i); if (game.weather) game.weather.flash = 1; fx.emit('spark', [c.x, B.top[i], c.z], 40, [0, 30, 0], 6); const r = D.damage(i, 500, [c.x, B.top[i], c.z]); if (r === 'burning') bus.emit('building:burning', { id: i }); } }
      if (V.id === 'mire' && every('crawl', rt.phase === 3 ? 3 : rt.phase === 2 ? 5 : 7)) for (let k = 0; k < (rt.phase || 1); k++) api.minion(inc, rt, [b.x + (Math.random() - 0.5) * 8, groundAt(b.x, b.z) + 1, b.z + (Math.random() - 0.5) * 8], 90, 0x6b8a3a, 'crawler');
      if (V.id === 'halcyon' && every('sat', rt.phase === 3 ? 16 : 28)) { const a = Math.random() * 6.28, r = 150 + Math.random() * 350, x = b.x + Math.cos(a) * r, z = b.z + Math.sin(a) * r; const sat = api.minion(inc, rt, [x, groundAt(x, z) + 1800, z], 260, 0xcfd8e0, 'satellite'); if (sat) { sat.radius = 3; game.ui?.toast?.('A satellite is falling on the city: shoot it down before it hits!', 4); } }
      if (V.id === 'basalt') { if (rt.walkTo >= 0 && Math.hypot(centreOf(rt.walkTo).x - b.x, centreOf(rt.walkTo).z - b.z) < 25 && every('smash', 4)) { const i2 = rt.walkTo, c = centreOf(i2); fx.emit('dust', [c.x, B.base[i2] + 3, c.z], 40, [0, 8, 0], 14); D.collapse(i2, [c.x, B.base[i2] + 8, c.z]); bus.emit('collateral', { by: 'incident', pos: [c.x, 0, c.z], weight: 1 }); if (game.heroics) game.heroics.shake = Math.max(game.heroics.shake, 0.8); rt.walkTo = null; } if (Math.random() < dt * 8) fx.emit('fire', [b.x, b.y - b.r * 0.5, b.z], 1, [0, 3, 0], 2); }
      if (V.guarded) { // the Surveyor: marker stones that shield her, and moments when nothing near her may move
        if (!rt.portalsMade || (rt.phase === 2 && !rt.portals2)) { if (rt.phase === 2) rt.portals2 = true; rt.portalsMade = true; for (let k = 0; k < 3; k++) { const a = k * 2.094 + rt.clock, x = rt.home.x + Math.cos(a) * 85, z = rt.home.z + Math.sin(a) * 85, p2 = api.minion(inc, rt, [x, groundAt(x, z) + 4, z], 420, V.color, 'portal'); if (p2) p2.radius = 3; } }
        if (every('still', rt.phase === 3 ? 9 : 14) && hyp3(f.x - b.x, f.y - b.y, f.z - b.z) < 170) { rt.hold = 1.5; game.ui?.toast?.('She holds the air still.', 1.5); }
        if (rt.hold > 0) { rt.hold -= dt; const k = Math.exp(-14 * dt); f.vx *= k; f.vy *= k; f.vz *= k; if (Math.random() < dt * 40) fx.emit('magic', [f.x + (Math.random() - 0.5) * 6, f.y + (Math.random() - 0.5) * 6, f.z + (Math.random() - 0.5) * 6], 1, [0, 0, 0], 0.2); }
      }
      if (V.id === 'vesper') {
        if (!rt.portalsMade || (rt.phase === 2 && !rt.portals2)) { if (rt.phase === 2) rt.portals2 = true; rt.portalsMade = true; for (let k = 0; k < 3; k++) { const a = k * 2.094 + rt.clock, p2 = api.minion(inc, rt, [rt.home.x + Math.cos(a) * 70, groundAt(rt.home.x, rt.home.z) + 12, rt.home.z + Math.sin(a) * 70], 400, 0x2a1240, 'portal'); if (p2) p2.radius = 3; } }
        if (every('shade', 8)) for (const o of rt.minions || []) if (o.mk === 'portal' && o.hp > 0) api.minion(inc, rt, [o.x, o.y, o.z], 60, 0x140a22, 'shade');
        if (rt.phase === 3) { rt.flick = (rt.flick || 0) + dt; b.data.phased = Math.floor(rt.flick / 1.5) % 2 === 1; } // flickering: only solid half the time
      }
      api.minionTick(inc, rt, dt);
    },
    /** Boss fights in three phases. Phase 2 (two thirds health): reinforcements that shield the boss while they live.
     *  Phase 3 (one third): faster and desperate, with short openings where it stops and takes double damage. */
    bossPhases(inc, rt, dt) {
      const b = rt.boss, V = rt.V; if (!b || b.hp <= 0) return;
      rt.phase ||= 1; if (rt.lastHp == null) rt.lastHp = b.hp;
      const lost = rt.lastHp - b.hp, guards = (rt.minions || []).some((o) => o.hp > 0 && (o.mk === 'guard' || o.mk === 'portal'));
      if (lost > 0) { // damage since last frame: shields soak it, openings double it, a flicker makes it miss
        if ((V.id === 'vesper' || V.guarded) && (guards || b.data.phased)) b.hp += lost;
        else if (rt.phase >= 2 && guards) b.hp += lost * 0.6;
        else if (rt.vulnerable > 0) b.hp -= lost;
      }
      rt.lastHp = b.hp; b.data.shielded = rt.phase >= 2 && guards; b.data.vuln = (rt.vulnerable || 0) > 0; // for the drawing
      const frac = b.hp / rt.maxThreat;
      if (rt.phase === 1 && frac < 0.66) {
        rt.phase = 2; game.ui?.toast?.(`${V.name}: ${V.phase2 || 'calls in reinforcements. Break them to get through.'}`, 5); bus.emit('villain:phase', { id: V.id, phase: 2 });
        if (V.id !== 'vesper' && !V.guarded) for (let k = 0; k < 4; k++) api.minion(inc, rt, [b.x, b.y, b.z], 180, V.color, 'guard');
      }
      if (rt.phase === 2 && frac < 0.33) { rt.phase = 3; rt.vulnT = 6; game.ui?.toast?.(`${V.name}: ${V.phase3 || 'is desperate and faster now, but stops to gather power: hit it then.'}`, 5); bus.emit('villain:phase', { id: V.id, phase: 3 }); }
      if (rt.phase === 3) {
        rt.vulnT -= dt; rt.vulnerable = Math.max(0, (rt.vulnerable || 0) - dt);
        if (rt.vulnT <= 0) { rt.vulnT = 10; rt.vulnerable = 3; game.ui?.toast?.(`${V.name} has stopped: hit now for double damage!`, 2.5); }
        if (rt.vulnerable > 0 && Math.random() < dt * 30) fx.emit('spark', [b.x + (Math.random() - 0.5) * 4, b.y + (Math.random() - 0.5) * 4, b.z + (Math.random() - 0.5) * 4], 1, [0, 2, 0], 1);
      }
      if (rt.phase >= 2 && guards && Math.random() < dt * 20) { const an = Math.random() * 6.28; fx.emit('magic', [b.x + Math.cos(an) * 4, b.y + (Math.random() - 0.5) * 4, b.z + Math.sin(an) * 4], 1, [0, 0, 0], 0.6); } // the shield glimmers
    },
    /** A villain's helper: guard drones, sludge crawlers, falling satellites, portals, shades. */
    minion(inc, rt, pos, hp, color, mk) {
      const spec = { pos, radius: mk === 'crawler' ? 1 : 1.3, mass: 40, kind: 'threat', hp, data: { incident: inc.id, drone: mk !== 'crawler', color, phase: Math.random() * 6 } };
      let o = P.add(spec);
      if (!o) { const k = P.bodies.findIndex((x) => x.kind !== 'threat' && x !== game.powers?.held); if (k >= 0) { P.remove(P.bodies[k]); o = P.add(spec); } } // a villain's helpers outrank parked props
      if (!o) return null; o.pinned = true; o.mk = mk; if (mk === 'portal' || mk === 'satellite') o.data.hidden = true; rt.objects.push(o); (rt.minions ||= []).push(o); return o; // portals and satellites are drawn by the villain view
    },
    minionTick(inc, rt, dt) {
      const b = rt.boss, f = hero(), list = rt.minions || [];
      for (let k = list.length - 1; k >= 0; k--) {
        const o = list[k];
        if (o.hp <= 0) { if (!o.dead) { o.dead = true; fx.emit('boom', [o.x, o.y, o.z], 3, [0, 3, 0], o.mk === 'satellite' ? 6 : 2); P.remove(o); bus.emit('villain:minion', { kind: o.mk }); } list.splice(k, 1); continue; }
        if (o.frozen > 0 || o.powerless > 0) { o.frozen = Math.max(0, (o.frozen || 0) - dt); o.powerless = Math.max(0, (o.powerless || 0) - dt); if (o.powerless > 0) { o.pinned = false; o.asleep = false; } continue; }
        const ph = o.data.phase + rt.clock * 1.3;
        if (o.mk === 'guard') { o.x = b.x + Math.cos(ph) * 14; o.z = b.z + Math.sin(ph) * 14; o.y = b.y + Math.sin(ph * 2) * 4; }
        else if (o.mk === 'portal') { if (Math.random() < dt * 25) fx.emit('magic', [o.x + (Math.random() - 0.5) * 6, o.y + (Math.random() - 0.5) * 6, o.z + (Math.random() - 0.5) * 6], 1, [0, 0, 0], 1); }
        else if (o.mk === 'shade' || o.mk === 'crawler') { // they go for people: the nearest pedestrian, or the hero if nobody is near
          let tx = f.x, tz = f.z, best = 160, prey = null;
          for (const a of T().peds) { if (a.rag || a.dead || a.detached) continue; const d = Math.hypot(a.x - o.x, a.z - o.z); if (d < best) { best = d; prey = a; tx = a.x; tz = a.z; } }
          const dx = tx - o.x, dz = tz - o.z, d = Math.hypot(dx, dz) || 1, sp = o.mk === 'shade' ? 9 : 5;
          o.x += dx / d * sp * dt; o.z += dz / d * sp * dt; o.y = groundAt(o.x, o.z) + (o.mk === 'shade' ? 3 + Math.sin(ph) : 0.8);
          if (prey && d < 2) { bus.emit('ped:struck', { agent: prey, vel: [dx / d * 3, 3, dz / d * 3] }); inc.lost = Math.min(inc.civilians - inc.saved, inc.lost + 1); o.hp = 0; }
        } else if (o.mk === 'satellite') { // falling: shoot it down before it reaches the ground
          o.y -= (35 + (rt.phase === 3 ? 15 : 0)) * dt; if (Math.random() < dt * 30) fx.emit('fire', [o.x, o.y + 2, o.z], 1, [0, 8, 0], 1.5);
          if (o.y <= groundAt(o.x, o.z) + 2) { o.hp = 0; game._shockwave?.([o.x, o.y, o.z], 60, 20); fx.emit('dust', [o.x, o.y, o.z], 50, [0, 8, 0], 16); B.queryRadius(o.x, o.z, 35, (i) => { if (B.alive[i]) D.damage(i, 900, [o.x, o.y, o.z]); }); inc.lost = Math.min(inc.civilians - inc.saved, inc.lost + 2); game.ui?.toast?.('A satellite hit the city.', 3); }
        }
      }
    },
    threatHazard(inc, rt) {
      const t = inc.type;
      if (t === 'snatch' || t === 'mugging') return rt.caught ? 0 : 100;
      if (t === 'joyride' || t === 'carjack') return rt.stopped ? 0 : 100;
      if (t === 'brawl') return rt.heat;
      if (t === 'falling') return rt.done ? 0 : 100;
      if (isVillainType(t)) { const b = rt.boss; return b && b.hp > 0 ? clamp((100 * b.hp) / rt.maxThreat, 0, 100) : 0; }
      return inc.hazard;
    },
    rescued(inc, rt) { if (inc.type === 'brawl') { const a = rt.fighters.find((p) => !p.rag && !p.sent); if (a) { a.sent = true; release(a); a.panicT = 0; } } },
    failed(inc, rt) {
      if ((inc.type === 'snatch' || inc.type === 'mugging') && rt.lostTrack) return true;
      if ((inc.type === 'joyride' || inc.type === 'carjack') && rt.car && !rt.stopped && Math.hypot(rt.car.x - hero().x, rt.car.z - hero().z) > 2500) return true;
      return false;
    },
    consequence(inc, rt) { if (inc.type === 'brawl') for (const a of rt.fighters) if (!a.rag && !a.sent) bus.emit('ped:struck', { agent: a, vel: [Math.random() * 4 - 2, 3, Math.random() * 4 - 2] }); },
    end(inc, rt) {
      if (isVillainType(inc.type)) { for (const o of rt.objects) if (o.kind === 'threat') P.remove(o); game.heroicsShade = 0; rt.objects = []; return; }
      release(rt.thief, !!rt.caught); release(rt.victim); release(rt.person, rt.person?.dead);
      for (const a of rt.fighters || []) release(a);
      if (rt.car) { rt.car.stolen = false; rt.car.incident = null; if (rt.stopped) rt.car.stopT = 20; }
    },
  };
  return api;
}
