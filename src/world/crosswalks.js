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

/** Famous crossings where everyone walks at once, corner to corner too: latitude, longitude, half width of the box. */
export const SCRAMBLES=[[35.65948,139.70055,17],[51.51524,-.14195,13],[43.65612,-79.38030,14],[35.67193,139.76502,15],[1.30402,103.83196,14],[-37.81770,144.96690,14]];
/** Bars of one diagonal, from corner a to corner b, w metres wide. */
export function diagonalRects(a,b,w=6.4,bar=.45){
  const dx=b[0]-a[0],dz=b[1]-a[1],L=Math.hypot(dx,dz)||1,ux=dx/L,uz=dz/L,out=[],pt=(s,v)=>[a[0]+ux*s-uz*v,a[1]+uz*s+ux*v];
  for(let v=-w/2;v+bar<=w/2+.01;v+=bar*2)for(let s=0;s<L-1;s+=7)out.push([pt(s,v),pt(Math.min(L,s+7),v),pt(Math.min(L,s+7),v+bar),pt(s,v+bar)]);
  return out;
}
/** What each inbound lane may do at a junction, from the middle of the road outwards: any of 'L', 'S', 'R'. */
export function laneTurns(j,a,region){
  const n=a.lanes?(a.oneway?a.lanes:Math.floor(a.lanes/2)):a.c<=1?2:a.c<=3?(a.oneway?3:2):1;if(!a.inbound||n<2||n>6)return [];
  const hx=-a.x,hz=-a.z,go={L:false,S:false,R:false};
  for(const o of j.arms){if(o===a||o.oneway&&o.inbound)continue;const dot=hx*o.x+hz*o.z,turn=hx*o.z-hz*o.x;if(dot<-.75)continue;go[dot>.72?'S':turn>0?'R':'L']=true;}
  const right=(region?.side??1)!==-1,near=right?'L':'R',far=right?'R':'L',only=['S','L','R'].filter(k=>go[k]);if(!only.length)return [];
  return Array.from({length:n},(_,i)=>{let s='';if(i===0&&go[near])s+=near;if(go.S&&!(i===0&&go[near]&&n>2))s+='S';if(i===n-1&&go[far])s+=far;return s||(go.S?'S':only[0]);});
}
/** One painted arrow: convex pieces in lane metres [along the way you drive, to your right]. */
export function arrowShape(turns){
  const out=[[[0,-.075],[2.3,-.075],[2.3,.075],[0,.075]]];
  if(turns.includes('S'))out.push([[2.2,-.38],[3.5,0],[2.2,.38]]);else out[0]=[[0,-.075],[1.75,-.075],[1.75,.075],[0,.075]];
  for(const [k,s] of [['L',-1],['R',1]])if(turns.includes(k))out.push([[1.6,-.075*s],[1.75,-.075*s],[1.75,.55*s],[1.6,.55*s]],[[1.25,.5*s],[2.1,.5*s],[1.675,1.15*s]]);
  return out;
}
export function arrowRects(j,a,region){
  const turns=laneTurns(j,a,region),n=turns.length;if(!n)return [];const off=(j.x-a.ox)*a.x+(j.z-a.oz)*a.z,u0=Math.max(2,off+j.r-1.6)+7.5,out=[];if(u0+4>a.length)return [];
  const half=(a.paintHalf??a.half)-.2,side=region?.side===-1?-1:1,w=a.oneway?2*half/n:half/n;if(w<2.3)return [];
  turns.forEach((t,i)=>{const lat=a.oneway?(side>0?-half+(i+.5)*w:half-(i+.5)*w):side*(i+.5)*w;
    for(const piece of arrowShape(t))out.push(piece.map(([f,r])=>{const u=u0+3.6-f,v=lat+r;return [a.ox+a.x*u+a.z*v,a.oz+a.z*u-a.x*v];}));});
  return out;
}
export function crossingMesh(...a) { const it=crossingSteps(...a);for(;;){const r=it.next();if(r.done)return r.value;} }
export function* crossingSteps(junctions, region, ground, step, cap, ready=()=>true, scrambles=[]) {
  const pos=[];let count=0;
  for(const [x,z,r,yaw] of scrambles)for(const k of [0,1]){
    const t=yaw+Math.PI/4+k*Math.PI/2,e=[Math.cos(t)*r*1.28,Math.sin(t)*r*1.28],rects=diagonalRects([x-e[0],z-e[1]],[x+e[0],z+e[1]]);
    if(!rects.every(q=>q.every(([a,b])=>ready(a,b))))continue;
    for(const q of rects)surfaceTriangles(q,step,(...pts)=>{for(const [a,b] of pts)pos.push(a,ground(a,b)+roadLift(1)+.026,b);});count++;
  }
  for(const j of junctions) for(const a of j.arms) { yield;
    if(count>=cap) return {pos:new Float32Array(pos),count};
    const rects=crossingRects(j,a,region);if(!rects.length || !rects.every(r=>r.every(([x,z])=>ready(x,z))))continue;
    // Same triangulation as the draped road mesh; never a flat floating sheet.
    for(const r of rects) surfaceTriangles(r,step,(...pts)=>{
      for(const [x,z] of pts) pos.push(x,ground(x,z)+roadLift(a.c)+.022,z);
    });
    for(const r of arrowRects(j,a,region))if(r.every(([x,z])=>ready(x,z)))surfaceTriangles(r,step,(...pts)=>{for(const [x,z] of pts)pos.push(x,ground(x,z)+roadLift(a.c)+.022,z);});
    count++;
  }
  return {pos:new Float32Array(pos),count};
}
