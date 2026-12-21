// Sea ownership near a detailed shore cannot come from a 25 m terrain
// triangle: narrow causeways and piers become hundreds of jagged wedges.
// Render one curved sea surface and let a finer geographic mask own its edge.
import * as THREE from 'three';
import { animateWater } from './water.js';
import coast from '../data/miami-coast.json' with {type:'json'};

export const coastlineRaster=coast;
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
    const {north,west,east,step,rows}=coast,south=north-step*rows.length;
    const a=this.frame.toLocal(north,west),b=this.frame.toLocal(south,east);
    const near=hx>a.x-28000&&hx<b.x+28000&&hz>a.z-28000&&hz<b.z+28000;
    if(!near||b.x<=a.x||b.z<=a.z){
      if(this.mesh)this.mesh.visible=false;
      this.water.uniforms.uCoastEnabled.value=0;return;
    }
    if(!this.mesh){
      const {width,height,pixels}=rasterPixels(coast);
      const tex=new THREE.DataTexture(pixels,width,height,THREE.RedFormat);
      tex.minFilter=tex.magFilter=THREE.LinearFilter;tex.generateMipmaps=false;tex.needsUpdate=true;
      this.water.uniforms.uCoastMask.value=tex;
      const geo=new THREE.PlaneGeometry(1,1,32,32);geo.rotateX(-Math.PI/2);
      const n=geo.attributes.position.count,data=new Float32Array(n*3);
      for(let i=0;i<n;i++)data[3*i]=1;
      geo.setAttribute('aWater',new THREE.BufferAttribute(data,3));
      geo.setAttribute('aBed',new THREE.BufferAttribute(new Float32Array(n),1));
      const material=this.curvature(new THREE.MeshLambertMaterial({color:0x173f5b,transparent:true,depthWrite:false}));
      material.userData.water=this.water;
      animateWater(material,true,this.water.lowPower,true);
      this.mesh=new THREE.Mesh(geo,material);this.mesh.name='precise Miami coast';this.mesh.frustumCulled=false;this.mesh.renderOrder=1;
      this.group.add(this.mesh);
    }
    if(this.meshFrame!==this.frame){
      // Bake scale into coordinates: curvature is applied in world metres.
      const spanX=b.x-a.x,spanZ=b.z-a.z,geo=this.mesh.geometry;
      const p=geo.attributes.position;
      for(let j=0;j<=32;j++)for(let i=0;i<=32;i++)p.setXYZ(j*33+i,(i/32-.5)*spanX,0,(j/32-.5)*spanZ);
      p.needsUpdate=true;
      this.mesh.position.set((a.x+b.x)*.5,.055,(a.z+b.z)*.5);
      this.water.uniforms.uCoastRect.value.set(a.x,a.z,1/spanX,1/spanZ);
      this.meshFrame=this.frame;
    }
    this.mesh.visible=true;this.water.uniforms.uCoastEnabled.value=1;
  }
}
