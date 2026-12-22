// 암송 탭(모두)과 암송 확인(관리자, 그룹 탭 안)
import { useEffect, useState, useSyncExternalStore } from 'react'
import { BOOKS, loadBook, type BookData } from '../lib/bible'
import { idxOf } from '../lib/planload'
import { addDays, seoulToday, type YMD } from '../lib/plandate.ts'
import { loadVerses, memorized, mvRef, needSql, savedVerses, setMemorized, versesIn, weekLabel, weekOf, type MV } from '../lib/memory'
import { cloudReady, sb, syncState, syncSubscribe } from '../lib/sync'

const Tick = () => <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
function useBook(b: number) {
  const [bk, setBk] = useState<BookData | null>(null)
  useEffect(() => { let on = true; if (b) loadBook(b).then(x => { if (on) setBk(x) }, () => {}); return () => { on = false } }, [b])
  return bk?.no === b ? bk : null
}
function VerseText({ m }: { m: MV }) {
  const bk = useBook(m.b)
  return <span className="mtext">{bk ? versesIn(bk, m.c, m.v1, m.v2).map(v => v[2]).join(' ') : '…'}</span>
}

type Go = (b: number, c: number, vi: number) => void
export function MemoryPage({ ver: _ver, onGo, openAccount }: { ver: number; onGo: Go; openAccount: () => void }) {
  const uid = useSyncExternalStore(syncSubscribe, syncState).session?.user.id
  const [list, setList] = useState<MV[] | null>(savedVerses)
  const [err, setErr] = useState(false), [retry, setRetry] = useState(0)
  useEffect(() => {
    if (!uid) return
    let on = true; setErr(false)
    loadVerses().then(l => { if (on) setList(l) }, e => { if (!on) return; if (e.message === 'sql') setList([]); else setErr(true) })
    return () => { on = false }
  }, [uid, retry])
  if (!cloudReady || !uid) return (<><p className="empty">로그인하면 이번 주 암송 말씀을 볼 수 있어요.</p>
    {cloudReady && <div className="row"><button className="btn" onClick={openAccount}>로그인하고 시작하기</button></div>}</>)
  if (!list) return err
    ? <><p className="empty">불러오지 못했어요. 인터넷 연결을 확인해 주세요.</p><div className="row"><button className="btn" onClick={() => setRetry(r => r + 1)}>다시 시도</button></div></>
    : <p className="empty">불러오는 중…</p>
  const week = weekOf(seoulToday()), now = list.find(m => m.week === week), past = list.filter(m => m.week < week)
  const go = (m: MV) => loadBook(m.b).then(bk => onGo(m.b, m.c, idxOf(bk.chapters[m.c - 1], m.v1)), () => onGo(m.b, m.c, m.v1 - 1))
  return (<div className="mempage">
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
  </div>)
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
