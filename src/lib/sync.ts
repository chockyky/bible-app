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

type State = { session: Session | null; status: 'off' | 'syncing' | 'ok' | 'error'; lastSync: number; ready: boolean }
let st: State = { session: null, status: 'off', lastSync: 0, ready: !URL_ || !KEY }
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
    let since = getLP()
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
let timer: number | undefined
const soon = () => { clearTimeout(timer); timer = window.setTimeout(syncNow, 1500) }

export async function initSync() {
  let sb: SupabaseClient | null
  try { sb = await client() } catch { sbP = null; setTimeout(initSync, 15000); return }   // 못 불러오면(오프라인) 로그인 화면을 띄우지 않고 나중에 다시
  if (!sb) return
  setDirtyHook(soon)
  const { data } = await sb.auth.getSession()
  emit({ session: data.session, status: data.session ? 'ok' : 'off', ready: true })
  sb.auth.onAuthStateChange((_e, session) => { const was = st.session?.user.id; emit({ session, status: session ? st.status : 'off' }); if (session && session.user.id !== was) syncNow() })
  if (data.session) syncNow()
  addEventListener('online', syncNow)
  document.addEventListener('visibilitychange', () => { if (!document.hidden) syncNow() })
  setInterval(syncNow, 60000)
}
const KO: Record<string, string> = {
  'Invalid login credentials': '이메일이나 비밀번호가 맞지 않아요',
  'User already registered': '이미 가입된 이메일이에요. 로그인해 주세요',
  'Email not confirmed': '이메일 확인이 필요해요(관리자 설정 확인)',
}
const ko = (e: any) => { const m = e?.message || ''; return KO[m] || (m.includes('Password should') ? '비밀번호는 6자 이상이어야 해요' : m.includes('rate limit') ? '잠시 후 다시 해 주세요' : m || '잘 안 됐어요') }
export async function signIn(email: string, password: string) {
  const sb = await client(); if (!sb) throw new Error('no cloud')
  const { error } = await sb.auth.signInWithPassword({ email, password })
  if (error) throw new Error(ko(error))
}
/** 회원가입: 이름과 교회는 계정 정보(user_metadata)에 저장하고, 그룹에서 보일 이름(profiles)도 같이 만든다 */
export async function signUp(email: string, password: string, name: string, church: string) {
  const sb = await client(); if (!sb) throw new Error('no cloud')
  const { data, error } = await sb.auth.signUp({ email, password, options: { data: { name, church } } })
  if (error) throw new Error(ko(error))
  if (!data.session) throw new Error('가입은 됐지만 이메일 확인이 켜져 있어요. 관리자에게 알려 주세요')
  await sb.from('profiles').upsert({ id: data.session.user.id, nickname: name.slice(0, 20) })
}
export async function updateChurch(church: string) {
  if (!sb) return
  const { error } = await sb.auth.updateUser({ data: { church } })
  if (error) throw new Error(ko(error))
}
export async function signOut() {
  if (!sb) return
  await syncNow()
  await sb.auth.signOut()
  clearAll(); setLP('1970-01-01T00:00:00Z')
}
