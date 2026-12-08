// 통독: 계획 고르기 · 오늘 읽을 곳 · 달력/목록 · 완독 · 유예 · 다시 시작
// 글과 버튼은 꼭 필요한 것만 둬요 (설명 문장 없이 바로 쓰게)
import { useEffect, useMemo, useRef, useState } from 'react'
import { loadPlans, minutes } from '../lib/planload'
import { pieces, rangeText, type Plan } from '../lib/plans.ts'
import { addDays, calDay, dateLabel, diffDays, isYMD, seoulToday, weekday, yearOf, type YMD } from '../lib/plandate.ts'
import { askGrace, bestStreak, dayState, nextUp, planEnd, shiftRun, startedOn, takenDays, todayDay, view, type DayState, type Run, type View } from '../lib/planlogic.ts'
import { currentRun, doneOf, ensureCalendarRun, history, keepGoing, reschedule, runsOf, setDone, startRun, stop } from '../lib/planstore'

export type TdOpen = { plan: Plan; run: Run; day: number; listen: boolean }
export type TdFocus = { planId: string; day?: number; celebrate?: string }
type Props = { ver: number; toast: (m: string) => void; onOpen: (o: TdOpen) => void; focus: TdFocus | null; onFocusUsed: () => void }
type OpenFn = (pl: Plan, r: Run, d: number, listen: boolean) => void

const ymdLong = (s: YMD) => `${yearOf(s)}년 ${dateLabel(s)}`
const STATE: Record<DayState, { t: string; i: string }> = {
  done: { t: '완료', i: '✓' }, today: { t: '오늘', i: '●' }, late: { t: '밀림', i: '!' }, plan: { t: '', i: '' }, pre: { t: '', i: '' },
}
export const viewOf = (plan: Plan, run: Run, today: YMD) => view(plan, run, doneOf(run.id), today)
/** 다 읽은 뒤 이어서 할 일 버튼 글자 */
export function nextLabel(v: View, n: NonNullable<ReturnType<typeof nextUp>>) {
  if (n.kind === 'late') return `밀린 날 읽기 · ${dateLabel(v.dateOf(n.day), false)}`
  if (n.kind === 'today') return '오늘 분량 읽기'
  return n.day === v.today + 1 ? '내일 분량 미리 읽기' : '다음 날 읽기'
}
/** 지금 진행 중인 통독들 (오늘 카드·성경 화면 줄에 써요) */
export function liveViews(plans: Plan[], today: YMD) {
  return plans.filter(x => x.ready).map(x => { const r = currentRun(x, today); return r ? viewOf(x, r, today) : null })
    .filter((v): v is View => !!v && v.phase !== 'done' && v.phase !== 'before' && v.phase !== 'ended')
}

