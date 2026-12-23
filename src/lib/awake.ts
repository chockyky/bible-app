// 화면이 저절로 꺼지지 않게 (듣는 동안 · TV 모드). 전원 버튼으로 직접 끄는 것은 막지 않아요.
import { useEffect } from 'react'
type Lock = { released?: boolean; release: () => Promise<void> }
export function useAwake(on: boolean) {
  useEffect(() => {
    const w = (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<Lock> } }).wakeLock
    if (!on || !w) return
    let lock: Lock | null = null, alive = true, asking = false
    const get = () => {
      if (document.hidden || asking || (lock && !lock.released)) return
      asking = true
      w.request('screen').then(l => { if (alive) lock = l; else l.release().catch(() => {}) }).catch(() => {}).finally(() => { asking = false })
    }
    get()
    // 다른 앱에 다녀오거나 휴대폰이 풀어 버리면 다시 걸어요
    document.addEventListener('visibilitychange', get); const iv = setInterval(get, 15000)
    return () => {
      alive = false; document.removeEventListener('visibilitychange', get); clearInterval(iv)
      const l = lock; if (l) setTimeout(() => l.release().catch(() => {}), 3000)   // 장이 바뀌는 잠깐 사이에 풀리지 않게
    }
  }, [on])
}
