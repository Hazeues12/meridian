import * as THREE from 'three';

const defs={
 eel:[.77,0x5b6240,0x9e9870,'eel'],
 pacificSardine:[.28,0x477d83,0xbfcacc,'fish'],
 turtle:[1.17,0x657547,0xa79e70,'turtle'],
 clownfish:[.32,0xef681c,0xfcf4e5,'fish'],
 dusky:[1.87,0x313e50,0xc7ced7,'dolphin'],
 seal:[1.84,0x615144,0xb28b70,'seal'],
 boto:[2.27,0xbf7a89,0xe4a3a3,'dolphin'],
 perch:[.43,0xae9b4b,0xe2b874,'fish'],
 penguin:[.64,0x262f36,0xe9e9dd,'penguin'],
 sardine:[.30,0x779ab6,0xb2cdd5,'fish'],
 humpback:[10.4,0x344452,0xa3a5a1,'whale'],
 mackerel:[.51,0x4f8493,0xa6b9bb,'fish'],
};
export function aquaticAssets(){
 const ball=new THREE.SphereGeometry(1,12,8), cone=new THREE.ConeGeometry(1,2,8);
 const mats=new Map(), mat=(color)=>{if(!mats.has(color))mats.set(color,new THREE.MeshStandardMaterial({color,roughness:.65}));return mats.get(color)};
 return {ball,cone,mat,dispose(){ball.dispose();cone.dispose();for(const m of mats.values())m.dispose()}};
}
const pivot=(p,x,y,z)=>{const g=new THREE.Group();g.position.set(x,y,z);p.add(g);return g};
export function makeAquaticRig(id, assets){
 const [length,coat,bottom,kind]=defs[id];
 const root=new THREE.Group(), body=pivot(root,0,0,0), tail=pivot(body,0,0,-.31), flippers=[];
 const put=(parent,col,x,y,z,sx,sy,sz,geo=assets.ball)=>{
  const m=new THREE.Mesh(geo,assets.mat(col));m.position.set(x,y,z);m.scale.set(sx,sy,sz);parent.add(m);return m;
 };
 const fin=(p,c,x,y,z,sx,sy,sz)=>put(p,c,x,y,z,sx,sy,sz,assets.cone);
 const spine=[];
 const eye=(x,y,z)=>{for(const d of [-1,1]) put(body,0x151311,d*x,y,z,.018,.018,.021)};
 if(kind==='eel'){
  put(body,coat,0,0,.355,.063,.067,.144);eye(.049,.027,.425);
  for(let i=0;i<11;i++)spine.push(put(body,coat,0,0,.27-i*.064,.055*(1-i*.062),.062*(1-i*.06),.108-i*.003));
 }else if(kind==='turtle'){
  put(body,coat,0,.034,0,.28,.145,.35);
  put(body,bottom,0,-.045,0,.271,.07,.33);
  for(let i=0;i<6;i++){const an=i*Math.PI/3;put(body,(i%2)?0x7e8551:0x8b8f57,.134*Math.sin(an),.139,.198*Math.cos(an),.079,.023,.088)}
  put(body,0x8c9966,0,-.002,.376,.11,.093,.15);eye(.083,.023,.46);
  for(const d of [-1,1]){
   const f=pivot(body,d*.225,-.028,.17);flippers.push(f);
   put(f,coat,d*.22,-.023,-.065,.27,.034,.103).rotation.y=d*.38;
   const b=pivot(body,d*.15,-.045,-.26);flippers.push(b);
   put(b,coat,d*.07,0,-.09,.127,.023,.069).rotation.y=-d*.36;
  }
  put(tail,coat,0,0,-.058,.038,.035,.088);
 }else if(kind==='dolphin'){
  put(body,coat,0,.012,.06,.18,.172,.355);
  put(body,bottom,0,-.076,.07,.158,.087,.30);
  put(body,coat,0,.01,.357,.115,.11,.135);
  put(body,coat,0,-.018,.465,.073,.039,id==='boto'?.15:.108);eye(.098,.029,.389);
  if(id==='dusky')fin(body,coat,0,.169,-.019,.033,.133,.086).rotation.x=-.59;
  else put(body,coat,0,.145,-.12,.032,.066,.165);
  for(const d of [-1,1]){
   const f=pivot(body,d*.13,-.073,.128);flippers.push(f);
   put(f,coat,d*.122,-.032,-.083,.147,.027,.078).rotation.y=d*.36;
   put(tail,coat,d*.11,.004,-.28,.133,.027,.072).rotation.y=d*.25;
  }
  put(tail,coat,0,.006,-.12,.102,.075,.174);
 }else if(kind==='whale'){
  put(body,coat,0,.026,.023,.177,.147,.336);
  put(body,bottom,0,-.071,.062,.157,.090,.274);
  put(body,coat,0,.017,.273,.144,.103,.213);
  put(body,bottom,0,-.041,.296,.122,.05,.155);
  fin(body,coat,0,.125,-.185,.025,.066,.061).rotation.x=-.50;
  for(const d of [-1,1]){
   const f=pivot(body,d*.126,-.034,.097);flippers.push(f);
   put(f,0xa8aeae,d*.139,-.016,-.055,.186,.025,.053).rotation.y=d*.46;
   put(tail,coat,d*.12,.008,-.268,.158,.035,.070).rotation.y=d*.27;
   for(let k=0;k<4;k++)put(body,0x46525c,d*(.022+.024*k),.108+.003*k,.376-.015*k,.014,.013,.017);
  }
  for(let k=-2;k<=2;k++)put(body,0x717c81,k*.035,-.091,.23,.005,.008,.137);
  put(tail,coat,0,.004,-.092,.097,.069,.17); eye(.129,.046,.300);
 }else if(kind==='seal'){
  put(body,coat,0,.028,.03,.188,.162,.411);put(body,bottom,0,-.07,.14,.142,.078,.246);
  put(body,coat,0,.076,.360,.11,.116,.138);put(body,bottom,0,.035,.46,.084,.066,.077);eye(.088,.101,.421);
  for(const d of [-1,1]){
   put(body,coat,d*.093,.147,.337,.024,.043,.025);
   const f=pivot(body,d*.144,-.043,.142);flippers.push(f);
   put(f,coat,d*.128,-.035,-.12,.164,.023,.108).rotation.y=d*.3;
   put(tail,coat,d*.066,.006,-.16,.077,.043,.16).rotation.y=-d*.22;
  }
 }else if(kind==='penguin'){
  put(body,coat,0,.015,0,.189,.15,.407);put(body,bottom,0,-.063,.025,.173,.10,.35);
  put(body,coat,0,.026,.366,.12,.122,.16);eye(.096,.067,.438);
  for(const d of [-1,1]){
   put(body,bottom,d*.076,.086,.360,.059,.038,.075);
   const f=pivot(body,d*.152,-.015,.128);flippers.push(f);
   put(f,coat,d*.139,0,-.086,.184,.026,.063).rotation.y=d*.53;
   put(tail,0x8c7870,d*.049,-.045,-.115,.051,.027,.088);
  }
  put(body,0x69606a,0,.022,.495,.056,.033,.074);
 }else{
  const wide=id==='clownfish', tall=wide?.25:id==='perch'?.195:id==='mackerel'?.145:.12;
  put(body,coat,0,0,.035,.103,tall,.373);put(body,bottom,0,-tall*.43,.07,.092,tall*.57,.28);
  if(id==='clownfish'||id==='perch'){
   const bands=wide?[-.19,.032,.232]:[-.235,-.145,-.052,.044,.143,.225];
   for(const z of bands){
    const r=Math.sqrt(Math.max(.05,1-((z-.035)/.373)**2));
    put(body,wide?0x261a19:0x53573b,0,0,z,.105*r,tall*r+.002,wide?.045:.020);
    if(wide)put(body,bottom,0,0,z+.002,.107*r,tall*r+.004,.024);
   }
  }
  if(id==='mackerel')for(let k=0;k<7;k++){
   const z=-.19+k*.071, r0=Math.sqrt(Math.max(.1,1-((z-.035)/.373)**2));
   put(body,0x2b525b,0,tall*.57*r0,z,.094*r0,.064,.018).rotation.x=.21;
  }
  if(id==='pacificSardine')for(const d of [-1,1])for(let i=0;i<5;i++)
   put(body,0x334757,d*(.102-i*.004),.036,.115-i*.064,.004,.009,.014);
  eye(.085,tall*.20,.292);
  fin(body,coat,0,tall*.82,-.041,.034,tall*.68,.137).rotation.x=-.28;
  for(const d of [-1,1])put(tail,coat,0,d*.085,-.137,.021,.11,.146).rotation.x=d*.50;
  for(const d of [-1,1]){const f=pivot(body,d*.088,-.031,.071);flippers.push(f);put(f,bottom,d*.064,0,-.065,.095,.02,.064).rotation.y=d*.48}
 }
 root.scale.setScalar(length);
 root.userData.species=id;
 return {root,body,tail,flippers,kind,spine};
}
export function poseAquatic(rig,t,phase=0){
 for(let i=0;i<(rig.spine?.length??0);i++)rig.spine[i].position.x=i*.014*Math.sin(t*6.8-i*.47+phase);
 const slow=rig.kind==='turtle';
 const w=t*(slow?2.45:rig.kind==='whale'?1.56:rig.kind==='fish'?8.1:rig.kind==='penguin'?5.9:4.6)+phase;
 rig.tail.rotation.y=(rig.kind==='fish'?.40:rig.kind==='seal'?.22:.05)*Math.sin(w-.4);
 rig.tail.rotation.x=(rig.kind==='dolphin'?.28:rig.kind==='whale'?.17:.075)*Math.sin(w);
 rig.body.rotation.y=(rig.kind==='fish'?.1:.027)*Math.sin(w+.41);
 rig.body.rotation.z=.09*Math.sin(w*.35);
 rig.flippers.forEach((f,i)=>{const sign=Math.sign(f.position.x)||1;f.rotation.z=sign*Math.sin(w-(slow&&i%2?1.05:0))*(slow?(i%2?.25:.62):rig.kind==='penguin'?.72:rig.kind==='seal'?.39:.17)});
}
