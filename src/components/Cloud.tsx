// 로그인·가입(이름만), 내 정보, 학장교회 그룹(오늘 읽은 성도 · 성도별 진도)
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { changePin, cloudReady, loginNames, loginOf, sb, signIn, signInEmail, signOut, signUpName, syncState, syncSubscribe } from '../lib/sync'
import { Sheet, chapterRanges, dayLabel, span } from './Sheets'
import { tut } from '../lib/tut'
import { saveSettings, settings, type Log } from '../lib/model'
import { BOOKS } from '../data/books'
import { ALL_CH, NT_CH, OT, OT_CH, loginPrefix, myProgress, pct, progressFrom, sum, type Progress } from '../lib/church'
import { audioStats, clearAudio } from '../lib/audioCache'

export const useSync = () => useSyncExternalStore(syncSubscribe, syncState)

/** 가입(이름만) · 로그인(이름 + 숫자 4자리). 처음 화면과 내 정보에서 같이 써요. */
export function AuthForms({ toast, onDone, start = 'join' }: { toast: (m: string) => void; onDone?: (joined: boolean) => void; start?: 'login' | 'join' }) {
  const [tab, setTab] = useState<'login' | 'join'>(start)
  const [name, setName] = useState(''), [pin, setPin] = useState(''), [busy, setBusy] = useState(false)
  const [ids, setIds] = useState<string[] | null>(null), [pick, setPick] = useState('')
  const [byEmail, setByEmail] = useState(false), [email, setEmail] = useState(''), [pw, setPw] = useState('')
  const nm = name.trim()
  const onName = (v: string) => { setName(v); setIds(null); setPick('') }
  const join = async (e: React.FormEvent) => {
    e.preventDefault(); if (nm.length < 2) { toast('이름을 넣어 주세요'); return }
    setBusy(true)
    try { const id = await signUpName(nm, loginPrefix(nm)); toast(`${nm}님, 환영해요! 비밀번호는 0000이에요 (아이디 ${id})`); onDone?.(true) } catch (er: any) { toast(er.message) }
    setBusy(false)
  }
  const login = async (e: React.FormEvent) => {
    e.preventDefault(); if (!nm) { toast('이름을 넣어 주세요'); return }
    if (!/^\d{4}$/.test(pin)) { toast('비밀번호 숫자 4자리를 넣어 주세요'); return }
    setBusy(true)
    try {
      let id = pick
      if (!id) {
        const list = await loginNames(nm)
        if (!list.length) throw new Error('그 이름으로 가입한 분이 없어요. 처음이면 가입해 주세요')
        if (list.length > 1) { setIds(list); setBusy(false); toast('같은 이름이 여러 명이에요. 내 아이디를 골라 주세요'); return }
        id = list[0]
      }
      await signIn(id, pin); toast('로그인했어요'); onDone?.(false)
    } catch (er: any) { toast(er.message) }
    setBusy(false)
  }
  const loginEmail = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true)
    try { await signInEmail(email.trim(), pw); toast('로그인했어요'); onDone?.(false) } catch (er: any) { toast(er.message) }
    setBusy(false)
  }
  return (<>
    <div className="seg authseg" role="tablist" aria-label="가입 또는 로그인">
      <button role="tab" aria-selected={tab === 'join'} onClick={() => setTab('join')}>처음 왔어요</button>
      <button role="tab" aria-selected={tab === 'login'} onClick={() => setTab('login')}>로그인</button>
    </div>
    {tab === 'join' ? (
      <form className="card authform" onSubmit={join}>
        <label className="sub" htmlFor="nm">이름</label>
        <input id="nm" className="field big" required maxLength={20} autoComplete="name" value={name} onChange={e => onName(e.target.value)} placeholder="예: 홍길동" />
        <button className="btn wide big" disabled={busy}>{busy ? '가입하는 중…' : '시작하기'}</button>
        <p className="empty small">이름만 넣으면 학장교회로 들어가요. 처음 비밀번호는 <b>0000</b>이에요.</p>
      </form>
    ) : byEmail ? (
      <form className="card authform" onSubmit={loginEmail}>
        <label className="sub" htmlFor="em">이메일</label>
        <input id="em" className="field" type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} />
        <label className="sub" htmlFor="pw">비밀번호</label>
        <input id="pw" className="field" type="password" required autoComplete="current-password" value={pw} onChange={e => setPw(e.target.value)} />
        <button className="btn wide big" disabled={busy}>{busy ? '로그인하는 중…' : '로그인'}</button>
        <button type="button" className="linkbtn" onClick={() => setByEmail(false)}>이름으로 로그인</button>
      </form>
    ) : (
      <form className="card authform" onSubmit={login}>
        <label className="sub" htmlFor="nm2">이름</label>
        <input id="nm2" className="field big" required maxLength={20} autoComplete="name" value={name} onChange={e => onName(e.target.value)} placeholder="예: 홍길동" />
        {ids && <><span className="empty small">같은 이름이 {ids.length}명 있어요. 내 아이디를 골라 주세요.</span>
          <div className="chips">{ids.map(i => <button type="button" key={i} className="chip big" aria-pressed={pick === i} onClick={() => setPick(i)}>{nm} · {i}</button>)}</div></>}
        <label className="sub" htmlFor="pin">비밀번호 (숫자 4자리)</label>
        <input id="pin" className="field big pin" type="password" inputMode="numeric" pattern="[0-9]*" maxLength={4} autoComplete="current-password" value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="0000" />
        <button className="btn wide big" disabled={busy || (!!ids && !pick)}>{busy ? '로그인하는 중…' : '로그인'}</button>
        <p className="empty small">비밀번호를 잊으면 관리자에게 0000으로 되돌려 달라고 해 주세요.</p>
        <button type="button" className="linkbtn" onClick={() => setByEmail(true)}>이메일로 로그인</button>
      </form>
    )}
  </>)
}

