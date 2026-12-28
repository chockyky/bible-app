// 예전 주소에 저장돼 있던 옛 앱을 끄고 새 주소로 보내요.
// 5초 기다리는 동안은 옛 앱이 그대로 움직여서, 아직 못 올린 기록을 서버에 올릴 수 있어요. 기기의 기록은 지우지 않아요.
self.addEventListener('install', e => e.waitUntil(new Promise(r => setTimeout(r, 5000)).then(() => self.skipWaiting())))
self.addEventListener('activate', e => e.waitUntil((async () => {
  await self.clients.claim()
  const open = await self.clients.matchAll({ type: 'window' })
  await self.registration.unregister()
  for (const c of open) await c.navigate('https://malsseum.per100g.workers.dev/').catch(() => {})
})()))
