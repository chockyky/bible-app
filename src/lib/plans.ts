// 통독 계획: 일정 파일(src/data/plans/*.json)을 검사하고, 하루 범위를 장 목록으로 펼쳐요.
// 이 파일은 앱의 다른 코드에 기대지 않아요 (node --test로 바로 시험할 수 있게).
import { BOOKS } from '../data/books.ts'

export type Ref = { c: number; v?: number }
export type Seg = { book: string; start: Ref; end: Ref }
export type PlanDay = { day: number; monthDay?: string; segments: Seg[]; label: string; siteLabel?: string; chapters: number }
export type PlanType = 'calendar' | 'relative'
export type PlanRaw = { id: string; name: string; type: PlanType; length: number; description?: string; note?: string; days: PlanDay[] }
export type PlanFile = { meta?: unknown; books: { code: string; name: string; abbr: string; chapters: number; testament: string }[]; plans: PlanRaw[] }
export type Plan = PlanRaw & { title: string; blurb: string; ready: boolean; perDay: number }
/** 하루에 읽을 장 하나: from·to는 절 번호(1부터), null이면 그 장 처음·끝 */
export type Piece = { b: number; c: number; from: number | null; to: number | null }

// 첨부 데이터는 USFM 약어. 앱 코드와 다른 것만 적어 둬요
const ALIAS: Record<string, string> = { jon: 'jnh' }
const NO = new Map(BOOKS.map(b => [b.code, b.no]))
/** 일정 파일의 책 코드 → 앱 책 번호(1~66). 모르는 코드면 0 */
export const usfmToNo = (code: string) => NO.get(ALIAS[code] ?? code) ?? 0

// 화면에 보이는 이름과 설명은 우리 문구로 (파일 내용은 고치지 않아요)
const OURS: Record<string, { title: string; blurb: string }> = {
  'daily-365': { title: '1년 통독', blurb: '1월 1일부터 12월 31일까지 날짜마다 읽을 곳이 정해져 있어요. 따로 시작하지 않고 오늘 날짜에 맞춰 읽어요.' },
  'reformation-95': { title: '95일 통독', blurb: '시작한 날부터 95일 동안 성경 전체를 읽어요. 이야기가 끊기지 않게 단락에 맞춰 나눴어요.' },
  'miracle-153': { title: '153일 통독', blurb: '시작한 날부터 153일 동안 성경 전체를 읽어요.' },
  'hakjang-153': { title: '153일 통독', blurb: '시작한 날부터 153일 동안 성경 전체를 읽어요.' },
}

/** 파일 검사: 책 순서·장 수가 앱과 같아야 하고, 일정이 계획 길이만큼 다 있어야 써요 */
export function readPlans(file: PlanFile): Plan[] {
  const booksOk = Array.isArray(file.books) && file.books.length === 66 &&
    file.books.every((b, i) => usfmToNo(b.code) === i + 1 && b.chapters === BOOKS[i].chapters)
  return (file.plans || []).map(p => {
    const days = Array.isArray(p.days) ? p.days : []
    const ready = booksOk && p.length > 0 && days.length === p.length && days.every((d, i) => d.day === i + 1 && d.segments.length > 0 && d.segments.every(segOk))
    const total = days.reduce((k, d) => k + (d.chapters || 0), 0)
    const o = OURS[p.id]
    return { ...p, days, ready, title: o?.title ?? p.name, blurb: o?.blurb ?? p.description ?? '', perDay: ready ? total / p.length : 0 }
  })
}
function segOk(s: Seg) {
  const b = usfmToNo(s.book); if (!b) return false
  const n = BOOKS[b - 1].chapters
  return s.start.c >= 1 && s.end.c <= n && s.start.c <= s.end.c && (s.start.c < s.end.c || !s.start.v || !s.end.v || s.start.v <= s.end.v)
}

/** 하루 범위 → 장 목록 (책 순서대로) */
export function pieces(d: PlanDay): Piece[] {
  const out: Piece[] = []
  for (const s of d.segments) {
    const b = usfmToNo(s.book)
    for (let c = s.start.c; c <= s.end.c; c++)
      out.push({ b, c, from: c === s.start.c && s.start.v ? s.start.v : null, to: c === s.end.c && s.end.v ? s.end.v : null })
  }
  return out
}

const unit = (b: number) => (b === 19 ? '편' : '장')
/** 범위 글자: "빌립보서 1~4장", "창세기 1장~11:26", "시편 1~8편", 짧게(short)는 "빌 1-4" */
export function rangeText(d: PlanDay, short = false) {
  return d.segments.map(s => {
    const b = usfmToNo(s.book), bk = BOOKS[b - 1], u = unit(b)
    const a = s.start.v ? `${s.start.c}:${s.start.v}` : `${s.start.c}`
    const z = s.end.v ? `${s.end.c}:${s.end.v}` : `${s.end.c}`
    if (short) return `${bk.short} ${a === z ? a : `${a}-${z}`}`
    if (!s.start.v && !s.end.v) return `${bk.name} ${s.start.c === s.end.c ? s.start.c : `${s.start.c}~${s.end.c}`}${u}`
    return `${bk.name} ${a === z ? a : `${s.start.v ? a : a + u}~${z}`}`
  }).join(short ? ', ' : ' · ')
}