/** 읽기 진도: 전체 → 구약·신약 → 책별 */
export function ProgressView({ p }: { p: Progress }) {
  const [open, setOpen] = useState<'ot' | 'nt' | null>(null)
  const all = sum(p.books), P = pct(all, ALL_CH), C = 2 * Math.PI * 42
  const parts = [['ot', '구약', sum(p.books, 0, OT), OT_CH, 0, OT], ['nt', '신약', sum(p.books, OT), NT_CH, OT, 66]] as const
  return (<div className="prog2">
    <div className="ring2">
      <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="42" className="rt" /><circle cx="50" cy="50" r="42" className="rf" strokeDasharray={`${C * P / 100} ${C}`} transform="rotate(-90 50 50)" /><text x="50" y="58" textAnchor="middle">{P}%</text></svg>
      <div><b>성경 전체</b><span>{ALL_CH.toLocaleString()}장 중 {all.toLocaleString()}장 읽었어요</span></div>
    </div>
    {parts.map(([k, t, n, d, a, b]) => <div key={k}>
      <button className="pbar" aria-expanded={open === k} onClick={() => setOpen(open === k ? null : k)}>
        <span className="pl"><b>{t} {open === k ? '⌃' : '›'}</b><span>{pct(n, d)}% <small>{n}/{d}장</small></span></span>
        <span className="pt"><i style={{ width: pct(n, d) + '%' }} /></span>
      </button>
      {open === k && <div className="pbooks">{BOOKS.slice(a, b).map(bk => { const r = p.books[bk.no - 1], q = pct(r, bk.chapters)
        return <div key={bk.no} className="pbook"><span className="pbn">{bk.name}</span><span className="pt"><i style={{ width: q + '%' }} /></span><span className="pv">{q}%</span></div> })}</div>}
    </div>)}
  </div>)
}

