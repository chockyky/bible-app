// 로그인·가입(이름만), 내 정보, 학장교회 그룹(오늘 읽은 멤버 · 멤버별 진도)
import { MemoryCheck, QuarterEdit } from './Memory'
import { IcMemory } from './Icons'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { changePin, cloudReady, loginNames, loginOf, renameMe, sb, signIn, signInEmail, signOut, signUpName, syncState, syncSubscribe } from '../lib/sync'
import { MODE, MODES, Rg, Sheet, chapterRanges, dayLabel, dayTitle, span } from './Sheets'
import { tut } from '../lib/tut'
import { saveSettings, settings, type Log } from '../lib/model'
import { ALL_CH, loginPrefix, nameOk, needsName, pct, progressFrom, sum, type Progress } from '../lib/church'
import { ProgressView } from './Progress'
import { allAudio, audioStats, clearAudio, countAll, getAll, onAllAudio, stopAll } from '../lib/audioCache'

export const useSync = () => useSyncExternalStore(syncSubscribe, syncState)

/** 가입(이름만) · 로그인(이름 + 숫자 4자리). 처음 화면과 내 정보에서 같이 써요. */
export function AuthForms({ toast, onDone, start = 'join' }: { toast: (m: string) => void; onDone?: (joined: boolean) => void; start?: 'login' | 'join' }) {
  const [tab, setTab] = useState<'login' | 'join'>(start)
  const [name, setName] = useState(''), [pin, setPin] = useState(''), [busy, setBusy] = useState(false)
  const [ids, setIds] = useState<string[] | null>(null), [pick, setPick] = useState('')
  const [byEmail, setByEmail] = useState(false), [email, setEmail] = useState(''), [pw, setPw] = useState('')
  const [dup, setDup] = useState(0)   // 가입하려는 이름으로 이미 가입한 사람 수 (새 휴대폰에서 다시 가입해 기록이 나뉘지 않게 먼저 물어봐요)
  const nm = name.trim()
  const onName = (v: string) => { setName(v); setIds(null); setPick(''); setDup(0) }
  const join = async (e: React.FormEvent | null, sure = false) => {
    e?.preventDefault()
    const jn = nm.replace(/\s+/g, '')   // 이름 사이 띄어쓰기는 빼고 저장해요
    if (!nameOk(jn)) { toast(jn ? '이름을 한글로 넣어 주세요 (예: 홍길동)' : '이름을 넣어 주세요'); return }
    setBusy(true)
    try {
      if (!sure) {
        const had = await loginNames(jn).catch(() => [] as string[])
        if (had.length) { setDup(had.length); setBusy(false); return }
      }
      const id = await signUpName(jn, loginPrefix(jn)); toast(`${jn}님, 환영해요! 비밀번호는 0000이에요 (아이디 ${id})`); onDone?.(true)
    } catch (er: any) { toast(er.message) }
    setBusy(false)
  }
  const login = async (e: React.FormEvent) => {
    e.preventDefault(); if (!nm) { toast('이름을 넣어 주세요'); return }
    if (!/^\d{4}$/.test(pin)) { toast('비밀번호 숫자 4자리를 넣어 주세요'); return }
    setBusy(true)
    try {
      let id = pick
      if (!id) {
        let list = await loginNames(nm)
        if (!list.length && /\s/.test(nm)) list = await loginNames(nm.replace(/\s+/g, ''))   // 띄어쓰기를 넣어 쳐도 찾아요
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
        {dup > 0 ? <div className="dupask">
          <b>'{nm}' 이름으로 이미 가입한 분이 있어요</b>
          <span>전에 가입하셨다면(휴대폰을 바꾼 경우도) <b>로그인</b>해 주세요. 새로 가입하면 기록이 따로 쌓여요.</span>
          <button type="button" className="btn wide big" onClick={() => { setDup(0); setTab('login') }}>로그인하기</button>
          <button type="button" className="linkbtn" disabled={busy} onClick={() => join(null, true)}>저는 처음이에요 (이름이 같은 다른 사람)</button>
        </div> : <button className="btn wide big" disabled={busy}>{busy ? '가입하는 중…' : '시작하기'}</button>}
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

/** 저장된 음성: 성경 전체를 한 번 받아 두면 그다음부터는 인터넷 없이 들어요 */
function AudioCard({ toast }: { toast: (m: string) => void }) {
  const d = useSyncExternalStore(onAllAudio, allAudio)
  const [near, setNear] = useState<{ n: number; bytes: number } | null>(null), [ask, setAsk] = useState(false)
  useEffect(() => { countAll(); audioStats().then(setNear) }, [])
  const wipe = async () => { setAsk(false); await clearAudio(); setNear({ n: 0, bytes: 0 }); toast('저장된 음성을 지웠어요') }
  const full = d.n >= d.total, some = d.n > 0
  return (<div className="card aucard"><b>저장된 음성</b>
    <small>{d.on ? `${d.total}장 가운데 ${d.n}장 받았어요. ${d.bg ? '앱을 꺼도 계속 받아요' : '다 받을 때까지 앱을 켜 두세요'}`
      : full ? '성경 전체를 받아 두었어요. 인터넷 없이도 들어요'
      : some ? `${d.total}장 가운데 ${d.n}장 받았어요`
      : `성경 전체를 받아 두면 인터넷 없이도 끊기지 않아요. 약 850MB라 와이파이에서 받아 주세요${near?.n ? ` (최근 들은 ${near.n}장은 저장돼 있어요)` : ''}`}</small>
    {(d.on || (some && !full)) && <div className="qzbar"><i style={{ width: `${d.n / d.total * 100}%` }} /></div>}
    {d.err && <small className="qbad" role="alert">{d.err}</small>}
    {ask ? <div className="row"><span>받아 둔 음성을 모두 지울까요?</span><button className="chip" onClick={() => setAsk(false)}>취소</button><button className="chip danger" onClick={wipe}>지우기</button></div>
      : <div className="row">{(some || !!near?.n) && !d.on && <button className="chip" onClick={() => some ? setAsk(true) : wipe()}>지우기</button>}
        {d.on ? <button className="chip" onClick={stopAll}>멈추기</button> : !full && <button className="chip go" onClick={() => { getAll() }}>{some ? '이어 받기' : '전체 받기'}</button>}</div>}
  </div>)
}

const LATER = 'md.audlater', today = () => new Date().toDateString()
/** 앱에 들어오면: 성경 음성을 아직 다 받지 않은 휴대폰·패드에 받겠냐고 물어요. '나중에'면 다음 날 다시 물어요 */
export function AudioNag({ hold, toast, onShow }: { hold: boolean; toast: (m: string) => void; onShow: (on: boolean) => void }) {
  const d = useSyncExternalStore(onAllAudio, allAudio)
  const [gone, setGone] = useState(() => { try { return localStorage.getItem(LATER) === today() } catch { return false } })
  const was = useRef(false), [checked, setChecked] = useState(false)   // 다 셀 때까지는 암송 알림도 기다려요 (창이 바뀌며 깜빡이지 않게)
  useEffect(() => { countAll().finally(() => setChecked(true)) }, [])
  useEffect(() => { const m = d.n >= d.total ? '성경 음성을 모두 받았어요' : d.err; if (was.current && !d.on && m) toast(m); was.current = d.on }, [d.on])
  // 가입하자마자 사용법이 시작되는 사이에 번쩍 뜨지 않게, 조용해지고 1초 뒤에 물어요
  const uid = useSync().session?.user.id, [calm, setCalm] = useState(false)
  useEffect(() => { setCalm(false); if (hold || !uid) return; const t = setTimeout(() => setCalm(true), 1000); return () => clearTimeout(t) }, [hold, uid])
  const show = d.ready && !d.on && !gone && calm && d.n < d.total && navigator.onLine
  useEffect(() => { onShow(show || !checked || !calm) }, [show, checked, calm])
  if (!show) return null
  const later = () => { setGone(true); try { localStorage.setItem(LATER, today()) } catch { /* */ } }
  return (<>
    <div className="fscrim" onClick={later} />
    <div className="nag card" role="dialog" aria-modal="true" aria-label="성경 음성 받기">
      <b>{d.n ? '성경 음성을 이어 받을까요?' : '성경 음성을 받을까요?'}</b>
      <span>{d.n ? `${d.total}장 가운데 ${d.n}장 받았어요. 와이파이에서 받아 주세요.` : '한 번 받아 두면 인터넷 없이도 끊기지 않고 들어요. 약 850MB라 와이파이에서 받아 주세요.'}</span>
      <div className="row"><button className="btn ghost" onClick={later}>나중에</button><button className="btn" onClick={() => { setGone(true); getAll(); toast('BackgroundFetchManager' in window ? '받고 있어요. 앱을 꺼도 계속 받아요' : '받고 있어요. 다 받을 때까지 앱을 켜 두세요') }}>받기</button></div>
    </div>
  </>)
}

type Prof = { id: string; nickname: string; login?: string | null; role?: string; hide_log?: boolean }
export function AccountSheet({ onClose, toast, onTutorial, onTv }: { onClose: () => void; toast: (m: string) => void; onTutorial: () => void; onTv?: () => void }) {
  const st = useSync()
  const [me, setMe] = useState<Prof | null>(null)
  const [inbox, setInbox] = useState(false), [newFb, setNewFb] = useState(0)
  const [fb, setFb] = useState(false), [out, setOut] = useState<boolean | 'unsaved'>(false), [pinOpen, setPinOpen] = useState(false), [np, setNp] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!st.session || !sb) return
    sb.from('profiles').select('*').eq('id', st.session.user.id).maybeSingle().then(({ data }) => setMe((data as Prof) || { id: st.session!.user.id, nickname: st.session!.user.user_metadata?.name || '' }))
  }, [st.session])
  const isSuper = me?.role === 'super'
  useEffect(() => {
    if (!isSuper || inbox) return
    sb!.from('feedback').select('id', { count: 'exact', head: true }).eq('done', false).then(({ count }) => setNewFb(count || 0))
  }, [isSuper, inbox])
  const th = settings().theme
  const menu = (<><div className="card thcard"><span><b>화면</b></span>
    <div className="seg small">{([['light', '밝게'], ['dark', '어둡게']] as const).map(([k, t]) => <button key={k} aria-pressed={th === k} onClick={() => saveSettings({ theme: k })}>{t}</button>)}</div></div>
    <div className="card thcard"><span><b>이어서 읽기</b><small>앱을 열 때 "이전에 읽은 곳부터 읽을까요?" 물어봐요</small></span>
      <label className="sw"><input type="checkbox" checked={settings().askResume} onChange={e => saveSettings({ askResume: e.target.checked })} aria-label="이어서 읽기 물어보기" /><span className="swk" /></label></div>
    <div className="card thcard"><span><b>모아보기</b><small>칠한 형광펜과 메모를 한곳에서 봐요. 켜면 모아보기 탭이 생겨요</small></span>
      <label className="sw"><input type="checkbox" checked={settings().collect} onChange={e => saveSettings({ collect: e.target.checked })} aria-label="모아보기 탭 보이기" /><span className="swk" /></label></div>
    <div className="card thcard"><span><b>통독</b><small>날마다 정해진 분량을 읽어요. 켜면 통독 탭이 생겨요</small></span>
      <label className="sw"><input type="checkbox" checked={settings().tongdok} onChange={e => saveSettings({ tongdok: e.target.checked })} aria-label="통독 탭 보이기" /><span className="swk" /></label></div>
    <AudioCard toast={toast} />
    {onTv && <div className="card thcard"><span><b>TV 모드</b><small>TV·모니터에 크게 띄워 함께 읽고 들어요</small></span><button className="chip" onClick={onTv}>켜기</button></div>}
    <div className="mlist">
      <button onClick={onTutorial}><span><b>사용법 배우기</b><small>형광펜·사전·메모·글자 크기를 직접 해 보며 배워요</small></span>›</button>
      {st.session && isSuper && <button onClick={() => setInbox(true)}><span><b>문의 · 건의함</b><small>{newFb ? `새로 온 글 ${newFb}개` : '멤버들이 보낸 문의와 건의'}</small></span>{newFb > 0 && <span className="badge2 newb">{newFb}</span>}›</button>}
      {st.session && !isSuper && <button onClick={() => setFb(!fb)} aria-expanded={fb}><span><b>문의 · 건의하기</b><small>불편한 점이나 바라는 기능을 알려 주세요</small></span>{fb ? '⌄' : '›'}</button>}
    </div><AppVersion toast={toast} /></>)
  if (!cloudReady) return (<Sheet onClose={onClose}><h2>내 정보</h2>
    <p className="empty">로그인 서버가 아직 연결되지 않았어요. 지금은 이 기기에만 저장돼요.</p>{menu}</Sheet>)
  if (!st.session) return (<Sheet onClose={onClose}>
    <h2>내 정보</h2>
    <AuthForms toast={toast} start="login" />
    {menu}
  </Sheet>)
  if (inbox) return (<Sheet onClose={onClose}><FeedbackInbox toast={toast} onBack={() => setInbox(false)} /></Sheet>)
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
        ? <><span>{out === 'unsaved' ? '아직 서버에 저장되지 않은 기록이 있어요. 인터넷을 확인하고 다시 해 주세요' : '정말 로그아웃할까요?'}</span><button className="chip" onClick={() => setOut(false)}>아니요</button><button className="btn danger" disabled={busy} onClick={async () => {
            setBusy(true)
            try { await signOut(out === 'unsaved'); toast('로그아웃했어요'); onClose() }
            catch (e: any) { if (e?.message === 'unsaved') setOut('unsaved'); else toast('잘 안 됐어요. 잠시 후 다시 해 주세요') }
            finally { setBusy(false) }
          }}>{out === 'unsaved' ? '그래도 로그아웃' : '로그아웃'}</button></>
        : <button className="linkbtn" onClick={() => setOut(true)}>로그아웃</button>}</div>
    </div>
    {login && me && needsName(me.nickname) && <div className="card namebox"><b>실제 이름으로 바꿔 주세요</b>
      <span>이름으로 로그인하지 않으면 그룹에서 내보내질 수 있어요.</span>
      <RenameForm toast={toast} onDone={(n, id) => setMe({ ...me, nickname: n, login: id })} /></div>}
    {login && me && <HideLog me={me} setMe={setMe} toast={toast} />}
    {menu}
    {fb && <Feedback toast={toast} email={st.session.user.email || ''} onDone={() => setFb(false)} />}
  </Sheet>)
}

