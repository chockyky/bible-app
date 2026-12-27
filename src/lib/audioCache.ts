// 음성 저장: 한 번 들은 장은 휴대폰(앱 저장소)에 남겨 두고, 다음부터는 인터넷 없이 거기서 틀어요.
// 최근에 들은 장만 MAX개까지 두고, 넘으면 가장 오래 안 들은 장부터 지워요.
// 내 정보 → 저장된 음성 → '전체 받기'로 받은 장은 따로(ALL) 두고, 직접 지우기 전에는 지우지 않아요.
import { BOOKS, audioUrl } from './bible'
const ALL = 'audio-all'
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
    const full = await (await caches.open(ALL)).match(url), r = full || await (await caches.open(CACHE)).match(url); if (!r) return null
    const b = URL.createObjectURL(await r.blob())
    if (!full) touch(url)
    return b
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
    if (await (await caches.open(ALL)).match(url)) return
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
export async function clearAudio() {
  stopAll(); await run
  if (ok()) { await caches.delete(CACHE).catch(() => {}); await caches.delete(ALL).catch(() => {}) }
  saveMeta({}); set({ n: 0, err: '' })
}

// ---- 성경 전체 받기 ----
type AllState = { on: boolean; n: number; total: number; err: string }
let st: AllState = { on: false, n: 0, total: BOOKS.reduce((a, b) => a + b.chapters, 0), err: '' }
const subs = new Set<() => void>()
const set = (p: Partial<AllState>) => { st = { ...st, ...p }; subs.forEach(f => f()) }
export const onAllAudio = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
export const allAudio = () => st
export const allAudioOn = () => st.on
export async function countAll() { if (!ok() || st.on) return; try { const n = (await (await caches.open(ALL)).keys()).length; if (!st.on) set({ n }) } catch { /* */ } }
let run: Promise<void> = Promise.resolve(), stop: AbortController | null = null
export const stopAll = () => { stop?.abort(); stop = null }
const wait = (ms: number) => new Promise(r => setTimeout(r, ms))
/** 아직 없는 장만 차례대로 받아요. 도중에 멈춰도 받은 장은 남고, 다시 누르면 이어서 받아요 */
export function getAll(): Promise<void> {
  if (st.on) return run
  if (!ok()) { set({ err: '이 브라우저에는 저장할 수 없어요' }); return run }
  const ac = stop = new AbortController(); set({ on: true, err: '' })
  return run = (async () => {
    let err = ''
    const fail = (m: string) => { if (!err && !ac.signal.aborted) err = m; ac.abort() }
    try {
      (navigator as any).storage?.persist?.().catch(() => {})   // 휴대폰이 마음대로 지우지 않게
      const all = await caches.open(ALL), near = await caches.open(CACHE), have = new Set((await all.keys()).map(r => r.url))
      const todo = BOOKS.flatMap(b => Array.from({ length: b.chapters }, (_, i) => audioUrl(b.no, i + 1))).filter(u => !have.has(new URL(u, location.href).href))
      let n = have.size; set({ n })
      const one = async (url: string) => {
        for (let t = 0; !ac.signal.aborted;) {
          try {
            const old = await near.match(url), r = old || await fetch(url, { signal: ac.signal })
            if (r.status !== 200) throw new Error('http')
            await all.put(url, r); if (old) await near.delete(url)
            set({ n: ++n }); return
          } catch (e: any) {
            if (ac.signal.aborted) return
            if (e?.name === 'QuotaExceededError') return fail('휴대폰에 저장할 자리가 모자라요. 자리를 비우고 이어 받아 주세요')
            if (document.hidden) { while (document.hidden && !ac.signal.aborted) await wait(1000); continue }   // 다른 앱에 가 있는 동안은 기다려요
            if (++t > 4) return fail('인터넷이 끊겨서 멈췄어요. 이어 받기를 눌러 주세요')
            await wait(1500 * t)
          }
        }
      }
      let k = 0
      await Promise.all([0, 1, 2].map(async () => { while (k < todo.length && !ac.signal.aborted) await one(todo[k++]) }))
    } catch { fail('저장하지 못했어요') }
    if (stop === ac) stop = null
    set({ on: false, err })
  })()
}
