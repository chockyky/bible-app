import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Chapter } from '../lib/bible'
import { chapterHLs, hlText, pal, paint, settings, type HLItem } from '../lib/model'
import { tut } from '../lib/tut'

type Props = {
  ch: Chapter; ver: number; playing: number; listening: boolean; activeId: string | null
  review: { set: Set<number>; mode: string } | null
  onTapHL: (h: HLItem) => void; onTapMemo: (h: HLItem) => void; onSeekVerse: (i: number) => void
  onSeen: (vi: number) => void; trackReading: boolean; toast: (m: string) => void; onCloseMenu: () => void
  onSwipe?: (dir: 'next' | 'prev') => void
}
const LONG = 380, SLOP = 8

export default function ReadView(p: Props) {
  const { ch } = p
  const hls = useMemo(() => chapterHLs(ch.b, ch.c), [ch, p.ver])
  const [tmp, setTmpState] = useState<{ s: number; e: number } | null>(null)
  const tmpRef = useRef<{ s: number; e: number } | null>(null)
  const setTmp = (v: { s: number; e: number } | null) => { tmpRef.current = v; setTmpState(v) }
  const root = useRef<HTMLDivElement>(null)
  const [loupe, setLoupe] = useState<{ x: number; y: number } | null>(null)   // 칠할 때 손가락 위 돋보기
  const loupeRef = useRef<HTMLDivElement>(null)
  const pr = useRef(p); pr.current = p

  // which highlight covers each character
  const at = useMemo(() => {
    const a: (HLItem | 'tmp' | null)[] = new Array(ch.total).fill(null)
    for (const h of hls) for (let k = Math.max(0, h.s); k <= Math.min(h.e, ch.total - 1); k++) a[k] = h
    if (tmp) for (let k = tmp.s; k <= tmp.e; k++) a[k] = 'tmp'
    return a
  }, [hls, tmp, ch])

  // long-press (touch) or drag (mouse) to highlight; tap a highlight to open its menu
  useEffect(() => {
    const el = root.current!; let g: any = null, lastTouch = 0
    const charAt = (x: number, y: number) => { const t = document.elementFromPoint(x, y) as HTMLElement | null; const s = t?.closest?.('[data-p]') as HTMLElement | null; return s ? +s.dataset.p! : null }
    const begin = () => { clearTimeout(g.timer); g.drag = true; try { navigator.vibrate?.(15) } catch { /* */ } setTmp({ s: g.anchor, e: g.anchor }); if (!g.mouse) setLoupe({ x: g.x, y: g.y }); auto() }
    const start = (x: number, y: number, touch: boolean) => {
      pr.current.onCloseMenu()
      g = { x0: x, y0: y, x, y, t0: Date.now(), drag: false, moved: false, mouse: !touch, anchor: charAt(x, y) }
      if (g.anchor === null) return
      g.timer = setTimeout(() => { if (g && !g.moved) begin() }, LONG)
    }
    const move = (x: number, y: number) => {
      if (!g) return; g.x = x; g.y = y
      if (!g.drag) { const d = Math.hypot(x - g.x0, y - g.y0); if (g.mouse && g.anchor !== null && d > 4) begin(); else { if (d > SLOP) { g.moved = true; clearTimeout(g.timer) } return } }
      if (!g.mouse) setLoupe({ x, y })
      const q = charAt(x, y); if (q === null) return
      setTmp({ s: Math.min(g.anchor, q), e: Math.max(g.anchor, q) })
    }
    const end = (x: number, y: number) => {
      if (!g) return; clearTimeout(g.timer); setLoupe(null)
      // 옆으로 밀면 장 넘기기
      const dx = x - g.x0, dy = y - g.y0
      if (!g.drag && !g.mouse && Math.abs(dx) > 70 && Math.abs(dy) < 45 && Date.now() - g.t0 < 700 && pr.current.onSwipe) { pr.current.onSwipe(dx < 0 ? 'next' : 'prev'); g = null; return }
      if (g.drag) {
        const cur = tmpRef.current; setTmp(null)
        if (cur) { const s = settings(); paint(ch.b, ch.c, cur.s, cur.e, s.lastColor); tut('hl:paint'); pr.current.toast(`${pal(s.lastColor).name}${josa(pal(s.lastColor).name)} 칠했어요`) }
      } else if (!g.moved && Date.now() - g.t0 < LONG) {
        const t = document.elementFromPoint(x, y) as HTMLElement | null
        const m = t?.closest?.('.hl[data-h],.memo[data-h]') as HTMLElement | null
        const n = t?.closest?.('.n') as HTMLElement | null
        if (m) { const h = chapterHLs(ch.b, ch.c).find(h => h.id === m.dataset.h); if (h) (m.classList.contains('memo') ? pr.current.onTapMemo : pr.current.onTapHL)(h) }
        else if (n && pr.current.listening) pr.current.onSeekVerse(+n.dataset.i!)
      }
      g = null
    }
    const auto = () => {
      if (!g || !g.drag) return
      const top = (document.querySelector('header')?.getBoundingClientRect().bottom || 0) + 24, bot = innerHeight - 90
      let dy = 0; if (g.y < top && Math.abs(g.y - g.y0) > 8) dy = -(top - g.y) / 4; else if (g.y > bot && Math.abs(g.y - g.y0) > 8) dy = (g.y - bot) / 4
      if (dy) { scrollBy(0, dy); move(g.x, g.y) }
      requestAnimationFrame(auto)
    }
    const ts = (e: TouchEvent) => { lastTouch = Date.now(); if (e.touches.length > 1) { if (g) clearTimeout(g.timer); setTmp(null); setLoupe(null); g = null; return } const t = e.touches[0]; start(t.clientX, t.clientY, true) }
    const tm = (e: TouchEvent) => { if (e.touches.length > 1) return; const t = e.touches[0]; if (g?.drag) e.preventDefault(); move(t.clientX, t.clientY) }
    const te = (e: TouchEvent) => { lastTouch = Date.now(); const t = e.changedTouches[0]; if (g && (g.drag || !g.moved)) e.preventDefault(); end(t.clientX, t.clientY) }
    const tc = () => { if (g) clearTimeout(g.timer); setTmp(null); setLoupe(null); g = null }
    const md = (e: MouseEvent) => { if (Date.now() - lastTouch < 800 || e.button !== 0) return; start(e.clientX, e.clientY, false) }
    const mm = (e: MouseEvent) => { if (Date.now() - lastTouch < 800) return; move(e.clientX, e.clientY) }
    const mu = (e: MouseEvent) => { if (Date.now() - lastTouch < 800) return; end(e.clientX, e.clientY) }
    const cm = (e: Event) => e.preventDefault()
    el.addEventListener('touchstart', ts, { passive: true }); el.addEventListener('touchmove', tm, { passive: false })
    el.addEventListener('touchend', te, { passive: false }); el.addEventListener('touchcancel', tc)
    el.addEventListener('mousedown', md); addEventListener('mousemove', mm); addEventListener('mouseup', mu); el.addEventListener('contextmenu', cm)
    return () => {
      el.removeEventListener('touchstart', ts); el.removeEventListener('touchmove', tm); el.removeEventListener('touchend', te); el.removeEventListener('touchcancel', tc)
      el.removeEventListener('mousedown', md); removeEventListener('mousemove', mm); removeEventListener('mouseup', mu); el.removeEventListener('contextmenu', cm)
    }
  }, [ch])

  // a verse counts as read once it stays on screen for 2 seconds after the reader has scrolled
  useEffect(() => {
    const el = root.current!; let engaged = false
    const eng = () => { engaged = true }
    const timers = new Map<number, number>()
    const io = new IntersectionObserver(es => es.forEach(e => {
      const vi = +(e.target as HTMLElement).dataset.vi!
      if (e.isIntersecting && e.intersectionRatio >= 0.6) {
        if (!timers.has(vi)) timers.set(vi, window.setTimeout(() => { timers.delete(vi); if (engaged && pr.current.trackReading && !document.hidden) pr.current.onSeen(vi) }, 2000))
      } else if (timers.has(vi)) { clearTimeout(timers.get(vi)); timers.delete(vi) }
    }), { threshold: [0, 0.6] })
    el.querySelectorAll('.v').forEach(v => io.observe(v))
    addEventListener('wheel', eng, { passive: true }); addEventListener('touchmove', eng, { passive: true }); addEventListener('keydown', eng)
    return () => { io.disconnect(); timers.forEach(t => clearTimeout(t)); removeEventListener('wheel', eng); removeEventListener('touchmove', eng); removeEventListener('keydown', eng) }
  }, [ch])

  // keep the verse being read aloud in view
  const userScroll = useRef(0)
  useEffect(() => { const f = () => { userScroll.current = Date.now() }; addEventListener('wheel', f, { passive: true }); addEventListener('touchmove', f, { passive: true }); return () => { removeEventListener('wheel', f); removeEventListener('touchmove', f) } }, [])
  useEffect(() => {
    if (p.playing < 0 || !p.listening || Date.now() - userScroll.current < 4000) return
    document.getElementById('v' + p.playing)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [p.playing, p.listening])

  // draw the magnified verse under the finger into the round loupe
  useLayoutEffect(() => {
    const box = loupeRef.current; if (!box || !loupe) return
    const L = 132, k = 1.7
    const el = (document.elementFromPoint(loupe.x, loupe.y) as HTMLElement | null)?.closest?.('.v') as HTMLElement | null
    const inner = box.firstChild as HTMLElement
    let top = loupe.y - L - 36; if (top < 8) top = loupe.y + 40
    box.style.left = Math.min(Math.max(8, loupe.x - L / 2), innerWidth - L - 8) + 'px'; box.style.top = top + 'px'
    if (!el) return
    const r = el.getBoundingClientRect(), c = el.cloneNode(true) as HTMLElement
    c.removeAttribute('id'); inner.replaceChildren(c)
    inner.style.width = r.width + 'px'
    inner.style.transform = `translate(${L / 2 - (loupe.x - r.left) * k}px, ${L / 2 - (loupe.y - r.top) * k}px) scale(${k})`
  }, [loupe, tmp])

  return (
    <div id="text" ref={root}>
      {loupe && <div className="loupe" ref={loupeRef} aria-hidden="true"><div className="loupe-in" /></div>}
      {ch.verses.map((v, vi) => {
        const base = ch.offs[vi], cs = ch.chars[vi]
        const memos = hls.filter(h => h.memo && h.e >= base && h.e < base + cs.length)
        const rec = p.review?.set.has(vi)
        return (
          <div key={vi} id={'v' + vi} data-vi={vi} className={'v' + (p.playing === vi && p.listening ? ' playing' : '') + (rec ? ' rec' : '')}
            style={rec ? { ['--mc' as any]: `var(--m-${p.review!.mode})` } : undefined}>
            <div className="n" data-i={vi}>{v[0] === v[1] ? v[0] : `${v[0]}-${v[1]}`}</div>
            <div className="t">
              {cs.map((c, j) => {
                const k = base + j, h = at[k]
                if (!h) return <span key={j} data-p={k}>{c}</span>
                const prev = at[k - 1], next = at[k + 1]
                const cls = 'hl' + (prev !== h || j === 0 ? ' hs' : '') + (next !== h || j === cs.length - 1 ? ' he' : '') + (h === 'tmp' ? ' tmp' : '') + (h !== 'tmp' && h.id === p.activeId ? ' on' : '')
                const color = h === 'tmp' ? settings().lastColor : h.color
                return <span key={j} data-p={k} data-h={h === 'tmp' ? undefined : h.id} className={cls} style={{ ['--c' as any]: `var(--hl-${color})` }}>{c}</span>
              })}
            </div>
            {memos.map(h => {
              const tx = hlText(ch, h)
              return <div key={h.id} className="memo" data-h={h.id} style={{ ['--d' as any]: `var(--dot-${h.color})` }}><b>{pal(h.color).name} · {tx.slice(0, 24)}{tx.length > 24 ? '…' : ''}</b>{h.memo}</div>
            })}
          </div>)
      })}
    </div>)
}
export function josa(w: string) { const c = w.charCodeAt(w.length - 1) - 0xac00; if (c < 0 || c > 11171) return '(으)로'; const j = c % 28; return j === 0 || j === 8 ? '로' : '으로' }
