import { useEffect, useRef, useState } from 'react'
import { saveSettings, settings } from '../lib/model'
import { FONTS, applyFont, fontOf } from '../lib/fonts'
import { tut } from '../lib/tut'

export const FS_MIN = 15, FS_MAX = 28
const label = (z: number) => z <= 16 ? '작게' : z <= 19 ? '보통' : z <= 22 ? '크게' : z <= 25 ? '아주 크게' : '가장 크게'
const clamp = (z: number) => Math.min(FS_MAX, Math.max(FS_MIN, Math.round(z)))

/** "가" button in the header: tap to open − / + and a slider; changes apply to the text right away. */
export function FontButton({ size, onLive, min = FS_MIN, max = FS_MAX, onSave, presets }: { size: number; onLive: (z: number | null) => void; min?: number; max?: number; onSave?: (z: number) => void; presets?: { t: string; z: number }[] }) {
  const clamp = (z: number) => Math.min(max, Math.max(min, Math.round(z)))
  const [open, setOpen] = useState(false)
  const [z, setZ] = useState(size)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { setZ(size) }, [size])
  useEffect(() => {
    if (!open) return
    const down = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', down); return () => document.removeEventListener('pointerdown', down)
  }, [open])
  const set = (v: number) => { const n = clamp(v); setZ(n); if (onSave) onSave(n); else saveSettings({ fontSize: n }); tut('font:change') }
  return (
    <div className="fontctl" ref={ref}>
      <button className="pill fbtn" aria-label="글자 크기" aria-expanded={open} onClick={() => setOpen(!open)}><span className="ga-s">가</span><span className="ga-l">가</span></button>
      {open && <div className="fpop" role="dialog" aria-label="글자 크기">
        <div className="fhead"><b>글자 크기</b><span>{onSave ? z : `${label(z)} · ${z}`}</span></div>
        <div className="frow">
          <button aria-label="작게" disabled={z <= min} onClick={() => set(z - 1)}><span style={{ fontSize: 14 }}>가</span>−</button>
          <input type="range" min={min} max={max} step={1} value={z} aria-label="글자 크기"
            onChange={e => { const n = clamp(+e.target.value); setZ(n); onLive(n) }} onPointerUp={() => { onLive(null); set(z) }} onKeyUp={() => { onLive(null); set(z) }} onTouchEnd={() => { onLive(null); set(z) }} />
          <button aria-label="크게" disabled={z >= max} onClick={() => set(z + 1)}><span style={{ fontSize: 20 }}>가</span>+</button>
        </div>
        {presets && <><div className="fhead fh2"><b>화면에 맞추기</b></div>
          <div className="ffonts" role="radiogroup" aria-label="화면에 맞추기">
            {presets.map(x => <button key={x.t} role="radio" aria-checked={z === x.z} onClick={() => set(x.z)}>{x.t}</button>)}
          </div></>}
        <div className="fhead fh2"><b>글씨체</b></div>
        <div className="ffonts" role="radiogroup" aria-label="글씨체">
          {FONTS.map(f => <button key={f.k} role="radio" aria-checked={fontOf(settings().readFont).k === f.k} onClick={() => { applyFont(f.k); saveSettings({ readFont: f.k }) }}>{f.n}</button>)}
        </div>
        <p className="fsample" style={{ fontSize: Math.min(z, 30) }}>태초에 하나님이 천지를 창조하시니라</p>
      </div>}
    </div>)
}

/** Pinch on the page changes the text size (the browser's own zoom is turned off). */
export function usePinchFont(size: number, onLive: (z: number | null) => void, enabled: boolean) {
  const st = useRef<{ d: number; z: number } | null>(null)
  const live = useRef(size)
  useEffect(() => {
    if (!enabled) return
    const dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY)
    const ts = (e: TouchEvent) => { if (e.touches.length === 2) { st.current = { d: dist(e.touches), z: size }; live.current = size } }
    const tm = (e: TouchEvent) => {
      if (e.touches.length !== 2 || !st.current) return
      e.preventDefault()
      const n = clamp(st.current.z * dist(e.touches) / st.current.d)
      if (n !== live.current) { live.current = n; onLive(n) }
    }
    const te = (e: TouchEvent) => { if (st.current && e.touches.length < 2) { st.current = null; onLive(null); if (live.current !== size) { saveSettings({ fontSize: live.current }); tut('font:change') } } }
    const gs = (e: Event) => e.preventDefault()  // iOS: stop the page from zooming
    document.addEventListener('touchstart', ts, { passive: true }); document.addEventListener('touchmove', tm, { passive: false })
    document.addEventListener('touchend', te); document.addEventListener('touchcancel', te)
    document.addEventListener('gesturestart', gs); document.addEventListener('gesturechange', gs)
    return () => {
      document.removeEventListener('touchstart', ts); document.removeEventListener('touchmove', tm); document.removeEventListener('touchend', te); document.removeEventListener('touchcancel', te)
      document.removeEventListener('gesturestart', gs); document.removeEventListener('gesturechange', gs)
    }
  }, [size, enabled, onLive])
}
