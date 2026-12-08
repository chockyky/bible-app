// 통독 일정 파일 불러오기: src/data/plans/ 폴더에 같은 형식 json을 넣으면 저절로 목록에 올라와요 (필요할 때만 받아요)
import { readPlans, type Piece, type Plan, type PlanDay, type PlanFile } from './plans.ts'
import { loadBook, loadTimings, type Verse } from './bible'

const files = import.meta.glob<PlanFile>('../data/plans/*.json', { import: 'default' })
let all: Promise<Plan[]> | null = null
export const loadPlans = () => all ??= Promise.all(Object.keys(files).sort().map(k => files[k]().then(readPlans))).then(a => a.flat().sort((x, y) => (x.type === 'calendar' ? 0 : 1) - (y.type === 'calendar' ? 0 : 1) || x.length - y.length))   // 1년 → 95일 → 153일.catch(e => { all = null; throw e })

/** 절 번호 → 그 장 안에서의 순서(0부터). 합쳐진 절(예: 3-4절)도 찾아요 */
export const idxOf = (vs: Verse[], vno: number) => { const i = vs.findIndex(v => v[0] <= vno && vno <= (v[1] || v[0])); return i < 0 ? (vno > 1 ? vs.length - 1 : 0) : i }
export const verseIdx = (x: Piece, vno: number) => loadBook(x.b).then(bk => idxOf(bk.chapters[x.c - 1], vno))

/** 예상 시간(분): 음성 길이로 재고, 음성 시간표가 없으면 장 수 × 4분 */
export async function minutes(d: PlanDay, ps: Piece[]) {
  try {
    let s = 0
    for (const x of ps) {
      const t = (await loadTimings(x.b))[x.c - 1]
      if (!t) throw 0
      const vs = x.from || x.to ? (await loadBook(x.b)).chapters[x.c - 1] : null
      const a = x.from && vs ? t.s[idxOf(vs, x.from)] ?? 0 : 0
      const b = x.to && vs ? t.s[idxOf(vs, x.to) + 1] ?? t.d : t.d
      s += Math.max(0, b - a)
    }
    return Math.max(1, Math.round(s / 60))
  } catch { return Math.max(1, Math.round(d.chapters * 4)) }
}
