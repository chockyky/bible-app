import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { hlSheet } from './hlexport.ts'
import { makeXlsx } from './xlsx.ts'

// 앱과 같은 방식으로 장을 만들어요 (bible.ts는 브라우저 설정을 읽어서 여기서 직접)
function chapter(b: number, c: number) {
  const bk = JSON.parse(readFileSync(new URL(`../../public/bible/${b}.json`, import.meta.url), 'utf8'))
  const verses = bk.chapters[c - 1], chars = verses.map((v: [number, number, string]) => Array.from(v[2]))
  const offs: number[] = []; let o = 0; for (const cs of chars) { offs.push(o); o += cs.length }
  return { b, c, name: bk.name, verses, chars, offs, total: o }
}
const jn3 = chapter(43, 3)
const at = (v: number, i = 0) => jn3.offs[v - 1] + i
const hls = [
  { id: 'a', b: 43, c: 3, s: at(16), e: at(16, 15), color: 'yellow', memo: '가장 좋아하는 구절', t: 0 },
  { id: 'b', b: 43, c: 3, s: at(16, 20), e: at(17, 5), color: 'blue', memo: '', t: 0 },
]
const names: Record<string, string> = { yellow: '중요', blue: '기도 제목' }

test('형광펜 → 시트: 책·장·절·본문(칠한 글자만 색)·칠한 부분', () => {
  const sh = hlSheet(hls, () => jn3 as never, k => names[k], () => '2026-12-12', { color: true, memo: true, date: true }, '형광펜')
  assert.deepEqual(sh.header, ['책', '장', '절', '본문', '칠한 부분', '형광펜', '메모', '칠한 날'])
  const [r1, r2] = sh.rows
  assert.equal(r1[0], '요한복음'); assert.equal(r1[1], 3); assert.equal(r1[2], 16)
  const runs = (r1[3] as { runs: { t: string; bold?: boolean }[] }).runs
  assert.equal(runs.map(r => r.t).join(''), jn3.verses[15][2])
  assert.equal(runs[0].bold, true); assert.equal(runs[0].t, Array.from(jn3.verses[15][2]).slice(0, 16).join(''))
  assert.equal((r1[4] as { v: string }).v, runs[0].t.trim())
  assert.deepEqual([(r1[5] as { v: string }).v, r1[6], r1[7]], ['중요', '가장 좋아하는 구절', '2026-12-12'])
  assert.equal(r2[2], '16-17')
  assert.ok((r2[3] as { runs: { t: string }[] }).runs.map(r => r.t).join('').startsWith('16 '))
})

test('체크를 끄면 그 칸이 빠져요', () => {
  const sh = hlSheet(hls, () => jn3 as never, k => names[k], () => '', { color: false, memo: true, date: false }, '형광펜')
  assert.deepEqual(sh.header, ['책', '장', '절', '본문', '칠한 부분', '메모'])
  assert.equal(sh.rows[0].length, 6)
})

test('엑셀 파일: zip으로 묶이고 시트·글자 파일이 들어 있어요', () => {
  const sh = hlSheet(hls, () => jn3 as never, k => names[k], () => '2026-12-12', { color: true, memo: true, date: true }, '형광펜 <중요> & 기도')
  const x = makeXlsx(sh)
  assert.equal(x[0], 0x50); assert.equal(x[1], 0x4b)
  const s = new TextDecoder().decode(x)
  for (const f of ['[Content_Types].xml', 'xl/worksheets/sheet1.xml', 'xl/sharedStrings.xml', 'xl/styles.xml']) assert.ok(s.includes(f), f)
  assert.ok(s.includes('&lt;중요&gt; &amp; 기도'))
  if (process.env.XLSX_OUT) writeFileSync(process.env.XLSX_OUT, x)
})

test('복사용 글: 장:절 · 형광펜 · 날, 칠한 곳은 【 】, 메모', async () => {
  const { hlPlain } = await import('./hlexport.ts')
  const t = hlPlain(hls, () => jn3 as never, k => names[k], () => '2026-12-12', { color: true, memo: true, date: true }, '형광펜')
  const [head, , first] = t.split('\n')
  assert.equal(head, '형광펜 (2개)')
  assert.equal(first, '요한복음 3:16 · 중요 · 2026-12-12')
  assert.ok(t.includes('【' + Array.from(jn3.verses[15][2]).slice(0, 16).join('') + '】'))
  assert.ok(t.includes('메모: 가장 좋아하는 구절'))
  assert.ok(t.includes('요한복음 3:16-17 · 기도 제목'))
  const t2 = hlPlain(hls, () => jn3 as never, k => names[k], () => '2026-12-12', { color: false, memo: false, date: false }, '형광펜')
  assert.ok(!t2.includes('중요') && !t2.includes('메모') && !t2.includes('2026'))
})
