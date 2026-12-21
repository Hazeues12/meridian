import test from 'node:test';
import assert from 'node:assert/strict';
import {planarGround,roofKernel,surfaceTriangles} from '../src/world/surface-mesh.js';
import {buildRibbons,buildFlatPolys} from '../src/world/citygeo.js';
test('clipped surface is exactly on the terrain planes, including both sides of a slope crease',()=>{
 const surface=planarGround(10,(x,z)=>Math.cos(x/9)*3+Math.sin(z/8)*4+x*z*.01);
 const poly=[[-16,-7],[22,-7],[20,28],[-16,19]];let total=0;
 surfaceTriangles(poly,10,(a,b,c)=>{
  const at=(k)=>(a[k]+b[k]+c[k])/3;
  const H=(surface(...a)+surface(...b)+surface(...c))/3;
  assert.ok(Math.abs(H-surface(at(0),at(1)))<1e-7);
  const [ux,uz]=[b[0]-a[0],b[1]-a[1]],[vx,vz]=[c[0]-a[0],c[1]-a[1]];assert.ok(uz*vx-ux*vz>0);
  total+=(uz*vx-ux*vz)*.5;
 });
 assert.ok(Math.abs(total-1133)<.1,total);
});
test('park holes remain unpainted at a tile seam',()=>{
 const a={p_poly:[0,2],p_ring:[0,4,8],p_cls:[2],p_v:[0,0,40,0,40,40,0,40,12,9,12,29,28,29,28,9]};
 const g=buildFlatPolys(a,'p',[0],{cx:0,cz:0,x0:15,z0:0,x1:40,z1:40,groundAt:()=>0,lift:.02,surfaceStep:10});
 let area=0;
 for(let i=0;i<g.pos.length;i+=9){const q=g.pos.subarray(i,i+9);
  area+=Math.abs((q[3]-q[0])*(q[8]-q[2])-(q[5]-q[2])*(q[6]-q[0]))/2;
 }
 assert.ok(Math.abs(area-(25*40-13*20))<.001,area);
});
test('bridge fascia has depth; roads clip at tile edges and deduplicate',()=>{
 const unit={r_class:[3,3,3],r_flag:[0,0,1],r_vstart:[0,2,4,6],r_v:[-8,0,14,0,14,0,-8,0,-8,14,14,14]};
 const args={cx:0,cz:0,groundAt:()=>0,roadY:[0,0,0,0,3,5],surfaceStep:10,bounds:{x0:0,z0:-12,x1:10,z1:28}};
 const out=buildRibbons(unit,[0,2,4],args),single=buildRibbons(unit,[0,4],args);
 assert.equal(out.idx.length,single.idx.length);
 for(let i=0;i<out.pos.length;i+=3)assert.ok(out.pos[i]>=-1e-6&&out.pos[i]<=10+1e-6);
 assert.ok(out.deck.idx.length>0);
 assert.ok(out.deck.pos[1]>out.deck.pos[10]+.3);
});
test('L-shaped roof can inset inside its footprint without crossing the notch',()=>{
 const l=[[0,0],[14,0],[14,6],[6,6],[6,14],[0,14]];
 for(const f of [l,l.slice().reverse()]){const [x,z]=roofKernel(f);assert.ok(x>=0&&x<=6&&z>=0&&z<=6);}
 const u=[[0,0],[15,0],[15,15],[10,15],[10,4],[5,4],[5,15],[0,15]];
 assert.equal(roofKernel(u),null);
});
test('long elevated bridge has a soffit and representative piers seated below the bank surface',()=>{
 const a={r_class:[3],r_flag:[1],r_vstart:[0,2],r_v:[0,0,180,0]};
 const g=buildRibbons(a,[0],{cx:0,cz:0,groundAt:()=>0,bridgeBedAt:()=>-8,roadY:[6,6],surfaceStep:12.5});
 assert.ok(g.deck.idx.length>12*3);
 assert.ok(g.deck.pos.some((v,i)=>i%3===1&&v < -8));
});
