// 휴대폰 알림: 켜기·끄기, 매일 읽을 시간, 그룹에 알림 보내기
import { sb, syncState } from './sync'
import { isIOS, isStandalone } from '../components/Gate'

const VAPID = import.meta.env.VITE_VAPID_PUBLIC as string
export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
/** 알림을 못 쓰는 이유 (쓸 수 있으면 '') */
export function pushBlocked() {
  if (isIOS && !isStandalone()) return '아이폰은 홈 화면에 추가한 앱에서 알림을 받을 수 있어요.'
  if (!pushSupported()) return isIOS ? '아이폰 iOS 16.4 이상에서 알림을 받을 수 있어요.' : '이 브라우저는 알림을 지원하지 않아요.'
  return ''
}
const key = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0))
async function mySub() { const r = await navigator.serviceWorker.ready; return r.pushManager.getSubscription() }

/** 이 휴대폰에서 알림이 켜져 있고, 매일 읽을 시간은 언제인지 */
export async function pushStatus(): Promise<{ on: boolean; time: string | null }> {
  if (pushBlocked() || Notification.permission !== 'granted' || !sb) return { on: false, time: null }
  const s = await mySub(); if (!s) return { on: false, time: null }
  const { data } = await sb.from('push_subs').select('remind_time').eq('endpoint', s.endpoint).maybeSingle()
  return { on: !!data, time: data?.remind_time ?? null }
}
export async function enablePush(): Promise<string> {
  const why = pushBlocked(); if (why) return why
  if (!sb) return '로그인 서버가 연결되지 않았어요'
  const p = await Notification.requestPermission()
  if (p !== 'granted') return '알림이 꺼져 있어요. 휴대폰 설정 → 말씀동행(또는 브라우저) → 알림을 허용해 주세요.'
  const r = await navigator.serviceWorker.ready
  const s = (await r.pushManager.getSubscription()) || await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key(VAPID) })
  const j = s.toJSON()
  const { error } = await sb.from('push_subs').upsert({ endpoint: j.endpoint, p256dh: j.keys!.p256dh, auth: j.keys!.auth })
  return error ? '알림 설정을 저장하지 못했어요. 잠시 뒤 다시 해 주세요.' : ''
}
export async function disablePush() {
  const s = await mySub(); if (!s) return
  await sb?.from('push_subs').delete().eq('endpoint', s.endpoint)
  await s.unsubscribe().catch(() => {})
}
/** 매일 읽을 시간 (내 모든 기기에 같이) */
export async function setRemind(time: string | null) {
  const uid = syncState().session?.user.id; if (!sb || !uid) return false
  const { error } = await sb.from('push_subs').update({ remind_time: time }).eq('user_id', uid)
  return !error
}
/** 그룹 멤버에게 알림 보내기 → 받은 사람 수 (-1 = 실패) */
export async function sendGroupPush(group: string, message: string) {
  const token = syncState().session?.access_token; if (!token) return -1
  try {
    const r = await fetch('/api/notify', { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ group, message }) })
    if (!r.ok) return -1
    return (await r.json()).sent as number
  } catch { return -1 }
}
/** '21:00' → '오후 9:00' */
export const timeLabel = (t: string) => { const [h, m] = t.split(':').map(Number); return `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${String(m).padStart(2, '0')}` }
export const TIMES = Array.from({ length: 40 }, (_, i) => { const m = 4 * 60 + 30 * i; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` })   // 04:00 ~ 23:30
