// A game-space swept oriented rectangle test for ordinary vehicle-to-vehicle contact.
// Kept independent from the superhero throwable-body physics. Metres and seconds.
const axes=yaw=>[[Math.cos(yaw),Math.sin(yaw)],[Math.sin(yaw),-Math.cos(yaw)]];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
const delta=(a,b)=>[a.x-b.x,a.z-b.z];
const clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
function shape(p,m){return {...p,halfW:Math.max(.35,(m?.w??1.84)*.5),halfL:Math.max(.6,(m?.L??4.75)*.5)};}
function overlap(a,b){
 const aa=axes(a.yaw),ba=axes(b.yaw),d=delta(a,b);let pen=Infinity,normal=null;
 for(const v of [...aa,...ba]){
  const ar=a.halfW*Math.abs(dot(aa[0],v))+a.halfL*Math.abs(dot(aa[1],v));
  const br=b.halfW*Math.abs(dot(ba[0],v))+b.halfL*Math.abs(dot(ba[1],v));
  const q=dot(d,v),p=ar+br-Math.abs(q);
  if(p<=0)return null;
  if(p<pen){pen=p;normal=q<0?[-v[0],-v[1]]:v;}
 }
 return {normal,depth:pen};
}
export function sweepCar(from,to,model,other,otherModel){
 if(Math.abs((to.y??0)-(other.y??0))>1.7)return null; // bridges and the ground below never interact
 const dist=Math.hypot(to.x-from.x,to.z-from.z),steps=Math.max(2,Math.min(20,Math.ceil(dist/.35)));
 const dYaw=Math.atan2(Math.sin(to.yaw-from.yaw),Math.cos(to.yaw-from.yaw)),b=shape(other,otherModel);
 for(let k=0;k<=steps;k++){
  const t=k/steps,p=shape({x:from.x+(to.x-from.x)*t,z:from.z+(to.z-from.z)*t,y:to.y,yaw:from.yaw+dYaw*t},model);
  const h=overlap(p,b);if(h)return {...h,t,safeT:Math.max(0,(k-1)/steps)};
 }
 return null;
}
/** Inelastic contact impulse. n points from vehicle B toward A; relative approach only. */
export function carImpact(a,b,m1,m2,n){
 const closing=Math.max(0,-dot([a[0]-b[0],a[1]-b[1]],n));
 if(closing<=.05)return {closing:0,energy:0,a,b};
 const mass1=Math.max(100,m1),mass2=Math.max(100,m2),reduced=1/(1/mass1+1/mass2);
 const j=1.12*closing*reduced;
 return {closing,energy:.5*reduced*closing*closing,a:[a[0]+n[0]*j/mass1,a[1]+n[1]*j/mass1],b:[b[0]-n[0]*j/mass2,b[1]-n[1]*j/mass2]};
}
