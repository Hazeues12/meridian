// Lossless transport encoding for the hosted global map. Predict neighboring
// signed elevations, zig-zag the residual, then group low/high bytes for
// deflate. Pack the binary land mask eight cells per byte.
const predict=(a,b,c)=>{
 const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);
 return pa<=pb&&pa<=pc?a:pb<=pc?b:c;
};
export function encodeLaunchWorld(pack){
 const {header,arrays}=pack,e=arrays.elev,land=arrays.land,w=header.grid.w;
 if(!(e instanceof Int16Array)||w*header.grid.h!==e.length||!(land instanceof Uint8Array)||land.some(x=>x>1))return pack;
 const residual=new Uint8Array(e.length*2);
 for(let i=0;i<e.length;i++){
  const a=i%w?e[i-1]:0,b=i>=w?e[i-w]:0,c=i%w&&i>=w?e[i-w-1]:0;
  const d=(e[i]-predict(a,b,c))<<16>>16,q=(d<<1)^(d>>15);
  residual[i]=q&255;residual[e.length+i]=q>>>8;
 }
 const mask=new Uint8Array(Math.ceil(land.length/8));
 for(let i=0;i<land.length;i++)if(land[i])mask[i>>>3]|=1<<(i&7);
 const {elev:_e,land:_l,...rest}=arrays;
 return {header:{...header,launchEncoding:1},arrays:{...rest,elevResidual:residual,landBits:mask}};
}
export function decodeLaunchWorld(pack){
 if(!pack.header.launchEncoding)return pack;
 if(pack.header.launchEncoding!==1)throw Error('Unknown world map encoding');
 const {launchEncoding,...header}=pack.header,{elevResidual:r,landBits:m,...arrays}=pack.arrays;
 const w=header.grid.w,n=w*header.grid.h,l=header.land.w*header.land.h;
 if(!r||r.length!==n*2||!m||m.length!==Math.ceil(l/8))throw Error('Invalid world map encoding');
 const elev=new Int16Array(n),land=new Uint8Array(l);
 for(let i=0;i<n;i++){
  const a=i%w?elev[i-1]:0,b=i>=w?elev[i-w]:0,c=i%w&&i>=w?elev[i-w-1]:0,q=r[i]|r[n+i]<<8;
  elev[i]=predict(a,b,c)+((q>>>1)^-(q&1));
 }
 for(let i=0;i<l;i++)land[i]=(m[i>>>3]>>>(i&7))&1;
 return {header,arrays:{...arrays,elev,land}};
}
