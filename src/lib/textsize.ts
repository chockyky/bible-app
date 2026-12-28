// 앱 전체 글씨 크기 (기기마다 따로): 0 = 15p(기존) · 1 = 17p · 2 = 19p · 3 = 21p
// 화면의 --tz 값만 바꿔요. 글씨마다 얼마나 커질지는 vite.config.ts의 bigText가 빌드할 때 넣어요. 칸은 글씨에 맞춰 함께 커져요
// 성경 본문은 가가 버튼으로 정한 크기에 단계마다 3px씩 더해요 (App.tsx의 --fs)
import { useSyncExternalStore } from 'react'

/** 앱의 보통 글씨(기존 15p)가 단계마다 몇 p가 되는지 */
export const TZ = ['15p', '17p', '19p', '21p']
const read = () => { try { const v = localStorage.getItem('md.tz'); return v !== null && /^[0-3]$/.test(v) ? +v : null } catch { return null } }
let cur: number | null = read()   // null = 아직 한 번도 고르지 않음
const subs = new Set<() => void>()
const paint = (z: number) => { document.documentElement.dataset.tz = String(z) }
export const applyTextSize = () => paint(cur ?? 0)
/** 고르는 동안 미리 보여 주기 (저장은 안 해요) */
export const previewTextSize = (z: number) => paint(z)
export const saveTextSize = (z: number) => { cur = z; try { localStorage.setItem('md.tz', String(z)) } catch { /* */ } paint(z); subs.forEach(f => f()) }
export const useTextSize = () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f) } }, () => cur)