function AudioCard({ toast }: { toast: (m: string) => void }) {
  const [s, setS] = useState<{ n: number; bytes: number } | null>(null)
  useEffect(() => { audioStats().then(setS) }, [])
  return (<div className="card thcard"><span><b>저장된 음성</b>
    <small>{!s ? '…' : s.n ? `${s.n}장 · ${(s.bytes / 1048576).toFixed(1)}MB (최근 들은 30장까지)` : '한 번 들은 장은 휴대폰에 남아 인터넷 없이 들어요'}</small></span>
    {!!s?.n && <button className="chip" onClick={async () => { await clearAudio(); setS({ n: 0, bytes: 0 }); toast('저장된 음성을 지웠어요') }}>지우기</button>}
  </div>)
}

type Prof = { id: string; nickname: string; login?: string | null; role?: string }
export function AccountSheet({ onClose, toast, onTutorial }: { onClose: () => void; toast: (m: string) => void; onTutorial: () => void }) {
  const st = useSync()
  const [me, setMe] = useState<Prof | null>(null)
  const [fb, setFb] = useState(false), [out, setOut] = useState(false), [pinOpen, setPinOpen] = useState(false), [np, setNp] = useState(''), [busy, setBusy] = useState(false)
  const prog = useMemo(() => myProgress(), [])
  useEffect(() => {
    if (!st.session || !sb) return
    sb.from('profiles').select('*').eq('id', st.session.user.id).maybeSingle().then(({ data }) => setMe((data as Prof) || { id: st.session!.user.id, nickname: st.session!.user.user_metadata?.name || '' }))
  }, [st.session])
  const th = settings().theme
  const mine = <><div className="sub">내 성경 읽기</div><div className="card"><ProgressView p={prog} /></div></>
  const menu = (<><div className="card thcard"><span><b>화면</b><small>밤에는 어둡게 보면 눈이 편해요</small></span>
    <div className="seg small">{([['auto', '자동'], ['light', '밝게'], ['dark', '어둡게']] as const).map(([k, t]) => <button key={k} aria-pressed={th === k} onClick={() => saveSettings({ theme: k })}>{t}</button>)}</div></div>
    <AudioCard toast={toast} />
    <div className="mlist">
      <button onClick={onTutorial}><span><b>사용법 배우기</b><small>형광펜·사전·메모·글자 크기를 직접 해 보며 배워요</small></span>›</button>
      {st.session && <button onClick={() => setFb(!fb)} aria-expanded={fb}><span><b>문의 · 건의하기</b><small>불편한 점이나 바라는 기능을 알려 주세요</small></span>{fb ? '⌄' : '›'}</button>}
    </div><AppVersion toast={toast} /></>)
  if (!cloudReady) return (<Sheet onClose={onClose}><h2>내 정보</h2>
    <p className="empty">로그인 서버가 아직 연결되지 않았어요. 지금은 이 기기에만 저장돼요.</p>{mine}{menu}</Sheet>)
  if (!st.session) return (<Sheet onClose={onClose}>
    <h2>내 정보</h2>
    <AuthForms toast={toast} start="login" />
    {mine}{menu}
  </Sheet>)
  const login = loginOf(st.session.user.email)
  const savePin = async (e: React.FormEvent) => {
    e.preventDefault(); if (!/^\d{4}$/.test(np)) { toast('숫자 4자리를 넣어 주세요'); return }
    setBusy(true)
    try { await changePin(np); toast('비밀번호를 바꿨어요'); setPinOpen(false); setNp('') } catch (er: any) { toast(/different/i.test(er.message) ? '지금 비밀번호와 같아요' : er.message) }
    setBusy(false)
  }
  return (<Sheet onClose={onClose}>
    <h2>내 정보</h2>
    <div className="card profile">
      <div className="pname">{me?.nickname || '…'}<RoleBadge r={me?.role} /></div>
      <div className="ref" style={{ margin: 0 }}>{login ? `학장교회 · 아이디 ${login}` : st.session.user.email}</div>
      {!login && me?.role !== 'super' && <p className="empty small" style={{ margin: 0 }}>예전 방식(이메일)으로 가입한 계정이에요. 로그아웃한 뒤 <b>처음 왔어요</b>에서 이름으로 새로 가입해 주세요.</p>}
      {login && (pinOpen
        ? <form className="pinrow" onSubmit={savePin}><input className="field pin" type="password" inputMode="numeric" pattern="[0-9]*" maxLength={4} autoFocus aria-label="새 비밀번호 숫자 4자리" placeholder="새 숫자 4자리" value={np} onChange={e => setNp(e.target.value.replace(/\D/g, '').slice(0, 4))} />
            <button type="button" className="chip" onClick={() => { setPinOpen(false); setNp('') }}>취소</button><button className="btn" disabled={busy}>바꾸기</button></form>
        : <button className="linkbtn" style={{ justifySelf: 'start' }} onClick={() => setPinOpen(true)}>비밀번호 바꾸기</button>)}
      <div className="profout">{out
        ? <><span>정말 로그아웃할까요?</span><button className="chip" onClick={() => setOut(false)}>아니요</button><button className="btn danger" onClick={async () => { await signOut(); toast('로그아웃했어요'); onClose() }}>로그아웃</button></>
        : <button className="linkbtn" onClick={() => setOut(true)}>로그아웃</button>}</div>
    </div>
    {mine}
    {menu}
    {fb && <Feedback toast={toast} email={st.session.user.email || ''} onDone={() => setFb(false)} />}
  </Sheet>)
}

