// 내 정보(로그인·동기화) and 그룹 성경 읽기
import { useEffect, useState, useSyncExternalStore } from 'react'
import { cloudReady, sb, signIn, signOut, signUp, syncNow, syncState, syncSubscribe } from '../lib/sync'
import { Sheet, FontSize, MODE, dayLabel, hm, logRef } from './Sheets'
import type { Log } from '../lib/model'

const useSync = () => useSyncExternalStore(syncSubscribe, syncState)

export function AccountSheet({ onClose, toast }: { onClose: () => void; toast: (m: string) => void }) {
  const st = useSync()
  const [email, setEmail] = useState(''), [pw, setPw] = useState(''), [join, setJoin] = useState(false), [busy, setBusy] = useState(false)
  const [nick, setNick] = useState('')
  useEffect(() => { if (st.session && sb) sb.from('profiles').select('nickname').eq('id', st.session.user.id).maybeSingle().then(({ data }) => setNick(data?.nickname || '')) }, [st.session])
  if (!cloudReady) return (<Sheet onClose={onClose}><h2>내 정보</h2>
    <p className="empty">로그인 서버가 아직 연결되지 않았어요. 지금은 이 기기에만 저장돼요.</p><FontSize /></Sheet>)
  if (!st.session) return (<Sheet onClose={onClose}>
    <h2>{join ? '처음이에요 · 가입하기' : '로그인'}</h2>
    <p className="empty" style={{ marginTop: 0 }}>로그인하면 형광펜·메모·필사·기록이 휴대폰과 PC에 똑같이 맞춰져요. 지금 이 기기에 있는 기록도 그대로 옮겨져요.</p>
    <form onSubmit={async e => { e.preventDefault(); setBusy(true)
      try { if (join) await signUp(email.trim(), pw); else await signIn(email.trim(), pw); toast(join ? '가입했어요 · 내 정보에서 이름을 정해 주세요' : '로그인했어요'); if (!join) onClose() }
      catch (er: any) { toast(er.message) } setBusy(false) }}>
      <label className="sub" htmlFor="em" style={{ display: 'block' }}>이메일</label>
      <input id="em" className="field" type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="name@example.com" />
      <label className="sub" htmlFor="pw" style={{ display: 'block' }}>비밀번호 {join && '(6자 이상)'}</label>
      <input id="pw" className="field" type="password" required minLength={6} autoComplete={join ? 'new-password' : 'current-password'} value={pw} onChange={e => setPw(e.target.value)} />
      <div className="row"><button type="button" className="btn ghost" onClick={() => setJoin(!join)}>{join ? '이미 계정이 있어요' : '처음이에요'}</button><button className="btn" disabled={busy}>{join ? '가입하기' : '로그인'}</button></div>
    </form>
    <FontSize />
  </Sheet>)
  const saveNick = async () => { const n = nick.trim().slice(0, 20); const { error } = await sb!.from('profiles').upsert({ id: st.session!.user.id, nickname: n }); toast(error ? '이름을 저장하지 못했어요' : '이름을 저장했어요') }
  return (<Sheet onClose={onClose}>
    <h2>내 정보</h2>
    <div className="ref">{st.session.user.email}</div>
    <label className="sub" htmlFor="nk" style={{ display: 'block' }}>그룹에서 보일 이름</label>
    <div style={{ display: 'flex', gap: 8 }}><input id="nk" className="field" value={nick} maxLength={20} onChange={e => setNick(e.target.value)} placeholder="예: 은혜" /><button className="btn" onClick={saveNick}>저장</button></div>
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
  const [name, setName] = useState(''), [code, setCode] = useState(''), [form, setForm] = useState<null | 'new' | 'join'>(null)
  const load = async () => { const { data } = await sb!.from('groups').select('id,name,code,owner').order('created_at'); setGroups(data || []) }
  useEffect(() => { if (st.session) load() }, [st.session])
  if (!cloudReady || !st.session) return (<Sheet onClose={onClose}><h2>그룹 성경 읽기</h2>
    <p className="empty">지인들과 그룹을 만들면 하루하루 누가 얼마나 읽고·듣고·필사했는지 자동으로 공유돼요. 형광펜과 메모는 공유되지 않아요.</p>
    <div className="row">{cloudReady ? <button className="btn" onClick={openAccount}>로그인하고 시작하기</button> : <span className="empty">로그인 서버가 연결되면 쓸 수 있어요.</span>}</div></Sheet>)
  if (open) return <GroupDetail g={open} me={st.session.user.id} onBack={() => { setOpen(null); load() }} onClose={onClose} toast={toast} />
  const create = async (e: React.FormEvent) => { e.preventDefault(); if (!name.trim()) return
    const { data, error } = await sb!.rpc('create_group', { group_name: name.trim() }); if (error) { toast('그룹을 만들지 못했어요'); return }
    setName(''); setForm(null); toast(`만들었어요 · 초대 코드 ${data.code}`); load() }
  const join = async (e: React.FormEvent) => { e.preventDefault(); if (!code.trim()) return
    const { data, error } = await sb!.rpc('join_group', { invite: code.trim() }); if (error) { toast('그 코드의 그룹을 찾지 못했어요'); return }
    setCode(''); setForm(null); toast(`'${data.name}'에 들어갔어요`); load() }
  return (<Sheet onClose={onClose}>
    <h2>그룹</h2>
    <div className="sub" style={{ marginTop: 0 }}>내 그룹</div>
    {groups === null ? <p className="empty">불러오는 중…</p> : groups.length ? <div className="cards">{groups.map(g => (
      <button key={g.id} className="card gcard" onClick={() => setOpen(g)}>
        <b>{g.name}</b><span className="ref">초대 코드 {g.code}{g.owner === st.session!.user.id ? ' · 내가 만든 그룹' : ''}</span><span className="chev">›</span>
      </button>))}</div>
      : <p className="empty">아직 들어간 그룹이 없어요. 아래에서 새로 만들거나, 받은 초대 코드로 참여하세요.</p>}
    <div className="gacts">
      <button className="chip" aria-pressed={form === 'new'} onClick={() => setForm(form === 'new' ? null : 'new')}>＋ 새 그룹 만들기</button>
      <button className="chip" aria-pressed={form === 'join'} onClick={() => setForm(form === 'join' ? null : 'join')}>초대 코드로 참여</button>
    </div>
    {form === 'new' && <form className="card" onSubmit={create}>
      <label className="sub" htmlFor="gn" style={{ display: 'block', marginTop: 0 }}>그룹 이름</label>
      <div style={{ display: 'flex', gap: 8 }}><input id="gn" className="field" autoFocus value={name} maxLength={30} onChange={e => setName(e.target.value)} placeholder="예: 우리 가족 통독" /><button className="btn">만들기</button></div>
      <p className="empty" style={{ fontSize: 12, margin: '8px 0 0' }}>만들면 6자리 초대 코드가 생겨요. 그 코드를 지인에게 보내 주세요.</p>
    </form>}
    {form === 'join' && <form className="card" onSubmit={join}>
      <label className="sub" htmlFor="gc" style={{ display: 'block', marginTop: 0 }}>받은 초대 코드</label>
      <div style={{ display: 'flex', gap: 8 }}><input id="gc" className="field" autoFocus value={code} maxLength={8} onChange={e => setCode(e.target.value.toUpperCase())} placeholder="예: DRU32C" style={{ textTransform: 'uppercase' }} /><button className="btn">참여</button></div>
    </form>}
  </Sheet>)
}

function GroupDetail({ g, me, onBack, onClose, toast }: { g: Group; me: string; onBack: () => void; onClose: () => void; toast: (m: string) => void }) {
  const [members, setMembers] = useState<Member[]>([])
  const [feed, setFeed] = useState<Feed[] | null>(null)
  const [hearts, setHearts] = useState<Record<string, string[]>>({})
  const load = async () => {
    const { data: ms } = await sb!.from('group_members').select('user_id').eq('group_id', g.id)
    const ids = (ms || []).map(m => m.user_id)
    const { data: ps } = await sb!.from('profiles').select('id,nickname').in('id', ids)
    setMembers(ids.map(id => ({ user_id: id, nickname: ps?.find(p => p.id === id)?.nickname || '이름 없음' })))
    const since = Date.now() - 14 * 864e5
    const { data: it } = await sb!.from('items').select('user_id,key,data').eq('kind', 'log').eq('deleted', false).in('user_id', ids).gte('data->>start', String(since)).order('synced_at', { ascending: false }).limit(300)
    setFeed((it || []) as Feed[])
    const { data: rs } = await sb!.from('reactions').select('item_user,item_key,user_id').eq('group_id', g.id)
    const h: Record<string, string[]> = {}; (rs || []).forEach(r => { (h[r.item_user + '|' + r.item_key] ||= []).push(r.user_id) }); setHearts(h)
  }
  useEffect(() => { load() }, [g.id])
  const nameOf = (u: string) => u === me ? '나' : members.find(m => m.user_id === u)?.nickname || '…'
  // group by day, then by person: one line per person per day with what they did
  const byDay = new Map<string, Map<string, Feed[]>>()
  ;(feed || []).sort((a, b) => b.data.start - a.data.start).forEach(f => {
    const d = dayLabel(f.data.start); if (!byDay.has(d)) byDay.set(d, new Map()); const m = byDay.get(d)!
    if (!m.has(f.user_id)) m.set(f.user_id, []); m.get(f.user_id)!.push(f)
  })
  const week = Date.now() - 7 * 864e5
  const toggle = async (f: Feed) => {
    const k = f.user_id + '|' + f.key, mine = hearts[k]?.includes(me)
    setHearts(h => ({ ...h, [k]: mine ? (h[k] || []).filter(u => u !== me) : [...(h[k] || []), me] })) // show it right away
    if (mine) await sb!.from('reactions').delete().match({ group_id: g.id, item_user: f.user_id, item_key: f.key, user_id: me })
    else await sb!.from('reactions').insert({ group_id: g.id, item_user: f.user_id, item_key: f.key })
    load()
  }
  return (<Sheet onClose={onClose}>
    <h2><button className="pill" onClick={onBack} style={{ marginRight: 8 }}>‹ 그룹</button>{g.name}</h2>
    <div className="ref">초대 코드 <b>{g.code}</b> · 멤버 {members.length}명
      <button className="chip" style={{ marginLeft: 8 }} onClick={() => { navigator.clipboard?.writeText(g.code).then(() => toast('초대 코드를 복사했어요'), () => toast(g.code)) }}>코드 복사</button></div>
    <div className="sub">이번 주</div>
    <div className="wk">{members.map(m => { const mine = (feed || []).filter(f => f.user_id === m.user_id && f.data.start >= week)
      const ch = (mode: string) => new Set(mine.filter(f => f.data.mode === mode).map(f => `${f.data.b}:${f.data.c}`)).size
      return <div key={m.user_id} className="wkr"><b>{nameOf(m.user_id)}</b><span>읽음 {ch('read')}장</span><span>들음 {ch('listen')}장</span><span>필사 {ch('pilsa')}장</span></div> })}</div>
    {feed === null ? <p className="empty">불러오는 중…</p> : !feed.length ? <p className="empty">최근 2주 동안의 기록이 아직 없어요. 읽거나 듣거나 필사하면 여기에 자동으로 올라와요.</p> :
      [...byDay.entries()].map(([d, people]) => (<div key={d}><div className="lg-day">{d}</div>
        {[...people.entries()].map(([u, fs]) => (<div key={u} className="feed"><b>{nameOf(u)}</b>
          {fs.map(f => { const k = f.user_id + '|' + f.key, n = hearts[k]?.length || 0, mine = hearts[k]?.includes(me)
            return <div key={f.key} className="fd" style={{ ['--mc' as any]: `var(--m-${f.data.mode})` }}>
              <span className="mk">{MODE[f.data.mode].i} {MODE[f.data.mode].k}</span><span className="rg">{logRef(f.data)}</span><span className="tm">{hm(f.data.start)}</span>
              <button className={'heart' + (mine ? ' on' : '')} onClick={() => toggle(f)} aria-label="응원하기">♥{n ? ' ' + n : ''}</button></div> })}
        </div>))}</div>))}
    <div className="row"><button className="btn ghost" onClick={async () => { await sb!.from('group_members').delete().match({ group_id: g.id, user_id: me }); toast('그룹에서 나왔어요'); onBack() }}>그룹 나가기</button></div>
  </Sheet>)
}
