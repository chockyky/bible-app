// 암송 탭(모두): 이번 주 암송 · 분기 암송 구절 · 서술 대회 준비. 관리자(그룹 탭 안): 암송 확인
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { BOOKS, loadBook, type BookData } from '../lib/bible'
import { idxOf } from '../lib/planload'
import { addDays, seoulToday, type YMD } from '../lib/plandate.ts'
import { loadQuarters, loadVerses, memorized, mvRef, needSql, quizResult, savedQuarters, savedVerses, saveQuiz, setMemorized, versesIn, weekLabel, weekOf, type MV } from '../lib/memory'
import { cloudReady, sb, syncState, syncSubscribe } from '../lib/sync'
import { contestTitle, quarterLabel, quarterOf, refKey, refText, withWeeks, type Quarters, type Ref4 } from '../lib/quarter'
import { IcLeft, IcMemory } from './Icons'
import { Quiz, type QuizMode } from './Quiz'

const Tick = () => <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
function useBook(b: number) {
  const [bk, setBk] = useState<BookData | null>(null)
  useEffect(() => { let on = true; if (b) loadBook(b).then(x => { if (on) setBk(x) }, () => {}); return () => { on = false } }, [b])
  return bk?.no === b ? bk : null
}
function VerseText({ m }: { m: Omit<MV, 'week'> }) {
  const bk = useBook(m.b)
  return <span className="mtext">{bk ? versesIn(bk, m.c, m.v1, m.v2).map(v => v[2]).join(' ') : '…'}</span>
}

