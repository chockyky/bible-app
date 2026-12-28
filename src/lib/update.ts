// 새 버전 확인: 지금 화면이 쓰는 파일과 서버에 올라간 파일의 이름을 견줘요
// (서비스 워커만 보면, 뒤에서 이미 받아 둔 새 버전을 '최신'이라고 잘못 알려요)
import { allAudio } from './audioCache'

const mainJs = (s: string) => /assets\/index-[\w-]+\.js/.exec(s)?.[0]
const running = () => mainJs(document.querySelector<HTMLScriptElement>('script[type=module][src*="assets/index-"]')?.src ?? '')

/** 서버에 다른 버전이 있는지. 인터넷이 안 되면 오류 */
export async function hasNew(): Promise<boolean> {
  const r = await fetch('/?v=' + Date.now(), { cache: 'no-store' })   // 뒤에 붙인 값 때문에 저장해 둔 화면 대신 서버에서 받아요
  const now = r.ok ? mainJs(await r.text()) : undefined
  if (!now) throw new Error('no version')
  return now !== running()
}

/** 새 버전을 끝까지 받은 다음에 다시 열어요 */
export async function applyNew() {
  const r = await navigator.serviceWorker?.getRegistration().catch(() => undefined)
  if (r) {
    let ok = true
    try { await r.update() } catch { ok = false }
    const w = r.installing ?? r.waiting
    if (w) ok = await new Promise<boolean>(done => {
      const t = setTimeout(() => done(false), 30000)
      const see = () => { if (w.state === 'activated' || w.state === 'redundant') { clearTimeout(t); done(w.state === 'activated') } }
      w.addEventListener('statechange', see); see()
    })
    // 끝내 못 받았으면 저장해 둔 화면을 거치지 않고 서버에서 바로 열어요 (기록·음성은 그대로. 휴대폰이 음성을 받는 중이면 건드리지 않아요)
    if (!ok && !allAudio().bg) await r.unregister().catch(() => {})
  }
  location.reload()
}
