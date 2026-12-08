// 통독: 계획 고르기 · 오늘 읽을 곳 · 달력/목록 · 완독 · 유예 · 다시 시작
import { useEffect, useMemo, useRef, useState } from 'react'
import { loadPlans, minutes } from '../lib/planload'
import { pieces, rangeText, type Plan } from '../lib/plans.ts'
import { addDays, calDay, dateLabel, diffDays, isYMD, seoulToday, weekday, yearOf, type YMD } from '../lib/plandate.ts'
import { askGrace, dayState, planEnd, takenDays, todayDay, view, type DayState, type Run, type View } from '../lib/planlogic.ts'
import { currentRun, doneOf, ensureCalendarRun, history, keepGoing, runsOf, setDone, startRun, stop } from '../lib/planstore'

export type TdOpen = { plan: Plan; run: Run; day: number; listen: boolean }
export type TdFocus = { planId: string; day?: number; celebrate?: string }
type Props = { ver: number; toast: (m: string) => void; onOpen: (o: TdOpen) => void; focus: TdFocus | null; onFocusUsed: () => void }

const ymdLong = (s: YMD) => `${yearOf(s)}년 ${dateLabel(s)}`
const STATE: Record<DayState, { t: string; i: string }> = {
  done: { t: '완료', i: '✓' }, today: { t: '오늘', i: '●' }, late: { t: '밀림', i: '!' }, plan: { t: '예정', i: '' }, pre: { t: '참여 전', i: '' },
}
const viewOf = (plan: Plan, run: Run, today: YMD) => view(plan, run, doneOf(run.id), today)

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

  const open = (plan: Plan, run: Run, day: number, listen: boolean) => p.onOpen({ plan, run, day, listen })
  const mark = (plan: Plan, run: Run, day: number, on: boolean) => {
    if (setDone(plan, run, day, on, today)) setParty({ ...run, status: 'done', doneAt: today })
    else p.toast(on ? `${day}일차를 완료로 표시했어요` : `${day}일차 완료를 취소했어요`)
  }
  const plan = detail && plans.find(x => x.id === detail.id)

  // 유예기간까지 지난 통독이 있으면 먼저 물어봐요
  const graceV = plans.filter(x => x.ready && x.type === 'relative').map(x => { const r = currentRun(x, today); return r ? viewOf(x, r, today) : null })
    .find(v => v && askGrace(v) && !graceSkip.includes(v.run.id)) || null

  return (<div className="td">
    {party ? <Party run={party} plan={plans.find(x => x.id === party.planId)!} onClose={() => { setParty(null); setDetail(null) }}
      onRestart={pl => { setParty(null); setDetail(null); if (pl.type === 'calendar') { ensureCalendarRun(pl, today); p.toast('다시 시작했어요') } else setStarting(pl) }} />
      : plan ? <PlanDetail plan={plan} today={today} initDay={detail!.day} onBack={() => setDetail(null)} open={open} mark={mark} toast={p.toast}
        onRestart={pl => { setDetail(null); if (pl.type === 'relative') setStarting(pl) }} />
      : <Home plans={plans} today={today} open={open} onDetail={id => setDetail({ id })} onStart={setStarting}
        onRestart={pl => { if (pl.type === 'calendar') { ensureCalendarRun(pl, today); p.toast('다시 시작했어요') } else setStarting(pl) }} />}
    {starting && <StartDialog plan={starting} today={today} onClose={() => setStarting(null)} onStart={start => {
      const r = startRun(starting, start, today); setStarting(null)
      p.toast(start === today ? '오늘부터 1일차예요' : `${dateLabel(start)}부터 1일차예요`); setDetail({ id: r.planId })
    }} />}
    {graceV && !starting && !party && <Modal label="기간이 지났어요">
      <b>{graceV.plan.title}의 기간과 유예기간이 지났어요</b>
      <p>{ymdLong(graceV.end)}에 끝나는 계획이었어요. 지금까지 {graceV.pct}% 읽었어요.</p>
      <p>남은 곳을 이어서 읽거나, 새로 시작할 수 있어요. 새로 시작해도 지금 기록은 '지난 기록'에 남아요.</p>
      <div className="row">
        <button className="btn ghost" onClick={() => { keepGoing(graceV.run); setGraceSkip(s => [...s, graceV.run.id]) }}>이어서 읽기</button>
        <button className="btn" onClick={() => { stop(graceV.run, today); setStarting(graceV.plan) }}>새로 시작</button>
      </div>
    </Modal>}
  </div>)
}

