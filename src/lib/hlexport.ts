// 형광펜 내보내기: 모아보기의 형광펜들 → 엑셀 시트 (책 · 장 · 절 · 본문 · 칠한 부분 · [형광펜 · 메모 · 칠한 날])
// 본문 칸 안에서 칠한 글자만 그 색으로 굵게, '칠한 부분' 칸은 형광펜 색 배경으로 보여요.
import type { Chapter } from './bible'
import type { HL } from './model'
import type { Cell, Run, SheetSpec } from './xlsx'

/** 엑셀에서 쓸 색: fill = 칸 배경(연하게), text = 본문 안 칠한 글자(읽기 쉽게 진하게) */
export const HL_HEX: Record<string, { fill: string; text: string }> = {
  yellow: { fill: 'FFF0A8', text: 'A87400' }, pink: { fill: 'FFD3DE', text: 'C2185B' }, green: { fill: 'CDEFD6', text: '1E7B3C' },
  blue: { fill: 'D3E3FF', text: '1F5FBF' }, purple: { fill: 'E4D7FF', text: '6B3FC9' }, orange: { fill: 'FFDDC2', text: 'C25E00' },
}
const GRAY = { fill: 'E6E8E6', text: '555555' }
export type ExportCols = { color: boolean; memo: boolean; date: boolean }
type H = HL & { id: string }

const verseAt = (ch: Chapter, p: number) => { let v = ch.offs.length - 1; while (v > 0 && ch.offs[v] > p) v--; return v }
const vnum = (ch: Chapter, v: number) => { const x = ch.verses[v]; return x[1] && x[1] !== x[0] ? `${x[0]}-${x[1]}` : `${x[0]}` }

export function hlSheet(list: H[], chOf: (b: number, c: number) => Chapter | undefined, nameOf: (k: string) => string, dateOf: (h: H) => string, cols: ExportCols, title: string): SheetSpec {
  const header = ['책', '장', '절', '본문', '칠한 부분', ...(cols.color ? ['형광펜'] : []), ...(cols.memo ? ['메모'] : []), ...(cols.date ? ['칠한 날'] : [])]
  const widths = [10, 5, 7, 60, 36, ...(cols.color ? [12] : []), ...(cols.memo ? [30] : []), ...(cols.date ? [12] : [])]
  const rows: Cell[][] = []
  for (const h of list) {
    const ch = chOf(h.b, h.c); if (!ch) continue
    const hex = HL_HEX[h.color] ?? GRAY
    const e = Math.min(h.e, ch.total - 1), a = verseAt(ch, h.s), z = verseAt(ch, e)
    const first = ch.verses[a], lastV = ch.verses[z]
    const vEnd = lastV[1] || lastV[0]
    const verse: Cell = a === z && !(first[1] && first[1] !== first[0]) ? first[0] : `${first[0]}-${vEnd}`
    // 본문: 그 절(들) 전체, 칠한 글자만 색·굵게
    const runs: Run[] = []
    const push = (t: string, on: boolean) => { const l = runs[runs.length - 1]; if (l && !!l.bold === on) l.t += t; else runs.push(on ? { t, color: hex.text, bold: true } : { t }) }
    let painted = ''
    for (let v = a; v <= z; v++) {
      if (v > a) { push(' ', false); if (painted && h.s <= ch.offs[v] - 1 && ch.offs[v] <= e) painted += ' ' }
      if (a !== z) push(vnum(ch, v) + ' ', false)
      ch.chars[v].forEach((x, i) => { const p = ch.offs[v] + i, on = p >= h.s && p <= e; push(x, on); if (on) painted += x })
    }
    const row: Cell[] = [ch.name, ch.c, verse, { runs }, { v: painted.trim(), fill: hex.fill }]
    if (cols.color) row.push({ v: nameOf(h.color), fill: hex.fill })
    if (cols.memo) row.push(h.memo || '')
    if (cols.date) row.push(dateOf(h))
    rows.push(row)
  }
  return { name: title, header, rows, widths, center: [1, 2, ...(cols.date ? [header.length - 1] : [])] }
}
