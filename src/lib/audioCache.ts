// 음성 저장: 한 번 들은 장은 휴대폰(앱 저장소)에 남겨 두고, 다음부터는 인터넷 없이 거기서 틀어요.
// 최근에 들은 장만 MAX개까지 두고, 넘으면 가장 오래 안 들은 장부터 지워요.
const CACHE = 'audio-v1', META = 'md.audio', MAX = 30
type Meta = Record<string, number>   // 주소 → 마지막으로 들은 시각
const meta = (): Meta => { try { return JSON.parse(localStorage.getItem(META) || '{}') } catch { return {} } }
const saveMeta = (m: Meta) => { try { localStorage.setItem(META, JSON.stringify(m)) } catch { /* */ } }
const touch = (url: string) => { const m = meta(); m[url] = Date.now(); saveMeta(m) }
const ok = () => typeof caches !== 'undefined'

/** 저장돼 있으면 재생할 주소(blob:), 없으면 null. 다 쓴 주소는 dropAudio로 놓아줘요 */
export async function cachedAudio(url: string): Promise<string | null> {
  if (!ok()) return null
  try {
    const r = await (await caches.open(CACHE)).match(url); if (!r) return null
    const b = URL.createObjectURL(await r.blob())
    touch(url); return b
  } catch { return null }
}

export const dropAudio = (src?: string | null) => { if (src?.startsWith('blob:')) URL.revokeObjectURL(src) }

const busy = new Map<string, Promise<void>>()
let asked = false
/** 장을 통째로 받아 저장 (재생은 그대로 이어져요). 이미 받는 중이면 그것이 끝날 때까지 기다려요 */
export function keepAudio(url: string): Promise<void> {
  if (!ok()) return Promise.resolve()
  let p = busy.get(url)
  if (!p) busy.set(url, p = keep(url))
  return p
}
async function keep(url: string) {
  try {
    const c = await caches.open(CACHE)
    if (await c.match(url)) { touch(url); return }
    const r = await fetch(url)
    if (r.status !== 200) return
    await c.put(url, r); touch(url)
    if (!asked) { asked = true; (navigator as any).storage?.persist?.().catch(() => {}) }   // 휴대폰이 마음대로 지우지 않게
    await trim(c)
  } catch { /* 저장 못 해도 듣기는 계속돼요 */ } finally { busy.delete(url) }
}
async function trim(c: Cache) {
  const m = meta(), keys = (await c.keys()).map(r => r.url).sort((a, b) => (m[b] || 0) - (m[a] || 0))
  for (const k of keys.slice(MAX)) { await c.delete(k); delete m[k] }
  for (const k of Object.keys(m)) if (!keys.includes(k)) delete m[k]
  saveMeta(m)
}
/** 저장된 장 수와 크기(바이트) */
export async function audioStats(): Promise<{ n: number; bytes: number }> {
  if (!ok()) return { n: 0, bytes: 0 }
  try {
    const c = await caches.open(CACHE), keys = await c.keys(); let bytes = 0
    for (const k of keys) { const r = await c.match(k); const n = Number(r?.headers.get('content-length')); bytes += n > 0 ? n : (await r?.blob())?.size || 0 }
    return { n: keys.length, bytes }
  } catch { return { n: 0, bytes: 0 } }
}
export async function clearAudio() { if (ok()) await caches.delete(CACHE).catch(() => {}); saveMeta({}) }
