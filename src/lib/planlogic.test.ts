import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readPlans, type PlanFile } from './plans.ts'
import { addDays } from './plandate.ts'
import { askGrace, ackGrace, dayState, newRun, settleRun, stopRun, takenDays, todayDay, view } from './planlogic.ts'

const plans = readPlans(JSON.parse(readFileSync(new URL('../data/plans/tongdok-plans.json', import.meta.url), 'utf8')) as PlanFile)
const P95 = plans.find(p => p.id === 'reformation-95')!, P365 = plans.find(p => p.id === 'daily-365')!
const range = (a: number, b: number) => new Set(Array.from({ length: b - a + 1 }, (_, i) => a + i))

test('시작일형: 시작 전 → 진행 중 → 기간 지남(유예) → 유예 끝', () => {
  const r = newRun(P95.id, 'r1', '2026-12-01', { start: '2026-12-08' })
  assert.equal(view(P95, r, new Set(), '2026-12-07').phase, 'before')
  const v = view(P95, r, new Set([1]), '2026-12-10')
  assert.equal(v.phase, 'active'); assert.equal(v.today, 3); assert.deepEqual(v.late, [2])
  assert.equal(dayState(v, 1), 'done'); assert.equal(dayState(v, 2), 'late'); assert.equal(dayState(v, 3), 'today'); assert.equal(dayState(v, 4), 'plan')
  assert.equal(v.end, '2027-03-12')
  assert.equal(view(P95, r, new Set(), '2027-03-13').phase, 'over')
  assert.equal(view(P95, r, new Set(), '2027-03-26').phase, 'over')      // 유예 14일째까지
  const x = view(P95, r, new Set(), '2027-03-27')
  assert.equal(x.phase, 'expired'); assert.equal(askGrace(x), true)
  assert.equal(todayDay(x), 1)                                            // 밀린 첫날부터
  assert.equal(askGrace(view(P95, ackGrace(r), new Set(), '2027-03-27')), false)   // 이어서 읽기를 고르면 다시 묻지 않아요
})

test('완독: 마지막 날까지 다 하면 완독, 하나 해제하면 다시 진행 중', () => {
  let r = newRun(P95.id, 'r1', '2026-12-08', { start: '2026-12-08' })
  const all = range(1, 95)
  r = settleRun(r, P95, all, '2027-03-10')
  assert.equal(r.status, 'done'); assert.equal(r.doneAt, '2027-03-10'); assert.equal(takenDays(r), 93)
  assert.equal(view(P95, r, all, '2027-03-10').phase, 'done')
  all.delete(50); r = settleRun(r, P95, all, '2027-03-11')
  assert.equal(r.status, 'active'); assert.equal(r.doneAt, undefined)
})

test('초기화: 기록은 남기고 중단 상태로', () => {
  const r = stopRun(newRun(P95.id, 'r1', '2026-12-08', { start: '2026-12-08' }), '2026-12-20')
  assert.equal(r.status, 'stopped'); assert.equal(r.stoppedAt, '2026-12-20'); assert.equal(r.start, '2026-12-08')
})

test('연속으로 읽은 날', () => {
  const r = newRun(P95.id, 'r1', '2026-12-01', { start: '2026-12-01' })
  assert.equal(view(P95, r, new Set([1, 3, 4, 5]), '2026-12-06').streak, 3)       // 오늘(6일차) 안 했으면 어제까지
  assert.equal(view(P95, r, new Set([1, 3, 4, 5, 6]), '2026-12-06').streak, 4)    // 오늘 했으면 오늘까지
  assert.equal(view(P95, r, new Set([1, 2, 3]), '2026-12-06').streak, 0)
})

test('날짜 고정형: 참여 전 날은 밀림이 아니고, 윤년 2/29는 따라잡기 날', () => {
  const r = newRun(P365.id, 'y', '2026-12-06', { year: 2026 })
  const v = view(P365, r, new Set([340]), '2026-12-08')
  assert.equal(v.today, 342); assert.equal(v.join, 340); assert.deepEqual(v.late, [341])
  assert.equal(dayState(v, 10), 'pre'); assert.equal(dayState(v, 342), 'today')
  assert.equal(v.dateOf(342), '2026-12-08')
  const w = view(P365, newRun(P365.id, 'y', '2028-01-01', { year: 2028 }), range(1, 59), '2028-02-29')
  assert.equal(w.today, 0); assert.equal(w.late.length, 0); assert.equal(todayDay(w), 0); assert.equal(w.streak, 59)
  assert.equal(view(P365, r, new Set(), '2027-01-01').phase, 'ended')             // 해가 바뀌면 지난해 기록
  assert.equal(addDays(v.end, 0), '2026-12-31')
})
