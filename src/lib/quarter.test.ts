import test from 'node:test'
import assert from 'node:assert/strict'
import { BUILTIN, gradeText, contestTitle, quarterLabel, quarterOf, withWeeks } from './quarter.ts'

test('분기: 날짜 → 분기, 이름', () => {
  assert.equal(quarterOf('2026-12-27'), '2026-4'); assert.equal(quarterOf('2027-01-01'), '2027-1'); assert.equal(quarterOf('2027-03-31'), '2027-1'); assert.equal(quarterOf('2027-04-01'), '2027-2')
  assert.equal(quarterLabel('2026-4'), '26년도 3/3분기'); assert.equal(quarterLabel('2027-1'), '27년 1분기')
  assert.equal(contestTitle('2026-4'), '26년도 3/3분기 서술 대회 준비'); assert.equal(contestTitle('2027-4'), '서술 대회 준비하기')
})
test('분기: 열두 달이 모두 맞는 분기로', () => {
  assert.deepEqual(Array.from({ length: 12 }, (_, i) => quarterOf(`2027-${String(i + 1).padStart(2, '0')}-15`).slice(5)).join(''), '111222333444')
  assert.equal(quarterOf('2026-12-31'), '2026-4'); assert.equal(quarterOf('2027-06-30'), '2027-2'); assert.equal(quarterOf('2027-07-01'), '2027-3'); assert.equal(quarterOf('2027-10-01'), '2027-4')
})
test('주마다 정한 말씀이 그 분기에 저절로 들어가요', () => {
  const w = (week: string, b: number, c: number, v: number) => ({ week, b, c, v1: v, v2: v })
  const ws = [w('2027-01-10', 1, 1, 1), w('2026-12-27', 49, 5, 16), w('2026-12-20', 62, 4, 9), w('2027-01-03', 43, 3, 16)]
  const x = withWeeks(BUILTIN, ws, '2027-01-03')
  assert.deepEqual(x['2026-4'], [...BUILTIN['2026-4'], [49, 5, 16, 16]])   // 요한일서 4:9는 이미 있어서 한 번만, 12월 27일 주는 26년 끝에
  assert.deepEqual(x['2027-1'], [[43, 3, 16, 16]])   // 주 차례대로, 다음 주 것은 아직
  assert.equal(withWeeks(BUILTIN, ws)['2027-1'].length, 2); assert.equal(BUILTIN['2027-1'], undefined)   // 원래 목록은 그대로
  assert.deepEqual(withWeeks({}, [w('2027-03-28', 1, 1, 1), w('2027-03-21', 1, 1, 2)]), { '2027-1': [[1, 1, 2, 2], [1, 1, 1, 1]] })
})
test('채점: 띄어쓰기·부호는 보지 않고, 틀린 글자를 짚어요', () => {
  const a = '나는 포도나무요 너희는 가지니 저가 내 안에, 내가'
  assert.ok(gradeText(a, '나는포도나무요 너희는가지니 저가 내안에 내가.').ok)
  const g = gradeText(a, '나는 포도나무요 너희도 가지니 저가 안에 내가')
  assert.equal(g.ok, false); assert.equal(g.miss, 2)
  assert.deepEqual(g.answer.filter(p => p[1]).map(p => p[0]), ['는', '내']); assert.deepEqual(g.typed.filter(p => p[1]).map(p => p[0]), ['도'])
  assert.deepEqual(gradeText('나는 포도나무요 아무 것도 할 수', '나는 포도').answer, [['나는 포도', false], ['나무요', true], [' ', false], ['아무', true], [' ', false], ['것도', true], [' ', false], ['할', true], [' ', false], ['수', true]])
  assert.equal(gradeText(a, '').ok, false); assert.equal(gradeText(a, ' . ').ok, false)
  assert.ok(gradeText('주 여호와께 보일찌니라', '주 여호와께 보일지니라').ok); assert.ok(gradeText(a, a.normalize('NFD')).ok); assert.equal(gradeText(a, a + '😀').ok, false)
})
