'use strict';
// Online PWA shell: no private-data cache and no background task.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  if (event.request.mode === 'navigate') event.respondWith(fetch(event.request).catch(() => new Response('<!doctype html><meta name="viewport" content="width=device-width"><title>Atlas</title><body style="font-family:system-ui;padding:2rem"><h1>Atlas</h1><p>Start Atlas on your computer and reconnect to the same network, then reopen this page.</p><p>请在电脑上启动 Atlas，连接同一网络后重新打开。</p></body>', {status:503,headers:{'Content-Type':'text/html; charset=utf-8'}})));
});
