// 암송 탭(모두): 이번 주 암송 · 분기 암송 구절 · 서술 대회 준비. 관리자(그룹 탭 안): 암송 확인 · 분기 암송 구절 정하기
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { BOOKS, loadBook, type BookData } from '../lib/bible'
import { idxOf } from '../lib/planload'
import { addDays, seoulToday, type YMD } from '../lib/plandate.ts'
import { loadQuarters, loadVerses, memorized, mvRef, needSql, quizResult, savedQuarters, savedVerses, saveQuiz, setMemorized, versesIn, weekLabel, weekOf, type MV } from '../lib/memory'
import { cloudReady, sb, syncState, syncSubscribe } from '../lib/sync'
import { moveQuarter, parseRefs, pickQuarter, quarterLabel, quarterOf, refKey, refText, type Quarters, type Ref4 } from '../lib/quarter'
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
const Big = ({ ic, t, s, on }: { ic: React.ReactNode; t: string; s?: string; on: () => void }) => <button className="bigbtn" onClick={on}>{ic}<span><b>{t}</b>{s && <small>{s}</small>}</span><i aria-hidden="true">›</i></button>
type View = 'home' | 'week' | 'list' | 'quiz'
/** start = 'week': 암송 알림에서 왔으면 이번 주 말씀부터 */
export function MemoryPage({ ver: _ver, onGo, openAccount, start, onStarted }: { ver: number; onGo: Go; openAccount: () => void; start?: boolean; onStarted: () => void }) {
  const uid = useSyncExternalStore(syncSubscribe, syncState).session?.user.id
  const [view, setView] = useState<View>(start ? 'week' : 'home')
  useEffect(() => { if (start) { setView('week'); onStarted() } }, [start])
  const [qs, setQs] = useState<Quarters>(savedQuarters), [sel, setSel] = useState<string>()
  useEffect(() => {
    if (!uid) return
    let on = true; loadQuarters().then(x => { if (on) setQs(x) }, () => {}); return () => { on = false }   // 못 받으면 기기에 있는 것으로
  }, [uid])
  const top = useRef<HTMLDivElement>(null), first = useRef(true)
  useEffect(() => { if (first.current) { first.current = false; return } const b = top.current?.closest('.sbody'); if (b) b.scrollTop = 0; else scrollTo(0, 0) }, [view])
  if (!cloudReady || !uid) return (<><p className="empty">로그인하면 암송 말씀을 볼 수 있어요.</p>
    {cloudReady && <div className="row"><button className="btn" onClick={openAccount}>로그인하고 시작하기</button></div>}</>)
  const has = Object.keys(qs).filter(k => qs[k].length).sort(), now = quarterOf(seoulToday()), main = pickQuarter(qs, now)
  const q = sel && has.includes(sel) ? sel : main, list = q ? qs[q] : [], at = q ? has.indexOf(q) : -1
  const back = <button className="backbtn" onClick={() => setView('home')}><IcLeft size={22} />뒤로</button>
  const nav = has.length > 1 ? <div className="daynav"><button className="chip" aria-label="앞 분기" disabled={at <= 0} onClick={() => setSel(has[at - 1])}>‹</button><b>{quarterLabel(q!)}</b><button className="chip" aria-label="다음 분기" disabled={at >= has.length - 1} onClick={() => setSel(has[at + 1])}>›</button></div> : null
  return (<div className="mempage" ref={top}>
    {view === 'home' ? <div className="bigbtns">
      <Big ic={<IcMemory size={40} />} t="이번 주 암송" on={() => setView('week')} />
      <Big ic={<Ic d={LIST} />} t={`${quarterLabel(main ?? now)} 암송 구절`} s={main ? `${qs[main].length}구절` : undefined} on={() => { setSel(undefined); setView('list') }} />
      <Big ic={<Ic d={CARDS} />} t="서술 대회 준비하기" s="카드로 외우고 써 봐요" on={() => { setSel(undefined); setView('quiz') }} />
    </div> : <>{back}
      {view === 'week' ? <WeekVerse onGo={onGo} />
        : !q ? <p className="empty">암송 구절이 아직 없어요.</p>
        : view === 'list' ? <><h2 className="gname">{has.length > 1 ? '암송 구절' : `${quarterLabel(q)} 암송 구절`}</h2>{nav}<QuarterList list={list} onGo={onGo} /></>
        : <QuizStart key={q} q={q} list={list} nav={nav} />}
    </>}
  </div>)
}

const goVerse = (onGo: Go, b: number, c: number, v: number) => loadBook(b).then(bk => onGo(b, c, idxOf(bk.chapters[c - 1], v)), () => onGo(b, c, v - 1))
function QuarterList({ list, onGo }: { list: Ref4[]; onGo?: Go }) {
  return <ol className="qlist">{list.map(r => { const m = { b: r[0], c: r[1], v1: r[2], v2: r[3] }, body = <><b>{refText(r)}</b><VerseText m={m} /></>
    return <li key={refKey(r)}>{onGo ? <button className="memgo" onClick={() => goVerse(onGo, r[0], r[1], r[2])}>{body}</button> : <div className="memgo">{body}</div>}</li> })}</ol>
}

