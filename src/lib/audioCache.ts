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
// 안드로이드: 휴대폰이 대신 받아 줘서(Background Fetch) 앱을 꺼도 계속돼요. 받은 것은 public/bg-audio.js가 저장해요.
// 아이폰: 그 기능이 없어서 앱이 켜져 있을 때(듣는 중이면 화면이 꺼져도) 받고, 다시 열면 남은 것만 이어 받아요.
type AllState = { on: boolean; bg: boolean; ready: boolean; n: number; total: number; err: string }
let st: AllState = { on: false, bg: false, ready: false, n: 0, total: BOOKS.reduce((a, b) => a + b.chapters, 0), err: '' }
const subs = new Set<() => void>()
const set = (p: Partial<AllState>) => { st = { ...st, ...p }; subs.forEach(f => f()) }
export const onAllAudio = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
export const allAudio = () => st
/** 앱이 직접 받는 중인지 (화면을 켜 두고, 새 버전으로 바꾸는 것도 미뤄요) */
export const allAudioOn = () => st.on && !st.bg
const FULL_MSG = '휴대폰에 저장할 자리가 모자라요. 자리를 비우고 이어 받아 주세요', NET_MSG = '음성을 받지 못해서 멈췄어요. 잠시 뒤에 이어 받아 주세요'
let run: Promise<void> = Promise.resolve(), stop: AbortController | null = null
export const stopAll = () => { stop?.abort(); stop = null }
const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms))
const count = async () => (await (await caches.open(ALL)).keys()).length

type BgReg = { id: string; downloaded: number; abort: () => Promise<boolean> }
type Bg = { fetch: (id: string, urls: string[], o: object) => Promise<BgReg>; get: (id: string) => Promise<BgReg | undefined>; getIds: () => Promise<string[]> }
async function bgFetch(): Promise<Bg | null> {
  const sw = navigator.serviceWorker; if (!sw || !('BackgroundFetchManager' in window) || !await sw.getRegistration().catch(() => null)) return null   // 아이폰 등은 바로 앱이 직접 받아요
  const r = await Promise.race([sw.ready, wait(3000).then(() => null)])
  return (r as unknown as { backgroundFetch?: Bg } | null)?.backgroundFetch ?? null
}
const bgIds = async (bg: Bg) => (await bg.getIds()).filter(x => x.startsWith('bible-audio'))

/** 앱을 열 때: 몇 장 있는지 세고, 휴대폰이 아직 받는 중이면 이어서 보여 줘요 */
export async function countAll() {
  if (!ok() || st.on) return
  try {
    const bg = await bgFetch(), going = !!bg && (await bgIds(bg)).length > 0, n = await count()
    if (st.on) return
    set({ n, ready: true }); if (going) getAll()
  } catch { /* */ }
}

/** 아직 없는 장만 받아요. 도중에 멈춰도 받은 장은 남고, 다시 누르면 이어서 받아요 */
export function getAll(): Promise<void> {
  if (st.on) return run
  if (!ok()) { set({ err: '이 브라우저에는 저장할 수 없어요' }); return run }
  const ac = stop = new AbortController(); set({ on: true, bg: false, err: '' })
  return run = (async () => {
    let err = ''
    try {
      (navigator as any).storage?.persist?.().catch(() => {})   // 휴대폰이 마음대로 지우지 않게
      const bg = await bgFetch().catch(() => null), r = bg ? await inBackground(bg, ac.signal) : null
      err = r ?? await inApp(ac)
    } catch { err = '저장하지 못했어요' }
    if (stop === ac) stop = null
    set({ on: false, bg: false, ready: true, n: await count().catch(() => st.n), err })
  })()
}
/** 아직 없는 장의 주소. 최근에 들어서 이미 있는 장은 옮겨만 놓아요 */
async function missing(): Promise<string[]> {
  const all = await caches.open(ALL), near = await caches.open(CACHE), have = new Set((await all.keys()).map(r => r.url))
  for (const k of await near.keys()) { const r = have.has(k.url) ? null : await near.match(k); if (r) { await all.put(k.url, r); have.add(k.url) } await near.delete(k) }
  set({ n: have.size })
  return BOOKS.flatMap(b => Array.from({ length: b.chapters }, (_, i) => new URL(audioUrl(b.no, i + 1), location.href).href)).filter(u => !have.has(u))
}