// ---------- 학장교회 그룹 ----------
type Member = { id: string; nickname: string; login: string | null; role: string }
type Row = { user_id: string; data: Log }
const WD = '일월화수목금토'
const dayStart = (t: number) => new Date(t).setHours(0, 0, 0, 0)
const dayTitle = (t: number) => { const d = new Date(t), l = dayLabel(t); return `${l.includes('월') ? l : `${l} · ${d.getMonth() + 1}월 ${d.getDate()}일`} (${WD[d.getDay()]})` }

/** 그 날 '읽기'를 한 성도: 가장 먼저 읽은 사람부터, 사람마다 하루치를 하나로 */
function TodayList({ members, me }: { members: Member[]; me: string }) {
  const [day, setDay] = useState(() => dayStart(Date.now()))
  const [rows, setRows] = useState<Row[] | null>(null)
  useEffect(() => {
    let alive = true; setRows(null)
    const end = new Date(day); end.setDate(end.getDate() + 1)
    sb!.from('items').select('user_id,data').eq('kind', 'log').eq('deleted', false).eq('data->>mode', 'read')
      .in('user_id', members.map(m => m.id)).gte('data->>start', String(day)).lt('data->>start', String(end.getTime())).limit(3000)
      .then(({ data }) => { if (alive) setRows((data || []) as Row[]) })
    return () => { alive = false }
  }, [day, members])
  const people = useMemo(() => {
    const m = new Map<string, Log[]>()
    ;(rows || []).forEach(r => { if (!r.data.verses?.length) return; if (!m.has(r.user_id)) m.set(r.user_id, []); m.get(r.user_id)!.push(r.data) })
    return [...m.entries()].map(([u, ls]) => ({ u, start: Math.min(...ls.map(l => l.start)), end: Math.max(...ls.map(l => l.end)), ranges: chapterRanges(ls) })).sort((a, b) => a.start - b.start)
  }, [rows])
  const name = (u: string) => members.find(m => m.id === u)?.nickname || '…'
  const not = members.filter(m => !people.some(p => p.u === m.id))
  const prev = () => { const d = new Date(day); d.setDate(d.getDate() - 1); setDay(d.getTime()) }
  const next = () => { const d = new Date(day); d.setDate(d.getDate() + 1); setDay(d.getTime()) }
  const isToday = day >= dayStart(Date.now())
  return (<>
    <div className="daynav"><button className="chip" onClick={prev} aria-label="전날">‹</button><b>{dayTitle(day)}{rows && ` · ${people.length}명`}</b><button className="chip" onClick={next} disabled={isToday} aria-label="다음날">›</button></div>
    {rows === null ? <p className="empty">불러오는 중…</p> : !people.length ? <p className="empty">이 날 읽은 성도가 아직 없어요.</p> :
      <div className="tlist">{people.map(p => <div key={p.u} className="trow">
        <b>{name(p.u)}{p.u === me && <small> (나)</small>}</b><span className="tm">{span(p.start, p.end)}</span><span className="rg">{p.ranges}</span>
      </div>)}</div>}
    {rows && !!not.length && <details className="notyet"><summary>아직 안 읽은 성도 {not.length}명</summary><p>{not.map(m => m.nickname).join(', ')}</p></details>}
  </>)
}

