const supported=()=>typeof document!=='undefined' && globalThis.__MERIDIAN_HOSTED__===true && 'serviceWorker' in navigator;

async function status(worker) {
  return new Promise((resolve,reject)=>{
    const c=new MessageChannel();
    const timer=setTimeout(()=>{c.port1.close();reject(Error('Offline check timed out'));},4000);
    c.port1.onmessage=e=>{clearTimeout(timer);c.port1.close();resolve(e.data);};
    worker.postMessage('meridian-offline-status',[c.port2]);
  });
}
export async function offlineStatus() {
  if(!supported()) return null;
  const r=await navigator.serviceWorker.getRegistration(document.baseURI);
  return r?.active ? status(r.active) : null;
}
export async function prepareOffline() {
  if(!supported()) throw Error('Offline downloads are unavailable here');
  const r=await navigator.serviceWorker.register(new URL('sw.js',document.baseURI),{updateViaCache:'none'});
  let last;
  const end=Date.now()+60000;
  while(Date.now()<end) {
    if(r.active) {
      last=await status(r.active).catch(()=>null);
      if(last?.ready) return last;
    }
    if(r.installing?.state==='redundant') break;
    await new Promise(resolve=>setTimeout(resolve,400));
  }
  throw Error('Offline download did not finish');
}
export function canPrepareOffline() { return supported(); }
