// 서비스 워커에 붙는 부분: 휴대폰이 앱 밖에서 받아 준 음성(Background Fetch)을 앱 저장소에 옮겨요.
// 받은 것은 이 이벤트 안에서만 꺼낼 수 있어요. 일부만 받았어도 받은 장은 남겨요. (앱 쪽: src/lib/audioCache.ts)
const isAudio = e => e.registration.id.startsWith('bible-audio')
async function keepAudio(e) {
  const c = await caches.open('audio-all')
  for (const r of await e.registration.matchAll()) {
    try { const x = await r.responseReady; if (x && x.status === 200) await c.put(r.request.url, x) } catch { /* 못 받은 장은 다음에 이어 받아요 */ }
  }
}
async function tell(e) { for (const c of await self.clients.matchAll({ includeUncontrolled: true })) c.postMessage({ audio: e.registration.failureReason || 'ok' }) }
self.addEventListener('backgroundfetchsuccess', e => { if (isAudio(e)) e.waitUntil(keepAudio(e).then(() => tell(e)).then(() => e.updateUI({ title: '성경 음성을 받았어요' })).catch(() => {})) })
self.addEventListener('backgroundfetchfail', e => { if (isAudio(e)) e.waitUntil(keepAudio(e).then(() => tell(e)).then(() => e.updateUI({ title: '성경 음성을 다 받지 못했어요' })).catch(() => {})) })
self.addEventListener('backgroundfetchabort', e => { if (isAudio(e)) e.waitUntil(keepAudio(e).then(() => tell(e)).catch(() => {})) })
self.addEventListener('backgroundfetchclick', e => { if (isAudio(e)) e.waitUntil(self.clients.matchAll({ type: 'window' }).then(l => l[0] ? l[0].focus() : self.clients.openWindow('/'))) })