type Go = (b: number, c: number, vi: number) => void
const Ic = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
const LIST = 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01', CARDS = 'M8 4h11a1.5 1.5 0 0 1 1.5 1.5V14A1.5 1.5 0 0 1 19 15.5H8A1.5 1.5 0 0 1 6.5 14V5.5A1.5 1.5 0 0 1 8 4zM3.5 8v9.5A2 2 0 0 0 5.5 19.5H17', PEN = 'M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19zM14 7l3 3', HEAD = 'M4 5h16v11H9l-5 4zM8.5 10.5l2.3 2.2 4.7-4.5'
/** 길면 '26년도 3/3분기' 뒤에서만 줄을 바꿔요 (아이폰은 묶지 않으면 빗금 뒤에서 바꿔요) */
const Title = ({ t }: { t: string }) => { const m = /^(.*?분기) (.+)$/.exec(t); return m ? <><span className="nw">{m[1]}</span> <span className="nw">{m[2]}</span></> : <span className="nw">{t}</span> }
const Big = ({ ic, t, on }: { ic: React.ReactNode; t: string; on: () => void }) => <button className="bigbtn" onClick={on}>{ic}<span><b><Title t={t} /></b></span><i aria-hidden="true">›</i></button>
type View = 'home' | 'week' | 'list' | 'quiz'
/** start = 'week': 암송 알림에서 왔으면 이번 주 말씀부터 */
export function MemoryPage({ ver: _ver, onGo, openAccount, start, onStarted }: { ver: number; onGo: Go; openAccount: () => void; start?: boolean; onStarted: () => void }) {
  const uid = useSyncExternalStore(syncSubscribe, syncState).session?.user.id
  const [view, setView] = useState<View>(start ? 'week' : 'home')
  useEffect(() => { if (start) { setView('week'); onStarted() } }, [start])
  const [base, setBase] = useState<Quarters>(savedQuarters), [weeks, setWeeks] = useState<MV[]>(() => savedVerses() ?? []), [sel, setSel] = useState<string>(), [, wake] = useState(0)
  useEffect(() => {
    if (!uid) return
    let on = true   // 못 받으면 기기에 있는 것으로
    const get = () => { loadQuarters().then(x => { if (on) setBase(x) }, () => {}); loadVerses().then(x => { if (on) setWeeks(x) }, () => {}) }
    const back = () => { if (!document.hidden) { wake(n => n + 1); get() } }   // 켜 둔 채 날이 바뀌어도 새 분기·새 주로
    get(); document.addEventListener('visibilitychange', back)
    return () => { on = false; document.removeEventListener('visibilitychange', back) }
  }, [uid])
  const top = useRef<HTMLDivElement>(null), first = useRef(true)
  useEffect(() => { if (first.current) { first.current = false; return } const b = top.current?.closest('.sbody'); if (b) b.scrollTop = 0; else scrollTo(0, 0) }, [view])
  if (!cloudReady || !uid) return (<><p className="empty">로그인하면 암송 말씀을 볼 수 있어요.</p>
    {cloudReady && <div className="row"><button className="btn" onClick={openAccount}>로그인하고 시작하기</button></div>}</>)
  // 분기 구절 = 관리자가 정한 구절 + 주마다 정한 말씀. 날짜에 따라 저절로 이번 분기가 나와요 (새 분기 첫 일요일에 바뀜: 이번 주 말씀과 늘 같은 분기)
  const today = seoulToday(), now = quarterOf(weekOf(today)), qs = withWeeks(base, weeks, weekOf(today))
  const has = Object.keys(qs).filter(k => qs[k].length || k === now).concat(qs[now] ? [] : now).sort()
  const q = sel && has.includes(sel) ? sel : now, list = qs[q] ?? [], at = has.indexOf(q)
  const back = <button className="backbtn" onClick={() => setView('home')}><IcLeft size={22} />뒤로</button>
  const nav = has.length > 1 ? <div className="daynav"><button className="chip" aria-label="앞 분기" disabled={at <= 0} onClick={() => setSel(has[at - 1])}>‹</button><b><Title t={quarterLabel(q)} /></b><button className="chip" aria-label="다음 분기" disabled={at >= has.length - 1} onClick={() => setSel(has[at + 1])}>›</button></div> : null
  return (<div className="mempage" ref={top}>
    {view === 'home' ? <div className="bigbtns">
      <Big ic={<IcMemory size={40} />} t="이번 주 암송" on={() => setView('week')} />
      <Big ic={<Ic d={LIST} />} t={`${quarterLabel(now)} 암송 구절`} on={() => { setSel(undefined); setView('list') }} />
      <Big ic={<Ic d={CARDS} />} t={contestTitle(now)} on={() => { setSel(undefined); setView('quiz') }} />
    </div> : <>{back}
      {view === 'week' ? <WeekVerse onGo={onGo} />
        : view === 'list' ? <><h2 className="gname"><Title t={has.length > 1 ? '암송 구절' : `${quarterLabel(q)} 암송 구절`} /></h2>{nav}{list.length ? <QuarterList list={list} onGo={onGo} /> : <p className="empty">암송 구절이 아직 없어요.</p>}</>
        : <QuizStart key={q} q={q} list={list} nav={nav} />}
    </>}
  </div>)
}

const goVerse = (onGo: Go, b: number, c: number, v: number) => loadBook(b).then(bk => onGo(b, c, idxOf(bk.chapters[c - 1], v)), () => onGo(b, c, v - 1))
function QuarterList({ list, onGo }: { list: Ref4[]; onGo: Go }) {
  return <ol className="qlist">{list.map(r => { const m = { b: r[0], c: r[1], v1: r[2], v2: r[3] }
    return <li key={refKey(r)}><button className="memgo" onClick={() => goVerse(onGo, r[0], r[1], r[2])}><b>{refText(r)}</b><VerseText m={m} /></button></li> })}</ol>
}