/** 관리자: 성도별 진도 */
async function loadProgress(): Promise<Map<string, Progress>> {
  const rows: { user_id: string; b: number; c: number; n: number; last: number }[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb!.rpc('read_chapters').range(from, from + 999)
    if (error) throw error
    rows.push(...(data || [])); if (!data || data.length < 1000) break
  }
  const by = new Map<string, typeof rows>()
  rows.forEach(r => { if (!by.has(r.user_id)) by.set(r.user_id, []); by.get(r.user_id)!.push(r) })
  return new Map([...by.entries()].map(([u, rs]) => [u, progressFrom(rs.map(r => ({ ...r, last: Number(r.last) })))]))
}
const isAdm = (r?: string) => r === 'admin' || r === 'super'
const RoleBadge = ({ r }: { r?: string }) => r === 'super' ? <span className="badge2">최고 관리자</span> : r === 'admin' ? <span className="badge2">관리자</span> : null
const EMPTY: Progress = { books: new Array(66).fill(0), last: 0 }

export function GroupSheet({ onClose, toast, openAccount }: { onClose: () => void; toast: (m: string) => void; openAccount: () => void }) {
  const st = useSync()
  const [gid, setGid] = useState<string | null | undefined>(undefined)
  const [members, setMembers] = useState<Member[]>([])
  const [view, setView] = useState<'home' | 'today' | 'members'>('home')
  const [sel, setSel] = useState<Member | null>(null)
  const [prog, setProg] = useState<Map<string, Progress> | null>(null)
  const [order, setOrder] = useState<'name' | 'pct'>('name')
  const [confirm, setConfirm] = useState<null | 'pin' | 'admin'>(null)
  useEffect(() => { tut('page:group') }, [])
  useEffect(() => {
    if (!st.session) return
    let alive = true
    ;(async () => {
      const { data: g } = await sb!.from('groups').select('id').eq('code', 'HAKJANG').maybeSingle()
      if (!g) { if (alive) setGid(null); return }
      const { data: ms } = await sb!.from('group_members').select('user_id').eq('group_id', g.id)
      const ids = (ms || []).map(m => m.user_id as string)
      const { data: ps } = await sb!.from('profiles').select('*').in('id', ids)
      if (!alive) return
      setMembers(ids.map(id => { const p = (ps as Prof[] | null)?.find(x => x.id === id); return { id, nickname: p?.nickname || '이름 없음', login: p?.login ?? null, role: p?.role || 'member' } })
        .sort((a, b) => a.nickname.localeCompare(b.nickname, 'ko')))
      setGid(g.id)
    })()
    return () => { alive = false }
  }, [st.session])
  const me = st.session?.user.id || ''
  const admin = isAdm(members.find(m => m.id === me)?.role)
  useEffect(() => { if (admin && view === 'members' && !prog) loadProgress().then(setProg, () => toast('진도를 불러오지 못했어요')) }, [admin, view, prog])
  if (!cloudReady || !st.session) return (<Sheet onClose={onClose}><h2>학장교회</h2>
    <p className="empty">로그인하면 오늘 누가 얼마나 읽었는지 함께 볼 수 있어요. 형광펜과 메모는 공유되지 않아요.</p>
    <div className="row">{cloudReady ? <button className="btn" onClick={openAccount}>로그인하고 시작하기</button> : <span className="empty">로그인 서버가 연결되면 쓸 수 있어요.</span>}</div></Sheet>)
  if (gid === undefined) return <Sheet onClose={onClose}><h2>학장교회</h2><p className="empty">불러오는 중…</p></Sheet>
  if (gid === null) return (<Sheet onClose={onClose}><h2>학장교회</h2>
    <p className="empty">아직 학장교회 성도로 들어와 있지 않아요. 내 정보에서 로그아웃한 뒤 <b>처음 왔어요</b>에서 이름으로 가입해 주세요.</p></Sheet>)
  const head = <div className="ref" style={{ margin: '0 0 12px' }}>성도 {members.length}명</div>
  const back = (to: () => void, label: string) => <button className="chip backchip" onClick={() => { setConfirm(null); to() }}>‹ {label}</button>

  // 성도 한 명
  if (sel) {
    const p = prog?.get(sel.id) || EMPTY, isAdmin = isAdm(sel.role)
    const act = async () => {
      if (confirm === 'pin') { const { error } = await sb!.rpc('reset_pin', { p_user: sel.id }); toast(error ? '되돌리지 못했어요' : `${sel.nickname}님 비밀번호를 0000으로 되돌렸어요`) }
      if (confirm === 'admin') {
        const { error } = await sb!.rpc('set_admin', { p_user: sel.id, p_on: !isAdmin })
        if (error) toast('바꾸지 못했어요')
        else { const m = { ...sel, role: isAdmin ? 'member' : 'admin' }; setSel(m); setMembers(ms => ms.map(x => x.id === m.id ? m : x)); toast(isAdmin ? '관리자 자격을 뺐어요' : `${sel.nickname}님을 관리자로 정했어요`) }
      }
      setConfirm(null)
    }
    return (<Sheet onClose={onClose}>
      {back(() => setSel(null), '성도별 진도')}
      <h2 className="gname">{sel.nickname}<RoleBadge r={sel.role} /></h2>
      <div className="ref" style={{ margin: '2px 0 12px' }}>{sel.login ? `아이디 ${sel.login}` : '예전 계정'}{p.last ? ` · 마지막으로 읽은 때 ${dayLabel(p.last)}` : ' · 아직 읽은 기록이 없어요'}</div>
      <div className="card"><ProgressView p={p} /></div>
      {sel.id !== me && sel.role !== 'super' && <div className="card mgmt2">
        {confirm ? <><span>{confirm === 'pin' ? `${sel.nickname}님 비밀번호를 0000으로 되돌릴까요?` : isAdmin ? `${sel.nickname}님의 관리자 자격을 뺄까요?` : `${sel.nickname}님을 관리자로 정할까요? 성도별 진도를 보고 관리할 수 있어요.`}</span>
          <div className="row"><button className="chip" onClick={() => setConfirm(null)}>아니요</button><button className="btn" onClick={act}>네</button></div></>
          : <><button className="linkbtn" onClick={() => setConfirm('pin')} disabled={!sel.login}>비밀번호 0000으로 되돌리기</button>
            <button className="linkbtn" onClick={() => setConfirm('admin')}>{isAdmin ? '관리자 자격 빼기' : '관리자 자격 주기'}</button></>}
      </div>}
    </Sheet>)
  }
  // 오늘 읽은 성도 (관리자 화면에서 들어옴)
  if (view === 'today') return (<Sheet onClose={onClose}>{back(() => setView('home'), '학장교회')}<h2 className="gname">오늘 읽은 성도</h2><TodayList members={members} me={me} /></Sheet>)
  // 성도별 진도
  if (view === 'members') {
    const today = dayStart(Date.now())
    const list = members.map(m => ({ m, p: prog?.get(m.id) || EMPTY })).map(x => ({ ...x, all: sum(x.p.books) }))
    if (order === 'pct') list.sort((a, b) => b.all - a.all || a.m.nickname.localeCompare(b.m.nickname, 'ko'))
    return (<Sheet onClose={onClose}>{back(() => setView('home'), '학장교회')}
      <div className="ph" style={{ marginTop: 6 }}><h2 className="gname">성도별 진도</h2>
        <div className="seg small">{([['name', '이름순'], ['pct', '진도순']] as const).map(([k, t]) => <button key={k} aria-pressed={order === k} onClick={() => setOrder(k)}>{t}</button>)}</div></div>
      {!prog ? <p className="empty">불러오는 중…</p> : <div className="mlist plist">{list.map(({ m, p, all }) =>
        <button key={m.id} onClick={() => setSel(m)}><span><b>{m.nickname}<RoleBadge r={m.role} /></b><small>{m.login || '예전 계정'}{p.last >= today ? ' · 오늘 읽음' : ''}</small></span>
          <span className="pv2"><b>{pct(all, ALL_CH)}%</b><span className="pt"><i style={{ width: pct(all, ALL_CH) + '%' }} /></span></span></button>)}</div>}
    </Sheet>)
  }
  // 처음 화면
  return (<Sheet onClose={onClose}>
    <h2>학장교회</h2>{head}
    {admin ? <div className="bigbtns">
      <button className="bigbtn" onClick={() => setView('today')}><b>오늘 읽은 성도</b><span>누가 몇 시에 몇 장 읽었는지</span></button>
      <button className="bigbtn" onClick={() => setView('members')}><b>성도별 진도</b><span>전체 · 구약 · 신약 · 책별 %</span></button>
    </div> : <TodayList members={members} me={me} />}
  </Sheet>)
}

