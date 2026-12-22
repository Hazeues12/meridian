// Sea ownership near a detailed shore cannot come from a 25 m terrain
// triangle: narrow causeways and piers become hundreds of jagged wedges.
// Render one curved sea surface and let a finer geographic mask own its edge.
import * as THREE from 'three';
import { animateWater } from './water.js';
import coast from '../data/miami-coast.json' with {type:'json'};

import regional from '../data/south-florida-coast.json' with {type:'json'};
import torshavn from '../data/torshavn-coast.json' with {type:'json'};
export const preciseCoastRegions=[{id:'miami',broad:regional,detail:coast,margin:18000},{id:'torshavn',broad:torshavn,detail:torshavn,margin:2500}];
export const coastlineRaster=coast, regionalCoastlineRaster=regional;
const SEG=96;
export function rasterPixels({west,east,step,rows}){
  const width=Math.round((east-west)/step),height=rows.length;
  const pixels=new Uint8Array(width*height);
  for(let j=0;j<height;j++)for(let i=0;i<rows[j].length;i+=2){
    pixels.fill(255,j*width+rows[j][i],j*width+rows[j][i+1]);
  }
  return {pixels,width,height};
}

export class PreciseCoast {
  constructor(group,water,curvature){
    this.group=group;this.water=water;this.curvature=curvature;this.mesh=null;this.frame=null;
  }
  setFrame(frame){
    this.frame=frame;
    if(this.mesh)this.mesh.visible=false;
    this.water.uniforms.uCoastEnabled.value=0;
  }
  update(hx,hz){
    if(!this.frame)return;
    let selected,a,b;
    for(const r of preciseCoastRegions){
      const {north,west,east,step,rows}=r.broad,south=north-step*rows.length;
      const A=this.frame.toLocal(north,west),B=this.frame.toLocal(south,east);
      const m=r.margin;
      if(hx>A.x-m&&hx<B.x+m&&hz>A.z-m&&hz<B.z+m&&B.x>A.x&&B.z>A.z){selected=r;a=A;b=B;break;}
    }
    if(!selected){
      if(this.mesh)this.mesh.visible=false;
      this.water.uniforms.uCoastEnabled.value=0;return;
    }
    if(this.active!==selected.id){
      const texture=data=>{
        const {width,height,pixels}=rasterPixels(data);
        const tex=new THREE.DataTexture(pixels,width,height,THREE.RedFormat);
        tex.minFilter=tex.magFilter=THREE.LinearFilter;
        tex.generateMipmaps=false;tex.needsUpdate=true;
        return tex;
      };
      const u=this.water.uniforms,before=u.uCoastMask.value,other=u.uCoastDetail.value;
      before?.dispose();if(other!==before)other?.dispose();
      u.uCoastMask.value=texture(selected.broad);
      u.uCoastDetail.value=selected.detail===selected.broad?u.uCoastMask.value:texture(selected.detail);
      this.active=selected.id;this.meshFrame=null;
    }
    if(!this.mesh){
      const geo=new THREE.PlaneGeometry(1,1,SEG,SEG);geo.rotateX(-Math.PI/2);
      const n=geo.attributes.position.count,data=new Float32Array(n*3);
      for(let i=0;i<n;i++)data[3*i]=1;
      geo.setAttribute('aWater',new THREE.BufferAttribute(data,3));
      geo.setAttribute('aBed',new THREE.BufferAttribute(new Float32Array(n),1));
      const material=this.curvature(new THREE.MeshLambertMaterial({color:0x173f5b,transparent:true,depthWrite:false}));
      material.userData.water=this.water;
      animateWater(material,true,this.water.lowPower,true);
      this.mesh=new THREE.Mesh(geo,material);this.mesh.name='precise regional coast';this.mesh.frustumCulled=false;this.mesh.renderOrder=1;
      this.group.add(this.mesh);
    }
    if(this.meshFrame!==this.frame){
      // Bake scale into coordinates: curvature is applied in world metres.
      const spanX=b.x-a.x,spanZ=b.z-a.z,geo=this.mesh.geometry;
      const p=geo.attributes.position;
      for(let j=0;j<=SEG;j++)for(let i=0;i<=SEG;i++)p.setXYZ(j*(SEG+1)+i,(i/SEG-.5)*spanX,0,(j/SEG-.5)*spanZ);
      p.needsUpdate=true;
      this.mesh.position.set((a.x+b.x)*.5,.24,(a.z+b.z)*.5);
      this.water.uniforms.uCoastRect.value.set(a.x,a.z,1/spanX,1/spanZ);
      const detail=selected.detail;const c=this.frame.toLocal(detail.north,detail.west);
      const d=this.frame.toLocal(detail.north-detail.step*detail.rows.length,detail.east);
      this.water.uniforms.uCoastDetailRect.value.set(c.x,c.z,1/(d.x-c.x),1/(d.z-c.z));
      this.meshFrame=this.frame;
    }
    this.mesh.visible=true;this.water.uniforms.uCoastEnabled.value=1;
  }
}