/** 외우기 카드를 화면기억법(뜻 단위로 끊은 한 장면)으로 볼지: 앱을 만든 사람 계정만. 인터넷이 없어도 되게 기기에 적어 둬요 */
function usePicture() {
  const uid = syncState().session?.user.id, [on, setOn] = useState(() => { try { return !!uid && localStorage.getItem('md.pic') === uid } catch { return false } })
  useEffect(() => {
    if (!uid) return
    let live = true
    sb!.from('profiles').select('role').eq('id', uid).maybeSingle().then(({ data }) => {
      if (!live || !data) return
      const y = (data as { role: string }).role === 'super'; setOn(y)
      try { if (y) localStorage.setItem('md.pic', uid); else localStorage.removeItem('md.pic') } catch { /* */ }
    })
    return () => { live = false }
  }, [uid])
  return on
}
/** 서술 대회 준비하기: 무엇을(전체·틀린 것) 어떻게(쓰기·외우기) 풀지 골라요 */
function QuizStart({ q, list, nav }: { q: string; list: Ref4[]; nav: React.ReactNode }) {
  const pic = usePicture(), r = quizResult(q), wrong = list.filter(x => r[refKey(x)] === 0)
  const [only, setOnly] = useState(false), [run, setRun] = useState<{ mode: QuizMode; cards: Ref4[] } | null>(null)
  const w = only && !!wrong.length, go = (mode: QuizMode) => setRun({ mode, cards: w ? wrong : list })
  if (!list.length) return <><h2 className="gname"><Title t={contestTitle(q)} /></h2>{nav}<p className="empty">암송 구절이 아직 없어요.</p></>
  return (<><h2 className="gname"><Title t={contestTitle(q)} /></h2>{nav}
    <div className="seg qzseg"><button aria-pressed={!w} onClick={() => setOnly(false)}>전체 {list.length}</button><button aria-pressed={w} disabled={!wrong.length} onClick={() => setOnly(true)}>틀린 것 {wrong.length}</button></div>
    <div className="bigbtns">
      <Big ic={<Ic d={PEN} />} t="필사 방식" on={() => go('write')} />
      <Big ic={<Ic d={HEAD} />} t="외우기 방식" on={() => go('recall')} />
    </div>
    {run && <Quiz cards={run.cards} mode={run.mode} pic={pic} onGrade={(k, ok) => saveQuiz(q, k, ok)} onClose={() => setRun(null)} />}
  </>)
}

/** 이번 주 암송 */
function WeekVerse({ onGo }: { onGo: Go }) {
  const [list, setList] = useState<MV[] | null>(savedVerses)
  const [err, setErr] = useState(false), [retry, setRetry] = useState(0)
  useEffect(() => {
    let on = true; setErr(false)
    loadVerses().then(l => { if (on) setList(l) }, e => { if (!on) return; if (e.message === 'sql') setList([]); else setErr(true) })
    return () => { on = false }
  }, [retry])
  if (!list) return err
    ? <><p className="empty">불러오지 못했어요. 인터넷 연결을 확인해 주세요.</p><div className="row"><button className="btn" onClick={() => setRetry(r => r + 1)}>다시 시도</button></div></>
    : <p className="empty">불러오는 중…</p>
  const week = weekOf(seoulToday()), now = list.find(m => m.week === week), past = list.filter(m => m.week < week)
  const go = (m: MV) => goVerse(onGo, m.b, m.c, m.v1)
  return (<>
    <div className="ref">이번 주 · {weekLabel(week)}</div>
    {now ? <div className="card memnow">
      <button className="memgo" onClick={() => go(now)}><b>{mvRef(now)}</b><VerseText m={now} /><i>본문 보기 ›</i></button>
      <button className="memok" aria-pressed={memorized(now)} onClick={() => setMemorized(now, !memorized(now))}><span className="mbox">{memorized(now) && <Tick />}</span>외웠어요</button>
    </div> : <p className="empty">이번 주 암송 말씀이 아직 없어요.</p>}
    {!!past.length && <><div className="sub">지난 말씀</div>
      <div className="mempast">{past.map(m => <div key={m.week} className="memrow">
        <button className="memchk" aria-pressed={memorized(m)} aria-label={`${mvRef(m)} 외웠어요`} onClick={() => setMemorized(m, !memorized(m))}><span className="mbox">{memorized(m) && <Tick />}</span></button>
        <button className="memgo" onClick={() => go(m)}><b>{mvRef(m)}</b><VerseText m={m} /></button>
      </div>)}</div></>}
  </>)
}

