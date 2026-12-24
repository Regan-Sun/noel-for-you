const root=self.registration.scope;
const version='noel-gala-20261224-d1';
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
 const r=e.request,url=new URL(r.url);
 if(!url.href.startsWith(root)||r.method!=='GET')return;
 const doc=r.mode==='navigate'&&(url.pathname===new URL(root).pathname||url.pathname===new URL('index.html',root).pathname);
 const key=doc?root+'index.html':url.href;
 if(!doc&&!/\.(bin|wasm|mjs|mp3|js|webp|task)$/.test(url.pathname))return;
 e.respondWith((async()=>{
  const hit=await caches.match(key,{cacheName:version});
  if(!hit)return fetch(r);
  if(doc){
   try{const response=await fetch(r,{signal:AbortSignal.timeout(2000)});if(response.ok)return response}catch{}
   return hit;
  }
  if(r.headers.has('range')){
   const m=/^bytes=(\d+)-(\d*)$/.exec(r.headers.get('range'));
   if(!m)return fetch(r);
   const data=await hit.arrayBuffer(),start=+m[1],end=Math.min(m[2]?+m[2]:data.byteLength-1,data.byteLength-1);
   if(end<start)return new Response(null,{status:416});
   return new Response(data.slice(start,end+1),{status:206,headers:{'Content-Type':hit.headers.get('Content-Type'),'Content-Range':'bytes '+start+'-'+end+'/'+data.byteLength,'Content-Length':String(end-start+1),'Accept-Ranges':'bytes'}});
  }
  return hit;
 })());
});
