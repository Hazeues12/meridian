const supported=()=>typeof document!=='undefined' && globalThis.__MERIDIAN_HOSTED__===true && !globalThis.__MERIDIAN_APP__ && 'serviceWorker' in navigator;

async function status(worker, command='meridian-offline-status',timeout=8000) {
  return new Promise((resolve,reject)=>{
    const c=new MessageChannel();
    const timer=setTimeout(()=>{c.port1.close();reject(Error('Offline check timed out'));},timeout);
    c.port1.onmessage=e=>{clearTimeout(timer);c.port1.close();resolve(e.data);};
    try{worker.postMessage(command,[c.port2]);}catch(e){clearTimeout(timer);c.port1.close();reject(e);}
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
  let last, repairedWorker;
  const end=Date.now()+180000;
  while(Date.now()<end) {
    if(r.active && !r.installing && !r.waiting) {
      last=await status(r.active).catch(()=>null);
      if(last?.ready) return last;
      if(last && repairedWorker!==r.active) {
        repairedWorker=r.active;
        last=await status(r.active,'meridian-offline-prepare',Math.max(8000,end-Date.now())).catch(()=>null);
        if(last?.ready)return last;
        if(last && !last.ready)throw Error('Offline pack incomplete: reconnect or free device storage, then retry');
      }
    }
    if(r.installing?.state==='redundant' || (!r.active&&!r.installing&&!r.waiting)) break;
    await new Promise(resolve=>setTimeout(resolve,400));
  }
  throw Error('Offline download did not finish');
}
export function canPrepareOffline() { return supported(); }

// A modest cache for warm PC launches. No automatic complete map download.
// A manually installed offline pack always takes priority and is never replaced
// by this lightweight registration.
export async function prepareCoreCache(){
 if(!supported()||navigator.onLine===false)return false;
 if(await navigator.serviceWorker.getRegistration(document.baseURI))return false;
 await navigator.serviceWorker.register(new URL('sw.js?core=1',document.baseURI),{updateViaCache:'none'});
 return true;
}