const AWAY = 5 * 60e3   // 잠깐 다른 앱을 보고 온 것은 '다시 들어온 것'으로 치지 않아요
/** 앱에 들어올 때마다: 이번 주 말씀을 아직 외웠다고 체크하지 않았으면 물어봐요 */
export function MemoryNag({ ver: _ver, hold, onGo }: { ver: number; hold: boolean; onGo: () => void }) {
  const st = useSyncExternalStore(syncSubscribe, syncState), uid = st.session?.user.id
  const [at, setAt] = useState(0)   // 들어온 때 (0 = 앱을 새로 엶)
  const [later, setLater] = useState(false), [list, setList] = useState<MV[] | null>(null)
  const [slow, setSlow] = useState(false)   // 서버가 늦거나 인터넷이 없으면 기기에 있는 것으로 물어요
  useEffect(() => {
    let left = 0
    const f = () => { if (document.hidden) left = Date.now(); else if (left && Date.now() - left >= AWAY) { setAt(Date.now()); setLater(false) } }
    document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f)
  }, [])
  useEffect(() => {
    setList(null); setSlow(false); if (!uid) return
    let on = true; const t = window.setTimeout(() => setSlow(true), 4000)
    loadVerses().then(l => { if (on) setList(l) }, e => { if (on) setList(e.message === 'sql' ? [] : savedVerses()) })
    return () => { on = false; clearTimeout(t) }
  }, [uid, at])
  // 다른 기기에서 이미 체크했을 수 있어서, 동기화가 끝난 뒤에(또는 4초 뒤에) 물어요
  const synced = st.lastSync > at || st.status === 'error' || slow
  const m = uid && synced && (list ?? (slow ? savedVerses() : null))?.find(x => x.week === weekOf(seoulToday()))
  if (!m || later || hold || memorized(m)) return null
  return (<>
    <div className="fscrim" onClick={() => setLater(true)} />
    <div className="nag card" role="dialog" aria-modal="true" aria-label="이번 주 암송">
      <b>이번 주 말씀을 암송하시겠어요?</b>
      <span>{mvRef(m)}</span>
      <div className="row"><button className="btn ghost" onClick={() => setLater(true)}>나중에</button><button className="btn" onClick={() => { setLater(true); onGo() }}>암송하기</button></div>
    </div>
  </>)
}

/** 관리자: 그 주 말씀을 정하고, 누가 외웠는지 봐요 */
export function MemoryCheck({ members, toast }: { members: { id: string; nickname: string }[]; toast: (m: string) => void }) {
  const cur = weekOf(seoulToday())
  const [week, setWeek] = useState<YMD>(cur)
  const [list, setList] = useState<MV[] | null>(null)
  const [done, setDone] = useState<Set<string> | null>(null)
  const [err, setErr] = useState(''), [edit, setEdit] = useState(false), [n, setN] = useState(0)
  useEffect(() => {
    let on = true; setErr('')
    loadVerses().then(l => { if (on) setList(l) }, e => { if (on) setErr(e.message) })
    return () => { on = false }
  }, [n])
  const m = list?.find(x => x.week === week), id = m ? `${m.week} ${mvRef(m)}` : ''
  useEffect(() => {
    setDone(null)
    if (!id) return
    let on = true
    sb!.rpc('memory_checks', { p_week: week }).then(({ data, error }) => { if (!on) return; if (error) setErr(error.message); else setDone(new Set((data as { user_id: string }[]).map(r => r.user_id))) })
    return () => { on = false }
  }, [id, n])
  const move = (d: number) => { setEdit(false); setWeek(addDays(week, d * 7)) }
  const call = async (fn: string, args: object, ok: string) => {
    const { error } = await sb!.rpc(fn, args)
    if (error) { toast(needSql(error) ? '서버 설정(SQL)을 먼저 해 주세요' : '저장하지 못했어요'); return }
    toast(ok); setEdit(false); setN(x => x + 1)
  }
  const ok = members.filter(x => done?.has(x.id)), not = members.filter(x => !done?.has(x.id))
  return (<>
    <div className="daynav"><button className="chip" onClick={() => move(-1)} aria-label="지난주">‹</button><b>{week === cur && <><span className="nw">이번 주 ·</span>{' '}</>}<span className="nw">{weekLabel(week)}</span></b><button className="chip" onClick={() => move(1)} aria-label="다음 주">›</button></div>
    {err ? <p className="empty">{err === 'sql' ? '서버 설정(SQL)을 먼저 해 주세요.' : <>불러오지 못했어요. 인터넷 연결을 확인해 주세요. <button className="linkbtn" onClick={() => setN(x => x + 1)}>다시 시도</button></>}</p>
      : !list ? <p className="empty">불러오는 중…</p>
      : edit ? <VerseForm key={week} init={m} warn={!!ok.length} onCancel={() => setEdit(false)}
          onSave={v => call('set_memory', { p_week: week, p_b: v.b, p_c: v.c, p_v1: v.v1, p_v2: v.v2 }, '암송 말씀을 정했어요')}
          onRemove={() => call('remove_memory', { p_week: week }, '암송 말씀을 지웠어요')} />
      : !m ? <><p className="empty">정한 말씀이 없어요.</p><div className="row"><button className="btn" onClick={() => setEdit(true)}>말씀 정하기</button></div></>
      : <>
        <div className="card memset"><div><b>{mvRef(m)}</b><VerseText m={m} /></div><button className="linkbtn" onClick={() => setEdit(true)}>바꾸기</button></div>
        {week <= cur && (!done ? <p className="empty">불러오는 중…</p> : <>
          <div className="sub">외운 멤버 {ok.length}명 / {members.length}명</div>
          <ul className="memwho">{[...ok, ...not].map(x => <li key={x.id} className={done.has(x.id) ? 'on' : ''}><b>{x.nickname}</b>{done.has(x.id) ? <span><Tick />외웠어요</span> : <span>아직</span>}</li>)}</ul>
        </>)}
      </>}
  </>)
}

