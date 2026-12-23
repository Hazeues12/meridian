// Limit decoded bitmap residency across overlapping terrain and roof patches.
export function aerialBatch(limit=6){
 let running=0;
 const queue=[];
 function pump(){
  while(running<limit&&queue.length){
   const {task,resolve,reject}=queue.shift();
   running++;
   Promise.resolve().then(task).then(resolve,reject).finally(()=>{running--;pump();});
  }
 }
 return task=>new Promise((resolve,reject)=>{queue.push({task,resolve,reject});pump();});
}

// Consume and dispose a bitmap in its own slot; a slow tile cannot keep the
// other decoded images alive until an entire patch has downloaded.
export async function paintBitmap(load,draw){
 let bmp;
 try{
  bmp=await load();
  if(!bmp)return false;
  return draw(bmp)!==false;
 }catch{return false;}
 finally{bmp?.close?.();}
}

// Reject truly blank provider placeholders, not normal pale snow or beaches.
export function usablePhotoSample(rgba){
 if(!rgba?.length)return false;
 let opaque=0,white=0,min=255,max=0;
 for(let i=0;i<rgba.length;i+=4){
  if(rgba[i+3]<240)continue;opaque++;
  const r=rgba[i],g=rgba[i+1],b=rgba[i+2];
  if(Math.min(r,g,b)>=250&&Math.max(r,g,b)-Math.min(r,g,b)<=3)white++;
  const lum=(r+g+b)/3;min=Math.min(min,lum);max=Math.max(max,lum);
 }
 return opaque>=rgba.length/16 && !(white===opaque&&max-min<2);
}

/** Light added by haze to each colour of a photo, from its darkest hundredth (RGBA bytes); null when the photo is clear. */
export function hazeOf(rgba){
 const ch=[[],[],[]];for(let i=0;i<rgba.length;i+=4)if(rgba[i+3]>200)for(let k=0;k<3;k++)ch[k].push(rgba[i+k]);
 if(ch[0].length<64)return null;
 const off=ch.map(a=>{a.sort((x,y)=>x-y);return Math.max(0,Math.min(95,a[Math.floor(a.length*.015)]-26));});
 return Math.max(...off)>8?off:null;
}