/** 서술 대회 준비하기: 무엇을(전체·틀린 것) 어떻게(쓰기·외우기) 풀지 골라요 */
function QuizStart({ q, list, nav }: { q: string; list: Ref4[]; nav: React.ReactNode }) {
  const r = quizResult(q), wrong = list.filter(x => r[refKey(x)] === 0)
  const [only, setOnly] = useState(false), [run, setRun] = useState<{ mode: QuizMode; cards: Ref4[] } | null>(null)
  const w = only && !!wrong.length, go = (mode: QuizMode) => setRun({ mode, cards: w ? wrong : list })
  return (<><h2 className="gname">서술 대회 준비하기</h2>{nav}
    <div className="seg qzseg"><button aria-pressed={!w} onClick={() => setOnly(false)}>전체 {list.length}</button><button aria-pressed={w} disabled={!wrong.length} onClick={() => setOnly(true)}>틀린 것 {wrong.length}</button></div>
    <div className="bigbtns">
      <Big ic={<Ic d={PEN} />} t="필사 방식" s="외운 말씀을 직접 쓰면 틀린 글자를 알려 줘요" on={() => go('write')} />
      <Big ic={<Ic d={HEAD} />} t="외우기 방식" s="머릿속으로 외우고 정답을 확인해요" on={() => go('recall')} />
    </div>
    {run && <Quiz cards={run.cards} mode={run.mode} onGrade={(k, ok) => saveQuiz(q, k, ok)} onClose={() => setRun(null)} />}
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
    {!!(now || past.length) && <p className="memnote">체크하면 관리자가 볼 수 있어요.</p>}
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
    <div className="daynav"><button className="chip" onClick={() => move(-1)} aria-label="지난주">‹</button><b>{week === cur ? '이번 주 · ' : ''}{weekLabel(week)}</b><button className="chip" onClick={() => move(1)} aria-label="다음 주">›</button></div>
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

/** 관리자: 분기마다 암송 구절을 정해요. 멤버의 암송 탭에 바로 나와요 */
export function QuarterEdit({ toast }: { toast: (m: string) => void }) {
  const [q, setQ] = useState(quarterOf(seoulToday()))
  const [qs, setQs] = useState<Quarters | null>(null), [err, setErr] = useState(''), [n, setN] = useState(0)
  const [text, setText] = useState<string | null>(null), [busy, setBusy] = useState(false)
  useEffect(() => { let on = true; setErr(''); loadQuarters().then(x => { if (on) setQs(x) }, e => { if (on) setErr(e.message) }); return () => { on = false } }, [n])
  const list = qs?.[q] ?? [], { refs, bad } = useMemo(() => parseRefs(text ?? ''), [text])
  // 성경에 정말 있는 절인지 봐요
  const [none, setNone] = useState<string[] | null>([])
  useEffect(() => {
    let on = true; setNone(null)
    Promise.all(refs.map(async r => { const bk = await loadBook(r[0]), has = (v: number) => versesIn(bk, r[1], v, v).length > 0; return has(r[2]) && has(r[3]) ? '' : refText(r) }))
      .then(l => { if (on) setNone(l.filter(Boolean)) }, () => { if (on) setNone([]) })
    return () => { on = false }
  }, [refs])
  const move = (d: number) => { setText(null); setQ(moveQuarter(q, d)) }
  const save = async () => {
    setBusy(true)
    const { error } = await sb!.rpc('set_memory_quarter', { p_q: q, p_list: refs })
    setBusy(false)
    if (error) { toast(needSql(error) ? '서버 설정(SQL)을 먼저 해 주세요' : '저장하지 못했어요'); return }
    setQs(x => ({ ...x, [q]: refs })); setText(null); toast(refs.length ? '암송 구절을 정했어요' : '암송 구절을 지웠어요'); setN(x => x + 1)
  }
  const wrong = [...bad, ...(none ?? []).map(x => `${x} (없는 절)`)]
  return (<>
    <div className="daynav"><button className="chip" onClick={() => move(-1)} aria-label="앞 분기">‹</button><b>{quarterLabel(q)}</b><button className="chip" onClick={() => move(1)} aria-label="다음 분기">›</button></div>
    {err && !qs ? <p className="empty">{err === 'sql' ? '서버 설정(SQL)을 먼저 해 주세요.' : <>불러오지 못했어요. 인터넷 연결을 확인해 주세요. <button className="linkbtn" onClick={() => setN(x => x + 1)}>다시 시도</button></>}</p>
      : !qs ? <p className="empty">불러오는 중…</p>
      : text !== null ? <div className="card qedit">
        <label htmlFor="qedit">한 줄에 하나씩 적어 주세요. 책 이름과 장:절만 있으면 돼요.</label>
        <textarea id="qedit" rows={9} value={text} placeholder={'요한복음 15:5\n빌립보서 4:6-7'} onChange={e => setText(e.target.value)} />
        {!!wrong.length && <p className="qbad" role="alert">알아보지 못했어요: {wrong.join(', ')}</p>}
        <div className="row"><button className="btn ghost" onClick={() => setText(null)}>취소</button><button className="btn" disabled={busy || !!wrong.length || !none || (!refs.length && (!list.length || !!text.trim()))} onClick={save}>{refs.length ? `${refs.length}구절 정하기` : '모두 지우기'}</button></div>
        <QuarterList list={refs} />
      </div>
      : <><div className="row"><button className={list.length ? 'btn ghost' : 'btn'} onClick={() => setText(list.map(refText).join('\n'))}>{list.length ? '바꾸기' : '구절 정하기'}</button></div>
        {list.length ? <QuarterList list={list} /> : <p className="empty">정한 구절이 없어요.</p>}</>}
  </>)
}
