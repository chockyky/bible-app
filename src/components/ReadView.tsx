import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Chapter } from '../lib/bible'
import { chapterHLs, getRD, hlText, pal, paint, saveRD, saveSettings, settings, type HLItem } from '../lib/model'
import { isNoVerse } from '../lib/bible'
import { tut } from '../lib/tut'

type Props = {
  ch: Chapter; ver: number; playing: number; listening: boolean; activeId: string | null
  review: { set: Set<number>; mode: string } | null
  onTapHL: (h: HLItem) => void; onTapMemo: (h: HLItem) => void; onSeekVerse: (i: number) => void
  onSeen: (vi: number) => void; trackReading: boolean; toast: (m: string) => void; onCloseMenu: () => void
  onSwipe?: (dir: 'next' | 'prev') => void
  checking: boolean   // 읽기: 절마다 읽음 체크
  mark?: { vi: number; label: string } | null   // 지난번에 멈춘 곳 표시
  range?: { from: number | null; to: number | null } | null   // 통독: 이 장에서 읽을 절 범위(절 번호). 밖의 절은 흐리게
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
      // 형광펜은 오른쪽(글 읽는 방향)으로만 칠해요. 시작한 곳보다 앞(왼쪽·위)으로 돌아가면 취소
      if (q < g.anchor) { g.cancel = true; setTmp(null) } else { g.cancel = false; setTmp({ s: g.anchor, e: q }) }
    }
    const end = (x: number, y: number) => {
      if (!g) return; clearTimeout(g.timer); setLoupe(null)
      // 옆으로 밀면 장 넘기기
      const dx = x - g.x0, dy = y - g.y0
      if (!g.drag && !g.mouse && Math.abs(dx) > 70 && Math.abs(dy) < 45 && Date.now() - g.t0 < 700 && pr.current.onSwipe) { pr.current.onSwipe(dx < 0 ? 'next' : 'prev'); g = null; return }
      if (g.drag) {
        const cur = g.cancel ? null : tmpRef.current; setTmp(null)
        if (g.cancel) pr.current.toast('형광펜을 취소했어요')
        else if (cur) { const s = settings(); paint(ch.b, ch.c, cur.s, cur.e, s.lastColor); tut('hl:paint'); pr.current.toast(`${pal(s.lastColor).name}${josa(pal(s.lastColor).name)} 칠했어요`) }
      } else if (!g.moved && Date.now() - g.t0 < LONG) {
        const t = document.elementFromPoint(x, y) as HTMLElement | null
        const m = t?.closest?.('.hl[data-h],.memo[data-h]') as HTMLElement | null
        const n = t?.closest?.('.n') as HTMLElement | null
        if (m) { const h = chapterHLs(ch.b, ch.c).find(h => h.id === m.dataset.h); if (h) (m.classList.contains('memo') ? pr.current.onTapMemo : pr.current.onTapHL)(h) }
        else if (n && pr.current.listening) pr.current.onSeekVerse(+n.dataset.i!)
        else if (pr.current.checking && settings().checkRead) {
          const ck = t?.closest?.('.ck') as HTMLElement | null, vEl = t?.closest?.('.v') as HTMLElement | null
          if (ck) toggleRef.current.toggleCheck(+ck.dataset.vi!, y); else if (vEl) toggleRef.current.tapVerse(+vEl.dataset.vi!, y)
        }
      }
      g = null
    }
    const auto = () => {
      if (!g || !g.drag) return
      const top = (document.querySelector('header')?.getBoundingClientRect().bottom || 0) + 24, bot = innerHeight - 108
      let dy = 0; if (g.y < top && Math.abs(g.y - g.y0) > 8) dy = -(top - g.y) / 4; else if (g.y > bot && Math.abs(g.y - g.y0) > 8) dy = (g.y - bot) / 4
      if (dy) { scrollBy(0, dy); move(g.x, g.y) }
      requestAnimationFrame(auto)
    }
    // 위쪽 줄(체크하면서 읽기·자동 스크롤)의 버튼은 본문 터치로 가로채지 않아요
    const ui = (e: Event) => !!(e.target as Element | null)?.closest?.('.rdbar')
    // 손을 뗀 신호를 놓쳐 돋보기·칠하던 표시가 화면에 남지 않게: 손 떼기는 화면 전체에서 받고, 움직임이 끊기면 정리
    let idle = 0
    const watch = () => { clearTimeout(idle); idle = window.setTimeout(() => { if (g && !g.mouse) { clearTimeout(g.timer); setTmp(null); setLoupe(null); g = null } }, 4000) }
    const ts = (e: TouchEvent) => { lastTouch = Date.now(); watch(); if (ui(e)) { g = null; return } if (e.touches.length > 1) { if (g) clearTimeout(g.timer); setTmp(null); setLoupe(null); g = null; return } const t = e.touches[0]; start(t.clientX, t.clientY, true) }
    const tm = (e: TouchEvent) => { watch(); if (e.touches.length > 1) return; const t = e.touches[0]; if (g?.drag) e.preventDefault(); move(t.clientX, t.clientY) }
    const te = (e: TouchEvent) => { lastTouch = Date.now(); clearTimeout(idle); if (!g) { setLoupe(null); return } const t = e.changedTouches[0]; if (g && (g.drag || !g.moved)) e.preventDefault(); end(t.clientX, t.clientY) }
    const tc = () => { if (g) clearTimeout(g.timer); setTmp(null); setLoupe(null); g = null }
    const md = (e: MouseEvent) => { if (Date.now() - lastTouch < 800 || e.button !== 0 || ui(e)) return; start(e.clientX, e.clientY, false) }
    const mm = (e: MouseEvent) => { if (Date.now() - lastTouch < 800) return; move(e.clientX, e.clientY) }
    const mu = (e: MouseEvent) => { if (Date.now() - lastTouch < 800) return; end(e.clientX, e.clientY) }
    const cm = (e: Event) => e.preventDefault()
    el.addEventListener('touchstart', ts, { passive: true }); el.addEventListener('touchmove', tm, { passive: false })
    addEventListener('touchend', te, { passive: false, capture: true }); addEventListener('touchcancel', tc, { capture: true })
    el.addEventListener('mousedown', md); addEventListener('mousemove', mm); addEventListener('mouseup', mu); el.addEventListener('contextmenu', cm)
    return () => {
      el.removeEventListener('touchstart', ts); el.removeEventListener('touchmove', tm); removeEventListener('touchend', te, { capture: true }); removeEventListener('touchcancel', tc, { capture: true }); clearTimeout(idle); setLoupe(null); setTmp(null)
      el.removeEventListener('mousedown', md); removeEventListener('mousemove', mm); removeEventListener('mouseup', mu); el.removeEventListener('contextmenu', cm)
    }
  }, [ch])

  // ---------- 읽기 체크 ----------
  const rd = useMemo(() => getRD(ch.b, ch.c), [ch, p.ver])
  const ckOn = p.checking && settings().checkRead
  const nextOpen = (v: number[], from: number) => { for (let k = from + 1; k < ch.verses.length; k++) if (!v.includes(k) && !isNoVerse(ch, k)) return k; return -1 }
  // 체크하면 다음 읽을 절을 설정한 자리로 옮겨요 (내가 정한 높이에 다음 절 첫 줄이 오게)
  const follow = (vi: number, _y?: number) => requestAnimationFrame(() => {
    const el = document.getElementById('v' + vi), s = settings(); if (!el || !s.autoScroll) return
    const r = el.getBoundingClientRect()
    const want = innerHeight * (s.scrollAt < 0 ? 0.4 : s.scrollAt)
    window.scrollTo({ top: Math.max(0, scrollY + r.top - want), behavior: 'smooth' })
  })
  function check(vi: number, y?: number) {
    const r = getRD(ch.b, ch.c); const v = [...r.v, vi]
    const cur = nextOpen(v, vi)   // 체크한 절 다음부터 이어서 읽어요
    saveRD(ch.b, ch.c, { v, cur }); pr.current.onSeen(vi); tut('read:check')
    if (cur >= 0) follow(cur, y)
    if (ch.verses.every((_, k) => v.includes(k) || isNoVerse(ch, k)) && !r.v.includes(vi)) pr.current.toast('이 장을 다 읽었어요')
  }
  const uncheck = (vi: number) => { const r = getRD(ch.b, ch.c); saveRD(ch.b, ch.c, { v: r.v.filter(x => x !== vi), cur: vi }) }
  /** 본문을 누르면: 처음엔 '지금 읽는 곳', 한 번 더 누르면 읽음, 읽은 절을 누르면 다시 읽을 곳으로 */
  function tapVerse(vi: number, y?: number) {
    if (isNoVerse(ch, vi)) return
    const r = getRD(ch.b, ch.c)
    if (r.v.includes(vi)) uncheck(vi); else if (r.cur === vi) check(vi, y); else saveRD(ch.b, ch.c, { ...r, cur: vi })
  }
  const toggleCheck = (vi: number, y?: number) => { if (getRD(ch.b, ch.c).v.includes(vi)) uncheck(vi); else check(vi, y) }
  const toggleRef = useRef({ tapVerse, toggleCheck }); toggleRef.current = { tapVerse, toggleCheck }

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

  const lastColor = settings().lastColor
  return (
    <div id="text" ref={root} className={ckOn ? 'checking' : ''}>
      {p.checking && <CheckBar on={ckOn} done={rd.v.filter(v => !isNoVerse(ch, v)).length} total={ch.verses.filter((_, v) => !isNoVerse(ch, v)).length} />}
      {loupe && <div className="loupe" ref={loupeRef} aria-hidden="true"><div className="loupe-in" /></div>}
      {ch.verses.map((_, vi) => {
        const base = ch.offs[vi], n = ch.chars[vi].length, nov = isNoVerse(ch, vi)
        const memos = hls.filter(h => h.memo && h.e >= base && h.e < base + n)
        const rec = !!p.review?.set.has(vi), checked = ckOn && rd.v.includes(vi)
        const vv = ch.verses[vi], rg = p.range
        const out = !!rg && ((rg.from !== null && (vv[1] || vv[0]) < rg.from) || (rg.to !== null && vv[0] > rg.to))
        const cls = 'v' + (out ? ' out' : '') + (p.playing === vi && p.listening ? ' playing' : '') + (rec ? ' rec' : '') + (checked ? ' done' : '') + (ckOn && rd.cur === vi ? ' now' : '') + (nov ? ' nov' : '')
        // 이 절에서 바뀐 게 있을 때만 다시 그리도록, 형광펜 구간·메모·상태를 짧은 글자로 요약
        let sig = cls + (rec ? p.review!.mode : '') + (ckOn ? 'c' : '')
        for (let k = base, last: unknown = undefined; k < base + n; k++) { const h = at[k]; if (h !== last) { sig += '|' + (k - base) + (h === 'tmp' ? 't' + lastColor : h ? h.id + h.color + (h.id === p.activeId ? '*' : '') : '-'); last = h } }
        for (const h of memos) sig += '#' + h.id + pal(h.color).name + h.memo
        const v = <Verse key={vi} ch={ch} vi={vi} at={at} cls={cls} sig={sig} rec={rec ? p.review!.mode : null} ckOn={ckOn && !nov} checked={checked} memos={memos} activeId={p.activeId} lastColor={lastColor} />
        const before = rg && !out && rg.from !== null && rg.from > 1 && vi > 0 && (ch.verses[vi - 1][1] || ch.verses[vi - 1][0]) < rg.from ? <div key="rs" className="tdedge" role="note">여기부터 읽어요</div> : null
        const after = rg && !out && rg.to !== null && vi + 1 < ch.verses.length && ch.verses[vi + 1][0] > rg.to ? <div key="re" className="tdedge end" role="note">여기까지 읽어요</div> : null
        const vs = before || after ? [before, v, after] : v
        return p.mark?.vi === vi ? [vs, <div key="mark" className="lastmark" role="note"><span>{p.mark.label}</span></div>] : vs
      })}
    </div>)
}
export function josa(w: string) { const c = w.charCodeAt(w.length - 1) - 0xac00; if (c < 0 || c > 11171) return '(으)로'; const j = c % 28; return j === 0 || j === 8 ? '로' : '으로' }

