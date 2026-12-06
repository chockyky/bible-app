// 알림 받기 (앱이 꺼져 있어도 휴대폰에 떠요)
self.addEventListener('push', e => {
  let d = {}
  try { d = e.data ? e.data.json() : {} } catch { d = { body: e.data ? e.data.text() : '' } }
  e.waitUntil(self.registration.showNotification(d.title || '말씀동행', {
    body: d.body || '성경 읽을 시간이에요', icon: '/icon-192.png', badge: '/icon-192.png', lang: 'ko', data: { url: d.url || '/' },
  }))
})
// 알림을 누르면 앱을 열어요
self.addEventListener('notificationclick', e => {
  e.notification.close()
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(ws => ws.length ? ws[0].focus() : self.clients.openWindow(e.notification.data?.url || '/')))
})
