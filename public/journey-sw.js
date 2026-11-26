/* Public offline shell only. Private reads, writes and originals never enter CacheStorage. */
importScripts('/journey-assets.js');
const manifest=self.__youxinOfflineAssets;
const prefix='youxin-public-shell-';
const cacheName=prefix+manifest.version;
const allowed=new Set(manifest.urls);
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(cacheName);
 await cache.addAll(manifest.urls.map(url=>new Request(url,{credentials:'omit',cache:'reload'})));
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const name of await caches.keys())if(name.startsWith(prefix)&&name!==cacheName)await caches.delete(name);
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin||request.headers.has('authorization'))return;
 const navigation=request.mode==='navigate'&&(url.pathname==='/'||url.pathname===manifest.fallback);
 const resourceKey=url.pathname+url.search;
 const resource=allowed.has(resourceKey);
 if(!navigation&&!resource)return;
 event.respondWith((async()=>{
  const cache=await caches.open(cacheName);
  // Online pages load live modules: their styles must be live too. Offline
  // navigation still uses the complete installed shell and its exact revisions.
  const liveStyle=url.pathname.endsWith('.css')||url.pathname==='/appearance-boot.js';
  if(resource&&!liveStyle){const saved=await cache.match(resourceKey);if(saved)return saved;}
  try{return await fetch(request);}catch{
   const fallback=await cache.match(navigation?manifest.fallback:resourceKey);
   return fallback||new Response('离线资源尚未就绪，请联网后重新打开。',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});
  }
 })());
});
