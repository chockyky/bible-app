// 내 정보(로그인·동기화) and 그룹 성경 읽기
import { useEffect, useState, useSyncExternalStore } from 'react'
import { cloudReady, sb, signIn, signOut, signUp, syncNow, syncState, syncSubscribe, updateChurch } from '../lib/sync'
import { Sheet, FontSize, MODE, dayLabel, dayKey, hm, span, summarize } from './Sheets'
import type { Log } from '../lib/model'

const useSync = () => useSyncExternalStore(syncSubscribe, syncState)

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

export function AccountSheet({ onClose, toast }: { onClose: () => void; toast: (m: string) => void }) {
  const st = useSync()
  const [tab, setTab] = useState<'login' | 'join'>('login')
  const [email, setEmail] = useState(''), [pw, setPw] = useState(''), [pw2, setPw2] = useState(''), [busy, setBusy] = useState(false)
  const [name, setName] = useState(''), [church, setChurch] = useState(HOME_CHURCH)
  const [nick, setNick] = useState(''), [hasName, setHasName] = useState(true), [myChurch, setMyChurch] = useState(''), [editChurch, setEditChurch] = useState(false)
  useEffect(() => {
    if (!st.session || !sb) return
    sb.from('profiles').select('nickname').eq('id', st.session.user.id).maybeSingle().then(({ data }) => { const n = data?.nickname || st.session?.user.user_metadata?.name || ''; setNick(n); setHasName(!!n) })
    setMyChurch(st.session.user.user_metadata?.church || '')
  }, [st.session])
  if (!cloudReady) return (<Sheet onClose={onClose}><h2>내 정보</h2>
    <p className="empty">로그인 서버가 아직 연결되지 않았어요. 지금은 이 기기에만 저장돼요.</p><FontSize /></Sheet>)
  if (!st.session) return (<Sheet onClose={onClose}>
    <h2>내 정보</h2>
    <div className="seg authseg" role="tablist" aria-label="로그인 또는 회원가입">
      <button role="tab" aria-selected={tab === 'login'} onClick={() => setTab('login')}>로그인</button>
      <button role="tab" aria-selected={tab === 'join'} onClick={() => setTab('join')}>회원가입</button>
    </div>
    <p className="empty" style={{ marginTop: 10 }}>로그인하면 형광펜·메모·필사·기록이 휴대폰과 PC에 똑같이 맞춰져요. 지금 이 기기에 있는 기록도 그대로 옮겨져요.</p>
    {tab === 'login' ? (
      <form className="card authform" onSubmit={async e => { e.preventDefault(); setBusy(true)
        try { await signIn(email.trim(), pw); toast('로그인했어요'); onClose() } catch (er: any) { toast(er.message) } setBusy(false) }}>
        <label className="sub" htmlFor="em">이메일</label>
        <input id="em" className="field" type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="name@example.com" />
        <label className="sub" htmlFor="pw">비밀번호</label>
        <input id="pw" className="field" type="password" required minLength={6} autoComplete="current-password" value={pw} onChange={e => setPw(e.target.value)} />
        <button className="btn wide" disabled={busy}>로그인</button>
        <p className="empty small">처음이신가요? 위의 <b>회원가입</b>을 눌러 주세요.</p>
      </form>
    ) : (
      <form className="card authform" onSubmit={async e => { e.preventDefault()
        if (!church.trim()) { toast('교회 이름을 입력해 주세요'); return }
        if (pw !== pw2) { toast('비밀번호가 서로 달라요'); return }
        setBusy(true)
        try { await signUp(email.trim(), pw, name.trim(), church.trim()); toast(`${name.trim()}님, 가입했어요`) } catch (er: any) { toast(er.message) } setBusy(false) }}>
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
        <button className="btn wide" disabled={busy}>회원가입</button>
      </form>
    )}
    <FontSize />
  </Sheet>)
  const saveNick = async () => { const n = nick.trim().slice(0, 20); const { error } = await sb!.from('profiles').upsert({ id: st.session!.user.id, nickname: n }); toast(error ? '이름을 저장하지 못했어요' : '이름을 저장했어요') }
  return (<Sheet onClose={onClose}>
    <h2>내 정보</h2>
    <div className="card authform">
      <div className="ref" style={{ margin: 0 }}>{st.session.user.email}</div>
      <label className="sub" htmlFor="nk">이름</label>
      {hasName ? <div className="churchrow"><span>{nick}</span></div>
        : <div style={{ display: 'flex', gap: 8 }}><input id="nk" className="field" value={nick} maxLength={20} onChange={e => setNick(e.target.value)} placeholder="이름을 입력해 주세요" /><button className="btn" onClick={async () => { await saveNick(); setHasName(!!nick.trim()) }}>저장</button></div>}
      <label className="sub">교회</label>
      {editChurch ? <>
        <ChurchPick value={myChurch} onChange={setMyChurch} />
        <div className="row" style={{ marginTop: 4 }}><button className="btn ghost" onClick={() => { setEditChurch(false); setMyChurch(st.session?.user.user_metadata?.church || '') }}>취소</button>
          <button className="btn" onClick={async () => { if (!myChurch.trim()) { toast('교회 이름을 입력해 주세요'); return } try { await updateChurch(myChurch.trim()); setEditChurch(false); toast('교회를 바꿨어요') } catch (er: any) { toast(er.message) } }}>저장</button></div>
      </> : <div className="churchrow"><span>{myChurch || '아직 정하지 않았어요'}</span><button className="chip" onClick={() => { setMyChurch(myChurch || HOME_CHURCH); setEditChurch(true) }}>바꾸기</button></div>}
    </div>
    <div className="sub">동기화</div>
    <p className="empty" style={{ margin: 0 }}>{st.status === 'syncing' ? '맞추는 중…' : st.status === 'error' ? '연결이 안 돼서 나중에 다시 맞출게요' : st.lastSync ? `${hm(st.lastSync)}에 맞췄어요` : '준비됨'}</p>
    <div className="row"><button className="btn ghost" onClick={() => syncNow()}>지금 맞추기</button><button className="btn ghost" onClick={async () => { await signOut(); toast('로그아웃했어요'); onClose() }}>로그아웃</button></div>
    <FontSize />
  </Sheet>)
}

