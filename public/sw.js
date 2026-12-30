// Shows the "it's your turn" alert when the page is closed. It caches nothing.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('push', (e) => {
  const d = e.data?.json() ?? {}
  e.waitUntil(self.registration.showNotification(d.title || 'Next Please', { body: d.body, icon: '/icon-192.png', tag: d.url, renotify: Boolean(d.url), requireInteraction: true, vibrate: [300, 120, 300], data: d.url || '/' }))
})
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const url = new URL(e.notification.data, self.location.origin)
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((all) => {
    const open = all.find((c) => { const u = new URL(c.url); return u.pathname + u.search === url.pathname + url.search })
    return open ? open.focus() : self.clients.openWindow(url.href)
  }))
})