/** 내 읽기 기록 숨기기: 다른 멤버와 관리자에게 날마다 기록이 안 보여요 (관리자는 전체 진도만) */
/** 이름 바꾸기 (숫자 같은 이름으로 가입한 분만). 비밀번호는 그대로예요 */
function RenameForm({ toast, onDone }: { toast: (m: string) => void; onDone: (name: string, login: string) => void }) {
  const [v, setV] = useState(''), [busy, setBusy] = useState(false)
  const go = async (e: React.FormEvent) => {
    e.preventDefault(); const n = v.replace(/\s+/g, '')
    if (!nameOk(n)) { toast(n ? '이름을 한글로 넣어 주세요 (예: 홍길동)' : '이름을 넣어 주세요'); return }
    setBusy(true)
    try { const id = await renameMe(n, loginPrefix(n)); toast(`이름을 바꿨어요. 다음부터 '${n}' 이름으로 로그인해요 (비밀번호는 그대로)`); onDone(n, id) }
    catch (er: any) { toast(er.message) }
    setBusy(false)
  }
  return (<form className="pinrow" onSubmit={go}>
    <input className="field" maxLength={20} autoComplete="name" aria-label="실제 이름" placeholder="예: 홍길동" value={v} onChange={e => setV(e.target.value)} />
    <button className="btn" disabled={busy}>{busy ? '바꾸는 중…' : '이름 바꾸기'}</button>
  </form>)
}

