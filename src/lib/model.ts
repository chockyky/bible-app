// App data rules on top of the item store: settings, highlights, 필사, records.
import { all, get, getVersion, put, remove, removeMany } from './items'
import type { Chapter } from './bible'

export type PaletteEntry = { key: string; name: string }
export type Settings = {
  palette: PaletteEntry[]; lastColor: string; pos: { b: number; c: number }
  mode: Mode; speed: number; withRead: boolean; fontSize: number
  checkRead: boolean       // 읽기: 체크하면서 읽기
  autoScroll: boolean      // 체크하면 다음 절로 자동 스크롤
  scrollAt: number         // 다음 절이 올 높이(화면 위에서 0~1), -1 = 기본(40%)
  readFont?: string        // 본문 글씨체 (lib/fonts.ts)
  theme: 'auto' | 'light' | 'dark'   // 화면: 밝게 / 어둡게 ('auto'는 예전 값: 처음 한 번 휴대폰 설정을 따라요)
  collect: boolean         // 모아보기 탭 보이기 (내 정보에서 켜요)
  tongdok: boolean         // 통독 탭 보이기 (내 정보에서 켜요)
  askResume: boolean       // 앱을 열거나 방식을 바꿀 때 '이전에 읽은 곳부터 읽을까요?' 묻기
}
export const DEFAULT_PALETTE: PaletteEntry[] = [
  { key: 'yellow', name: '중요' }, { key: 'pink', name: '모르는 부분' }, { key: 'green', name: '깨달음' },
  { key: 'blue', name: '기도 제목' }, { key: 'purple', name: '암송' }]
const DEFAULTS: Settings = { palette: DEFAULT_PALETTE, lastColor: 'yellow', pos: { b: 40, c: 1 }, mode: 'read', speed: 1, withRead: true, fontSize: 19, checkRead: true, autoScroll: true, scrollAt: -1, theme: 'auto', collect: false, tongdok: false, askResume: false }
export const settings = (): Settings => {
  const s: Settings = { ...DEFAULTS, ...(get<Partial<Settings>>('set', 'main') || {}) }
  // 화면은 밝게·어둡게 둘 중 하나: 아직 안 골랐으면 휴대폰 설정에 맞춰 정해 줘요
  if (s.theme === 'auto') s.theme = typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  return s
}
export const saveSettings = (p: Partial<Settings>) => put('set', 'main', { ...settings(), ...p })
export const pal = (k: string) => settings().palette.find(p => p.key === k) || { key: k, name: k }

// ---------- highlights: character ranges inside one chapter ----------
export type HL = { b: number; c: number; s: number; e: number; color: string; memo: string; t: number }
export type HLItem = HL & { id: string }
export const chapterHLs = (b: number, c: number): HLItem[] =>
  allHLs().filter(h => h.b === b && h.c === c).sort((x, y) => x.s - y.s)
let hlAt = -1, hlC: HLItem[] = []
/** 모든 형광펜 (저장소가 바뀌지 않았으면 지난번 목록을 그대로 써요. 고치지 말고 읽기만 하세요) */
export const allHLs = (): HLItem[] => { const v = getVersion(); if (v !== hlAt) { hlAt = v; hlC = all<HL>('hl').map(i => ({ ...i.data, id: i.key })) } return hlC }
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
/** Paint [s,e] with a color; the new range replaces whatever it overlaps. */
export function paint(b: number, c: number, s: number, e: number, color: string) {
  for (const h of chapterHLs(b, c)) {
    if (h.e < s || h.s > e) continue
    const { id, ...d } = h
    remove('hl', id)
    if (h.s < s) put('hl', uid(), { ...d, e: s - 1 })
    if (h.e > e) put('hl', uid(), { ...d, s: e + 1, memo: h.s < s ? '' : h.memo })
  }
  const id = uid(); put('hl', id, { b, c, s, e, color, memo: '', t: Date.now() } as HL); return id
}
export const updateHL = (h: HLItem, p: Partial<HL>) => { const { id, ...d } = h; put('hl', id, { ...d, ...p, t: Date.now() }) }
export const deleteHL = (id: string) => remove('hl', id)
export function hlText(ch: Chapter, h: HL) {
  let s = ''
  for (let p = h.s; p <= h.e && p < ch.total; p++) {
    let v = ch.offs.length - 1; while (v > 0 && ch.offs[v] > p) v--
    s += ch.chars[v][p - ch.offs[v]]
    if (p === ch.offs[v] + ch.chars[v].length - 1 && p < h.e) s += ' '
  }
  return s.trim()
}

// ---------- 필사 (one item per verse) ----------
export type PS = { t: string; c: (string | null)[]; done: boolean; errs: number; at?: number }
export const psKey = (b: number, c: number, v: number) => `${b}:${c}:${v}`
export const getPS = (b: number, c: number, v: number): PS => get<PS>('ps', psKey(b, c, v)) || { t: '', c: [], done: false, errs: 0 }
export const savePS = (b: number, c: number, v: number, p: PS) => put('ps', psKey(b, c, v), p)
export const chapterPilsaDone = (b: number, c: number, n: number) => { let k = 0; for (let v = 0; v < n; v++) if (getPS(b, c, v).done) k++; return k }

