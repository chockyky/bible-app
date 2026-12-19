// Supabase login + two-way sync of local items. The app works fully offline / without an account;
// once signed in, local changes are pushed and other devices' changes are pulled.
import type { Session, SupabaseClient } from '@supabase/supabase-js'
import { applyRemote, dirtyItems, markClean, setDirtyHook, clearAll, type Item } from './items'

const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
export const cloudReady = !!(URL_ && KEY)
// 로그인·동기화 라이브러리는 커서 따로 불러와요 (본문이 먼저 빨리 뜨게)
export let sb: SupabaseClient | null = null
let sbP: Promise<SupabaseClient | null> | null = null
const client = () => (sbP ||= cloudReady
  ? import('@supabase/supabase-js').then(({ createClient }) => (sb = createClient(URL_!, KEY!, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } })))
  : Promise.resolve(null))

type State = { session: Session | null; status: 'off' | 'syncing' | 'ok' | 'error'; lastSync: number; ready: boolean; td: boolean }
// td: 통독 탭을 볼 수 있는지 (최고 관리자 + 최고 관리자가 허락한 멤버). 인터넷이 없을 때도 쓰게 이 기기에 기억해요
const TDK = 'md.tdOk'
const tdSaved = () => { try { return localStorage.getItem(TDK) === '1' } catch { return false } }
let st: State = { session: null, status: 'off', lastSync: 0, ready: !URL_ || !KEY, td: tdSaved() }
const ls = new Set<() => void>()
const emit = (p: Partial<State>) => { st = { ...st, ...p }; ls.forEach(l => l()) }
export const syncSubscribe = (l: () => void) => { ls.add(l); return () => { ls.delete(l) } }
export const syncState = () => st

const LP = 'md.lastPull'
const getLP = () => { try { return localStorage.getItem(LP) || '1970-01-01T00:00:00Z' } catch { return '1970-01-01T00:00:00Z' } }
const setLP = (v: string) => { try { localStorage.setItem(LP, v) } catch { /* */ } }

let running = false, again = false
export async function syncNow() {
  if (!sb || !st.session) return
  if (running) { again = true; return }
  running = true; emit({ status: 'syncing' })
  try {
    const uid = st.session.user.id
    const dirty = dirtyItems()
    for (let i = 0; i < dirty.length; i += 400) {
      const part = dirty.slice(i, i + 400)
      const at = new Map(part.map(p => [p.id, p.updated]))
      const { error } = await sb.from('items').upsert(part.map(p => ({ user_id: uid, kind: p.kind, key: p.key, data: p.data, updated: p.updated, deleted: !!p.deleted })), { onConflict: 'user_id,kind,key' })
      if (error) throw error
      markClean(part.map(p => p.id), at)
    }
    // 서버 시각이 같거나 거의 같은 줄을 놓치지 않게, 처음에는 몇 초 앞에서부터 다시 받아요 (같은 줄을 또 받아도 괜찮아요)
    let since = getLP()
    const back = Date.parse(since) - 5000
    if (back > 0) since = new Date(back).toISOString()
    for (;;) {
      const { data, error } = await sb.from('items').select('kind,key,data,updated,deleted,synced_at').eq('user_id', uid).gt('synced_at', since).order('synced_at').limit(1000)
      if (error) throw error
      if (!data.length) break
      applyRemote(data.map(r => ({ id: r.kind + '|' + r.key, kind: r.kind, key: r.key, data: r.data, updated: Number(r.updated), deleted: r.deleted } as Item)))
      since = data[data.length - 1].synced_at; setLP(since)
      if (data.length < 1000) break
    }
    emit({ status: 'ok', lastSync: Date.now() })
  } catch (e) {
    console.warn('sync failed', e); emit({ status: 'error' })
  } finally {
    running = false
    if (again) { again = false; setTimeout(syncNow, 500) }
  }
}
const setTd = (on: boolean) => { try { localStorage.setItem(TDK, on ? '1' : '0') } catch { /* */ } if (on !== st.td) emit({ td: on }) }
let tdAt = 0
/** 통독 탭을 볼 수 있는지 서버에서 다시 확인 (못 불러오면 전에 기억한 대로) */
export async function checkTd(force = false) {
  if (!sb || !st.session) { setTd(false); return }
  if (!force && Date.now() - tdAt < 60000) return
  tdAt = Date.now()
  const uid = st.session.user.id
  const { data, error } = await sb.from('profiles').select('*').eq('id', uid).maybeSingle()
  if (error || st.session?.user.id !== uid) return
  setTd(!!data && (data.role === 'super' || data.tongdok === true))
}
let timer: number | undefined
const soon = () => { clearTimeout(timer); timer = window.setTimeout(syncNow, 1500) }

