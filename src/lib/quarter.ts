// 분기 암송 구절(예: 26년 4분기)과 서술 대회 채점. 화면·서버와 상관없는 계산만 있어요 (quarter.test.ts에서 시험)
import { BOOKS } from '../data/books.ts'
import { align, isPunct, isSp } from './align.ts'

/** [책, 장, 시작 절, 끝 절] */
export type Ref4 = [number, number, number, number]
export type Quarters = Record<string, Ref4[]>   // '2026-4' → 말씀들
export const quarterOf = (ymd: string) => `${ymd.slice(0, 4)}-${Math.ceil(+ymd.slice(5, 7) / 3)}`
export const moveQuarter = (q: string, d: number) => { const n = +q.slice(0, 4) * 4 + +q.slice(5) - 1 + d; return `${Math.floor(n / 4)}-${n % 4 + 1}` }
export const quarterLabel = (q: string) => `${q.slice(2, 4)}년 ${q.slice(5)}분기`
export const refKey = (r: Ref4) => `${r[0]}:${r[1]}:${r[2]}-${r[3]}`
export const refText = (r: Ref4) => `${BOOKS[r[0] - 1].name} ${r[1]}:${r[2]}${r[3] > r[2] ? '-' + r[3] : ''}`
/** 멤버에게 먼저 보여 줄 분기: 이번 분기, 없으면 가장 가까운 지난 분기, 그것도 없으면 첫 분기 */
export function pickQuarter(all: Quarters, now: string): string | undefined {
  const ks = Object.keys(all).filter(k => all[k].length).sort()
  return ks.filter(k => k <= now).at(-1) ?? ks[0]
}
/** 서버 설정(quarter.sql) 전에도 보이게 앱에 넣어 둔 26년 4분기 말씀 */
export const BUILTIN: Quarters = { '2026-4': [[43, 15, 5, 5], [58, 2, 3, 3], [46, 15, 34, 34], [46, 3, 17, 17], [24, 29, 11, 11], [1, 12, 1, 1], [19, 1, 1, 1], [24, 29, 13, 13], [19, 4, 1, 1], [23, 49, 8, 8], [62, 4, 11, 11], [52, 5, 18, 18], [2, 23, 17, 17], [47, 8, 9, 9], [49, 4, 13, 13], [23, 9, 6, 6], [62, 4, 9, 9]] }

const NAMES = new Map<string, number>()
for (const b of BOOKS) {
  NAMES.set(b.name, b.no); NAMES.set(b.short, b.no)
  const m = b.name.match(/^요한([일이삼])서$/); if (m) NAMES.set(`요한${'일이삼'.indexOf(m[1]) + 1}서`, b.no)
}
NAMES.set('계시록', 66)
/** 적거나 붙여 넣은 글에서 말씀 주소만 골라요 ("1) 요한복음 15:5", "요 15:5-7", "시편 1편 1절"). bad = 주소 같은데 못 알아본 줄 */
export function parseRefs(text: string): { refs: Ref4[]; bad: string[] } {
  const refs: Ref4[] = [], bad: string[] = [], seen = new Set<string>()
  for (const line of text.normalize('NFC').replace(/：/g, ':').split('\n')) {
    let hit = false
    for (const m of line.matchAll(/([가-힣]+(?:[1-3][가-힣]+)?)\s*(\d+)\s*(?::|장|편)\s*(\d+)\s*절?(?:\s*[-–~∼]\s*(\d+)\s*절?)?/g)) {
      const b = NAMES.get(m[1]), c = +m[2], v1 = +m[3], v2 = m[4] ? +m[4] : v1
      if (!b || c < 1 || c > BOOKS[b - 1].chapters || v1 < 1 || v2 < v1) continue
      const r: Ref4 = [b, c, v1, v2]; hit = true
      if (!seen.has(refKey(r))) { seen.add(refKey(r)); refs.push(r) }
    }
    if (!hit && /\d/.test(line)) bad.push(line.trim())
  }
  return { refs, bad }
}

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