// ---------- 통독 홈 ----------
function Home({ plans, today, open, onDetail, onStart, onRestart }: { plans: Plan[]; today: YMD; open: (pl: Plan, r: Run, d: number, listen: boolean) => void; onDetail: (id: string) => void; onStart: (pl: Plan) => void; onRestart: (pl: Plan) => void }) {
  const live = plans.filter(x => x.ready).map(x => { const r = currentRun(x, today); return r ? viewOf(x, r, today) : null })
    .filter((v): v is View => !!v && v.phase !== 'done' && v.phase !== 'before' && v.phase !== 'ended')
  const past = plans.flatMap(x => history(x, today).map(r => ({ plan: x, r })))
  return (<>
    {live.map(v => <TodayCard key={v.run.id} v={v} open={open} onDetail={onDetail} />)}
    <h2 className="tdh">통독 계획</h2>
    <div className="tdlist">{plans.map(pl => <PlanCard key={pl.id} plan={pl} today={today} open={open} onDetail={onDetail} onStart={onStart} onRestart={onRestart} />)}</div>
    {past.length > 0 && <>
      <h2 className="tdh">지난 기록</h2>
      <ul className="tdpast">{past.map(({ plan, r }) => {
        const v = viewOf(plan, r, today)
        return <li key={r.id}><b>{plan.title}{r.year ? ` · ${r.year}년` : ''}</b><span>{r.status === 'done' ? `완독 ✓ · ${r.start ? `${ymdLong(r.start)} 시작 · ` : ''}${ymdLong(r.doneAt!)} 완료 · ${takenDays(r)}일 걸림`
          : r.status === 'stopped' ? `중단 · ${v.pct}% 읽음 · ${ymdLong(r.stoppedAt!)}` : `${v.pct}% 읽음`}</span></li>
      })}</ul>
    </>}
  </>)
}

