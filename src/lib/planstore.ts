// 통독 진도 저장: 다른 기록처럼 기기에 먼저 저장하고, 로그인하면 서버와 동기화돼요.
//   tp:{runId}        = Run (한 번의 통독)
//   td:{runId}:{day}  = { at } (하루 완료. 날마다 따로 두어서 두 기기에서 다른 날을 체크해도 서로 덮어쓰지 않아요)
// 일정(json)과 진도는 따로 저장해요. 진도를 지우는 동작은 없어요(중단해도 기록으로 남아요).
import { all, get, getVersion, put, remove } from './items'
import type { Plan } from './plans.ts'
import { yearOf, type YMD } from './plandate.ts'
import { newRun, settleRun, stopRun, ackGrace, shiftRun, type Run, type View } from './planlogic.ts'

const uid = () => 'T' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
let at = -1, runsC: Run[] = [], doneC = new Map<string, Set<number>>()
function load() {
  const v = getVersion(); if (v === at) return
  at = v; runsC = []; doneC = new Map()
  for (const i of all('set')) {
    if (i.key.startsWith('tp:')) runsC.push(i.data as Run)
    else if (i.key.startsWith('td:')) {
      const k = i.key.lastIndexOf(':'), id = i.key.slice(3, k)
      if (!doneC.has(id)) doneC.set(id, new Set())
      doneC.get(id)!.add(+i.key.slice(k + 1))
    }
  }
  runsC.sort((a, b) => a.created - b.created)
}
export const runsOf = (planId: string) => { load(); return runsC.filter(r => r.planId === planId) }
export const doneOf = (runId: string) => { load(); return doneC.get(runId) ?? new Set<number>() }
/** 통독을 한 번이라도 시작했는지 (성경 화면에서 일정을 미리 받을지 정할 때) */
export const hasRuns = () => { load(); return runsC.length > 0 }

/** 지금 쓰는 통독: 날짜 고정형은 올해 것, 시작일형은 가장 최근의 진행 중·완독 */
export function currentRun(plan: Plan, today: YMD): Run | null {
  const rs = runsOf(plan.id).filter(r => r.status !== 'stopped')
  if (plan.type === 'calendar') return rs.find(r => r.year === yearOf(today)) ?? null   // 두 기기에서 따로 만들어졌으면 먼저 만든 것
  return rs.at(-1) ?? null
}
/** 날짜 고정형: 처음 쓸 때 올해 기록을 만들어요 (시작 절차 없이) */
export function ensureCalendarRun(plan: Plan, today: YMD): Run {
  const r = currentRun(plan, today); if (r) return r
  const n = newRun(plan.id, uid(), today, { year: yearOf(today) })
  put('set', 'tp:' + n.id, n); return n
}
/** 해가 바뀌면: 지난해 1년 통독을 하던 사람은 새해 것도 1월 1일부터 이어서 (올해 기록이 하나라도 있으면 그대로 둬요) */
export function carryYear(plans: Plan[], today: YMD) {
  const y = yearOf(today)
  for (const p of plans) {
    if (p.type !== 'calendar' || !p.ready) continue
    const rs = runsOf(p.id)
    if (rs.some(r => r.year === y) || !rs.some(r => r.year === y - 1 && r.status !== 'stopped')) continue
    const n = newRun(p.id, uid(), `${y}-01-01`, { year: y })
    put('set', 'tp:' + n.id, n)
  }
}
/** 시작일형 시작 */
export function startRun(plan: Plan, start: YMD, today: YMD): Run {
  const n = newRun(plan.id, uid(), today, { start })
  put('set', 'tp:' + n.id, n); return n
}
const saveRun = (r: Run) => put('set', 'tp:' + r.id, r)

/** 하루 완료 체크·해제. 다 했으면 완독으로 바꾸고 true를 돌려줘요 */
export function setDone(plan: Plan, run: Run, day: number, on: boolean, today: YMD): boolean {
  const key = `td:${run.id}:${day}`
  if (on) { if (!get('set', key)) put('set', key, { at: Date.now() }) } else remove('set', key)
  const d = new Set(doneOf(run.id)); if (on) d.add(day); else d.delete(day)
  const nr = settleRun(run, plan, d, today)
  if (nr !== run) saveRun(nr)
  return nr.status === 'done' && run.status !== 'done'
}
/** 초기화·새로 시작: 지금 통독을 '중단된 기록'으로 남겨요 */
export const stop = (run: Run, today: YMD) => saveRun(stopRun(run, today))
export const keepGoing = (run: Run) => saveRun(ackGrace(run))
/** 일정 다시 맞추기: 밀린 첫날을 오늘로 */
export function reschedule(v: View, today: YMD) { const r = shiftRun(v, today); if (r) saveRun(r); return r }
/** 지난 기록: 완독·중단, 지난해의 1년 통독 (최근 것부터) */
export function history(plan: Plan, today: YMD) {
  const cur = currentRun(plan, today)
  return runsOf(plan.id).filter(r => r !== cur && (r.status !== 'active' || (r.year !== undefined && r.year < yearOf(today)))).reverse()
}
