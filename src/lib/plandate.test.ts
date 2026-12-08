import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addDays, calDate, calDay, dateLabel, diffDays, isYMD, relDay, relEnd, seoulToday } from './plandate.ts'

test('한국 자정 경계: UTC 14:59는 그날, UTC 15:00부터 다음 날', () => {
  assert.equal(seoulToday(Date.UTC(2026, 11, 7, 14, 59, 59)), '2026-12-07')
  assert.equal(seoulToday(Date.UTC(2026, 11, 7, 15, 0, 0)), '2026-12-08')
  assert.equal(seoulToday(Date.UTC(2026, 11, 31, 15, 0, 0)), '2027-01-01')   // 해가 바뀌는 자정
})

test('시작일형 일차: 당일 1, 다음 날 2, 시작 전 0 이하, 종료 후 길이 초과', () => {
  const s = '2026-12-08'
  assert.equal(relDay(s, '2026-12-08'), 1)
  assert.equal(relDay(s, '2026-12-09'), 2)
  assert.equal(relDay(s, '2026-12-07'), 0)
  assert.equal(relEnd(s, 95), '2027-03-12')
  assert.equal(relDay(s, '2027-03-12'), 95)
  assert.equal(relDay(s, '2027-03-13'), 96)
  // 한국 자정 바로 전후로 일차가 바뀌어요
  assert.equal(relDay(s, seoulToday(Date.UTC(2026, 11, 8, 14, 59))), 1)
  assert.equal(relDay(s, seoulToday(Date.UTC(2026, 11, 8, 15, 0))), 2)
})

test('날짜 더하기·빼기 (달·해·윤년을 넘어)', () => {
  assert.equal(addDays('2028-02-28', 1), '2028-02-29')
  assert.equal(addDays('2027-02-28', 1), '2027-03-01')
  assert.equal(diffDays('2026-12-31', '2027-01-01'), 1)
  assert.equal(isYMD('2027-02-29'), false)
  assert.equal(isYMD('2028-02-29'), true)
})

test('날짜 고정형: 평년·윤년 날짜 ↔ 일정 날', () => {
  assert.equal(calDay('2026-01-01'), 1)
  assert.equal(calDay('2026-12-08'), 342)
  assert.equal(calDay('2026-12-31'), 365)
  assert.equal(calDay('2028-02-28'), 59)
  assert.equal(calDay('2028-02-29'), 0)    // 윤년 2/29: 따라잡기 날
  assert.equal(calDay('2028-03-01'), 60)   // 3/1은 평년과 같은 일정
  assert.equal(calDay('2028-12-31'), 365)
  assert.equal(calDate(2028, 60), '2028-03-01')
  assert.equal(calDate(2026, 342), '2026-12-08')
  for (const y of [2026, 2028]) for (let d = 1; d <= 365; d++) assert.equal(calDay(calDate(y, d)), d)
})

test('날짜 글자', () => assert.equal(dateLabel('2026-12-08'), '12월 8일 (화)'))