/** 앱을 열 때: 숫자 같은 이름이면 실제 이름으로 바꾸라고 알려요 (나중에 → 다음에 열 때 다시) */
export function NameNag({ toast, hold, onShow }: { toast: (m: string) => void; hold?: boolean; onShow?: (on: boolean) => void }) {
  const st = useSync()
  const [nick, setNick] = useState<string | null>(null), [later, setLater] = useState(false)
  const uid = st.session?.user.id, hak = !!loginOf(st.session?.user.email)
  useEffect(() => {
    setNick(null); if (!uid || !hak || !sb) return
    sb.from('profiles').select('nickname').eq('id', uid).maybeSingle().then(({ data }) => setNick((data as { nickname: string } | null)?.nickname ?? null))
  }, [uid, hak])
  const show = !(later || hold || nick === null || !needsName(nick))
  useEffect(() => { onShow?.(show) }, [show])
  if (!show) return null
  return (<>
    <div className="fscrim" onClick={() => setLater(true)} />
    <div className="nag card" role="dialog" aria-modal="true" aria-label="이름 바꾸기">
      <b>실제 이름으로 바꿔 주세요</b>
      <span>지금 이름은 '{nick}'이에요. 이름으로 로그인하지 않으면 그룹에서 내보내질 수 있어요.</span>
      <RenameForm toast={toast} onDone={n => setNick(n)} />
      <button className="linkbtn" onClick={() => setLater(true)}>나중에</button>
    </div>
  </>)
}

