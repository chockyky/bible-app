// 암송: 관리자가 주마다(일요일~토요일) 말씀 하나를 정하고, 멤버는 외웠으면 체크만 해요.
// 말씀 목록은 서버(memory_verses)에, 체크는 다른 기록처럼 내 items에 두어서 인터넷이 없어도 체크할 수 있어요.
import { sb } from './sync'
import { get, put, remove } from './items'
import { BOOKS, type BookData } from './bible'
import { addDays, weekday, type YMD } from './plandate.ts'
import { BUILTIN, type Quarters, type Ref4 } from './quarter'

export type MV = { week: YMD; b: number; c: number; v1: number; v2: number }
/** 그 날이 든 주의 일요일 */
export const weekOf = (d: YMD): YMD => addDays(d, -weekday(d))
export const weekLabel = (w: YMD) => { const e = addDays(w, 6); return `${+w.slice(5, 7)}월 ${+w.slice(8)}일 ~ ${w.slice(5, 7) === e.slice(5, 7) ? '' : +e.slice(5, 7) + '월 '}${+e.slice(8)}일` }
export const mvRef = (m: MV) => `${BOOKS[m.b - 1].name} ${m.c}:${m.v1}${m.v2 > m.v1 ? '–' + m.v2 : ''}`
export const versesIn = (bk: BookData, c: number, v1: number, v2: number) => (bk.chapters[c - 1] || []).filter(v => v[0] <= v2 && (v[1] || v[0]) >= v1)

// 말씀이 바뀌면 새 말씀은 다시 체크하게, 열쇠에 말씀 위치도 넣어요 (supabase/memory.sql의 memory_checks와 같은 모양이어야 해요)
const key = (m: MV) => `mem:${m.week}:${m.b}:${m.c}:${m.v1}-${m.v2}`
export const memorized = (m: MV) => !!get('set', key(m))
export const setMemorized = (m: MV, on: boolean) => { if (on) put('set', key(m), { at: Date.now() }); else remove('set', key(m)) }

const LS = 'md.mem'
export const savedVerses = (): MV[] | null => { try { return JSON.parse(localStorage.getItem(LS) || 'null') } catch { return null } }
/** 최근 주부터. 서버 설정(SQL) 전이면 'sql' 오류 */
export async function loadVerses(): Promise<MV[]> {
  const { data, error } = await sb!.from('memory_verses').select('week,b,c,v1,v2').order('week', { ascending: false }).limit(1000)
  if (error) throw new Error(needSql(error) ? 'sql' : error.message)
  try { localStorage.setItem(LS, JSON.stringify(data)) } catch { /* */ }
  return data as MV[]
}
export const needSql = (e: { message: string; code?: string }) => /^(42P01|42883|PGRST20[25])$/.test(e.code || '') || /schema cache|does not exist/i.test(e.message)

// ---- 분기 암송 구절 (supabase/quarter.sql) ----
const LSQ = 'md.memq'
/** 기기에 있는 것. 없으면(서버 설정 전이면) 앱에 넣어 둔 26년 4분기 */
export const savedQuarters = (): Quarters => { try { return JSON.parse(localStorage.getItem(LSQ) || 'null') || BUILTIN } catch { return BUILTIN } }
export async function loadQuarters(): Promise<Quarters> {
  const { data, error } = await sb!.from('memory_quarters').select('q,list')
  if (error) throw new Error(needSql(error) ? 'sql' : error.message)
  const all: Quarters = Object.fromEntries((data as { q: string; list: Ref4[] }[]).map(r => [r.q, r.list]))
  try { localStorage.setItem(LSQ, JSON.stringify(all)) } catch { /* */ }
  return all
}
// 서술 대회: 말씀마다 마지막에 맞았는지(1) 틀렸는지(0). 두 방식이 함께 써요
export const quizResult = (q: string) => get<{ r: Record<string, 0 | 1> }>('set', `quiz:${q}`)?.r ?? {}
export const saveQuiz = (q: string, key: string, ok: boolean) => put('set', `quiz:${q}`, { r: { ...quizResult(q), [key]: ok ? 1 : 0 } })