// ---------- records (읽음 / 들음 / 필사 sessions) ----------
export type Mode = 'read' | 'listen' | 'pilsa' | 'recite'
export type Log = { mode: Mode; b: number; c: number; verses: number[]; start: number; end: number; reviewOf?: string; reviewed?: { read?: number; pilsa?: number } }
export type LogItem = Log & { id: string }
// 화면이 그릴 때마다 여러 번 불려요: 저장소가 바뀌지 않았으면 지난번 목록을 그대로 써요 (고치지 말고 읽기만 하세요)
let logsAt = -1, logsC: LogItem[] = []
export const logs = (): LogItem[] => {
  const v = getVersion(); if (v !== logsAt) { logsAt = v; logsC = all<Log>('log').map(i => ({ ...i.data, id: i.key })).sort((a, b) => b.start - a.start) }
  return logsC
}
let live: LogItem | null = null, savedAt = 0
export const endLive = () => { live = null }
/** Add one verse to the current sitting (a new record starts after 5 min idle, a mode change or a chapter change). */
export function track(mode: Mode, b: number, c: number, vi: number, reviewOf?: string) {
  const t = Date.now()
  if (!live || live.mode !== mode || live.b !== b || live.c !== c || t - live.end > 5 * 60000) {
    live = { id: 'L' + uid(), mode, b, c, verses: [], start: t, end: t, ...(reviewOf ? { reviewOf } : {}) }
  }
  const fresh = live.verses.length === 0
  const added = !live.verses.includes(vi)
  if (added) { live.verses.push(vi); live.verses.sort((x, y) => x - y) }
  // 같은 절을 계속 듣는 동안(초마다 불려요)은 저장하지 않고, 새 절이 더해지거나 30초마다 한 번만 저장
  live.end = t
  if (fresh || added || t - savedAt > 30000) { savedAt = t; const { id, ...d } = live; put('log', id, { ...d, verses: [...d.verses] }) }
}
export function deleteLog(id: string) { if (live?.id === id) live = null; remove('log', id) }
export function markReviewed(id: string, kind: 'read' | 'pilsa') {
  const l = get<Log>('log', id); if (!l) return
  put('log', id, { ...l, reviewed: { ...(l.reviewed || {}), [kind]: Date.now() } })
}

// ---------- 읽기 체크 (장마다: 읽은 절, 지금 읽는 절) ----------
export type RD = { v: number[]; cur: number }
export const getRD = (b: number, c: number): RD => get<RD>('set', `rd:${b}:${c}`) || { v: [], cur: -1 }
export const saveRD = (b: number, c: number, r: RD) => put('set', `rd:${b}:${c}`, { v: [...new Set(r.v)].sort((x, y) => x - y), cur: r.cur })

// ---------- 낭독 (장마다: 다 읽은 절) ----------
export type RC = { v: number[] }
export const getRC = (b: number, c: number): RC => get<RC>('set', `rc:${b}:${c}`) || { v: [] }
export const saveRC = (b: number, c: number, r: RC) => put('set', `rc:${b}:${c}`, { v: [...new Set(r.v)].sort((x, y) => x - y) })
/** 화면 밝기 설정을 문서에 적용 */
export function applyTheme(t = settings().theme) {
  const r = document.documentElement
  if (t === 'auto') r.removeAttribute('data-theme'); else r.dataset.theme = t
  const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#141615' : '#fbfbfa')
}

// ---------- 1독 (말씀 진도를 어디부터 셀지) ----------
/** 지금 1독을 시작한 때 (0 = 처음부터). 기록은 지우지 않고, 이때부터의 기록만 말씀 진도로 세요 */
let roundV = -1, roundC = 0
export const roundAt = () => {
  const v = getVersion(); if (v !== roundV) { roundV = v; roundC = all<{ at: number }>('set').reduce((m, i) => i.key.startsWith('round:') ? Math.max(m, i.data.at || 0) : m, 0) }
  return roundC
}
export const roundLogs = () => { const t = roundAt(); return t ? logs().filter(l => l.start >= t) : logs() }
/** 새로 1독 시작: 진도를 0%부터 다시 세고, 읽기·낭독 체크 표시를 비워요 (기록·형광펜·메모·필사한 글은 그대로) */
export function startRound() {
  const at = Date.now(); live = null
  removeMany(all('set').filter(i => /^(rd|rc):/.test(i.key)).map(i => ['set', i.key] as ['set', string]))
  put('set', 'round:' + at, { at })
}

/** 방식(읽기·듣기·필사·낭독)마다 가장 최근에 멈춘 곳: 그 장과 마지막 절(0부터), 시각 */
export function lastPlace(mode: Mode): { b: number; c: number; v: number; t: number } | null {
  let best: LogItem | null = null
  for (const l of roundLogs()) if (l.mode === mode && !l.reviewOf && l.verses.length && (!best || l.end > best.end)) best = l
  return best ? { b: best.b, c: best.c, v: Math.max(...best.verses), t: best.end } : null
}