function HideLog({ me, setMe, toast }: { me: Prof; setMe: (p: Prof) => void; toast: (m: string) => void }) {
  const [busy, setBusy] = useState(false)
  const on = !!me.hide_log
  const flip = async () => {
    setBusy(true)
    const { error } = await sb!.rpc('set_hide_log', { p_on: !on })
    setBusy(false)
    if (error) { toast(/function|schema/i.test(error.message) ? '서버 설정(SQL)을 먼저 해 주세요' : '바꾸지 못했어요. 인터넷을 확인해 주세요'); return }
    setMe({ ...me, hide_log: !on }); toast(!on ? '이제 내 읽기 기록은 나만 봐요' : '내 읽기 기록을 다시 함께 봐요')
  }
  return (<div className="card thcard"><span><b>내 읽기 기록 숨기기</b><small>{on ? '다른 멤버와 관리자에게 안 보여요. 관리자는 전체 진도만 봐요' : '켜면 다른 멤버와 관리자에게 내가 읽은 날·시간·장이 안 보여요'}</small></span>
    <label className="sw"><input type="checkbox" checked={on} disabled={busy} onChange={flip} aria-label="내 읽기 기록 숨기기" /><span className="swk" /></label></div>)
}

// ---------- 학장교회 그룹 ----------
type Member = { id: string; nickname: string; login: string | null; role: string; hide: boolean }
type Row = { user_id: string; data: Log }
const dayStart = (t: number) => new Date(t).setHours(0, 0, 0, 0)

