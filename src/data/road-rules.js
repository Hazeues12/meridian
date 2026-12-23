export const ROAD = {motorway:1,trunk:1,primary:2,secondary:3,tertiary:4,minor:5,service:6,rail:8,transit:8,pier:10,track:7,path:9};
export function roadClass(name){
 if(typeof name!=='string')return null;
 const kind=name.replace(/_construction$/,'').replace(/_link$/,'');
 return kind==='pedestrian'?'path':kind;
}
const restricted=v=>v===false||v===0||['no','private','false','0'].includes(v);
const indoor=p=>p.indoor===true||p.indoor===1||['yes','1','true'].includes(p.indoor);
// Keep mapped non-surface or special-use transport out of surface traffic.
// These are retained in the local road atlas, with status, rather than erased.
export const MAP_ONLY={tunnel:1,construction:2,dedicated:3,indoor:4};
export function mapOnlyRoad(p){
 const kind=roadClass(p.class);
 if(!Object.hasOwn(ROAD,kind)&&!['raceway','busway','bus_guideway'].includes(kind))return 0;
 if(kind==='rail'||kind==='transit'||kind==='pier')return 0; // not a road
 if(p.brunnel==='tunnel')return MAP_ONLY.tunnel;
 if(String(p.class).endsWith('_construction'))return MAP_ONLY.construction;
 if(indoor(p))return MAP_ONLY.indoor;
 if(['raceway','busway','bus_guideway'].includes(kind))return MAP_ONLY.dedicated;
 return 0;
}
export const canDriveClass=c=>c>=1&&c<=7;
export function driveAccess(p,cls){
 return canDriveClass(cls)&&!restricted(p.access)&&!restricted(p.motor_vehicle)&&!restricted(p.motorcar)&&!mapOnlyRoad(p);
}
// 0: not walkable; 1: inferred roadside sidewalk; 2: a mapped footway/pedestrian street.
export const inferredWalk = (cls) => cls >= 3 && cls <= 5 ? 1 : cls === 9 ? 2 : 0;
export function walkAccess(p, cls) {
  if (p.brunnel === 'tunnel' || indoor(p) ||
      restricted(p.foot) || p.foot==='use_sidepath' ||
      (restricted(p.access) && !['yes', 'designated', 'permissive'].includes(p.foot))) return 0;
  if (cls === 9) return ['cycleway', 'bridleway', 'corridor', 'platform'].includes(p.subclass) &&
      !['yes', 'designated'].includes(p.foot) ? 0 : 2;
  if (cls === 6 || cls === 7) return ['yes', 'designated'].includes(p.foot) ? 1 : 0;
  if (cls === 2) return ['yes', 'designated'].includes(p.foot) ? 1 : 0;
  return inferredWalk(cls);
}
export function roadDirection(v){return v===-1||v==='-1'?-1:(v===1||v===true||v==='1'||v==='yes'?1:0);}
export function roadAccess(p){
  const kind=roadClass(p.class);
  if(!Object.hasOwn(ROAD,kind) || /_construction$/.test(p.class)||mapOnlyRoad(p)) return null;
  if(p.brunnel==='tunnel') return null; // rail tunnels excluded, too
  // All mapped service roads (including driveways and parking aisles) retain
  // their geometry and narrower service-road class. Access is separate.
  return {cls:ROAD[kind], bridge:p.brunnel==='bridge'?1:0,dir:roadDirection(p.oneway)};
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
