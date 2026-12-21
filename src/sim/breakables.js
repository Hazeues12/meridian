// Authored game material limits; not engineering or hazard predictions.
export const PLANT = {
  broadleaf:{breakAt:1, heave:.095, damage:.8},
  pine:{breakAt:1.22, heave:.070, damage:.78},
  palm:{breakAt:1.35, heave:.14, damage:.65},
  brush:{breakAt:.36, heave:.49, damage:1.15},
};
export function plantKind(lat,cover,r){return r<.25?'brush':Math.abs(lat)<25?'palm':Math.abs(lat)>51||cover===2&&r>.67?'pine':'broadleaf';}

export function shockAt(point, radius, force, x,y,z){
 const dx=x-point[0],dy=y-point[1],dz=z-point[2],d=Math.hypot(dx,dy,dz);
 if(!(d<radius&&force>0))return null;
 const f=force*(1-d/radius)**1.25,l=Math.hypot(dx,dz);
 return {f,x:l?dx/l:0,z:l?dz/l:-1};
}
export function plantHit(p,amount,x,z){
 if(p.broken||!(amount>0))return false;
 p.damage=(p.damage||0)+amount*PLANT[p.kind].damage;
 p.kx=(p.kx||0)+x*Math.min(.8,amount*.5);p.kz=(p.kz||0)+z*Math.min(.8,amount*.5);
 if(p.damage<PLANT[p.kind].breakAt)return false;
 p.broken=true;return true;
}
/** Nearest segment contact with foliage, including the trunk's height range. */
export function foliageContact(p,a,b,r=.45){
 const dx=b.x-a.x,dz=b.z-a.z,d=dx*dx+dz*dz;
 const t=d>1e-8?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/d)):0;
 const x=a.x+dx*t,z=a.z+dz*t,y=a.y+(b.y-a.y)*t;
 return y>=p.y-.45&&y<p.y+p.h+.25&&Math.hypot(x-p.x,z-p.z)<r+(p.kind==='brush'?p.h*.67:p.h*.049);
}
export function vehicleWeight(model){
 return model?.bus?9700:model?.truck?6200:model?.id==='armored'?5100:model?.id==='pickup'?2150:model?.id==='suv'||model?.id==='patrol'?1950:1480;
}
export function vehicleHit(a,d){
 if(a.dead||!(d>0))return 'none';
 const was=a.integrity??100;
 a.integrity=Math.max(0,was-d);
 return a.integrity<=0?'wreck':a.integrity<=70&&was>70?'dent':'none';
}
