
self.addEventListener('fetch', event => {

    const request = event.request;
    const url = new URL(request.url);

    if(request.method !== 'GET') return;
    if(request.mode !== 'navigate') return;
    if(url.origin !== self.location.origin) return;
    if(url.pathname === '/api') return;
    if(url.pathname.startsWith('/api/')) return;

    event.respondWith(
        fetch(request).catch(() => new Response(
            '<!doctype html>' +
            '<html lang="en"><head>' +
            '<meta charset="UTF-8">' +
            '<meta name="viewport" content="width=device-width, initial-scale=1">' +
            '<title>KAVAL AI - Offline</title>' +
            '<style>' +
            'body{margin:0;background:#faf7f7;font-family:system-ui;display:grid;place-items:center;min-height:100vh;color:#541024}' +
            'main{text-align:center;padding:32px;max-width:380px}' +
            'h1{letter-spacing:5px;font-size:30px}' +
            'p{color:#665b60;line-height:1.7}' +
            'a{display:inline-block;background:#750c30;color:white;padding:14px 30px;border-radius:10px;text-decoration:none}' +
            '</style></head><body><main>' +
            '<h1>KAVAL AI</h1>' +
            '<h2>Connection unavailable</h2>' +
            '<p>Check your internet connection or server availability and try again.</p>' +
            '<a href="/">Retry Connection</a>' +
            '</main></body></html>',
            {
                status:503,
                headers:{
                    'Content-Type':'text/html; charset=utf-8',
                    'Cache-Control':'no-store'
                }
            }
        ))
    );
});

self.addEventListener('push',event=>{
 event.waitUntil(self.registration.showNotification('KAVAL AI',{
  body:'Open KAVAL AI to check notifications. / அறிவிப்புகளைப் பார்க்கவும்.',
  tag:'kaval-new',icon:'/kaval-192.png'
 }));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil((async()=>{
  const tabs=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  const existing=tabs.find(c=>new URL(c.url).pathname==='/alerts');
  if(existing)return existing.focus();
  return self.clients.openWindow('/alerts');
 })());
});