/** 휴대폰에 맡겨요. 돌려주는 값: 오류 글('' = 잘 끝남), 맡길 수 없으면 null */
async function inBackground(bg: Bg, signal: AbortSignal): Promise<string | null> {
  let reason = ''
  const heard = (e: MessageEvent) => { if (e.data?.audio && e.data.audio !== 'ok') reason = e.data.audio }
  const drop = async () => { for (const id of await bgIds(bg)) await (await bg.get(id))?.abort() }
  navigator.serviceWorker.addEventListener('message', heard)
  try {
    let mine = false
    if (!(await bgIds(bg)).length) {
      const todo = await missing(); if (!todo.length) return ''
      if (signal.aborted) return ''
      // 300장씩 나눠 맡겨요: 하나가 잘못돼도 나머지는 남고, 저장할 자리도 덜 들어요
      const at = Date.now(), k = Math.ceil(todo.length / 300)
      try {
        for (let i = 0; i < k; i++) await bg.fetch(`bible-audio-${at}-${i}`, todo.slice(i * 300, i * 300 + 300), { title: `성경 음성 받는 중${k > 1 ? ` (${i + 1}/${k})` : ''}`, icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }] })
      } catch { await drop(); return null }
      mine = true
    }
    set({ bg: true })
    const n0 = await count(); let last = n0, moved = Date.now(), any = false, killed = false
    for (;;) {
      if (signal.aborted && !killed) { killed = true; await drop() }
      const regs = (await Promise.all((await bgIds(bg)).map(id => bg.get(id)))).filter(Boolean) as BgReg[], n = await count(), bytes = regs.reduce((a, r) => a + r.downloaded, 0)
      if (n > last) { last = n; moved = Date.now() }
      if (bytes > 0 || n > n0) any = true
      set({ n: Math.max(n, Math.min(st.total - 1, n + Math.floor(bytes / 750000))) })
      if (n >= st.total) return ''
      if (!regs.length && Date.now() - moved > (killed ? 3000 : 12000)) return killed ? '' : reason === 'quota-exceeded' ? FULL_MSG : NET_MSG   // 다 받은 뒤 옮기는 동안은 기다려요
      if (regs.length) moved = Date.now()
      if (mine && !any && !document.hidden && navigator.onLine && Date.now() - (+regs[0]?.id.split('-')[2] || Date.now()) > 45000) { await drop(); set({ bg: false }); return null }   // 맡겼는데 꼼짝도 안 하면 앱이 직접 받아요
      await wait(1500)
    }
  } finally { navigator.serviceWorker.removeEventListener('message', heard) }
}

/** 앱이 직접 받아요 */
async function inApp(ac: AbortController): Promise<string> {
  let err = ''
  const fail = (m: string) => { if (!err && !ac.signal.aborted) err = m; ac.abort() }
  const todo = await missing(), all = await caches.open(ALL); let n = st.total - todo.length, k = 0
  const one = async (url: string) => {
    for (let t = 0; !ac.signal.aborted;) {
      try {
        const r = await fetch(url, { signal: ac.signal })
        if (r.status !== 200) throw new Error('http')
        await all.put(url, r); set({ n: ++n }); return
      } catch (e: any) {
        if (ac.signal.aborted) return
        if (e?.name === 'QuotaExceededError') return fail(FULL_MSG)
        if (document.hidden || !navigator.onLine) { await wait(1000); while ((document.hidden || !navigator.onLine) && !ac.signal.aborted) await wait(1000); t = 0; continue }   // 다른 앱에 가 있거나 인터넷이 없는 동안은 기다렸다가 저절로 이어 받아요
        if (++t > 4) return fail(NET_MSG)
        await wait(1500 * t)
      }
    }
  }
  await Promise.all([0, 1, 2].map(async () => { while (k < todo.length && !ac.signal.aborted) await one(todo[k++]) }))
  return err
}
