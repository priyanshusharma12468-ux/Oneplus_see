// Only explicitly downloaded, public app resources. Never store API data here.
const cacheName='luminous-offline-v1';
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
  const {request}=event;
  const url=new URL(request.url);
  if(request.method!=='GET' || url.origin!==self.location.origin || url.pathname.startsWith('/api/')) return;
  if(request.mode==='navigate'){
    event.respondWith(fetch(request).catch(async()=>await caches.match('/index.html',{cacheName}) || Response.error()));
  }else if(url.pathname.startsWith('/assets/') || ['/efficientdet_lite0.tflite','/live-detector.js'].includes(url.pathname)){
    event.respondWith(caches.match(request,{cacheName}).then(hit=>hit || fetch(request)));
  }
});
