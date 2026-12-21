export const ROAD = {motorway:1,trunk:1,primary:2,secondary:3,tertiary:4,minor:5,service:6,rail:8,pier:10,track:7,path:9};
export function roadClass(name){
  return typeof name==='string'?name.replace(/_construction$/,'').replace(/_link$/,''):null;
}
// 0: not walkable; 1: inferred roadside sidewalk; 2: a mapped footway/pedestrian street.
export const inferredWalk = (cls) => cls >= 3 && cls <= 5 ? 1 : cls === 9 ? 2 : 0;
export function walkAccess(p, cls) {
  if (p.brunnel === 'tunnel' || p.indoor === true || p.indoor === 'yes' ||
      ['no', 'private', 'use_sidepath'].includes(p.foot) ||
      (['no', 'private'].includes(p.access) && !['yes', 'designated', 'permissive'].includes(p.foot))) return 0;
  if (cls === 9) return ['cycleway', 'bridleway', 'corridor', 'platform'].includes(p.subclass) &&
      !['yes', 'designated'].includes(p.foot) ? 0 : 2;
  if (cls === 7) return ['yes', 'designated'].includes(p.foot) ? 1 : 0;
  if (cls === 2) return ['yes', 'designated'].includes(p.foot) ? 1 : 0;
  return inferredWalk(cls);
}
export function roadDirection(v){return v===-1||v==='-1'?-1:(v===1||v===true||v==='1'||v==='yes'?1:0);}
export function roadAccess(p){
  const kind=roadClass(p.class) === 'pedestrian' ? 'path' : roadClass(p.class);
  if(!Object.hasOwn(ROAD,kind) || /_construction$/.test(p.class)) return null;
  if(p.brunnel==='tunnel') return null; // no underground road mesh; do not put surface traffic through tunnels
  const c=ROAD[kind];
  if(c===6 && p.service && !['alley','drive-through'].includes(p.service))return null;
  const blocked=['no','private'].includes(p.access)||['no','private'].includes(p.motor_vehicle);
  const cls = blocked && c <= 7 ? 9 : c === 6 ? 5 : c;
  return {cls, bridge:p.brunnel==='bridge'?1:0,dir:roadDirection(p.oneway)};
}
// Clip each provider line to the exact tile bounds. A seam-aligned road belongs
// to the east/south tile only. Do not invent connections between nearby lines.
export function clipRoad(a,b,B){
  const [x,y]=a, dx=b[0]-x,dy=b[1]-y;
  if((!dx&&x===B.east)||(!dy&&y===B.south)||(!dx&&!dy))return null;
  let u=0,v=1;
  for(const [p,q] of [[-dx,x-B.west],[dx,B.east-x],[-dy,y-B.south],[dy,B.north-y]]){
    if(!p){if(q<0)return null;continue;}
    const t=q/p;
    if(p<0)u=Math.max(u,t);else v=Math.min(v,t);
    if(v<=u)return null;
  }
  const at=t=>[Math.min(B.east,Math.max(B.west,x+dx*t)),Math.min(B.north,Math.max(B.south,y+dy*t))];
  return [at(u),at(v)];
}