type Group = { id: string; name: string; code: string; owner: string }
type Member = { user_id: string; nickname: string }
type Feed = { user_id: string; key: string; data: Log }

export function GroupSheet({ onClose, toast, openAccount }: { onClose: () => void; toast: (m: string) => void; openAccount: () => void }) {
  const st = useSync()
  const [groups, setGroups] = useState<Group[] | null>(null)
  const [open, setOpen] = useState<Group | null>(null)
  const [list, setList] = useState(false)          // 그룹이 하나면 바로 그 그룹을 보여줌
  const [more, setMore] = useState<null | 'menu' | 'new' | 'join'>(null)
  const [name, setName] = useState(''), [code, setCode] = useState('')
  const load = async () => { const { data } = await sb!.from('groups').select('id,name,code,owner').order('created_at'); setGroups(data || []) }
  useEffect(() => { if (st.session) load() }, [st.session])
  if (!cloudReady || !st.session) return (<Sheet onClose={onClose}><h2>그룹 성경 읽기</h2>
    <p className="empty">지인들과 그룹을 만들면 하루하루 누가 얼마나 읽고·듣고·필사했는지 자동으로 공유돼요. 형광펜과 메모는 공유되지 않아요.</p>
    <div className="row">{cloudReady ? <button className="btn" onClick={openAccount}>로그인하고 시작하기</button> : <span className="empty">로그인 서버가 연결되면 쓸 수 있어요.</span>}</div></Sheet>)
  const me = st.session.user.id
  const shown = open || (!list && groups && groups.length === 1 ? groups[0] : null)
  if (shown) return <GroupDetail g={shown} me={me} many={(groups?.length || 0) > 1} onBack={() => { setOpen(null); setList(true); load() }} onLeft={() => { setOpen(null); setList(true); load() }} onClose={onClose} toast={toast} />
  const create = async (e: React.FormEvent) => { e.preventDefault(); if (!name.trim()) return
    const { data, error } = await sb!.rpc('create_group', { group_name: name.trim() }); if (error) { toast('그룹을 만들지 못했어요'); return }
    setName(''); setMore(null); toast('그룹을 만들었어요 · 안에서 "초대하기"로 지인을 불러요'); await load(); setOpen(data) }
  const join = async (e: React.FormEvent) => { e.preventDefault(); if (!code.trim()) return
    const { data, error } = await sb!.rpc('join_group', { invite: code.trim() }); if (error) { toast('그 코드의 그룹을 찾지 못했어요'); return }
    setCode(''); setMore(null); toast(`'${data.name}'에 들어갔어요`); await load(); setOpen(data) }
  return (<Sheet onClose={onClose}>
    <h2>그룹</h2>
    {groups === null ? <p className="empty">불러오는 중…</p> : groups.length ? <div className="cards">{groups.map(g => (
      <button key={g.id} className="card gcard" onClick={() => setOpen(g)}><b>{g.name}</b><span className="ref">{g.owner === me ? '내가 만든 그룹' : '참여한 그룹'}</span><span className="chev">›</span></button>))}</div>
      : <div className="card gempty"><b>함께 읽을 그룹을 만들어 보세요</b><p className="empty">누가 얼마나 읽고·듣고·필사했는지 하루하루 자동으로 공유돼요.</p>
          <div className="row" style={{ justifyContent: 'flex-start' }}><button className="btn" onClick={() => setMore('new')}>새 그룹 만들기</button><button className="btn ghost" onClick={() => setMore('join')}>초대 코드로 참여</button></div></div>}
    {groups && groups.length > 0 && <div className="morelink"><button onClick={() => setMore(more ? null : 'menu')}>{more ? '닫기' : '다른 그룹 만들기 · 참여하기'}</button></div>}
    {more === 'menu' && <div className="row" style={{ justifyContent: 'flex-start' }}><button className="chip" onClick={() => setMore('new')}>＋ 새 그룹 만들기</button><button className="chip" onClick={() => setMore('join')}>초대 코드로 참여</button></div>}
    {more === 'new' && <form className="card" onSubmit={create}>
      <label className="sub" htmlFor="gn" style={{ display: 'block', marginTop: 0 }}>그룹 이름</label>
      <div style={{ display: 'flex', gap: 8 }}><input id="gn" className="field" autoFocus value={name} maxLength={30} onChange={e => setName(e.target.value)} placeholder="예: 우리 가족 통독" /><button className="btn">만들기</button></div>
    </form>}
    {more === 'join' && <form className="card" onSubmit={join}>
      <label className="sub" htmlFor="gc" style={{ display: 'block', marginTop: 0 }}>받은 초대 코드</label>
      <div style={{ display: 'flex', gap: 8 }}><input id="gc" className="field" autoFocus value={code} maxLength={8} onChange={e => setCode(e.target.value.toUpperCase())} placeholder="6자리 코드" style={{ textTransform: 'uppercase' }} /><button className="btn">참여</button></div>
    </form>}
  </Sheet>)
}

