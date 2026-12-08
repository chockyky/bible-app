// 실행: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { BOOKS } from '../data/books.ts'
import { pieces, rangeText, readPlans, usfmToNo, type PlanFile } from './plans.ts'

const file = JSON.parse(readFileSync(new URL('../data/plans/tongdok-plans.json', import.meta.url), 'utf8')) as PlanFile
const ours = JSON.parse(readFileSync(new URL('../data/plans/tongdok-153.json', import.meta.url), 'utf8')) as PlanFile
const plans = [...readPlans(file), ...readPlans(ours)]
const byId = (id: string) => plans.find(p => p.id === id)!
// 앱 본문의 장마다 마지막 절 번호 (합쳐진 절은 끝 절)
const lastVerse = new Map<string, number>()
const firstVerse = (b: number, c: number) => { lastOf(b, c); return 1 }
function lastOf(b: number, c: number) {
  const k = b + ':' + c
  if (!lastVerse.has(k)) {
    const bk = JSON.parse(readFileSync(new URL(`../../public/bible/${b}.json`, import.meta.url), 'utf8'))
    bk.chapters.forEach((ch: [number, number][], i: number) => { const v = ch[ch.length - 1]; lastVerse.set(b + ':' + (i + 1), v[1] || v[0]) })
  }
  return lastVerse.get(k)!
}

test('책 코드: 요나(jon)만 앱 코드(jnh)와 달라요', () => {
  assert.equal(usfmToNo('jon'), 32)
  assert.equal(usfmToNo('gen'), 1)
  assert.equal(usfmToNo('rev'), 66)
  assert.equal(usfmToNo('xyz'), 0)
  file.books.forEach((b, i) => assert.equal(usfmToNo(b.code), i + 1, b.code))
})

test('계획 세 개: 1년·95일은 쓸 수 있고, 153일은 준비 중', () => {
  assert.equal(byId('daily-365').ready, true)
  assert.equal(byId('reformation-95').ready, true)
  assert.equal(byId('miracle-153').ready, false)
  assert.equal(byId('daily-365').title, '1년 통독')
})

for (const id of ['daily-365', 'reformation-95', 'hakjang-153']) {
  test(`${id}: 창세기 1:1부터 요한계시록 22장 끝까지 빠짐·겹침 없이 이어져요`, () => {
    const p = byId(id)
    let b = 1, c = 1, v = 1   // 다음에 읽어야 할 자리
    const seen = new Set<string>()
    for (const d of p.days) for (const x of pieces(d)) {
      assert.ok(x.b >= 1 && x.c >= 1 && x.c <= BOOKS[x.b - 1].chapters, `${d.day}일차 장 범위 밖 ${x.b}:${x.c}`)
      const from = x.from ?? firstVerse(x.b, x.c), to = x.to ?? lastOf(x.b, x.c)
      assert.ok(to <= lastOf(x.b, x.c), `${d.day}일차 절 범위 밖`)
      assert.deepEqual([x.b, x.c, from], [b, c, v], `${d.day}일차가 이어지지 않아요`)
      seen.add(x.b + ':' + x.c)
      if (to === lastOf(x.b, x.c)) { v = 1; if (c < BOOKS[b - 1].chapters) c++; else { b++; c = 1 } } else v = to + 1
    }
    assert.deepEqual([b, c, v], [67, 1, 1], '요한계시록 22장 끝에서 끝나야 해요')
    assert.equal(seen.size, 1189)
  })
}

test('1년 통독: 12/08 빌립보서 1~4장, 12/31 요한계시록 20~22장', () => {
  const p = byId('daily-365'), at = (md: string) => p.days.find(d => d.monthDay === md)!
  assert.equal(rangeText(at('12-08')), '빌립보서 1~4장')
  assert.equal(rangeText(at('12-31')), '요한계시록 20~22장')
  assert.equal(p.days.some(d => d.monthDay === '02-29'), false)
})

test('95일 통독: 1일차·21일차·95일차', () => {
  const p = byId('reformation-95')
  assert.equal(rangeText(p.days[0]), '창세기 1장~11:26')
  assert.deepEqual(pieces(p.days[0]).at(-1), { b: 1, c: 11, from: null, to: 26 })
  assert.equal(rangeText(p.days[20]), '룻기 1~4장 · 사무엘상 1~7장')
  assert.deepEqual(pieces(p.days[20]).map(x => x.b + ':' + x.c), ['8:1', '8:2', '8:3', '8:4', '9:1', '9:2', '9:3', '9:4', '9:5', '9:6', '9:7'])
  assert.equal(rangeText(p.days[94]), '요한계시록 12~22장')
  assert.equal(rangeText(p.days[94], true), '계 12-22')
})

test('153일 통독: 95일 통독의 나눈 자리를 모두 지키고, 그 안을 장 경계에서 더 나눠요', () => {
  const p = byId('hakjang-153'), p95 = byId('reformation-95')
  assert.equal(p.ready, true); assert.equal(p.days.length, 153); assert.equal(p.title, '153일 통독')
  const key = (x: { b: number; c: number; from: number | null }) => `${x.b}:${x.c}:${x.from ?? 1}`
  const starts = new Set(p.days.map(d => key(pieces(d)[0])))
  for (const d of p95.days) assert.ok(starts.has(key(pieces(d)[0])), `95일 ${d.day}일차 시작(${d.label})에서 153일의 하루도 시작해요`)
  // 95일에 없던 자리는 장 처음에서만 끊어요
  for (const d of p.days) { const f = pieces(d)[0]; assert.ok(!f.from || p95.days.some(x => key(pieces(x)[0]) === key(f)), `${d.day}일차`) }
  assert.equal(rangeText(p.days[0]), '창세기 1장~11:26')
  assert.equal(rangeText(p.days[152]), '요한계시록 12~22장')
})