function TodayCard({ v, open, onDetail }: { v: View; open: (pl: Plan, r: Run, d: number, listen: boolean) => void; onDetail: (id: string) => void }) {
  const day = todayDay(v)
  if (!day) return (<section className="tdtoday catch"><small>{v.plan.title} · 오늘</small><b>오늘은 따라잡기 날이에요</b>
    <span>윤년 2월 29일은 읽을 분량이 없어요. {v.late.length ? '밀린 곳을 읽어 보세요.' : '쉬어 가도 괜찮아요.'}</span>
    {v.late.length > 0 && <div className="row"><button className="btn" onClick={() => open(v.plan, v.run, v.late[0], false)}>밀린 것부터 읽기</button></div>}</section>)
  const d = v.plan.days[day - 1], done = v.done.has(day)
  return (<section className={'tdtoday' + (done ? ' did' : '')}>
    <small>{v.plan.title} · {day}일차{v.phase === 'over' || v.phase === 'expired' ? ' · 기간 지남' : ` · ${dateLabel(v.dateOf(day))}`}</small>
    <b>{rangeText(d)}</b>
    <span>{done ? '✓ 오늘 분량을 다 읽었어요' : <>약 <Min d={d} />분 · {fmtCh(d.chapters)}</>}</span>
    <div className="row">
      <button className="btn ghost" onClick={() => onDetail(v.plan.id)}>달력</button>
      <button className="btn ghost" onClick={() => open(v.plan, v.run, day, true)}>듣기</button>
      <button className="btn" onClick={() => open(v.plan, v.run, day, false)}>읽기</button>
    </div>
    {v.late.length > 0 && <button className="tdlate" onClick={() => open(v.plan, v.run, v.late[0], false)}>! 밀린 날 {v.late.length}일 · 밀린 것부터 읽기 ›</button>}
  </section>)
}
const fmtCh = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(1)}장`
function Min({ d }: { d: Plan['days'][number] }) {
  const [m, setM] = useState<number | null>(null)
  useEffect(() => { let a = true; minutes(d, pieces(d)).then(x => a && setM(x)); return () => { a = false } }, [d])
  return <>{m ?? Math.round(d.chapters * 4)}</>
}

function PlanCard({ plan, today, open, onDetail, onStart, onRestart }: { plan: Plan; today: YMD; open: (pl: Plan, r: Run, d: number, listen: boolean) => void; onDetail: (id: string) => void; onStart: (pl: Plan) => void; onRestart: (pl: Plan) => void }) {
  const run = plan.ready ? currentRun(plan, today) : null
  const v = run ? viewOf(plan, run, today) : null
  const cal = plan.type === 'calendar'
  let st: string
  if (!plan.ready) st = '준비 중'
  else if (!v) st = cal ? '바로 읽기' : '시작 전'
  else if (v.phase === 'done') st = '완독 ✓'
  else if (v.phase === 'before') st = `시작 전 · ${dateLabel(v.dateOf(1))}에 1일차`
  else if (v.phase === 'over' || v.phase === 'expired') st = `기간 지남 · ${v.pct}% 읽음`
  else st = `진행 중 · ${v.today || '-'}일차 · ${v.pct}%`
  const tday = cal ? calDay(today) : 0   // 윤년 2/29는 0 (따라잡기 날)
  return (<section className={'tdcard' + (plan.ready ? '' : ' off')} aria-disabled={!plan.ready}>
    <div className="tdct"><b>{plan.title}</b><span className={'tdst' + (v?.phase === 'done' ? ' ok' : '')}>{st}</span></div>
    <div className="tdmeta">{plan.length}일{plan.ready ? ` · 하루 약 ${plan.perDay.toFixed(1)}장` : ''}{cal ? ' · 1월 1일~12월 31일' : ' · 시작한 날부터'}</div>
    <p>{plan.blurb}</p>
    {cal && plan.ready && !v && tday > 0 && <div className="tdmeta">오늘 읽을 곳: <b>{rangeText(plan.days[tday - 1])}</b></div>}
    {v && v.phase !== 'before' && <div className="tdbar" role="progressbar" aria-valuenow={v.pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${plan.title} 진행률`}><i style={{ width: v.pct + '%' }} /></div>}
    {plan.ready && <div className="row">
      {v && <button className="btn ghost" onClick={() => onDetail(plan.id)}>달력 보기</button>}
      {v?.phase === 'done' ? <button className="btn" onClick={() => onRestart(plan)}>다시 시작</button>
        : cal ? <>{!v && <button className="btn ghost" onClick={() => { ensureCalendarRun(plan, today); onDetail(plan.id) }}>달력 보기</button>}
            {tday > 0 && <button className="btn" onClick={() => open(plan, ensureCalendarRun(plan, today), tday, false)}>오늘 읽기</button>}</>
          : !v ? <button className="btn" onClick={() => onStart(plan)}>시작하기</button> : null}
    </div>}
  </section>)
}

// ---------- 시작 확인 ----------
function StartDialog({ plan, today, onClose, onStart }: { plan: Plan; today: YMD; onClose: () => void; onStart: (s: YMD) => void }) {
  const [s, setS] = useState(today)
  // 시작일은 오늘이 마지막 날이 되는 날부터 1년 뒤까지 (이미 끝난 일정으로는 시작하지 않아요)
  const min = addDays(today, -(plan.length - 1)), max = addDays(today, 365)
  const ok = isYMD(s) && s >= min && s <= max
  return (<Modal label={`${plan.title} 시작`} onClose={onClose}>
    <b>{plan.title}를 시작할까요?</b>
    <label className="tdfield">시작일 (1일차)<input type="date" value={s} min={min} max={max} onChange={e => setS(e.target.value)} /></label>
    {ok && <p>{ymdLong(s)}부터 {plan.length}일 동안 읽어요.<br />끝나는 날: <b>{ymdLong(planEnd(plan, s))}</b></p>}
    {!ok && isYMD(s) && <p className="tdnote">{dateLabel(min, false)}부터 {ymdLong(max)} 사이에서 골라 주세요.</p>}
    {ok && diffDays(today, s) < 0 && <p className="tdnote">지난 날로 시작하면 그 사이의 날은 '밀림'으로 표시돼요.</p>}
    <div className="row"><button className="btn ghost" onClick={onClose}>취소</button><button className="btn" disabled={!ok} onClick={() => onStart(s)}>시작</button></div>
  </Modal>)
}

