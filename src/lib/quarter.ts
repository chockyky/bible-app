// 분기 암송 구절(예: 26년 4분기)과 서술 대회 채점. 화면·서버와 상관없는 계산만 있어요 (quarter.test.ts에서 시험)
import { BOOKS } from '../data/books.ts'
import { align, isPunct, isSp } from './align.ts'

/** [책, 장, 시작 절, 끝 절] */
export type Ref4 = [number, number, number, number]
export type Quarters = Record<string, Ref4[]>   // '2026-4' → 말씀들
/** 1~3월 = 1분기, 4~6월 = 2분기, 7~9월 = 3분기, 10~12월 = 4분기 */
export const quarterOf = (ymd: string) => `${ymd.slice(0, 4)}-${Math.ceil(+ymd.slice(5, 7) / 3)}`
/** 26년만 교회에서 '26년도 4/4분기'라고 불러요 (27년부터는 27년 1분기 …) */
export const quarterLabel = (q: string) => q === '2026-4' ? '26년도 4/4분기' : `${q.slice(2, 4)}년 ${q.slice(5)}분기`
export const contestTitle = (q: string) => q === '2026-4' ? `${quarterLabel(q)} 서술 대회 준비` : '서술 대회 준비하기'
export const refKey = (r: Ref4) => `${r[0]}:${r[1]}:${r[2]}-${r[3]}`
export const refText = (r: Ref4) => `${BOOKS[r[0] - 1].name} ${r[1]}:${r[2]}${r[3] > r[2] ? '-' + r[3] : ''}`
/** 주마다 정한 말씀을 그 분기 구절 뒤에 이어 붙여요 (이미 있으면 그대로). until = 이번 주 일요일이면 다음 주 것은 아직 안 넣어요.
 *  두 분기에 걸친 주는 시작하는 일요일의 분기로 봐요: 12월 27일~1월 2일 → 4분기 */
export function withWeeks(all: Quarters, weeks: { week: string; b: number; c: number; v1: number; v2: number }[], until = '9999'): Quarters {
  const out: Quarters = Object.fromEntries(Object.entries(all).map(([q, l]) => [q, [...l]]))
  for (const m of [...weeks].sort((a, b) => a.week < b.week ? -1 : 1)) {
    if (m.week > until) continue
    const r: Ref4 = [m.b, m.c, m.v1, m.v2], l = out[quarterOf(m.week)] ??= []
    if (!l.some(x => refKey(x) === refKey(r))) l.push(r)
  }
  return out
}
/** 서버 설정(quarter.sql) 전에도 보이게 앱에 넣어 둔 26년 4분기 말씀 */
export const BUILTIN: Quarters = { '2026-4': [[43, 15, 5, 5], [58, 2, 3, 3], [46, 15, 34, 34], [46, 3, 17, 17], [24, 29, 11, 11], [1, 12, 1, 1], [19, 1, 1, 1], [24, 29, 13, 13], [19, 4, 1, 1], [23, 49, 8, 8], [62, 4, 11, 11], [52, 5, 18, 18], [2, 23, 17, 17], [47, 8, 9, 9], [49, 4, 13, 13], [23, 9, 6, 6], [62, 4, 9, 9]] }

export type Part = [text: string, wrong: boolean]
const parts = (cs: string[], wrong: (k: number) => boolean) => {
  const out: Part[] = []
  cs.forEach((c, k) => { const w = wrong(k), l = out.at(-1); if (l && l[1] === w) l[0] += c; else out.push([c, w]) })
  return out
}
// '보일찌니라'를 '보일지니라'로 써도 맞아요 (성경책마다 맞춤법이 달라요). 글자 수는 그대로예요
const same = (s: string) => s.replace(/찌(?=[니어])/g, '지')
/** 외워 쓴 글을 말씀과 견줘요. 띄어쓰기와 문장부호는 보지 않아요 */
export function gradeText(answer: string, typed: string): { ok: boolean; miss: number; answer: Part[]; typed: Part[] } {
  const a = Array.from(answer), t = typed.normalize('NFC')
  const flat = same(t).replace(/./gsu, c => isPunct(c) ? ' ' : c.length > 1 ? '□□' : c)   // 자리는 그대로 두고 부호만 비워요
  const o = Array.from(same(answer)), full = align(o, flat, false), head = align(o, flat, true), hit = new Set<number>()
  // 앞부분만 썼으면 뒤를 통째로 안 쓴 것으로 봐요 (뒤쪽의 같은 글자가 드문드문 맞은 것으로 나오지 않게)
  const rest = o.filter((c, k) => k >= head.upto && !isSp(c) && !isPunct(c)).length, r = head.dist + rest <= full.dist ? head : full
  r.map.forEach((k, i) => { if (k >= 0 && !r.wrong[i]) hit.add(k) })
  return { ok: full.dist === 0 && !!flat.trim(), miss: full.dist, answer: parts(a, k => !isSp(a[k]) && !isPunct(a[k]) && !hit.has(k)), typed: parts(t.split(''), k => r.wrong[k]) }
}
