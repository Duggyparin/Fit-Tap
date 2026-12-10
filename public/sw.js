// FitTap service worker: shows phone/browser notifications ("push") even
// when FitTap is closed, and opens the right page when one is tapped.
// It does not cache pages: FitTap always needs the internet anyway.

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('push', (event) => {
  let note = { title: 'FitTap', body: '', link: '/' }
  try {
    note = { ...note, ...event.data.json() }
  } catch {
    // not JSON: show the default text
  }
  event.waitUntil(
    self.registration.showNotification(note.title, {
      body: note.body,
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      tag: note.id || undefined, // the same notification is not shown twice
      data: { link: note.link || '/' },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const link = (event.notification.data && event.notification.data.link) || '/'
  const target = new URL(link, self.location.origin).href
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      // Reuse an open FitTap tab if there is one.
      for (const client of windows) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          client.navigate(target)
          return client.focus()
        }
      }
      return self.clients.openWindow(target)
    }),
  )
})