/** 문의 · 건의하기 */
function Feedback({ toast, onDone, email }: { toast: (m: string) => void; onDone: () => void; email: string }) {
  const [kind, setKind] = useState('불편한 점'), [body, setBody] = useState(''), [busy, setBusy] = useState(false)
  return (<form className="card authform" onSubmit={async e => { e.preventDefault(); if (!body.trim()) return; setBusy(true)
    const { error } = await sb!.from('feedback').insert({ kind, body: body.trim(), email, page: location.pathname, ua: navigator.userAgent.slice(0, 200) })
    setBusy(false)
    if (error) { toast('보내지 못했어요. 잠시 뒤에 다시 해 주세요'); return }
    toast('보냈어요. 고마워요!'); setBody(''); onDone() }}>
    <label className="sub" style={{ marginTop: 0 }}>어떤 내용인가요?</label>
    <div className="chips">{['불편한 점', '건의', '오류 신고', '기타'].map(k => <button type="button" key={k} className="chip" aria-pressed={kind === k} onClick={() => setKind(k)}>{k}</button>)}</div>
    <textarea required maxLength={2000} value={body} onChange={e => setBody(e.target.value)} placeholder="편하게 적어 주세요. 어떤 화면에서 무엇을 하다가 그랬는지 적어 주시면 더 빨리 고칠 수 있어요." />
    <div className="row"><button type="button" className="btn ghost" onClick={onDone}>취소</button><button className="btn" disabled={busy || !body.trim()}>보내기</button></div>
  </form>)
}

/** 앱 버전 + 새 버전 확인 */
function AppVersion({ toast }: { toast: (m: string) => void }) {
  const [busy, setBusy] = useState(false)
  const check = async () => {
    setBusy(true)
    try {
      const r = await navigator.serviceWorker?.getRegistration()
      if (!r) { toast('최신 버전이에요'); return }
      await r.update()
      if (r.active && (r.installing || r.waiting)) { toast('새 버전을 받았어요. 곧 새로 고쳐요'); setTimeout(() => location.reload(), 1500) }
      else toast('최신 버전이에요')
    } catch { toast('인터넷 연결을 확인해 주세요') } finally { setBusy(false) }
  }
  return (<div className="appver"><span>앱 버전 {__APP_VERSION__}</span><button className="linkbtn" disabled={busy} onClick={check}>{busy ? '확인 중…' : '새 버전 확인'}</button></div>)
}
