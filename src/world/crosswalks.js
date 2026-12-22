// Visual pedestrian crossings at simulated signal junctions. Road positions
// come from the local network; paint layouts are estimates, not surveyed markings.
import { roadLift, surfaceTriangles } from './surface-mesh.js';

export function crossingRects(j, a, region) {
  if (!a.walkable || a.c < 2 || a.c > 5 || a.half < 2 || !Number.isFinite(a.length)) return [];
  // Use the actual road arm (not the averaged centre of a divided junction).
  const off = (j.x-a.ox)*a.x+(j.z-a.oz)*a.z;
  const at = Math.max(2, off+j.r-1.6);
  const depth = region?.id === 392 ? 3.4 : 2.7;
  if (at-depth/2 < .4 || at+depth/2+1.0 > a.length) return [];
  const half = (a.paintHalf??a.half)-.28;
  const rects = [];
  const rect = (u0,u1,v0,v1) => {
    const pt=(u,v)=>[a.ox+a.x*u-a.z*v,a.oz+a.z*u+a.x*v];
    rects.push([pt(u0,v0),pt(u1,v0),pt(u1,v1),pt(u0,v1)]);
  };
  // Wide white longitudinal bars; the smaller stop bar is only on the inbound side.
  const count=Math.max(3,Math.floor(half*2/.94)), pitch=half*2/count;
  for(let k=0;k<count;k++) {
    const x=-half+pitch*k; rect(at-depth/2,at+depth/2,x+.17*pitch,x+.78*pitch);
  }
  if(a.inbound && at+depth/2+.95 <= a.length) {
    const u=at+depth/2+.65, side=region?.side===-1?-1:1;
    // Inbound heading is -arm. Right side of inbound is -cross coordinate
    // in the local east/south coordinate system.
    const lo=a.oneway?-half:side===1?-half:0, hi=a.oneway?half:side===1?0:half;
    rect(u,u+.28,lo,hi);
  }
  return rects;
}

export function crossingMesh(junctions, region, ground, step, cap, ready=()=>true) {
  const pos=[];let count=0;
  for(const j of junctions) for(const a of j.arms) {
    if(count>=cap) return {pos:new Float32Array(pos),count};
    const rects=crossingRects(j,a,region);if(!rects.length || !rects.every(r=>r.every(([x,z])=>ready(x,z))))continue;
    // Same triangulation as the draped road mesh; never a flat floating sheet.
    for(const r of rects) surfaceTriangles(r,step,(...pts)=>{
      for(const [x,z] of pts) pos.push(x,ground(x,z)+roadLift(a.c)+.022,z);
    });
    count++;
  }
  return {pos:new Float32Array(pos),count};
}