export async function initSync() {
  let sb: SupabaseClient | null
  try { sb = await client() } catch { sbP = null; setTimeout(initSync, 15000); return }   // 못 불러오면(오프라인) 로그인 화면을 띄우지 않고 나중에 다시
  if (!sb) return
  setDirtyHook(soon)
  const { data } = await sb.auth.getSession()
  emit({ session: data.session, status: data.session ? 'ok' : 'off', ready: true })
  sb.auth.onAuthStateChange((_e, session) => { const was = st.session?.user.id; emit({ session, status: session ? st.status : 'off' }); if (session?.user.id !== was) checkTd(true); if (session && session.user.id !== was) syncNow() })
  checkTd(true)
  if (data.session) syncNow()
  addEventListener('online', syncNow)
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { syncNow(); checkTd() } })
  setInterval(syncNow, 60000)
}
const KO: Record<string, string> = {
  'Invalid login credentials': '비밀번호가 맞지 않아요',
}
const ko = (e: any) => { const m = e?.message || ''; return KO[m] || (m.includes('rate limit') ? '잠시 후 다시 해 주세요' : m || '잘 안 됐어요') }
// 학장교회: 이름만으로 가입. 아이디는 성의 영어 표기 + 번호(kim1), 이메일은 kim1@hakjang.kr, 비밀번호는 숫자 4자리(서버로는 뒤에 '-hakjang'을 붙여 보내요)
export const DOMAIN = '@hakjang.kr'
const pinPw = (pin: string) => `${pin}-hakjang`
export const loginOf = (email?: string | null) => email?.endsWith(DOMAIN) ? email.slice(0, -DOMAIN.length) : ''
/** 이 이름으로 가입한 아이디들 (같은 이름이 여럿일 수 있어요) */
export async function loginNames(name: string): Promise<string[]> {
  const sb = await client(); if (!sb) throw new Error('인터넷 연결을 확인해 주세요')
  const { data, error } = await sb.rpc('login_names', { p_name: name.trim() })
  if (error) throw new Error('잠시 후 다시 해 주세요')
  return (data || []) as string[]
}
/** 이메일로 로그인 (최고 관리자처럼 예전 방식 계정) */
export async function signInEmail(email: string, password: string) {
  const sb = await client(); if (!sb) throw new Error('인터넷 연결을 확인해 주세요')
  const { error } = await sb.auth.signInWithPassword({ email, password })
  if (error) throw new Error(error.message === 'Invalid login credentials' ? '이메일이나 비밀번호가 맞지 않아요' : ko(error))
}
export async function signIn(login: string, pin: string) {
  const sb = await client(); if (!sb) throw new Error('인터넷 연결을 확인해 주세요')
  const { error } = await sb.auth.signInWithPassword({ email: login + DOMAIN, password: pinPw(pin) })
  if (error) throw new Error(ko(error))
}
/** 가입: 서버에서 아이디 번호를 받아 계정을 만들어요. 프로필과 학장교회 그룹은 서버가 알아서 넣어요. → 아이디 */
export async function signUpName(name: string, prefix: string): Promise<string> {
  const sb = await client(); if (!sb) throw new Error('인터넷 연결을 확인해 주세요')
  const { data: login, error: e1 } = await sb.rpc('claim_login', { p_prefix: prefix })
  if (e1 || !login) throw new Error('가입 준비가 아직 안 됐어요. 관리자에게 알려 주세요')
  const { data, error } = await sb.auth.signUp({ email: login + DOMAIN, password: pinPw('0000'), options: { data: { name, church: '학장교회' } } })
  if (error) throw new Error(ko(error))
  if (!data.session) throw new Error('가입은 됐지만 이메일 확인이 켜져 있어요. 관리자에게 알려 주세요')
  return login as string
}
/** 숫자 같은 이름으로 가입한 분이 실제 이름으로 바꿔요. 성이 바뀌면 아이디도 새로(kim3) → 새 아이디 */
export async function renameMe(name: string, prefix: string): Promise<string> {
  if (!sb) throw new Error('인터넷 연결을 확인해 주세요')
  const { data, error } = await sb.rpc('rename_me', { p_name: name, p_prefix: prefix })
  if (error) throw new Error(/function|schema/i.test(error.message) ? '서버 설정(SQL)을 먼저 해 주세요' : /has name/.test(error.message) ? '이미 이름이 있어요' : /bad name/.test(error.message) ? '이름을 한글로 넣어 주세요' : ko(error))
  await sb.auth.refreshSession().catch(() => {})   // 바뀐 아이디(이메일)를 세션에도
  return data as string
}
export async function changePin(pin: string) {
  if (!sb) return
  const { error } = await sb.auth.updateUser({ password: pinPw(pin) })
  if (error) throw new Error(ko(error))
}
/** 서버에 아직 못 올린 기록이 있으면 로그아웃하지 않고 알려요 (force면 그래도 로그아웃) */
export async function signOut(force = false) {
  if (!sb) return
  for (let i = 0; running && i < 50; i++) await new Promise(r => setTimeout(r, 200))
  await syncNow()
  if (!force && dirtyItems().length) throw new Error('unsaved')
  await sb.auth.signOut()
  clearAll(); setLP('1970-01-01T00:00:00Z')
}