/** 읽기 위쪽 줄: 체크하면서 읽기 켜기/끄기, 켜면 자동 스크롤 설정 */
function CheckBar({ on, done, total }: { on: boolean; done: number; total: number }) {
  const [open, setOpen] = useState(false)
  const [guide, setGuide] = useState<number | null>(null)   // 높이를 고르는 동안 화면에 보여 주는 선
  const s = settings()
  const pct = s.scrollAt < 0 ? 40 : Math.round(s.scrollAt * 100)
  return (<div className="rdbar">
    <label className="sw"><input type="checkbox" checked={on} onChange={e => { saveSettings({ checkRead: e.target.checked }); if (!e.target.checked) setOpen(false) }} /><span className="swk" />체크하면서 읽기</label>
    {on && <span className="rdn"><b>{done}</b> / {total}절</span>}
    {on && <button className="btn ghost sm" aria-expanded={open} onClick={() => setOpen(!open)}>자동 스크롤 {s.autoScroll ? '켜짐' : '꺼짐'} ▾</button>}
    {on && open && <div className="scpop">
      <label className="sw"><input type="checkbox" checked={s.autoScroll} onChange={e => saveSettings({ autoScroll: e.target.checked })} /><span className="swk" />체크하면 다음 절로 자동 스크롤</label>
      {s.autoScroll && <>
        <div className="sub">다음 절이 올 높이</div>
        <div className="scrow">
          <span>위</span>
          <input type="range" min={5} max={85} step={1} value={pct} aria-label="다음 절이 올 높이"
            onChange={e => { const v = +e.target.value; setGuide(v); saveSettings({ scrollAt: v / 100 }) }}
            onPointerUp={() => setGuide(null)} onTouchEnd={() => setGuide(null)} onBlur={() => setGuide(null)} />
          <span>아래</span>
        </div>
      </>}
      <div className="row"><button className="btn sm" onClick={() => setOpen(false)}>닫기</button></div>
    </div>}
    {guide !== null && <div className="scguide" style={{ top: guide + '%' }}><span>여기에 다음 절이 와요</span></div>}
  </div>)
}

