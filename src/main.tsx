import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { loadItems } from './lib/items'
import { applyTheme } from './lib/model'
import { initSync } from './lib/sync'
import { registerSW } from 'virtual:pwa-register'

// 새 버전 확인: 앱을 열 때·다시 볼 때·1시간마다. 새 버전이 있으면 받아서 바로 바꿔요
// (홈 화면 앱은 꺼지지 않고 다시 열리는 경우가 많아서, 다시 볼 때도 확인해요)
registerSW({
  immediate: true,
  onRegisteredSW(_url, r) {
    if (!r) return
    r.pushManager?.getSubscription().then(s => s?.unsubscribe()).catch(() => {})   // 알림 기능을 없앴어요: 예전에 켠 알림은 꺼요
    const check = () => { if (!document.hidden && navigator.onLine) r.update().catch(() => {}) }
    document.addEventListener('visibilitychange', check)
    setInterval(check, 60 * 60 * 1000)
  },
})

// remember the install prompt (Android Chrome) until the install screen asks for it
addEventListener('beforeinstallprompt', e => { e.preventDefault(); (window as any).__bip = e })

loadItems().then(() => {
  applyTheme()
  createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
  initSync()
})