// ---------- 달력 · 목록 ----------
function PlanDetail({ plan, today, initDay, onBack, open, mark, onRestart, toast }: { plan: Plan; today: YMD; initDay?: number; onBack: () => void; open: (pl: Plan, r: Run, d: number, listen: boolean) => void; mark: (pl: Plan, r: Run, d: number, on: boolean) => void; onRestart: (pl: Plan) => void; toast: (m: string) => void }) {
  const run = currentRun(plan, today) ?? (plan.type === 'calendar' ? ensureCalendarRun(plan, today) : null)
  const [list, setList] = useState(() => { try { return localStorage.getItem('md.tdList') === '1' } catch { return false } })
  const setListP = (x: boolean) => { setList(x); try { localStorage.setItem('md.tdList', x ? '1' : '') } catch { /* */ } }
  const v = run ? viewOf(plan, run, today) : null
  const first = v ? v.dateOf(1) : today, last = v ? v.end : today
  const startDay = initDay ?? (v ? (todayDay(v) || null) : null)
  const [sel, setSel] = useState<number | null>(startDay)
  const [ym, setYm] = useState(() => { const d = v && sel ? v.dateOf(sel) : today; const t = d < first ? first : d > last ? last : d; return t.slice(0, 7) })
  const [reset, setReset] = useState(0)
  if (!run || !v) return <><button className="tdback" onClick={onBack}>‹ 통독</button><p className="empty">아직 시작하지 않았어요.</p></>
  const due = Math.max(0, Math.min(v.today >= 1 ? v.today : v.past, plan.length) - v.join + 1)
  let dueDone = 0; for (let d = v.join; d < v.join + due; d++) if (v.done.has(d)) dueDone++
  return (<>
    <button className="tdback" onClick={onBack}>‹ 통독</button>
    <h2 className="tdtitle">{plan.title}{run.year ? <small> {run.year}년</small> : run.start ? <small> {dateLabel(run.start, false)} 시작</small> : null}</h2>
    <div className="tdstats">
      <div><b>{v.pct}%</b><span>진행률 ({v.done.size}/{plan.length}일)</span></div>
      <div><b>{v.streak}일</b><span>연속으로 읽음</span></div>
      <div className={v.late.length ? 'warn' : ''}><b>{v.late.length}일</b><span>밀린 날</span></div>
    </div>
    {plan.type === 'calendar' && v.join > 1 && <p className="tdnote">{dateLabel(run.joined, false)}부터 함께했어요. 그 뒤 읽을 날 {due}일 중 {dueDone}일 읽었어요. 그 전 날은 '참여 전'으로 보여요.</p>}
    {v.late.length > 0 && <button className="btn wide" onClick={() => open(plan, run, v.late[0], false)}>밀린 것부터 읽기 ({dateLabel(v.dateOf(v.late[0]), false)}부터)</button>}
    <div className="seg small tdtoggle" role="group" aria-label="보기 방식">
      <button aria-pressed={!list} onClick={() => setListP(false)}>달력</button>
      <button aria-pressed={list} onClick={() => setListP(true)}>목록</button>
    </div>
    {list ? <DayList v={v} sel={sel} onSel={setSel} />
      : <Month v={v} ym={ym} setYm={setYm} first={first} last={last} sel={sel} onSel={setSel} />}
    {sel !== null && sel >= 1 && sel <= plan.length && <DayPanel v={v} day={sel} open={(d, l) => open(plan, run, d, l)} mark={(d, on) => mark(plan, run, d, on)} onClose={() => setSel(null)} />}
    <Legend />
    <div className="tdfoot"><button className="linkbtn" onClick={() => setReset(1)}>처음부터 다시 하기</button></div>
    {reset === 1 && <Modal label="처음부터 다시 하기" onClose={() => setReset(0)}>
      <b>지금 통독을 멈추고 처음부터 다시 할까요?</b>
      <p>지금까지 {v.pct}% 읽었어요. 다시 시작하면 지금 통독은 끝나고, <b>되돌릴 수 없어요.</b></p>
      <p>읽은 기록은 지우지 않고 '지난 기록'에 '중단'으로 남겨 둬요.</p>
      <div className="row"><button className="btn ghost" onClick={() => setReset(0)}>취소</button><button className="btn" onClick={() => setReset(2)}>계속</button></div>
    </Modal>}
    {reset === 2 && <Modal label="한 번 더 확인" onClose={() => setReset(0)}>
      <b>정말 처음부터 다시 할까요?</b>
      <p>이 일은 되돌릴 수 없어요.</p>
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
    if (cal && day === 0) { cells.push(<div key={date} className="tdc catch" title="따라잡기 날"><span className="dn">{k + 1}</span><small>따라잡기</small></div>); continue }
    if (!inPlan) { cells.push(<div key={date} className="tdc out" aria-hidden="true"><span className="dn">{k + 1}</span></div>); continue }
    const st = dayState(v, day)
    cells.push(<button key={date} className={`tdc s-${st}` + (sel === day ? ' sel' : '')} onClick={() => onSel(day)}
      aria-label={`${dateLabel(date)} ${day}일차 ${rangeText(v.plan.days[day - 1])} ${STATE[st].t}`}>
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

function DayPanel({ v, day, open, mark, onClose }: { v: View; day: number; open: (d: number, listen: boolean) => void; mark: (d: number, on: boolean) => void; onClose: () => void }) {
  const d = v.plan.days[day - 1], st = dayState(v, day), done = st === 'done'
  return (<div className="tdday" role="region" aria-label={`${day}일차`}>
    <div className="tddh"><small>{day}일차 · {dateLabel(v.dateOf(day))} · <span className={`tag s-${st}`}>{STATE[st].i} {STATE[st].t}</span></small><button className="sclose2" aria-label="닫기" onClick={onClose}>✕</button></div>
    <b>{rangeText(d)}</b>
    <div className="row">
      <button className="btn ghost" aria-pressed={done} onClick={() => mark(day, !done)}>{done ? '✓ 완료 취소' : '완료로 표시'}</button>
      <button className="btn ghost" onClick={() => open(day, true)}>듣기</button>
      <button className="btn" onClick={() => open(day, false)}>읽기</button>
    </div>
  </div>)
}
const Legend = () => <div className="tdleg" aria-label="표시 설명">{(['done', 'today', 'late', 'plan'] as DayState[]).map(s => <span key={s} className={`tag s-${s}`}>{STATE[s].i || '○'} {STATE[s].t}</span>)}</div>

// ---------- 완독 ----------
function Party({ run, plan, onClose, onRestart }: { run: Run; plan: Plan; onClose: () => void; onRestart: (pl: Plan) => void }) {
  return (<section className="tdparty" role="status">
    <div className="big" aria-hidden="true">🎉</div>
    <b>{plan.title}를 완독했어요!</b>
    <dl>
      <dt>시작</dt><dd>{ymdLong(run.start ?? run.joined)}</dd>
      <dt>완료</dt><dd>{run.doneAt ? ymdLong(run.doneAt) : '-'}</dd>
      <dt>걸린 날</dt><dd>{takenDays(run)}일</dd>
    </dl>
    <p>성경 전체 1,189장을 다 읽었어요. 다시 처음부터 읽어 볼까요?</p>
    <div className="row"><button className="btn ghost" onClick={onClose}>닫기</button><button className="btn" onClick={() => onRestart(plan)}>다시 시작</button></div>
  </section>)
}

function Modal({ label, onClose, children }: { label: string; onClose?: () => void; children: React.ReactNode }) {
  useEffect(() => { if (!onClose) return; const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }; addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [onClose])
  return (<><div className="tdscrim" onClick={onClose} /><div className="tdmodal" role="dialog" aria-modal="true" aria-label={label}>{children}</div></>)
}
