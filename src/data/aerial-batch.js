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
  draw(bmp);
  return true;
 }catch{return false;}
 finally{bmp?.close?.();}
}