type VerseProps = { ch: Chapter; vi: number; at: (HLItem | 'tmp' | null)[]; cls: string; sig: string; rec: string | null; ckOn: boolean; checked: boolean; memos: HLItem[]; activeId: string | null; lastColor: string }
/** 한 절. 글자마다 span(형광펜을 칠할 위치를 찾으려고)이라 많아서, 바뀐 절만 다시 그려요 */
const Verse = memo(function Verse({ ch, vi, at, cls, rec, ckOn, checked, memos, activeId, lastColor }: VerseProps) {
  const v = ch.verses[vi], base = ch.offs[vi], cs = ch.chars[vi]
  return (
    <div id={'v' + vi} data-vi={vi} className={cls} style={rec ? { ['--mc' as any]: `var(--m-${rec})` } : undefined}>
      <div className="n" data-i={vi}>{v[0] === v[1] ? v[0] : `${v[0]}-${v[1]}`}</div>
      <div className="t">
        {cs.map((c, j) => {
          const k = base + j, h = at[k]
          if (!h) return <span key={j} data-p={k}>{c}</span>
          const prev = at[k - 1], next = at[k + 1]
          const hc = 'hl' + (prev !== h || j === 0 ? ' hs' : '') + (next !== h || j === cs.length - 1 ? ' he' : '') + (h === 'tmp' ? ' tmp' : '') + (h !== 'tmp' && h.id === activeId ? ' on' : '')
          const color = h === 'tmp' ? lastColor : h.color
          return <span key={j} data-p={k} data-h={h === 'tmp' ? undefined : h.id} className={hc} style={{ ['--c' as any]: `var(--hl-${color})` }}>{c}</span>
        })}
      </div>
      {cls.includes(' nov') && v[3][0] && <small>{v[3][0]}</small>}
      {ckOn && <button className="ck" data-vi={vi} aria-label={`${v[0]}절 ${checked ? '읽음 취소' : '읽음'}`} aria-pressed={checked}>
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></button>}
      {memos.map(h => {
        const tx = hlText(ch, h)
        return <div key={h.id} className="memo" data-h={h.id} style={{ ['--d' as any]: `var(--dot-${h.color})` }}><b>{pal(h.color).name} · {tx.slice(0, 24)}{tx.length > 24 ? '…' : ''}</b>{h.memo}</div>
      })}
    </div>)
}, (a, b) => a.sig === b.sig && a.ch === b.ch)
