// Filled by build.mjs. Precache one complete, versioned release.
const RELEASE = __OFFLINE_RELEASE__;
const FILES = __OFFLINE_FILES__;
const SCOPE = new URL(self.registration.scope);
const PREFIX = 'meridian-shell-' + SCOPE.pathname + ':';
const CACHE = PREFIX + RELEASE;
const url = name => new URL(name,SCOPE).href;
const files = new Set(FILES.map(url));

self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  try { await cache.addAll([...files].map(href=>new Request(href,{cache:'reload'}))); }
  catch(error) { await caches.delete(CACHE); throw error; }
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  await Promise.all((await caches.keys()).filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)));
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const req=event.request, target=new URL(req.url);
  if(req.method!=='GET' || target.origin!==SCOPE.origin || req.headers.has('range')) return;
  const home=req.mode==='navigate' && [SCOPE.pathname,new URL('index.html',SCOPE).pathname].includes(target.pathname);
  if(!home && !files.has(target.href)) return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    return (await cache.match(home?url('index.html'):target.href)) ?? fetch(req);
  })());
});
self.addEventListener('message',event=>{
  if(event.data!=='meridian-offline-status'||!event.ports[0]) return;
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE);
    const ready=(await Promise.all([...files].map(href=>cache.match(href)))).every(Boolean);
    event.ports[0].postMessage({ready,files:files.size});
  })());
});
