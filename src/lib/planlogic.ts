// 통독 진도 규칙 (저장소와 화면에 기대지 않는 순수 함수). 날짜 계산은 plandate.ts만 써요.
import type { Plan } from './plans.ts'
import { GRACE_DAYS, addDays, calDate, calDay, diffDays, relDate, relDay, relEnd, yearOf, type YMD } from './plandate.ts'

/** 한 번의 통독(시작부터 완독·중단까지). 1년 통독은 해마다 하나 */
export type Run = {
  id: string; planId: string; created: number
  start?: YMD          // 시작일형: 1일차 날짜 (일정을 다시 맞추면 바뀌어요)
  from?: YMD           // 일정을 다시 맞춘 적이 있으면 처음 시작한 날
  year?: number        // 날짜 고정형: 연도
  joined: YMD          // 처음 쓴 날 (날짜 고정형에서 그 전 날은 '참여 전')
  status: 'active' | 'done' | 'stopped'
  doneAt?: YMD; stoppedAt?: YMD
  graceAck?: boolean   // 유예기간이 끝난 뒤 '이어서 읽기'를 골랐어요
}
/** before 시작 전 · active 진행 중 · over 기간 지남(유예 중) · expired 유예까지 지남 · done 완독 · ended 지난해(1년 통독) */
export type Phase = 'before' | 'active' | 'over' | 'expired' | 'done' | 'ended'
/** 하루 상태: 완료 · 오늘 · 밀림 · 예정 · 참여 전 · 따라잡기 날(윤년 2/29) */
export type DayState = 'done' | 'today' | 'late' | 'plan' | 'pre'

export type View = {
  plan: Plan; run: Run; phase: Phase
  today: number        // 오늘 일차 (시작일형은 0 이하·길이 초과일 수 있어요, 날짜 고정형 2/29는 0)
  past: number         // 오늘 전에 지난 일차 수 (이 중 안 한 날이 밀림)
  join: number         // 이날부터 셈 (날짜 고정형: 참여일)
  done: Set<number>; late: number[]; streak: number; pct: number
  end: YMD; graceEnd: YMD
  dateOf: (day: number) => YMD
}

export function view(plan: Plan, run: Run, done: Set<number>, today: YMD): View {
  const L = plan.length
  const cal = plan.type === 'calendar'
  const year = run.year ?? yearOf(today)
  const dateOf = cal ? (d: number) => calDate(year, d) : (d: number) => relDate(run.start!, d)
  let td: number, past: number, join: number
  if (cal) {
    const cy = yearOf(today)
    if (year < cy) { td = L + 1; past = L }
    else if (year > cy) { td = 0; past = 0 }
    else { td = calDay(today); past = td === 0 ? calDay(addDays(today, -1)) : td - 1 }
    join = yearOf(run.joined) < year ? 1 : yearOf(run.joined) > year ? L + 1 : (calDay(run.joined) || calDay(addDays(run.joined, 1)))
  } else {
    td = relDay(run.start!, today); past = Math.max(0, Math.min(td - 1, L)); join = 1
  }
  let n = 0; for (let d = 1; d <= L; d++) if (done.has(d)) n++
  const all = n === L
  const end = dateOf(L), graceEnd = addDays(end, GRACE_DAYS)
  let phase: Phase
  if (all) phase = 'done'
  else if (cal) phase = year < yearOf(today) ? 'ended' : year > yearOf(today) ? 'before' : 'active'
  else if (td < 1) phase = 'before'
  else if (td <= L) phase = 'active'
  else phase = diffDays(graceEnd, today) > 0 ? 'expired' : 'over'
  const late: number[] = []
  for (let d = join; d <= past; d++) if (!done.has(d)) late.push(d)
  // 연속으로 읽은 날: 오늘(했으면) 또는 어제부터 거꾸로
  let k = td >= 1 && td <= L && done.has(td) ? td : Math.min(past, L), streak = 0
  while (k >= 1 && done.has(k)) { streak++; k-- }
  return { plan, run, phase, today: td, past, join, done, late, streak, pct: Math.round(n / L * 100), end, graceEnd, dateOf }
}