/** 그 날 말씀을 읽은 멤버 (읽기·듣기·필사·낭독 모두): 가장 먼저 읽은 사람부터, 사람마다 하루치를 하나로 */
function TodayList({ members, me }: { members: Member[]; me: string }) {
  const [day, setDay] = useState(() => dayStart(Date.now()))
  const [rows, setRows] = useState<Row[] | null>(null)
  const [err, setErr] = useState(false), [retry, setRetry] = useState(0)
  useEffect(() => {
    let alive = true; setRows(null); setErr(false)
    const end = new Date(day); end.setDate(end.getDate() + 1)
    sb!.from('items').select('user_id,data').eq('kind', 'log').eq('deleted', false)
      .in('user_id', members.map(m => m.id)).gte('data->>start', String(day)).lt('data->>start', String(end.getTime())).limit(3000)
      .then(({ data, error }) => { if (!alive) return; if (error) setErr(true); else setRows((data || []) as Row[]) }, () => { if (alive) setErr(true) })
    return () => { alive = false }
  }, [day, members, retry])
  const people = useMemo(() => {
    const m = new Map<string, Log[]>()
    ;(rows || []).forEach(r => { if (!r.data.verses?.length || r.data.reviewOf) return; if (!m.has(r.user_id)) m.set(r.user_id, []); m.get(r.user_id)!.push(r.data) })
    return [...m.entries()].map(([u, ls]) => ({ u, start: Math.min(...ls.map(l => l.start)), end: Math.max(...ls.map(l => l.end)), ranges: chapterRanges(ls), modes: MODES.filter(k => ls.some(l => l.mode === k)) })).sort((a, b) => a.start - b.start)
  }, [rows])
  const name = (u: string) => members.find(m => m.id === u)?.nickname || '…'
  // 기록을 숨긴 멤버는 '안 읽은 멤버'에도 넣지 않아요 (읽었는지 아무도 몰라요)
  const not = members.filter(m => !m.hide && !people.some(p => p.u === m.id))
  const meHidden = members.find(m => m.id === me)?.hide
  const prev = () => { const d = new Date(day); d.setDate(d.getDate() - 1); setDay(d.getTime()) }
  const next = () => { const d = new Date(day); d.setDate(d.getDate() + 1); setDay(d.getTime()) }
  const isToday = day >= dayStart(Date.now())
  return (<>
    <div className="daynav"><button className="chip" onClick={prev} aria-label="전날">‹</button><b>{dayTitle(day)}{rows && ` · ${people.length}명`}</b><button className="chip" onClick={next} disabled={isToday} aria-label="다음날">›</button></div>
    {err ? <p className="empty">불러오지 못했어요. 인터넷 연결을 확인해 주세요. <button className="linkbtn" onClick={() => setRetry(r => r + 1)}>다시 시도</button></p> : rows === null ? <p className="empty">불러오는 중…</p> : !people.length ? <p className="empty">이 날 읽은 멤버가 아직 없어요.</p> :
      <div className="tlist">{people.map(p => <div key={p.u} className="trow">
        <b>{name(p.u)}{p.u === me && <small>{meHidden ? ' (나 · 나만 보여요)' : ' (나)'}</small>}</b><span className="tm">{span(p.start, p.end)}</span><span className="rg"><Rg s={p.ranges} /></span>
        <span className="mds">{p.modes.map(k => <span key={k} className="md" style={{ ['--mc' as any]: `var(--m-${k})` }}>{MODE[k].k}</span>)}</span>
      </div>)}</div>}
    {rows && !!not.length && <details className="notyet"><summary>아직 안 읽은 멤버 {not.length}명</summary><p>{not.map(m => m.nickname).join(', ')}</p></details>}
  </>)
}

/** 관리자: 멤버별 진도 */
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
// 최고 관리자는 어디에도 표시하지 않아요 (멤버에게는 그냥 한 사람으로 보여요)
const RoleBadge = ({ r }: { r?: string }) => r === 'admin' ? <span className="badge2">관리자</span> : null
const EMPTY: Progress = { books: new Array(66).fill(0), last: 0 }