export default function Tongdok(p: Props) {
  const [plans, setPlans] = useState<Plan[] | null>(null)
  const [err, setErr] = useState(false), [retry, setRetry] = useState(0)
  useEffect(() => { let alive = true; setErr(false); loadPlans().then(x => alive && setPlans(x), () => alive && setErr(true)); return () => { alive = false } }, [retry])
  const [detail, setDetail] = useState<{ id: string; day?: number } | null>(null)
  const [starting, setStarting] = useState<Plan | null>(null)
  const [party, setParty] = useState<Run | null>(null)
  const [graceSkip, setGraceSkip] = useState<string[]>([])
  const today = seoulToday()
  void p.ver   // 진도가 바뀌면 다시 그려요

  // 다른 화면에서 들어옴: 그 계획 달력, 또는 완독 축하
  useEffect(() => {
    if (!p.focus || !plans) return
    const f = p.focus; p.onFocusUsed()
    if (f.celebrate) { const r = runsOf(f.planId).find(x => x.id === f.celebrate); if (r) setParty(r) }
    else setDetail({ id: f.planId, day: f.day })
  }, [p.focus, plans])

  if (err) return <div className="td"><p className="empty">통독 일정을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.</p><button className="btn" onClick={() => setRetry(r => r + 1)}>다시 시도</button></div>
  if (!plans) return <div className="td"><p className="empty">불러오는 중…</p></div>

  const open: OpenFn = (plan, run, day, listen) => p.onOpen({ plan, run, day, listen })
  const mark = (plan: Plan, run: Run, day: number, on: boolean) => {
    if (setDone(plan, run, day, on, today)) setParty({ ...run, status: 'done', doneAt: today })
    else p.toast(on ? `${day}일차 완료 ✓` : `${day}일차 완료를 취소했어요`)
  }
  const restart = (pl: Plan) => { if (pl.type === 'calendar') { ensureCalendarRun(pl, today); p.toast('다시 시작했어요') } else setStarting(pl) }
  const plan = detail && plans.find(x => x.id === detail.id)

  // 유예기간까지 지난 통독이 있으면 먼저 물어봐요
  const graceV = plans.filter(x => x.ready && x.type === 'relative').map(x => { const r = currentRun(x, today); return r ? viewOf(x, r, today) : null })
    .find(v => v && askGrace(v) && !graceSkip.includes(v.run.id)) || null

  return (<div className="td">
    {party ? <Party run={party} plan={plans.find(x => x.id === party.planId)!} onClose={() => { setParty(null); setDetail(null) }}
      onRestart={pl => { setParty(null); setDetail(null); restart(pl) }} />
      : plan ? <PlanDetail plan={plan} today={today} initDay={detail!.day} onBack={() => setDetail(null)} open={open} mark={mark} toast={p.toast}
        onRestart={pl => { setDetail(null); if (pl.type === 'relative') setStarting(pl) }} />
      : <Home plans={plans} today={today} open={open} onDetail={id => setDetail({ id })} onStart={pl => { if (pl.type === 'calendar') { ensureCalendarRun(pl, today); p.toast(`${pl.title}을 시작했어요`) } else setStarting(pl) }}
        onRestart={restart} />}
    {starting && <StartDialog plan={starting} today={today} onClose={() => setStarting(null)} onStart={start => {
      startRun(starting, start, today); setStarting(null)
      p.toast(start === today ? '오늘이 1일차예요' : `${dateLabel(start)}이 1일차예요`)
    }} />}
    {graceV && !starting && !party && <Modal label="기간이 지났어요">
      <b>{graceV.plan.title} 기간이 지났어요</b>
      <p>{graceV.pct}% 읽었어요.</p>
      <div className="row">
        <button className="btn ghost" onClick={() => { stop(graceV.run, today); setStarting(graceV.plan) }}>새로 시작</button>
        <button className="btn" onClick={() => {
          // 이어서 읽기: 남은 곳을 오늘부터 이어 읽게 날짜를 맞춰요 (읽은 기록은 그대로)
          if (!reschedule(graceV, today)) keepGoing(graceV.run)
          setGraceSkip(s => [...s, graceV.run.id]); p.toast('오늘부터 이어서 읽어요')
        }}>이어서 읽기</button>
      </div>
    </Modal>}
  </div>)
}

// ---------- 통독 홈 ----------
function Home({ plans, today, open, onDetail, onStart, onRestart }: { plans: Plan[]; today: YMD; open: OpenFn; onDetail: (id: string) => void; onStart: (pl: Plan) => void; onRestart: (pl: Plan) => void }) {
  const live = liveViews(plans, today)
  const past = plans.flatMap(x => history(x, today).map(r => ({ plan: x, r })))
  const ready = plans.filter(x => x.ready)   // 일정이 아직 없는 계획은 보이지 않아요
  return (<>
    {live.map(v => <TodayCard key={v.run.id} v={v} open={open} onDetail={onDetail} />)}
    {live.length > 0 && <h2 className="tdh">통독 계획</h2>}
    <div className="tdlist">{ready.map(pl => <PlanCard key={pl.id} plan={pl} today={today} onDetail={onDetail} onStart={onStart} onRestart={onRestart} />)}</div>
    {past.length > 0 && <>
      <h2 className="tdh">지난 기록</h2>
      <ul className="tdpast">{past.map(({ plan, r }) => <PastItem key={r.id} plan={plan} r={r} today={today} />)}</ul>
    </>}
  </>)
}