export function dayState(v: View, d: number): DayState {
  if (v.done.has(d)) return 'done'
  if (d === v.today) return 'today'
  if (d < v.join) return 'pre'
  if (d <= v.past) return 'late'
  return 'plan'
}

/** 오늘 읽을 날: 오늘 일차, 기간이 지났으면 밀린 첫날 */
export function todayDay(v: View) {
  if (v.today >= 1 && v.today <= v.plan.length) return v.today
  if (v.phase === 'over' || v.phase === 'expired') return v.late[0] ?? v.plan.length
  return v.phase === 'before' ? 1 : 0
}

// ---------- 상태 바꾸기 (새 Run을 돌려줘요) ----------
export const newRun = (planId: string, id: string, today: YMD, opt: { start?: YMD; year?: number }, now = Date.now()): Run =>
  ({ id, planId, created: now, ...opt, joined: today, status: 'active' })
/** 하루를 체크·해제한 뒤: 다 했으면 완독, 완독이었는데 해제했으면 다시 진행 중 */
export function settleRun(run: Run, plan: Plan, done: Set<number>, today: YMD): Run {
  let all = true; for (let d = 1; d <= plan.length; d++) if (!done.has(d)) { all = false; break }
  if (all && run.status === 'active') return { ...run, status: 'done', doneAt: today }
  if (!all && run.status === 'done') { const { doneAt: _d, ...r } = run; return { ...r, status: 'active' } }
  return run
}
/** 중단(초기화·새로 시작): 기록은 지우지 않고 '중단된 기록'으로 남겨요 */
export const stopRun = (run: Run, today: YMD): Run => ({ ...run, status: 'stopped', stoppedAt: today })
export const ackGrace = (run: Run): Run => ({ ...run, graceAck: true })
/** 유예기간까지 지나서 물어봐야 할 때 */
export const askGrace = (v: View) => v.phase === 'expired' && v.run.status === 'active' && !v.run.graceAck
/** 처음 시작한 날 */
export const startedOn = (r: Run) => r.from ?? r.start ?? r.joined
/** 완독까지 걸린 날 수 */
export const takenDays = (r: Run) => r.doneAt ? diffDays(startedOn(r), r.doneAt) + 1 : 0
/** 가장 길게 이어서 읽은 날 수 */
export function bestStreak(done: Set<number>, length: number) {
  let b = 0, c = 0
  for (let d = 1; d <= length; d++) if (done.has(d)) { c++; if (c > b) b = c } else c = 0
  return b
}

/** 하루를 마친 뒤 이어서 읽을 날: 밀린 날 → 오늘 → 그다음 날 (다 읽었으면 null) */
export function nextUp(v: View, day: number): { day: number; kind: 'late' | 'today' | 'next' } | null {
  const L = v.plan.length
  const late = v.late.find(d => d !== day && !v.done.has(d))
  if (late) return { day: late, kind: 'late' }
  if (v.today >= 1 && v.today <= L && v.today !== day && !v.done.has(v.today)) return { day: v.today, kind: 'today' }
  for (let d = day + 1; d <= L; d++) if (!v.done.has(d)) return { day: d, kind: 'next' }
  return null
}

/** 일정 다시 맞추기(시작일형만): 밀린 첫날이 오늘이 되게 시작일을 옮겨요. 읽은 기록은 그대로, 끝나는 날만 늦어져요 */
export function shiftRun(v: View, today: YMD): Run | null {
  if (v.plan.type !== 'relative' || !v.late.length || v.run.status !== 'active') return null
  const { graceAck: _g, ...r } = v.run
  return { ...r, start: addDays(today, -(v.late[0] - 1)), from: startedOn(v.run) }
}
/** 시작일형 종료 예정일 */
export const planEnd = (plan: Plan, start: YMD) => relEnd(start, plan.length)
