const CACHE="vaz-lab-100-public-beta-offline2";
const ROOT=new URL("./",self.location.href).href;
self.addEventListener("install",e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(["./","./index.html","./manifest.webmanifest","./icon.svg"]))));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith("vaz-lab-")&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",e=>{
 if(e.request.method!=="GET"||!e.request.url.startsWith(ROOT))return;
 if(e.request.mode==="navigate"){
  const refresh=fetch(e.request).then(async r=>{if(r.ok){const c=await caches.open(CACHE);await c.put(ROOT+"index.html",r.clone())}return r}).catch(()=>null);
  e.waitUntil(refresh.then(()=>{}));
  e.respondWith(caches.open(CACHE).then(async c=>{const cached=await c.match(ROOT+"index.html");if(cached)return cached;return await refresh||new Response("VAZ LAB: offline",{status:503})}));
  return;
 }
 e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)));
});