/** 지난 기록 한 줄 (지난해 1년 통독은 결산으로) */
function PastItem({ plan, r, today }: { plan: Plan; r: Run; today: YMD }) {
  const v = viewOf(plan, r, today)
  const best = bestStreak(v.done, plan.length)
  const line = r.status === 'done' ? `완독 ✓ · ${dateLabel(startedOn(r), false)} ~ ${ymdLong(r.doneAt!)} · ${takenDays(r)}일`
    : r.status === 'stopped' ? `중단 · ${v.pct}% · ${ymdLong(r.stoppedAt!)}`
    : `${v.done.size}일 읽음 (${v.pct}%)${best > 1 ? ` · 가장 길게 ${best}일 연속` : ''}`
  return <li><b>{plan.title}{r.year ? ` · ${r.year}년` : ''}</b><span>{line}</span></li>
}

function TodayCard({ v, open, onDetail }: { v: View; open: OpenFn; onDetail: (id: string) => void }) {
  const day = todayDay(v)
  const top = (t: string) => <button className="tdtop" onClick={() => onDetail(v.plan.id)}><small>{t}</small><span>달력 ›</span></button>
  if (!day) return (<section className="tdtoday catch">{top(v.plan.title)}<b>오늘은 쉬는 날이에요</b>
    {v.late.length > 0 && <div className="row"><button className="btn" onClick={() => open(v.plan, v.run, v.late[0], false)}>밀린 날 읽기</button></div>}</section>)
  const d = v.plan.days[day - 1], done = v.done.has(day)
  const n = done ? nextUp(v, day) : null
  return (<section className={'tdtoday' + (done ? ' did' : '')}>
    {top(`${v.plan.title} · ${day}일차${v.phase === 'over' || v.phase === 'expired' ? ' · 기간 지남' : ''}`)}
    <b>{rangeText(d)}</b>
    {done ? <span className="ok">✓ 다 읽었어요</span> : <span>약 <Min d={d} />분</span>}
    {!done ? <div className="row">
      <button className="btn ghost" onClick={() => open(v.plan, v.run, day, true)}>듣기</button>
      <button className="btn" onClick={() => open(v.plan, v.run, day, false)}>읽기</button>
    </div> : n && <div className="row"><button className="btn ghost" onClick={() => open(v.plan, v.run, n.day, false)}>{nextLabel(v, n)}</button></div>}
    {!done && v.late.length > 0 && <button className="tdlate" onClick={() => open(v.plan, v.run, v.late[0], false)}>밀린 날 {v.late.length}일 ›</button>}
  </section>)
}
function Min({ d }: { d: Plan['days'][number] }) {
  const [m, setM] = useState<number | null>(null)
  useEffect(() => { let a = true; minutes(d, pieces(d)).then(x => a && setM(x)); return () => { a = false } }, [d])
  return <>{m ?? Math.round(d.chapters * 4)}</>
}

