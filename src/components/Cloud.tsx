// 로그인·회원가입, 내 정보, 그룹 성경 읽기
import { useEffect, useState, useSyncExternalStore } from 'react'
import { cloudReady, sb, signIn, signOut, signUp, syncState, syncSubscribe, updateChurch } from '../lib/sync'
import { Sheet, MODE, MODES, dayLabel, dayKey, span, summarize } from './Sheets'
import { tut } from '../lib/tut'
import { saveSettings, settings, type Log } from '../lib/model'
import { TIMES, disablePush, enablePush, pushBlocked, pushStatus, sendGroupPush, setRemind, timeLabel } from '../lib/push'

export const useSync = () => useSyncExternalStore(syncSubscribe, syncState)

const HOME_CHURCH = '학장교회'
/** 교회 고르기: 학장교회 또는 기타 교회(직접 입력) */
function ChurchPick({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const other = value !== HOME_CHURCH
  return (<>
    <div className="chips" role="radiogroup" aria-label="교회">
      <button type="button" role="radio" aria-checked={!other} className="chip big" aria-pressed={!other} onClick={() => onChange(HOME_CHURCH)}>{HOME_CHURCH}</button>
      <button type="button" role="radio" aria-checked={other} className="chip big" aria-pressed={other} onClick={() => onChange(other ? value : '')}>기타 교회</button>
    </div>
    {other && <input className="field" aria-label="교회 이름" required autoFocus value={value} maxLength={30} onChange={e => onChange(e.target.value)} placeholder="교회 이름을 입력해 주세요" />}
  </>)
}

/** 로그인 · 회원가입 (처음 화면과 내 정보에서 같이 씀). 가입하면 바로 로그인돼요. */
export function AuthForms({ toast, onDone, start = 'join' }: { toast: (m: string) => void; onDone?: (joined: boolean) => void; start?: 'login' | 'join' }) {
  const [tab, setTab] = useState<'login' | 'join'>(start)
  const [email, setEmail] = useState(''), [pw, setPw] = useState(''), [pw2, setPw2] = useState(''), [busy, setBusy] = useState(false)
  const [name, setName] = useState(''), [church, setChurch] = useState(HOME_CHURCH)
  return (<>
    <div className="seg authseg" role="tablist" aria-label="로그인 또는 회원가입">
      <button role="tab" aria-selected={tab === 'join'} onClick={() => setTab('join')}>회원가입</button>
      <button role="tab" aria-selected={tab === 'login'} onClick={() => setTab('login')}>로그인</button>
    </div>
    {tab === 'login' ? (
      <form className="card authform" onSubmit={async e => { e.preventDefault(); setBusy(true)
        try { await signIn(email.trim(), pw); toast('로그인했어요'); onDone?.(false) } catch (er: any) { toast(er.message) } setBusy(false) }}>
        <label className="sub" htmlFor="em">이메일</label>
        <input id="em" className="field" type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="name@example.com" />
        <label className="sub" htmlFor="pw">비밀번호</label>
        <input id="pw" className="field" type="password" required minLength={6} autoComplete="current-password" value={pw} onChange={e => setPw(e.target.value)} />
        <button className="btn wide" disabled={busy}>{busy ? '로그인하는 중…' : '로그인'}</button>
        <p className="empty small">처음이신가요? 위의 <b>회원가입</b>을 눌러 주세요.</p>
      </form>
    ) : (
      <form className="card authform" onSubmit={async e => { e.preventDefault()
        if (!church.trim()) { toast('교회 이름을 입력해 주세요'); return }
        if (pw !== pw2) { toast('비밀번호가 서로 달라요'); return }
        setBusy(true)
        try { await signUp(email.trim(), pw, name.trim(), church.trim()); toast(`${name.trim()}님, 환영해요!`); onDone?.(true) } catch (er: any) { toast(er.message) } setBusy(false) }}>
        <label className="sub">교회</label>
        <ChurchPick value={church} onChange={setChurch} />
        <label className="sub" htmlFor="nm">이름</label>
        <input id="nm" className="field" required maxLength={20} autoComplete="name" value={name} onChange={e => setName(e.target.value)} placeholder="예: 홍길동" />
        <label className="sub" htmlFor="em2">이메일</label>
        <input id="em2" className="field" type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="name@example.com" />
        <label className="sub" htmlFor="pw2a">비밀번호 (6자 이상)</label>
        <input id="pw2a" className="field" type="password" required minLength={6} autoComplete="new-password" value={pw} onChange={e => setPw(e.target.value)} />
        <label className="sub" htmlFor="pw2b">비밀번호 확인</label>
        <input id="pw2b" className="field" type="password" required minLength={6} autoComplete="new-password" value={pw2} onChange={e => setPw2(e.target.value)} />
        <button className="btn wide" disabled={busy}>{busy ? '가입하는 중…' : '회원가입하고 시작하기'}</button>
        <p className="empty small">가입하면 바로 로그인돼요.</p>
      </form>
    )}
  </>)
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

export function AccountSheet({ onClose, toast, onTutorial }: { onClose: () => void; toast: (m: string) => void; onTutorial: () => void }) {
  const st = useSync()
  const [nick, setNick] = useState(''), [hasName, setHasName] = useState(true), [myChurch, setMyChurch] = useState(''), [editChurch, setEditChurch] = useState(false)
  const [fb, setFb] = useState(false), [out, setOut] = useState(false)
  useEffect(() => {
    if (!st.session || !sb) return
    sb.from('profiles').select('nickname').eq('id', st.session.user.id).maybeSingle().then(({ data }) => { const n = data?.nickname || st.session?.user.user_metadata?.name || ''; setNick(n); setHasName(!!n) })
    setMyChurch(st.session.user.user_metadata?.church || '')
  }, [st.session])
  const th = settings().theme
  const menu = (<><div className="card thcard"><span><b>화면</b><small>밤에는 어둡게 보면 눈이 편해요</small></span>
    <div className="seg small">{([['auto', '자동'], ['light', '밝게'], ['dark', '어둡게']] as const).map(([k, t]) => <button key={k} aria-pressed={th === k} onClick={() => saveSettings({ theme: k })}>{t}</button>)}</div></div>
    <div className="mlist">
    <button onClick={onTutorial}><span><b>사용법 배우기</b><small>형광펜·사전·메모·글자 크기·그룹을 직접 해 보며 배워요</small></span>›</button>
    {st.session && <button onClick={() => setFb(!fb)} aria-expanded={fb}><span><b>문의 · 건의하기</b><small>불편한 점이나 바라는 기능을 알려 주세요</small></span>{fb ? '⌄' : '›'}</button>}
  </div><AppVersion toast={toast} /></>)
  if (!cloudReady) return (<Sheet onClose={onClose}><h2>내 정보</h2>
    <p className="empty">로그인 서버가 아직 연결되지 않았어요. 지금은 이 기기에만 저장돼요.</p>{menu}</Sheet>)
  if (!st.session) return (<Sheet onClose={onClose}>
    <h2>내 정보</h2>
    <p className="empty" style={{ marginTop: 0 }}>로그인하면 형광펜·메모·필사·기록이 휴대폰과 PC에 똑같이 맞춰져요.</p>
    <AuthForms toast={toast} start="login" />
    {menu}
  </Sheet>)
  const saveNick = async () => { const n = nick.trim().slice(0, 20); const { error } = await sb!.from('profiles').upsert({ id: st.session!.user.id, nickname: n }); toast(error ? '이름을 저장하지 못했어요' : '이름을 저장했어요') }
  return (<Sheet onClose={onClose}>
    <h2>내 정보</h2>
    <div className="card profile">
      {hasName ? <div className="pname">{nick}</div>
        : <div style={{ display: 'flex', gap: 8 }}><input id="nk" className="field" value={nick} maxLength={20} onChange={e => setNick(e.target.value)} placeholder="이름을 입력해 주세요" /><button className="btn" onClick={async () => { await saveNick(); setHasName(!!nick.trim()) }}>저장</button></div>}
      <div className="ref" style={{ margin: 0 }}>{st.session.user.email}</div>
      <div className="churchrow"><span className="clabel">교회</span>
        {editChurch ? null : <><span className="cval">{myChurch || '아직 정하지 않았어요'}</span><button className="chip" onClick={() => { setMyChurch(myChurch || HOME_CHURCH); setEditChurch(true) }}>바꾸기</button></>}</div>
      {editChurch && <>
        <ChurchPick value={myChurch} onChange={setMyChurch} />
        <div className="row" style={{ marginTop: 4 }}><button className="btn ghost" onClick={() => { setEditChurch(false); setMyChurch(st.session?.user.user_metadata?.church || '') }}>취소</button>
          <button className="btn" onClick={async () => { if (!myChurch.trim()) { toast('교회 이름을 입력해 주세요'); return } try { await updateChurch(myChurch.trim()); setEditChurch(false); toast('교회를 바꿨어요') } catch (er: any) { toast(er.message) } }}>저장</button></div>
      </>}
      <div className="profout">{out
        ? <><span>정말 로그아웃할까요?</span><button className="chip" onClick={() => setOut(false)}>아니요</button><button className="btn danger" onClick={async () => { await signOut(); toast('로그아웃했어요'); onClose() }}>로그아웃</button></>
        : <button className="linkbtn" onClick={() => setOut(true)}>로그아웃</button>}</div>
    </div>
    <NotifyCard toast={toast} />
    {menu}
    {fb && <Feedback toast={toast} email={st.session.user.email || ''} onDone={() => setFb(false)} />}
  </Sheet>)
}

type Group = { id: string; name: string; code: string; owner: string }
type Member = { user_id: string; nickname: string }
type Feed = { user_id: string; key: string; data: Log }

export function GroupSheet({ onClose, toast, openAccount }: { onClose: () => void; toast: (m: string) => void; openAccount: () => void }) {
  const st = useSync()
  const [groups, setGroups] = useState<Group[] | null>(null)
  const [open, setOpen] = useState<Group | null>(null)
  const [form, setForm] = useState<null | 'new' | 'join'>(null)
  const [name, setName] = useState(''), [code, setCode] = useState('')
  const load = async () => { const { data } = await sb!.from('groups').select('id,name,code,owner').order('created_at'); setGroups(data || []) }
  useEffect(() => { tut('page:group') }, [])
  useEffect(() => { if (st.session) load() }, [st.session])
  if (!cloudReady || !st.session) return (<Sheet onClose={onClose}><h2>그룹 성경 읽기</h2>
    <p className="empty">지인들과 그룹을 만들면 하루하루 누가 얼마나 읽고·듣고·필사했는지 자동으로 공유돼요. 형광펜과 메모는 공유되지 않아요.</p>
    <div className="row">{cloudReady ? <button className="btn" onClick={openAccount}>로그인하고 시작하기</button> : <span className="empty">로그인 서버가 연결되면 쓸 수 있어요.</span>}</div></Sheet>)
  const me = st.session.user.id
  if (open) return <GroupDetail g={open} me={me} onBack={() => { setOpen(null); load() }} onClose={onClose} toast={toast} />
  const create = async (e: React.FormEvent) => { e.preventDefault(); if (!name.trim()) return
    const { data, error } = await sb!.rpc('create_group', { group_name: name.trim() }); if (error) { toast('그룹을 만들지 못했어요'); return }
    setName(''); setForm(null); toast('그룹을 만들었어요 · 멤버 관리에서 초대해요'); await load(); setOpen(data) }
  const join = async (e: React.FormEvent) => { e.preventDefault(); if (!code.trim()) return
    const { data, error } = await sb!.rpc('join_group', { invite: code.trim() }); if (error) { toast('그 코드의 그룹을 찾지 못했어요'); return }
    setCode(''); setForm(null); toast(`'${data.name}'에 들어갔어요`); await load(); setOpen(data) }
  return (<Sheet onClose={onClose}>
    <h2>그룹</h2>
    <div className="sub" style={{ marginTop: 0 }}>내 그룹</div>
    {groups === null ? <p className="empty">불러오는 중…</p> : groups.length ? <div className="cards">{groups.map(g => (
      <button key={g.id} className="card gcard big" onClick={() => setOpen(g)}><b>{g.name}</b><span className="ref">{g.owner === me ? '내가 만든 그룹' : '참여한 그룹'}</span><span className="chev">›</span></button>))}</div>
      : <p className="empty">아직 들어간 그룹이 없어요. 아래에서 새로 만들거나 받은 초대 코드로 참여해요.</p>}
    <div className="gsep" />
    <div className="gacts2">
      <button className={'gact' + (form === 'new' ? ' on' : '')} onClick={() => setForm(form === 'new' ? null : 'new')}><b>＋ 새 그룹 만들기</b><span>지인들과 함께 읽을 그룹을 만들어요</span></button>
      <button className={'gact' + (form === 'join' ? ' on' : '')} onClick={() => setForm(form === 'join' ? null : 'join')}><b>초대 코드로 참여하기</b><span>받은 6자리 코드를 넣어요</span></button>
    </div>
    {form === 'new' && <form className="card" onSubmit={create}>
      <label className="sub" htmlFor="gn" style={{ display: 'block', marginTop: 0 }}>그룹 이름</label>
      <div style={{ display: 'flex', gap: 8 }}><input id="gn" className="field" autoFocus value={name} maxLength={30} onChange={e => setName(e.target.value)} placeholder="예: 중간반 성경 읽기" /><button className="btn">만들기</button></div>
    </form>}
    {form === 'join' && <form className="card" onSubmit={join}>
      <label className="sub" htmlFor="gc" style={{ display: 'block', marginTop: 0 }}>받은 초대 코드</label>
      <div style={{ display: 'flex', gap: 8 }}><input id="gc" className="field" autoFocus value={code} maxLength={8} onChange={e => setCode(e.target.value.toUpperCase())} placeholder="6자리 코드" style={{ textTransform: 'uppercase' }} /><button className="btn">참여</button></div>
    </form>}
  </Sheet>)
}

function GroupDetail({ g: g0, me, onBack, onClose, toast }: { g: Group; me: string; onBack: () => void; onClose: () => void; toast: (m: string) => void }) {
  const [g, setG] = useState(g0)
  const [readTime, setReadTime] = useState<string | null>(null)
  const [newName, setNewName] = useState(g0.name)
  const [sendOpen, setSendOpen] = useState(false), [msg, setMsg] = useState(''), [sending, setSending] = useState(false)
  useEffect(() => { sb!.from('groups').select('read_time').eq('id', g0.id).maybeSingle().then(({ data }) => setReadTime((data as any)?.read_time ?? null)) }, [g0.id])
  const owner = g.owner === me
  const rename = async () => {
    const n = newName.trim().slice(0, 30); if (!n || n === g.name) return
    const { error } = await sb!.from('groups').update({ name: n }).eq('id', g.id)
    if (error) { toast('이름을 바꾸지 못했어요'); return } setG({ ...g, name: n }); toast('그룹 이름을 바꿨어요')
  }
  const saveTime = async (t: string | null) => {
    const { error } = await sb!.from('groups').update({ read_time: t }).eq('id', g.id)
    if (error) { toast('읽는 시간을 저장하지 못했어요 (관리자 설정이 필요해요)'); return } setReadTime(t); toast(t ? `매일 ${timeLabel(t)}에 알림을 켠 멤버에게 알려 줘요` : '함께 읽는 시간을 껐어요')
  }
  const send = async (m: string) => {
    if (!m.trim()) return; setSending(true)
    const n = await sendGroupPush(g.id, m.trim()); setSending(false)
    if (n < 0) toast('보내지 못했어요. 잠시 뒤 다시 해 주세요')
    else if (n === 0) toast('알림을 켠 멤버가 아직 없어요 (1분에 한 번 보낼 수 있어요)')
    else { toast(`${n}대의 휴대폰에 알림을 보냈어요`); setSendOpen(false); setMsg('') }
  }
  const [members, setMembers] = useState<Member[]>([])
  const [feed, setFeed] = useState<Feed[] | null>(null)
  const [hearts, setHearts] = useState<Record<string, string[]>>({})
  const [manage, setManage] = useState(false), [invite, setInvite] = useState(false), [leave, setLeave] = useState(false)
  const load = async () => {
    const { data: ms } = await sb!.from('group_members').select('user_id').eq('group_id', g.id)
    const ids = (ms || []).map(m => m.user_id)
    const { data: ps } = await sb!.from('profiles').select('id,nickname').in('id', ids)
    setMembers(ids.map(id => ({ user_id: id, nickname: ps?.find(p => p.id === id)?.nickname || '이름 없음' })))
    const since = Date.now() - 14 * 864e5
    const { data: it } = await sb!.from('items').select('user_id,key,data').eq('kind', 'log').eq('deleted', false).in('user_id', ids).gte('data->>start', String(since)).order('synced_at', { ascending: false }).limit(500)
    setFeed((it || []) as Feed[])
    const { data: rs } = await sb!.from('reactions').select('item_user,item_key,user_id').eq('group_id', g.id).like('item_key', 'day:%')
    const h: Record<string, string[]> = {}; (rs || []).forEach(r => { (h[r.item_user + '|' + r.item_key] ||= []).push(r.user_id) }); setHearts(h)
  }
  useEffect(() => { load() }, [g.id])
  const nameOf = (u: string) => u === me ? '나' : members.find(m => m.user_id === u)?.nickname || '…'
  // one card per day; inside, one block per person with a line per 읽음/들음/필사 and one ♥
  const days = new Map<string, Map<string, Feed[]>>()
  ;(feed || []).forEach(f => { const d = dayKey(f.data.start); if (!days.has(d)) days.set(d, new Map()); const m = days.get(d)!; if (!m.has(f.user_id)) m.set(f.user_id, []); m.get(f.user_id)!.push(f) })
  const dayList = [...days.entries()].sort((a, b) => a[0] < b[0] ? 1 : -1)
  const week = Date.now() - 7 * 864e5
  const toggle = async (u: string, day: string) => {
    const key = 'day:' + day, k = u + '|' + key, mine = hearts[k]?.includes(me)
    setHearts(h => ({ ...h, [k]: mine ? (h[k] || []).filter(x => x !== me) : [...(h[k] || []), me] }))
    if (mine) await sb!.from('reactions').delete().match({ group_id: g.id, item_user: u, item_key: key, user_id: me })
    else await sb!.from('reactions').insert({ group_id: g.id, item_user: u, item_key: key })
  }
  const share = async () => {
    const text = `말씀동행 '${g.name}' 그룹에 초대해요. 앱에서 그룹 → 초대 코드로 참여하기 → ${g.code}`
    try { if (navigator.share) { await navigator.share({ title: '말씀동행 그룹 초대', text, url: location.origin }); return } } catch { /* cancelled */ }
    navigator.clipboard?.writeText(text).then(() => toast('초대 문구를 복사했어요'), () => toast(g.code))
  }
  return (<Sheet onClose={onClose}>
    <div className="gtop">
      <button className="chip" onClick={onBack}>‹ 그룹</button>
      <div className="gtitle"><h2 className="gname">{g.name}</h2><button className="chip" aria-pressed={manage} onClick={() => setManage(!manage)}>{owner ? '그룹 관리' : '멤버'}</button></div>
      {readTime && <div className="gtime">함께 읽는 시간 · 매일 {timeLabel(readTime)}</div>}
    </div>
    <div className="gacts3">
      <button className="btn ghost sm" aria-expanded={sendOpen} onClick={() => setSendOpen(!sendOpen)}>🔔 알림 보내기</button>
    </div>
    {sendOpen && <div className="card gsend">
      <div className="sub" style={{ marginTop: 0 }}>그룹 멤버에게 알림 보내기</div>
      <div className="chips">{['오늘 말씀 함께 읽어요 🙏', '다들 힘내요! 오늘도 한 장씩', '읽고 기록에 남겨 주세요'].map(t => <button key={t} className="chip" disabled={sending} onClick={() => send(t)}>{t}</button>)}</div>
      <div style={{ display: 'flex', gap: 8, marginTop: 8 }}><input className="field" value={msg} maxLength={80} onChange={e => setMsg(e.target.value)} placeholder="직접 쓰기 (80자까지)" /><button className="btn" disabled={sending || !msg.trim()} onClick={() => send(msg)}>보내기</button></div>
      <p className="empty small" style={{ margin: '6px 0 0' }}>알림을 켠 멤버의 휴대폰에 떠요. 내 정보 → 알림에서 켤 수 있어요.</p>
    </div>}
    {manage && <div className="card mgmt">
      {owner && <>
        <div className="sub" style={{ marginTop: 0 }}>그룹 이름</div>
        <div style={{ display: 'flex', gap: 8 }}><input className="field" value={newName} maxLength={30} onChange={e => setNewName(e.target.value)} /><button className="btn" disabled={!newName.trim() || newName.trim() === g.name} onClick={rename}>바꾸기</button></div>
        <div className="sub">함께 읽는 시간</div>
        <select className="field" value={readTime || ''} onChange={e => saveTime(e.target.value || null)} aria-label="함께 읽는 시간">
          <option value="">정하지 않음</option>{TIMES.map(t => <option key={t} value={t}>매일 {timeLabel(t)}</option>)}
        </select>
        <p className="empty small" style={{ margin: '4px 0 10px' }}>정한 시간에 알림을 켠 멤버의 휴대폰으로 알려 줘요.</p>
      </>}
      <div className="sub" style={{ marginTop: 0 }}>멤버 {members.length}명</div>
      <ul className="mlist2">{members.map(m => <li key={m.user_id}>{nameOf(m.user_id)}{m.user_id === g.owner && <span className="badge2">만든 사람</span>}</li>)}</ul>
      {!invite ? <button className="btn" onClick={() => setInvite(true)}>초대하기</button>
        : <div className="invite"><span className="ref">이 코드를 받은 사람이 <b>그룹 → 초대 코드로 참여하기</b>에 넣으면 들어와요</span>
          <div className="code">{g.code}</div><button className="btn" onClick={share}>초대 문구 보내기</button></div>}
      <div className="profout">{leave
        ? <><span>이 그룹에서 나갈까요?</span><button className="chip" onClick={() => setLeave(false)}>아니요</button><button className="btn danger" onClick={async () => { await sb!.from('group_members').delete().match({ group_id: g.id, user_id: me }); toast('그룹에서 나왔어요'); onBack() }}>나가기</button></>
        : <button className="linkbtn" onClick={() => setLeave(true)}>그룹 나가기</button>}</div>
    </div>}
    <div className="card wkcard"><div className="sub" style={{ marginTop: 0 }}>이번 주</div>
      {members.map(m => { const mine = (feed || []).filter(f => f.user_id === m.user_id && f.data.start >= week)
        const ch = (mode: string) => new Set(mine.filter(f => f.data.mode === mode).map(f => `${f.data.b}:${f.data.c}`)).size
        return <div key={m.user_id} className="wkr"><b>{nameOf(m.user_id)}</b>{MODES.map(md => <span key={md}><i style={{ background: `var(--m-${md})` }} />{ch(md)}장</span>)}</div> })}
      <div className="wklegend">{MODES.map(md => <span key={md}><i style={{ background: `var(--m-${md})` }} />{MODE[md].k}</span>)}</div>
    </div>
    {feed === null ? <p className="empty">불러오는 중…</p> : !feed.length ? <p className="empty">최근 2주 동안의 기록이 아직 없어요. 읽거나 듣거나 필사·낭독하면 여기에 자동으로 올라와요.</p> :
      dayList.map(([day, people]) => (<div key={day}><div className="lg-day">{dayLabel(Math.max(...[...people.values()].flat().map(f => f.data.start)))}</div>
        {[...people.entries()].map(([u, fs]) => { const k = u + '|day:' + day, n = hearts[k]?.length || 0, mine = hearts[k]?.includes(me)
          const sum = summarize(fs.map(f => ({ ...f.data, id: f.key })))[0]
          return (<div key={u} className="card pday">
            <div className="pdhead"><b>{nameOf(u)}</b>
              <button className={'heart' + (mine ? ' on' : '')} onClick={() => toggle(u, day)} aria-label={`${nameOf(u)} 응원하기`} disabled={u === me && !n}>♥{n ? ' ' + n : ''}</button></div>
            {sum.modes.map(m => <div key={m.mode} className="pdline" style={{ ['--mc' as any]: `var(--m-${m.mode})` }}><span className="mk">{MODE[m.mode].k}</span><span className="rg">{m.ranges}</span><span className="tm">{span(m.start, m.end)}</span></div>)}
          </div>) })}</div>))}
  </Sheet>)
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

/** 내 정보 → 알림: 켜기·끄기, 매일 읽을 시간 */
function NotifyCard({ toast }: { toast: (m: string) => void }) {
  const blocked = pushBlocked()
  const [st, setSt] = useState<{ on: boolean; time: string | null } | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (!blocked) pushStatus().then(setSt, () => setSt({ on: false, time: null })) }, [])
  const toggle = async (on: boolean) => {
    setBusy(true)
    try {
      if (on) { const why = await enablePush(); if (why) { toast(why); return } setSt({ on: true, time: st?.time ?? null }); toast('알림을 켰어요') }
      else { await disablePush(); setSt({ on: false, time: null }); toast('알림을 껐어요') }
    } finally { setBusy(false) }
  }
  const pick = async (t: string | null) => { if (await setRemind(t)) { setSt(s => s && { ...s, time: t }); toast(t ? `매일 ${timeLabel(t)}에 알려 줄게요` : '매일 알림을 껐어요') } else toast('저장하지 못했어요') }
  return (<div className="card ncard">
    <label className="sw"><input type="checkbox" checked={!!st?.on} disabled={!!blocked || busy || !st} onChange={e => toggle(e.target.checked)} /><span className="swk" />알림 받기</label>
    {blocked ? <p className="empty small" style={{ margin: '6px 0 0' }}>{blocked}</p>
      : st?.on ? <>
        <div className="sub">매일 성경 읽을 시간</div>
        <select className="field" value={st.time || ''} onChange={e => pick(e.target.value || null)} aria-label="매일 성경 읽을 시간">
          <option value="">알리지 않음</option>{TIMES.map(t => <option key={t} value={t}>매일 {timeLabel(t)}</option>)}
        </select>
        <p className="empty small" style={{ margin: '6px 0 0' }}>그룹의 함께 읽는 시간과 그룹 멤버가 보낸 알림도 받아요.</p>
      </> : <p className="empty small" style={{ margin: '6px 0 0' }}>켜면 성경 읽을 시간과 그룹 알림을 휴대폰으로 받아요.</p>}
  </div>)
}
