import test from 'node:test'
import assert from 'node:assert/strict'
import { BUILTIN, gradeText, moveQuarter, parseRefs, pickQuarter, quarterLabel, quarterOf, refText } from './quarter.ts'

test('분기: 날짜 → 분기, 앞뒤 분기, 이름', () => {
  assert.equal(quarterOf('2026-12-27'), '2026-4'); assert.equal(quarterOf('2027-01-01'), '2027-1'); assert.equal(quarterOf('2027-03-31'), '2027-1'); assert.equal(quarterOf('2027-04-01'), '2027-2')
  assert.equal(moveQuarter('2026-4', 1), '2027-1'); assert.equal(moveQuarter('2027-1', -1), '2026-4'); assert.equal(quarterLabel('2026-4'), '26년 4분기')
})
test('분기: 이번 분기가 없으면 지난 분기를 보여 줘요', () => {
  assert.equal(pickQuarter(BUILTIN, '2027-1'), '2026-4'); assert.equal(pickQuarter({ ...BUILTIN, '2027-1': [[1, 1, 1, 1]] }, '2026-4'), '2026-4')
  assert.equal(pickQuarter({ '2027-1': [] }, '2027-1'), undefined)
})
test('말씀 주소 읽기: 여러 가지로 적어도, 종이를 통째로 붙여도', () => {
  const p = parseRefs('1) 요한복음 15:5\n나는 포도나무요 너희는 가지니\n2) 히브리서 2:3\n요일 4:9\n창12:1\n시편 1편 1절\n빌 4:6-7\n요한1서 4:11\n요한복음 15장 5절')
  assert.deepEqual(p.refs, [[43, 15, 5, 5], [58, 2, 3, 3], [62, 4, 9, 9], [1, 12, 1, 1], [19, 1, 1, 1], [50, 4, 6, 7], [62, 4, 11, 11]]); assert.deepEqual(p.bad, [])
  assert.deepEqual(parseRefs('요한복움 3:16\n창세기 51:1\n시편 5').bad, ['요한복움 3:16', '창세기 51:1', '시편 5'])
  assert.deepEqual(parseRefs(BUILTIN['2026-4'].map(refText).join('\n')).refs, BUILTIN['2026-4'])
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
