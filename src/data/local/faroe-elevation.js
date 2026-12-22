import d from './torshavn-elevation.json' with {type:'json'};
let values;
function unpack(){
 const raw=atob(d.data),out=new Int16Array(d.w*d.h);
 let p=0,j=0,last=0;
 const get=()=>{let n=0,b,s=0;do{b=raw.charCodeAt(p++);n|=(b&127)<<s;s+=7;}while(b&128);return n;};
 while(j<out.length&&p<raw.length){
  const k=get();
  if(!k){const n=get();if(!n||j+n>out.length)throw Error('Invalid local terrain run');out.fill(last,j,j+n);j+=n;continue;}
  const v=k-1;last+=v&1?-(v+1)/2:v/2;out[j++]=last;
 }
 if(j!==out.length||p!==raw.length)throw Error('Invalid local terrain data');
 return out;
}
// Native 30 m Copernicus surface samples, feathered only near the outer
// edge of this local rectangle so neighboring terrain can still stream.
export function faroeElevation(lat,lon){
 const x=(lon-d.west)/d.dx,y=(d.north-lat)/d.dy;
 if(x<0||y<0||x>=d.w-1||y>=d.h-1)return null;
 values??=unpack();
 const ix=Math.floor(x),iy=Math.floor(y),u=x-ix,v=y-iy,k=iy*d.w+ix;
 const height=((values[k]*(1-u)+values[k+1]*u)*(1-v)+(values[k+d.w]*(1-u)+values[k+d.w+1]*u)*v)*d.scale;
 const edge=Math.min(x,y,d.w-1-x,d.h-1-y);
 let weight=Math.min(1,edge/12);weight=weight*weight*(3-2*weight);
 return {height,weight};
}
