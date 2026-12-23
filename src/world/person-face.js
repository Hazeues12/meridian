// Original low-poly anatomical head. Front is -Z. Dimensions in metres.
// A shared mesh and per-instance morph parameters avoid new textures/draw calls.
export const FACE_MATERIAL = { white:11, iris:12, pupil:13, lid:14, crease:15, ear:16, brow:17 };
export const FACE_RINGS = [
 [1.502,.026,.032,-.027],[1.514,.043,.049,-.019],
 [1.550,.062,.080,-.005],[1.587,.072,.090,.001],
 [1.603,.075,.091,.003],[1.621,.073,.093,.003],[1.638,.072,.093,.003],
 [1.651,.074,.095,.004],[1.668,.074,.094,.005],
 [1.704,.058,.074,.007],[1.725,.037,.047,.008],[1.738,.010,.014,.008]
];
// The front skin contour: approximate the same polygon used by the tube
// rather than a perfect ellipse, so eyelids do not float above the cheeks.
export function faceSurface(x,y) {
 let i=0;while(i<FACE_RINGS.length-2&&y>FACE_RINGS[i+1][0])i++;
 const a=FACE_RINGS[i],b=FACE_RINGS[i+1],t=Math.max(0,Math.min(1,(y-a[0])/(b[0]-a[0])));
 const [w,d,z]=[1,2,3].map(k=>a[k]+(b[k]-a[k])*t);
 const u=Math.max(-.999,Math.min(.999,x/w));
 const ang=Math.asin(Math.abs(u)),step=Math.PI/8,j=Math.floor(ang/step);
 const s0=Math.sin(j*step),s1=Math.sin((j+1)*step),k=(Math.abs(u)-s0)/(s1-s0||1);
 return z-d*(Math.cos(j*step)*(1-k)+Math.cos((j+1)*step)*k);
}
export function addDetailedFace(D,M,LIMB) {
 const F=FACE_MATERIAL,head=LIMB.head;
 D.tube(FACE_RINGS,M.skin,head,0,{seg:16});
 // Surface patch with a shallow rounded center and a tapered perimeter.
 // All vertices carry the same material and head-joint tags.
 const patch=(x,y,w,h,depth,mat,shape=0,base=.001,seg=10)=>{
  const n=D.p.length/3, put=(xx,yy,zz)=>{D.p.push(xx,yy,zz);D.a.push(mat,head,0);};
  put(x,y,faceSurface(x,y)-base-depth);
  for(let j=0;j<seg;j++){
   const a=j*2*Math.PI/seg,c=Math.cos(a),s=Math.sin(a);
   const yy=y+h*s*(shape===1?Math.pow(Math.abs(s),.55):1);
   const xx=x+w*c;put(xx,yy,faceSurface(xx,yy)-base);
  }
  for(let j=0;j<seg;j++)D.i.push(n,n+1+(j+1)%seg,n+1+j);
 };
 // Long nasal bridge, sculpted tip and alae: separate overlapping skin volumes.
 const volume=(x,rings,mat,seg=8)=>D.tube(rings,mat,head,0,{seg,x});
 volume(0,[[1.586,.006,.006,-.090],[1.595,.013,.011,-.100],[1.605,.012,.018,-.100],[1.619,.009,.012,-.094],[1.640,.006,.006,-.086]],M.skin);
 for(const s of [-1,1]){
  patch(s*.011,1.596,.009,.007,.010,M.skin,0,.002,8);
  patch(s*.009,1.591,.0035,.0015,.0007,F.crease,0,.0095,6);
  // Eyes: soft rim, almond sclera, iris and pupil, with lids and brow.
  patch(s*.030,1.627,.016,.009,.004,F.lid,1,.0018);
  patch(s*.030,1.627,.0127,.0056,.004,F.white,1,.0036);
  patch(s*.029,1.627,.0051,.0054,.0017,F.iris,0,.008);
  patch(s*.029,1.627,.0025,.0032,.0008,F.pupil,0,.010,8);
  patch(s*.030,1.645,.017,.0030,.0017,F.brow,1,.0022);
  // Ears are curved volumes attached at the side of the skull.
  volume(s*.074,[[1.585,.005,.008,.013],[1.599,.012,.014,.011],[1.619,.013,.016,.010],[1.635,.006,.009,.012]],M.skin,8);
  volume(s*.083,[[1.598,.003,.006,.011],[1.612,.005,.010,.010],[1.627,.003,.006,.010]],F.ear,6);
 }
 // Two separate lip surfaces make a restrained closed mouth, not a painted rectangle.
 patch(0,1.564,.022,.006,.0023,M.lip,1,.0015,12);
 patch(0,1.558,.020,.005,.003,M.lip,1,.002,12);
 patch(0,1.561,.0223,.0016,.0008,F.crease,1,.005,10);
}