function PlanCard({ plan, today, onDetail, onStart, onRestart }: { plan: Plan; today: YMD; onDetail: (id: string) => void; onStart: (pl: Plan) => void; onRestart: (pl: Plan) => void }) {
  const run = currentRun(plan, today)
  const v = run ? viewOf(plan, run, today) : null
  const cal = plan.type === 'calendar'
  const st = !v ? '' : v.phase === 'done' ? '완독 ✓' : v.phase === 'before' ? `${dateLabel(v.dateOf(1), false)} 시작`
    : v.phase === 'over' || v.phase === 'expired' ? `기간 지남 · ${v.pct}%` : cal ? `${v.pct}%` : `${v.today}일차 · ${v.pct}%`
  const body = <>
    <div className="tdct"><b>{plan.title}</b>{st && <span className={'tdst' + (v?.phase === 'done' ? ' ok' : '')}>{st}</span>}{v && <span className="tdchev" aria-hidden="true">›</span>}</div>
    <div className="tdmeta">{cal ? '1월 1일 ~ 12월 31일' : `${plan.length}일`} · 하루 약 {plan.perDay.toFixed(1)}장</div>
    {v && v.phase !== 'before' && <div className="tdbar" role="progressbar" aria-valuenow={v.pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${plan.title} 진행률`}><i style={{ width: v.pct + '%' }} /></div>}
  </>
  return (<section className="tdcard">
    {v ? <button className="tdcmain" aria-label={`${plan.title} 달력`} onClick={() => onDetail(plan.id)}>{body}</button> : body}
    {!v ? <div className="row"><button className="btn" onClick={() => onStart(plan)}>시작하기</button></div>
      : v.phase === 'done' ? <div className="row"><button className="btn" onClick={() => onRestart(plan)}>다시 시작</button></div> : null}
  </section>)
}

// ---------- 시작 확인 ----------
function StartDialog({ plan, today, onClose, onStart }: { plan: Plan; today: YMD; onClose: () => void; onStart: (s: YMD) => void }) {
  const [s, setS] = useState(today)
  // 시작일은 오늘이 마지막 날이 되는 날부터 1년 뒤까지 (이미 끝난 일정으로는 시작하지 않아요)
  const min = addDays(today, -(plan.length - 1)), max = addDays(today, 365)
  const ok = isYMD(s) && s >= min && s <= max
  return (<Modal label={`${plan.title} 시작`} onClose={onClose}>
    <b>{plan.title}을 시작할까요?</b>
    <label className="tdfield">시작일<input type="date" value={s} min={min} max={max} onChange={e => setS(e.target.value)} /></label>
    {ok ? <p>끝나는 날 <b>{ymdLong(planEnd(plan, s))}</b></p>
      : isYMD(s) && <p className="tdnote">{dateLabel(min, false)} ~ {ymdLong(max)} 사이로 골라 주세요.</p>}
    <div className="row"><button className="btn ghost" onClick={onClose}>취소</button><button className="btn" disabled={!ok} onClick={() => onStart(s)}>시작</button></div>
  </Modal>)
}

// ---------- 달력 · 목록 ----------
function PlanDetail({ plan, today, initDay, onBack, open, mark, onRestart, toast }: { plan: Plan; today: YMD; initDay?: number; onBack: () => void; open: OpenFn; mark: (pl: Plan, r: Run, d: number, on: boolean) => void; onRestart: (pl: Plan) => void; toast: (m: string) => void }) {
  const run = currentRun(plan, today)
  const [list, setList] = useState(() => { try { return localStorage.getItem('md.tdList') === '1' } catch { return false } })
  const setListP = (x: boolean) => { setList(x); try { localStorage.setItem('md.tdList', x ? '1' : '') } catch { /* */ } }
  const v = run ? viewOf(plan, run, today) : null
  const first = v ? v.dateOf(1) : today, last = v ? v.end : today
  // 처음엔 오늘(또는 읽던 날)을 표시만 하고, 날을 누르면 아래에서 패널이 올라와요
  const [sel, setSel] = useState<number | null>(initDay ?? null)
  const [panel, setPanel] = useState(false)
  const pick = (d: number) => { setSel(d); setPanel(true) }
  const [ym, setYm] = useState(() => { const d = v && sel ? v.dateOf(sel) : today; const t = d < first ? first : d > last ? last : d; return t.slice(0, 7) })
  const [reset, setReset] = useState(0)
  const [shift, setShift] = useState(false), [quit, setQuit] = useState(false)
  if (!run || !v) return <><button className="tdback" onClick={onBack}>‹ 통독</button><p className="empty">아직 시작하지 않았어요.</p></>
  const moved = shift ? shiftRun(v, today) : null
  return (<>
    <button className="tdback" onClick={onBack}>‹ 통독</button>
    <h2 className="tdtitle">{plan.title}{run.year ? <small> {run.year}년</small> : run.start ? <small> {dateLabel(run.start, false)} ~ {dateLabel(v.end, false)}</small> : null}</h2>
    <div className="tdstats">
      <div><b>{v.pct}%</b><span>진행률</span></div>
      <div><b>{v.streak}일</b><span>연속</span></div>
      <div className={v.late.length ? 'warn' : ''}><b>{v.late.length}일</b><span>밀린 날</span></div>
    </div>
    {v.late.length > 0 && <div className="row tdlaterow">
      {plan.type === 'relative' && run.status === 'active' && <button className="btn ghost" onClick={() => setShift(true)}>일정 다시 맞추기</button>}
      <button className="btn" onClick={() => open(plan, run, v.late[0], false)}>밀린 날 읽기</button>
    </div>}
    <div className="seg small tdtoggle" role="group" aria-label="보기 방식">
      <button aria-pressed={!list} onClick={() => setListP(false)}>달력</button>
      <button aria-pressed={list} onClick={() => setListP(true)}>목록</button>
    </div>
    {list ? <DayList v={v} sel={sel} onSel={pick} />
      : <Month v={v} ym={ym} setYm={setYm} first={first} last={last} sel={sel} onSel={pick} />}
    {panel && sel !== null && sel >= 1 && sel <= plan.length && <DayPanel v={v} day={sel} open={(d, l) => open(plan, run, d, l)} mark={(d, on) => mark(plan, run, d, on)} onClose={() => setPanel(false)} />}
    <div className="tdfoot"><button className="linkbtn" onClick={() => setReset(1)}>처음부터 다시 하기</button><button className="linkbtn" onClick={() => setQuit(true)}>그만하기</button></div>
    {quit && <Modal label="그만하기" onClose={() => setQuit(false)}>
      <b>{plan.title}을 그만할까요?</b>
      <p>지금 기록({v.pct}%)은 지난 기록에 남아요.</p>
      <div className="row"><button className="btn ghost" onClick={() => setQuit(false)}>취소</button>
        <button className="btn" onClick={() => { stop(run, today); setQuit(false); onBack(); toast('그만했어요') }}>그만하기</button></div>
    </Modal>}
    {moved && <Modal label="일정 다시 맞추기" onClose={() => setShift(false)}>
      <b>밀린 날을 오늘부터 다시 맞출까요?</b>
      <p>끝나는 날 {dateLabel(v.end, false)} → <b>{ymdLong(planEnd(plan, moved.start!))}</b></p>
      <div className="row"><button className="btn ghost" onClick={() => setShift(false)}>취소</button>
        <button className="btn" onClick={() => { reschedule(v, today); setShift(false); setSel(null); setPanel(false); setYm(today.slice(0, 7)); toast('오늘부터 다시 맞췄어요') }}>맞추기</button></div>
    </Modal>}
    {reset === 1 && <Modal label="처음부터 다시 하기" onClose={() => setReset(0)}>
      <b>처음부터 다시 할까요?</b>
      <p>되돌릴 수 없어요. 지금 기록({v.pct}%)은 지난 기록에 남아요.</p>
      <div className="row"><button className="btn ghost" onClick={() => setReset(0)}>취소</button><button className="btn" onClick={() => setReset(2)}>계속</button></div>
    </Modal>}
    {reset === 2 && <Modal label="한 번 더 확인" onClose={() => setReset(0)}>
      <b>정말 처음부터 다시 할까요?</b>
      <div className="row"><button className="btn ghost" onClick={() => setReset(0)}>아니요</button>
        <button className="btn danger" onClick={() => { stop(run, today); setReset(0); if (plan.type === 'calendar') { ensureCalendarRun(plan, today); toast('처음부터 다시 시작했어요') } onRestart(plan) }}>처음부터 다시</button></div>
    </Modal>}
  </>)
}

function Month({ v, ym, setYm, first, last, sel, onSel }: { v: View; ym: string; setYm: (s: string) => void; first: YMD; last: YMD; sel: number | null; onSel: (d: number) => void }) {
  const y = +ym.slice(0, 4), m = +ym.slice(5, 7)
  const d1 = `${ym}-01`, n = diffDays(d1, m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`)   // 이 달의 날 수
  const prevYm = addDays(d1, -1).slice(0, 7), nextYm = addDays(d1, n).slice(0, 7)
  const cal = v.plan.type === 'calendar'
  const cells: React.ReactNode[] = []
  for (let k = 0; k < weekday(d1); k++) cells.push(<i key={'b' + k} />)
  for (let k = 0; k < n; k++) {
    const date = addDays(d1, k)
    const day = cal ? (yearOf(date) === v.run.year ? calDay(date) : -1) : diffDays(v.run.start!, date) + 1
    const inPlan = day >= 1 && day <= v.plan.length
    if (cal && day === 0) { cells.push(<div key={date} className="tdc catch" aria-label={`${dateLabel(date)} 쉬는 날`}><span className="dn">{k + 1}</span><small>쉬는 날</small></div>); continue }
    if (!inPlan) { cells.push(<div key={date} className="tdc out" aria-hidden="true"><span className="dn">{k + 1}</span></div>); continue }
    const st = dayState(v, day)
    cells.push(<button key={date} className={`tdc s-${st}` + (sel === day ? ' sel' : '')} onClick={() => onSel(day)}
      aria-label={`${dateLabel(date)} ${rangeText(v.plan.days[day - 1])} ${STATE[st].t}`.trim()}>
      <span className="dn">{k + 1}</span>{STATE[st].i && <em aria-hidden="true">{STATE[st].i}</em>}<small>{rangeText(v.plan.days[day - 1], true)}</small></button>)
  }
  return (<div className="tdmonth">
    <div className="tdmh">
      <button className="chip" aria-label="이전 달" disabled={prevYm < first.slice(0, 7)} onClick={() => setYm(prevYm)}>‹</button>
      <b>{y}년 {m}월</b>
      <button className="chip" aria-label="다음 달" disabled={nextYm > last.slice(0, 7)} onClick={() => setYm(nextYm)}>›</button>
    </div>
    <div className="tdgrid" role="grid">{'일월화수목금토'.split('').map(w => <span key={w} className="wd">{w}</span>)}{cells}</div>
  </div>)
}

function DayList({ v, sel, onSel }: { v: View; sel: number | null; onSel: (d: number) => void }) {
  const ref = useRef<HTMLOListElement>(null)
  const focus = sel ?? (todayDay(v) || 1)
  useEffect(() => { ref.current?.querySelector(`[data-d="${focus}"]`)?.scrollIntoView({ block: 'center' }) }, [])
  const days = useMemo(() => v.plan.days, [v.plan])
  return (<ol className="tdrows" ref={ref}>{days.map(d => {
    const st = dayState(v, d.day)
    return <li key={d.day} data-d={d.day}><button className={`s-${st}` + (sel === d.day ? ' sel' : '')} onClick={() => onSel(d.day)}>
      <span className="ic" aria-hidden="true">{STATE[st].i}</span><span className="dd">{d.day}일차 · {dateLabel(v.dateOf(d.day))}</span>
      <b>{rangeText(d)}</b><span className="stt">{STATE[st].t}</span></button></li>
  })}</ol>)
}

/** 날을 누르면 아래에서 올라오는 패널 */
function DayPanel({ v, day, open, mark, onClose }: { v: View; day: number; open: (d: number, listen: boolean) => void; mark: (d: number, on: boolean) => void; onClose: () => void }) {
  const d = v.plan.days[day - 1], st = dayState(v, day), done = st === 'done'
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }; addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [onClose])
  return (<><div className="tdscrim" onClick={onClose} />
    <div className="tdday" role="dialog" aria-label={`${day}일차`}>
      <div className="tddh"><small>{day}일차 · {dateLabel(v.dateOf(day))}{STATE[st].t && <> · <span className={`tag s-${st}`}>{STATE[st].i} {STATE[st].t}</span></>}</small><button className="sclose2" aria-label="닫기" onClick={onClose}>✕</button></div>
      <b>{rangeText(d)}</b>
      <div className="row">
        <button className="btn ghost" aria-pressed={done} onClick={() => mark(day, !done)}>{done ? '완료 취소' : '완료'}</button>
        <button className="btn ghost" onClick={() => open(day, true)}>듣기</button>
        <button className="btn" onClick={() => open(day, false)}>읽기</button>
      </div>
    </div></>)
}

// ---------- 완독 ----------
function Party({ run, plan, onClose, onRestart }: { run: Run; plan: Plan; onClose: () => void; onRestart: (pl: Plan) => void }) {
  return (<section className="tdparty" role="status">
    <div className="big" aria-hidden="true">🎉</div>
    <b>{plan.title}을 완독했어요!</b>
    <dl>
      <dt>시작</dt><dd>{ymdLong(startedOn(run))}</dd>
      <dt>완료</dt><dd>{run.doneAt ? ymdLong(run.doneAt) : '-'}</dd>
      <dt>걸린 날</dt><dd>{takenDays(run)}일</dd>
    </dl>
    <div className="row"><button className="btn ghost" onClick={onClose}>닫기</button><button className="btn" onClick={() => onRestart(plan)}>다시 시작</button></div>
  </section>)
}

function Modal({ label, onClose, children }: { label: string; onClose?: () => void; children: React.ReactNode }) {
  useEffect(() => { if (!onClose) return; const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }; addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [onClose])
  return (<><div className="tdscrim" onClick={onClose} /><div className="tdmodal" role="dialog" aria-modal="true" aria-label={label}>{children}</div></>)
}