export function GroupSheet({ onClose, toast, openAccount }: { onClose: () => void; toast: (m: string) => void; openAccount: () => void }) {
  const st = useSync()
  const [gid, setGid] = useState<string | null | undefined | false>(undefined)   // false = 불러오지 못함(인터넷)
  const [retry, setRetry] = useState(0)
  const [members, setMembers] = useState<Member[]>([])
  const [view, setView] = useState<'home' | 'today' | 'members' | 'memory' | 'quarter' | 'manage'>('home')
  const [sel, setSel] = useState<Member | null>(null)
  const [prog, setProg] = useState<Map<string, Progress> | null>(null)
  const [order, setOrder] = useState<'name' | 'pct'>('name')
  const [confirm, setConfirm] = useState<null | 'pin' | 'admin' | 'out'>(null)
  const [openM, setOpenM] = useState<string | null>(null)
  useEffect(() => { tut('page:group') }, [])
  useEffect(() => {
    if (!st.session) return
    let alive = true
    setGid(undefined)
    ;(async () => {
      const { data: g, error: e0 } = await sb!.from('groups').select('id').eq('code', 'HAKJANG').maybeSingle()
      if (e0) throw e0
      if (!g) { if (alive) setGid(null); return }
      const { data: ms, error: e1 } = await sb!.from('group_members').select('user_id').eq('group_id', g.id)
      const ids = (ms || []).map(m => m.user_id as string)
      const { data: ps, error: e2 } = await sb!.from('profiles').select('*').in('id', ids)
      if (e1 || e2) throw e1 || e2
      if (!alive) return
      setMembers(ids.map(id => { const p = (ps as Prof[] | null)?.find(x => x.id === id); return { id, nickname: p?.nickname || '이름 없음', login: p?.login ?? null, role: p?.role || 'member', hide: !!p?.hide_log } })
        .sort((a, b) => a.nickname.localeCompare(b.nickname, 'ko')))
      setGid(g.id)
    })().catch(() => { if (alive) setGid(false) })
    return () => { alive = false }
  }, [st.session, retry])
  const me = st.session?.user.id || ''
  const admin = isAdm(members.find(m => m.id === me)?.role)
  useEffect(() => { if (admin && view === 'members' && !prog) loadProgress().then(setProg, () => toast('진도를 불러오지 못했어요')) }, [admin, view, prog])
  if (!cloudReady || !st.session) return (<Sheet onClose={onClose}><h2>학장교회</h2>
    <p className="empty">로그인하면 오늘 누가 얼마나 읽었는지 함께 볼 수 있어요. 형광펜과 메모는 공유되지 않아요.</p>
    <div className="row">{cloudReady ? <button className="btn" onClick={openAccount}>로그인하고 시작하기</button> : <span className="empty">로그인 서버가 연결되면 쓸 수 있어요.</span>}</div></Sheet>)
  if (gid === undefined) return <Sheet onClose={onClose}><h2>학장교회</h2><p className="empty">불러오는 중…</p></Sheet>
  if (gid === false) return (<Sheet onClose={onClose}><h2>학장교회</h2>
    <p className="empty">불러오지 못했어요. 인터넷 연결을 확인해 주세요.</p><div className="row"><button className="btn" onClick={() => setRetry(r => r + 1)}>다시 시도</button></div></Sheet>)
  if (gid === null) return (<Sheet onClose={onClose}><h2>학장교회</h2>
    <p className="empty">아직 학장교회 멤버로 들어와 있지 않아요. 내 정보에서 로그아웃한 뒤 <b>처음 왔어요</b>에서 이름으로 가입해 주세요.</p></Sheet>)
  const head = <div className="ref" style={{ margin: '0 0 12px' }}>멤버 {members.length}명</div>
  const back = (to: () => void, label: string) => <button className="backbtn" onClick={() => { setConfirm(null); to() }}><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>{label}</button>

  // 관리자가 멤버에게 하는 일: 비밀번호 되돌리기 · 관리자 자격 · 내보내기
  const canManage = (m: Member) => admin && m.id !== me && m.role !== 'super'
  const ask = (m: Member) => confirm === 'pin' ? `${m.nickname}님 비밀번호를 0000으로 되돌릴까요?`
    : confirm === 'out' ? `${m.nickname}님을 학장교회에서 내보낼까요? 멤버 목록과 로그인 이름 목록에서 빠지고, 다른 멤버의 읽기도 볼 수 없게 돼요.`
    : isAdm(m.role) ? `${m.nickname}님의 관리자 자격을 뺄까요?` : `${m.nickname}님을 관리자로 정할까요? 멤버별 진도를 보고 멤버를 관리할 수 있어요.`
  const act = async (m: Member) => {
    const k = confirm; setConfirm(null)
    if (k === 'pin') { const { error } = await sb!.rpc('reset_pin', { p_user: m.id }); toast(error ? '되돌리지 못했어요' : `${m.nickname}님 비밀번호를 0000으로 되돌렸어요`) }
    if (k === 'admin') {
      const on = !isAdm(m.role), { error } = await sb!.rpc('set_admin', { p_user: m.id, p_on: on })
      if (error) { toast('바꾸지 못했어요'); return }
      const n = { ...m, role: on ? 'admin' : 'member' }; if (sel) setSel(n); setMembers(ms => ms.map(x => x.id === n.id ? n : x)); toast(on ? `${m.nickname}님을 관리자로 정했어요` : '관리자 자격을 뺐어요')
    }
    if (k === 'out') {
      const { error } = await sb!.rpc('remove_member', { p_user: m.id })
      if (error) { toast(/function|schema/i.test(error.message) ? '서버 설정(SQL)을 먼저 해 주세요' : '내보내지 못했어요'); return }
      setMembers(ms => ms.filter(x => x.id !== m.id)); setSel(null); setOpenM(null); toast(`${m.nickname}님을 내보냈어요`)
    }
  }
  const actions = (m: Member) => (<div className="card mgmt2">
    {confirm ? <><span>{ask(m)}</span>
      <div className="row"><button className="chip" onClick={() => setConfirm(null)}>아니요</button><button className={'btn' + (confirm === 'out' ? ' danger' : '')} onClick={() => act(m)}>{confirm === 'out' ? '내보내기' : '네'}</button></div></>
      : <><button className="linkbtn" onClick={() => setConfirm('admin')}>{isAdm(m.role) ? '관리자 자격 빼기' : '관리자 자격 주기'}</button>
        <button className="linkbtn" onClick={() => setConfirm('pin')} disabled={!m.login}>비밀번호 0000으로 되돌리기</button>
        <button className="linkbtn danger" onClick={() => setConfirm('out')}>학장교회에서 내보내기</button></>}
  </div>)

  // 멤버 한 명
  if (sel) {
    const p = prog?.get(sel.id) || EMPTY
    return (<Sheet onClose={onClose}>
      {back(() => setSel(null), '멤버 목록으로')}
      <h2 className="gname">{sel.nickname}<RoleBadge r={sel.role} /></h2>
      <div className="ref" style={{ margin: '2px 0 12px' }}>{[sel.login ? `아이디 ${sel.login}` : sel.role === 'super' ? '' : '예전 계정', sel.hide && sel.id !== me ? '날마다 기록은 숨김' : p.last ? `마지막으로 읽은 때 ${dayLabel(p.last)}` : '아직 읽은 기록이 없어요'].filter(Boolean).join(' · ')}</div>
      <div className="card"><ProgressView p={p} /></div>
      {canManage(sel) && actions(sel)}
    </Sheet>)
  }
  // 오늘 읽은 멤버 (관리자 화면에서 들어옴)
  if (view === 'today') return (<Sheet onClose={onClose}>{back(() => setView('home'), '뒤로')}<h2 className="gname">오늘 읽은 멤버</h2><TodayList members={members} me={me} /></Sheet>)
  // 멤버별 진도
  if (view === 'members') {
    const today = dayStart(Date.now())
    const list = members.map(m => ({ m, p: prog?.get(m.id) || EMPTY })).map(x => ({ ...x, all: sum(x.p.books) }))
    if (order === 'pct') list.sort((a, b) => b.all - a.all || a.m.nickname.localeCompare(b.m.nickname, 'ko'))
    return (<Sheet onClose={onClose}>{back(() => setView('home'), '뒤로')}
      <div className="ph" style={{ marginTop: 6 }}><h2 className="gname">멤버별 진도</h2>
        <div className="seg small">{([['name', '이름순'], ['pct', '진도순']] as const).map(([k, t]) => <button key={k} aria-pressed={order === k} onClick={() => setOrder(k)}>{t}</button>)}</div></div>
      {!prog ? <p className="empty">불러오는 중…</p> : <div className="mlist plist">{list.map(({ m, p, all }) =>
        <button key={m.id} onClick={() => setSel(m)}><span><b>{m.nickname}<RoleBadge r={m.role} /></b><small>{[m.login || (m.role === 'super' ? '' : '예전 계정'), m.hide && m.id !== me ? '기록 숨김' : p.last >= today ? '오늘 읽음' : ''].filter(Boolean).join(' · ')}</small></span>
          <span className="pv2"><b>{pct(all, ALL_CH)}%</b><span className="pt"><i style={{ width: pct(all, ALL_CH) + '%' }} /></span></span></button>)}</div>}
    </Sheet>)
  }
  // 암송 확인 (관리자)
  if (view === 'memory' && admin) return (<Sheet onClose={onClose}>{back(() => setView('home'), '뒤로')}<h2 className="gname">암송 확인</h2><MemoryCheck members={members} toast={toast} /></Sheet>)
  // 분기 암송 구절 (관리자)
  if (view === 'quarter' && admin) return (<Sheet onClose={onClose}>{back(() => setView('home'), '뒤로')}<h2 className="gname">분기 암송 구절</h2><QuarterEdit toast={toast} /></Sheet>)
  // 멤버 관리 (관리자): 이름을 누르면 할 일이 펼쳐져요
  if (view === 'manage' && admin) return (<Sheet onClose={onClose}>{back(() => { setOpenM(null); setView('home') }, '뒤로')}
    <h2 className="gname">멤버 관리</h2>{head}
    <div className="mglist">{members.map(m => { const open = openM === m.id
      return (<div key={m.id} className={'mgrow' + (open ? ' open' : '')}>
        <button onClick={() => { setConfirm(null); setOpenM(open ? null : m.id) }} disabled={!canManage(m)} aria-expanded={open}>
          <span><b>{m.nickname}<RoleBadge r={m.role} /></b><small>{m.id === me ? '나' : m.login || (m.role === 'super' ? '' : '예전 계정')}</small></span>{canManage(m) && <i aria-hidden="true">{open ? '⌃' : '⌄'}</i>}</button>
        {open && actions(m)}
      </div>) })}</div>
  </Sheet>)
  // 처음 화면
  return (<Sheet onClose={onClose}>
    <h2>학장교회</h2>{head}
    {admin ? <div className="bigbtns">
      <button className="bigbtn" onClick={() => setView('today')}>
        <svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4M8.5 15l2.2 2 4.8-4.5" /></svg>
        <span><b>오늘 읽은 멤버</b><small>누가 몇 시에 몇 장 읽었는지</small></span><i aria-hidden="true">›</i></button>
      <button className="bigbtn" onClick={() => setView('members')}>
        <svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>
        <span><b>멤버별 진도</b><small>성경을 몇 % 읽었는지</small></span><i aria-hidden="true">›</i></button>
      <button className="bigbtn" onClick={() => setView('memory')}>
        <IcMemory size={40} />
        <span><b>암송 확인</b><small>말씀 정하기 · 누가 외웠는지</small></span><i aria-hidden="true">›</i></button>
      <button className="bigbtn" onClick={() => setView('quarter')}>
        <svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" /></svg>
        <span><b>분기 암송 구절</b><small>분기마다 암송할 말씀 정하기</small></span><i aria-hidden="true">›</i></button>
      <button className="bigbtn" onClick={() => setView('manage')}>
        <svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5M16 11h6M19 8v6" /></svg>
        <span><b>멤버 관리</b><small>관리자 자격 주기 · 내보내기</small></span><i aria-hidden="true">›</i></button>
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

/** 문의 · 건의함 (최고 관리자 계정에만 보여요) */
type Fb = { id: number; user_id: string | null; email: string | null; kind: string | null; body: string; created_at: string; done: boolean }
function FeedbackInbox({ toast, onBack }: { toast: (m: string) => void; onBack: () => void }) {
  const [list, setList] = useState<Fb[] | null>(null), [names, setNames] = useState<Record<string, string>>({})
  const [show, setShow] = useState<'new' | 'all'>('new'), [del, setDel] = useState<number | null>(null)
  useEffect(() => {
    sb!.from('feedback').select('id,user_id,email,kind,body,created_at,done').order('created_at', { ascending: false }).limit(300).then(async ({ data, error }) => {
      if (error) { toast('불러오지 못했어요'); setList([]); return }
      const fs = (data || []) as Fb[]; setList(fs)
      const ids = [...new Set(fs.map(f => f.user_id).filter(Boolean))] as string[]
      if (ids.length) { const { data: ps } = await sb!.from('profiles').select('id,nickname').in('id', ids); setNames(Object.fromEntries((ps || []).map((p: any) => [p.id, p.nickname]))) }
    })
  }, [])
  const setDone = async (f: Fb, done: boolean) => {
    const { error } = await sb!.from('feedback').update({ done }).eq('id', f.id)
    if (error) { toast('바꾸지 못했어요'); return }
    setList(l => l!.map(x => x.id === f.id ? { ...x, done } : x))
  }
  const remove = async (f: Fb) => {
    const { error } = await sb!.from('feedback').delete().eq('id', f.id)
    if (error) { toast('지우지 못했어요'); return }
    setList(l => l!.filter(x => x.id !== f.id)); setDel(null); toast('지웠어요')
  }
  const fresh = (list || []).filter(f => !f.done), shown = show === 'new' ? fresh : list || []
  const who = (f: Fb) => (f.user_id && names[f.user_id]) || loginOf(f.email || '') || f.email || '알 수 없음'
  return (<>
    <button className="backbtn" onClick={onBack}><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>내 정보로</button>
    <h2>문의 · 건의함</h2>
    <div className="seg authseg lgtabs" role="tablist">
      <button role="tab" aria-selected={show === 'new'} onClick={() => setShow('new')}>새 글 {fresh.length}</button>
      <button role="tab" aria-selected={show === 'all'} onClick={() => setShow('all')}>전체 {list?.length ?? 0}</button>
    </div>
    {!list ? <p className="empty">불러오는 중…</p> : !shown.length ? <p className="empty">{show === 'new' ? '새로 온 글이 없어요.' : '아직 들어온 글이 없어요.'}</p>
      : <div className="fblist">{shown.map(f => (<article key={f.id} className={'fbitem' + (f.done ? ' done' : '')}>
        <div className="fbh"><b>{who(f)}</b>{f.kind && <span className="fbk">{f.kind}</span>}<span className="tm">{dayLabel(+new Date(f.created_at))} {new Date(f.created_at).toTimeString().slice(0, 5)}</span></div>
        <p>{f.body}</p>
        <div className="fba">{del === f.id
          ? <><span>이 글을 지울까요?</span><button className="chip" onClick={() => setDel(null)}>아니요</button><button className="btn danger sm" onClick={() => remove(f)}>지우기</button></>
          : <><button className="linkbtn" onClick={() => setDel(f.id)}>지우기</button>
            <button className={'chip' + (f.done ? '' : ' on')} onClick={() => setDone(f, !f.done)}>{f.done ? '다시 새 글로' : '✓ 확인했어요'}</button></>}</div>
      </article>))}</div>}
  </>)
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
  return (<div className="appver"><span>앱 버전 {__APP_VERSION__}<br /><small>낱말 뜻풀이 출처: 우리말샘(국립국어원, CC BY-SA)</small></span><button className="linkbtn" disabled={busy} onClick={check}>{busy ? '확인 중…' : '새 버전 확인'}</button></div>)
}
