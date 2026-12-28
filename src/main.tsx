import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { loadItems } from './lib/items'
import { applyTheme } from './lib/model'
import { initSync } from './lib/sync'
import { registerSW } from 'virtual:pwa-register'
import { busy } from './lib/busy'
import { applyTextSize } from './lib/textsize'
import { allAudioOn } from './lib/audioCache'

// 새 버전 확인: 앱을 열 때·다시 볼 때·1시간마다. 새 버전이 있으면 받아서 바로 바꿔요
// (홈 화면 앱은 꺼지지 않고 다시 열리는 경우가 많아서, 다시 볼 때도 확인해요)
// 새 버전이 오면 바로 다시 열지 않고, 듣거나 읽는 중이 아닐 때 바꿔요
// (앱을 막 연 참이면 바로, 아니면 화면을 벗어났을 때 — 백그라운드에서 듣는 중이면 기다려요)
const t0 = Date.now()
let pending = false
const reloadWhenSafe = () => {
  if (!pending) return
  if ((Date.now() - t0 < 15000 && !busy.touched) || (document.hidden && !busy.audio && !allAudioOn())) { pending = false; location.reload() }
}
document.addEventListener('visibilitychange', reloadWhenSafe)
// 컴퓨터는 창을 계속 띄워 둬서, 다른 창을 쓴 지 1분이 지나면 바꿔요 (적던 글이 있거나 TV 모드면 기다려요)
let away = 0
const typing = () => [...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('textarea, input:not([type=checkbox]):not([type=radio]):not([type=range])')].some(e => e.value)
const awayReload = () => { if (pending && !document.hasFocus() && !document.documentElement.classList.contains('tvmode') && !busy.audio && !allAudioOn() && !typing()) { pending = false; location.reload() } }
addEventListener('blur', () => { clearInterval(away); away = window.setInterval(awayReload, 60 * 1000) })
addEventListener('focus', () => clearInterval(away))
addEventListener('pointerdown', () => { busy.touched = true }, { once: true, capture: true })
registerSW({
  immediate: true,
  onNeedReload() { pending = true; reloadWhenSafe() },
  onRegisteredSW(_url, r) {
    if (!r) return
    r.pushManager?.getSubscription().then(s => s?.unsubscribe()).catch(() => {})   // 알림 기능을 없앴어요: 예전에 켠 알림은 꺼요
    const check = () => { if (!document.hidden && navigator.onLine) r.update().catch(() => {}) }
    document.addEventListener('visibilitychange', check)
    addEventListener('focus', check)
    setInterval(check, 60 * 60 * 1000)
  },
})

// remember the install prompt (Android Chrome) until the install screen asks for it
addEventListener('beforeinstallprompt', e => { e.preventDefault(); (window as any).__bip = e })

// 저장소를 못 열어도 빈 화면으로 멈추지 않고 앱은 열어요
loadItems().catch(e => console.warn('loadItems failed', e)).then(() => {
  applyTheme(); applyTextSize()
  createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
  initSync()
})
