// QA of Meridian's loaded road graph. Not directions for use on a real road.
import { Traffic } from '../src/sim/traffic.js';
import { Frame } from '../src/core/geo.js';
import { decodeTile } from '../src/data/tiledecode.js';
import { roadYFor } from '../src/world/citygeo.js';
import { mergeRoads } from '../src/world/stream.js';

export function auditCorridor(tiles, { origin, highway, town, snap = 220, sampleGround = () => 0 }) {
  const decoded = tiles.map(({ bytes, x, y, z = 14 }) => ({ tile: decodeTile(bytes, x, y, z, origin) }));
  const f = new Frame(origin.lat, origin.lon);
  const groundAt = (x,z) => { const {lat,lon} = f.toLL(x,z); return sampleGround(lat,lon); };
  const { arrays, roadY } = mergeRoads(decoded, ({ tile }) => roadYFor(tile.arrays, groundAt));
  const t = new Traffic(arrays, { roadY });
  const [from, to] = [highway, town].map(([lat, lon]) => f.toLocal(lat, lon));
  const { cls, rv, vs, dir, segPoly } = t;
  const vertexTile = [];
  for (const { tile } of decoded) for (let v = 0; v < tile.arrays.r_v.length / 2; v++) vertexTile.push(tile.x + '/' + tile.y);
  const distanceTo = (v, q) => {
    const x = rv[2*v], z = rv[2*v+1], dx = rv[2*v+2]-x, dz = rv[2*v+3]-z;
    const u = Math.max(0, Math.min(1, ((q.x-x)*dx + (q.z-z)*dz) / (dx*dx + dz*dz || 1)));
    return Math.hypot(x+dx*u-q.x, z+dz*u-q.z);
  };
  const options = (q, accept) => {
    const near = [];
    for (let p = 0; p < cls.length; p++) if (accept(cls[p])) {
      for (let v = vs[p]; v < vs[p + 1] - 1; v++) {
        const d = distanceTo(v, q);
        if (d <= snap) near.push({ v, d, p });
      }
    }
    near.sort((a, b) => a.d - b.d);
    return near;
  };
  const starts = options(from, c => c >= 1 && c <= 3);
  const ends = options(to, c => c === 4 || c === 5 || c === 7);
  if (!starts.length || !ends.length) return { status: 'endpoint not mapped', starts: starts.length, ends: ends.length };
  // Select the closest road at each end, rather than letting a disconnected start
  // succeed by silently snapping to a farther road on the other side of a gap.
  const start = starts[0], end = ends[0];
  const queue = [], prev = new Map();
  const add = (v, sign, before) => {
    const id = v * 2 + (sign > 0 ? 1 : 0);
    if (!prev.has(id)) { prev.set(id, before); queue.push(id); }
  };
  for (const sign of [-1, 1]) if (!dir[start.p] || dir[start.p] === sign) add(start.v, sign, null);
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i], v = id >> 1, sign = id % 2 ? 1 : -1, p = segPoly[v];
    if (v === end.v) {
      const path = [];
      for (let k = id; k !== null; k = prev.get(k)) path.push(k >> 1);
      const usedTiles = [...new Set(path.map(v => vertexTile[v]))];
      const meters = path.reduce((sum, v) => sum + Math.hypot(rv[2*v+2]-rv[2*v], rv[2*v+3]-rv[2*v+1]), 0);
      let low=Infinity,high=-Infinity,maxJoinStep=0;
      for(let k=id;k!==null;){
        const v=k>>1; low=Math.min(low,roadY[v],roadY[v+1]); high=Math.max(high,roadY[v],roadY[v+1]);
        const prior=prev.get(k);
        if(prior!==null) maxJoinStep=Math.max(maxJoinStep,Math.abs(roadY[v+(k%2?0:1)]-roadY[(prior>>1)+(prior%2?1:0)]));
        k=prior;
      }
      return { status: 'connected', roadElevation: [Math.round(low),Math.round(high)], maxJoinStep, meters: Math.round(meters), segments: path.length, tileCount: usedTiles.length, usedTiles, startClass: cls[start.p], endClass: cls[end.p], startOffset: Math.round(start.d), endOffset: Math.round(end.d) };
    }
    const next = v + sign;
    if (next >= vs[p] && next < vs[p + 1] - 1) add(next, sign, id);
    for (const o of t.junctionOptions(v + (sign > 0 ? 1 : 0), p)) add(o.v, o.dir, id);
  }
  return { status: 'gap in loaded road graph', reachable: queue.length, startClass: cls[start.p], endClass: cls[end.p] };
}
