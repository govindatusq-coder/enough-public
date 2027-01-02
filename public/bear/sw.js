// Load Bear service worker: receives Web Push reminders and opens the right screen.
self.addEventListener('install',()=>self.skipWaiting());
// Mama Bear and the other artwork are kept on the device: shown from here at once, refreshed quietly in the background.
const ART='bear-art-v2';
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('bear-art-')&&k!==ART).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const r=e.request;if(r.method!=='GET')return;let u;try{u=new URL(r.url);}catch{return;}
 if(u.origin!==self.location.origin||!u.pathname.startsWith('/bear/art/'))return;
 e.respondWith(caches.open(ART).then(async c=>{const hit=await c.match(r);
  const net=fetch(r).then(res=>{if(res.ok)c.put(r,res.clone()).catch(()=>{});return res;}).catch(()=>hit||Response.error());
  if(hit){e.waitUntil(net.then(()=>{},()=>{}));return hit;}return net;}));
});
self.addEventListener('push',e=>{
 let data={title:'Load Bear',body:'Bear has something that might make life easier.',url:'/bear/home',tag:'bear'};
 try{data={...data,...e.data.json()};}catch{}
 e.waitUntil(self.registration.showNotification(data.title,{body:data.body,tag:data.tag,data:{url:data.url},icon:'/bear/load-bear-icon-192.png?v=6',badge:'/bear/badge.png'}));
});
self.addEventListener('notificationclick',e=>{
 e.notification.close();const url=(e.notification.data&&e.notification.data.url)||'/bear/home';
 e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(list=>{for(const c of list){if('focus' in c){c.navigate(url);return c.focus();}}return self.clients.openWindow(url);}));
});