function VerseForm({ init, warn, onSave, onRemove, onCancel }: { init?: MV; warn: boolean; onSave: (v: Omit<MV, 'week'>) => Promise<void>; onRemove: () => Promise<void>; onCancel: () => void }) {
  const [b, setB] = useState(init?.b ?? 0), [c, setC] = useState(init?.c ?? 1), [v1, setV1] = useState(init?.v1 ?? 1), [v2, setV2] = useState(init?.v2 ?? 1)
  const [busy, setBusy] = useState(false)
  const bk = useBook(b), vs = bk?.chapters[c - 1] ?? []
  const run = (f: () => Promise<void>) => { setBusy(true); f().finally(() => setBusy(false)) }
  const opts = (from: number) => vs.filter(v => (v[1] || v[0]) >= from).map(v => <option key={v[0]} value={v[0]}>{v[0]}절</option>)
  return (<form className="card memform" onSubmit={e => { e.preventDefault(); run(() => onSave({ b, c, v1, v2 })) }}>
    <div className="memsel">
      <select aria-label="책" value={b} onChange={e => { setB(+e.target.value); setC(1); setV1(1); setV2(1) }}>
        <option value={0} disabled>책 고르기</option>
        {([['구약', BOOKS.slice(0, 39)], ['신약', BOOKS.slice(39)]] as const).map(([t, l]) => <optgroup key={t} label={t}>{l.map(x => <option key={x.no} value={x.no}>{x.name}</option>)}</optgroup>)}
      </select>
      {!!b && <select aria-label="장" value={c} onChange={e => { setC(+e.target.value); setV1(1); setV2(1) }}>{Array.from({ length: BOOKS[b - 1].chapters }, (_, i) => <option key={i} value={i + 1}>{i + 1}{b === 19 ? '편' : '장'}</option>)}</select>}
      {!!vs.length && <span className="memvs"><select aria-label="시작 절" value={v1} onChange={e => { const x = +e.target.value; setV1(x); setV2(x) }}>{opts(1)}</select>부터
        <select aria-label="끝 절" value={v2} onChange={e => setV2(+e.target.value)}>{opts(v1)}</select>까지</span>}
    </div>
    {bk && <p className="mtext">{versesIn(bk, c, v1, v2).map(v => v[2]).join(' ')}</p>}
    {warn && <p className="memnote">말씀을 바꾸면 이미 외운 멤버도 다시 체크해야 해요.</p>}
    <div className="row">{init && <button type="button" className="linkbtn danger" disabled={busy} onClick={() => run(onRemove)}>지우기</button>}
      <button type="button" className="btn ghost" onClick={onCancel}>취소</button><button className="btn" disabled={busy || !vs.length}>정하기</button></div>
  </form>)
}