function GroupDetail({ g, me, many, onBack, onLeft, onClose, toast }: { g: Group; me: string; many: boolean; onBack: () => void; onLeft: () => void; onClose: () => void; toast: (m: string) => void }) {
  const [members, setMembers] = useState<Member[]>([])
  const [feed, setFeed] = useState<Feed[] | null>(null)
  const [hearts, setHearts] = useState<Record<string, string[]>>({})
  const [invite, setInvite] = useState(false)
  const [more, setMore] = useState<null | 'menu' | 'leave'>(null)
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
    const text = `말씀동행 '${g.name}' 그룹에 초대해요. 앱에서 그룹 → 초대 코드로 참여 → ${g.code}`
    try { if (navigator.share) { await navigator.share({ title: '말씀동행 그룹 초대', text, url: location.origin }); return } } catch { /* cancelled */ }
    navigator.clipboard?.writeText(text).then(() => toast('초대 문구를 복사했어요'), () => toast(g.code))
  }
  return (<Sheet onClose={onClose}>
    <div className="gtop">
      {many && <button className="chip" onClick={onBack}>‹ 그룹 목록</button>}
      <h2 className="gname">{g.name}</h2>
      <div className="gmeta">멤버 {members.length}명<button className="chip" aria-pressed={invite} onClick={() => setInvite(!invite)}>초대하기</button></div>
      {invite && <div className="card invite"><span className="ref">이 코드를 받은 사람이 <b>그룹 → 초대 코드로 참여</b>에 넣으면 들어와요</span>
        <div className="code">{g.code}</div><button className="btn" onClick={share}>초대 문구 보내기</button></div>}
    </div>
    <div className="card wkcard"><div className="sub" style={{ marginTop: 0 }}>이번 주</div>
      {members.map(m => { const mine = (feed || []).filter(f => f.user_id === m.user_id && f.data.start >= week)
        const ch = (mode: string) => new Set(mine.filter(f => f.data.mode === mode).map(f => `${f.data.b}:${f.data.c}`)).size
        return <div key={m.user_id} className="wkr"><b>{nameOf(m.user_id)}</b><span><i style={{ background: 'var(--m-read)' }} />{ch('read')}장</span><span><i style={{ background: 'var(--m-listen)' }} />{ch('listen')}장</span><span><i style={{ background: 'var(--m-pilsa)' }} />{ch('pilsa')}장</span></div> })}
      <div className="wklegend"><span><i style={{ background: 'var(--m-read)' }} />읽음</span><span><i style={{ background: 'var(--m-listen)' }} />들음</span><span><i style={{ background: 'var(--m-pilsa)' }} />필사</span></div>
    </div>
    {feed === null ? <p className="empty">불러오는 중…</p> : !feed.length ? <p className="empty">최근 2주 동안의 기록이 아직 없어요. 읽거나 듣거나 필사하면 여기에 자동으로 올라와요.</p> :
      dayList.map(([day, people]) => (<div key={day}><div className="lg-day">{dayLabel(Math.max(...[...people.values()].flat().map(f => f.data.start)))}</div>
        {[...people.entries()].map(([u, fs]) => { const k = u + '|day:' + day, n = hearts[k]?.length || 0, mine = hearts[k]?.includes(me)
          const sum = summarize(fs.map(f => ({ ...f.data, id: f.key })))[0]
          return (<div key={u} className="card pday">
            <div className="pdhead"><b>{nameOf(u)}</b>
              <button className={'heart' + (mine ? ' on' : '')} onClick={() => toggle(u, day)} aria-label={`${nameOf(u)} 응원하기`} disabled={u === me && !n}>♥{n ? ' ' + n : ''}</button></div>
            {sum.modes.map(m => <div key={m.mode} className="pdline" style={{ ['--mc' as any]: `var(--m-${m.mode})` }}><span className="mk">{MODE[m.mode].k}</span><span className="rg">{m.ranges}</span><span className="tm">{span(m.start, m.end)}</span></div>)}
          </div>) })}</div>))}
    <div className="morelink"><button onClick={() => setMore(more ? null : 'menu')}>{more ? '닫기' : '더보기'}</button></div>
    {more && <div className="row" style={{ justifyContent: 'flex-start' }}>
      {more === 'menu' ? <button className="chip" onClick={() => setMore('leave')}>그룹 나가기</button>
        : <button className="btn danger" onClick={async () => { await sb!.from('group_members').delete().match({ group_id: g.id, user_id: me }); toast('그룹에서 나왔어요'); onLeft() }}>정말 나가기</button>}
    </div>}
  </Sheet>)
}
