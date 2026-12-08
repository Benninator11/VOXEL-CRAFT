const C='voxel-v65',F=['./','index.html','game.js?v=65','textures.js','multiplayer.js','core.js','expansion.js?v=14','manifest.webmanifest'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('voxel-')&&k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET')return;
 const u=new URL(e.request.url);
 if(u.origin===self.location.origin){
  e.respondWith(fetch(e.request).then(response=>{
   if(response&&response.ok){const copy=response.clone();caches.open(C).then(cache=>cache.put(e.request,copy)).catch(()=>{});}
   return response;
  }).catch(()=>caches.match(e.request).then(cached=>cached||caches.match('./'))));
 }else{
  e.respondWith(fetch(e.request).catch(()=>caches.match(e.request)));
 }
});
