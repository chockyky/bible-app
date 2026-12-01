import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Chapter } from '../lib/bible'
import { align, isJamo, isPunct, isSp, type Aligned } from '../lib/align'
import { isNoVerse, nextReal } from '../lib/bible'
import { chapterHLs, getPS, paint, savePS, type HLItem, type PS } from '../lib/model'

type Props = {
  ch: Chapter; ver: number; review: { set: Set<number>; since: number; mode: string } | null
  onVerseDone: (vi: number) => void; onTapHL: (h: HLItem) => void; toast: (m: string) => void; onChapterDone: () => void
  pcKey: string | null; onCycle: (d: number) => void   // 지금 쓰는 형광펜 (위쪽 버튼과 Tab으로 바뀜)
}

export default function PilsaView(p: Props) {
  const { ch } = p
  const n = ch.verses.length
  const firstOpen = () => {
    if (p.review) { const k = [...p.review.set].sort((a, b) => a - b).find(v => !doneSince(v)); return k ?? [...p.review.set][0] }
    for (let v = 0; v < n; v++) if (!isNoVerse(ch, v) && !getPS(ch.b, ch.c, v).done) return v
    return Math.max(0, nextReal(ch, n, -1))
  }
  const doneSince = (v: number) => { const r = getPS(ch.b, ch.c, v); return r.done && (!p.review || (r.at || 0) >= p.review.since) }
  const [cur, setCur] = useState(firstOpen)
  const [rec, setRec] = useState<PS>(() => fresh(cur))
  const [composing, setComposingState] = useState(false)
  const composingRef = useRef(false)
  const setComposing = (v: boolean) => { composingRef.current = v; setComposingState(v) }
  const recRef = useRef(rec); recRef.current = rec
  const wantEnter = useRef(false)
  const lastDone = useRef(0)   // 글자를 조합하는 중에 Enter를 누르면 조합이 끝난 뒤 처리
  const [sel, setSel] = useState(0)
  const [focus, setFocus] = useState(false)
  const inp = useRef<HTMLTextAreaElement>(null)
  const card = useRef<HTMLElement>(null)
  const pcKey = p.pcKey
  const [showErr, setShowErr] = useState(false)   // Enter를 눌렀는데 틀린 곳이 있으면 빨갛게 보여 줌
  // 저장은 잠깐 멈췄을 때 한 번만 (글자마다 저장하면 입력이 느려져요)
  const saveT = useRef<{ t: number; v: number; r: PS } | null>(null)
  const flush = () => { const x = saveT.current; if (x) { clearTimeout(x.t); saveT.current = null; savePS(ch.b, ch.c, x.v, x.r) } }
  const saveSoon = (v: number, r: PS) => { if (saveT.current) clearTimeout(saveT.current.t); saveT.current = { v, r, t: window.setTimeout(flush, 700) } }
  useEffect(() => () => flush(), [])

  function fresh(v: number): PS {
    const r = getPS(ch.b, ch.c, v)
    if (p.review && p.review.set.has(v) && r.done && (r.at || 0) < p.review.since) return { t: '', c: [], done: false, errs: 0 } // 복습은 새로 쓰기
    return r
  }
  useEffect(() => { const v = firstOpen(); go(v, false) }, [ch, p.review?.since])
  function go(v: number, scroll = true) {
    flush(); setShowErr(false); setCur(v); const r = fresh(v); setRec(r)
    if (inp.current) { inp.current.value = r.t; try { inp.current.setSelectionRange(r.t.length, r.t.length) } catch { /* */ } }
    setSel(r.t.length)
    requestAnimationFrame(() => {
      if (scroll) card.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      try { inp.current?.focus({ preventScroll: true }) } catch { /* */ }
    })
  }
  const o = ch.chars[cur]
  const A = useMemo(() => align(o, rec.t, true), [o, rec.t])   // 쓴 데까지만 맞춰 봐요 (안 쓴 뒷부분은 빨갛게 하지 않음)
  const allRight = (t: string) => { const a = align(o, t, false); return a.dist === 0 && t.trim() !== '' }

  function update(nw: string) {
    const old = rec.t
    let a = 0; while (a < old.length && a < nw.length && old[a] === nw[a]) a++
    let b = 0; while (b < old.length - a && b < nw.length - a && old[old.length - 1 - b] === nw[nw.length - 1 - b]) b++
    const c = [...rec.c.slice(0, a), ...new Array(nw.length - a - b).fill(pcKey), ...rec.c.slice(old.length - b)]
    const r: PS = { ...rec, t: nw, c, done: rec.done && nw === old }
    recRef.current = r; setRec(r); saveSoon(cur, r)
    return r
  }
  function finish(_auto: boolean, r = recRef.current) {
    if (!r.t.trim()) return
    const al = align(o, r.t, false)
    if (al.dist) {
      // 틀린 곳이 있으면 넘어가지 않고 첫 번째 틀린 곳으로 커서를 옮겨요
      flush(); savePS(ch.b, ch.c, cur, r); setShowErr(true)
      // 틀린 글자는 선택해 둬서 바로 고쳐 쓰거나 지울 수 있게
      const [a0, a1] = firstErr(al, r.t), el = inp.current
      if (el) {
        const place = () => { try { if (document.activeElement !== el) el.focus({ preventScroll: true }); el.setSelectionRange(a0, a1) } catch { /* */ } setSel(a0) }
        if (composingRef.current) { el.blur(); setComposing(false) }
        place(); requestAnimationFrame(place); setTimeout(place, 80)
      }
      return
    }
    if (Date.now() - lastDone.current < 300) return   // 같은 Enter가 두 번 들어와 두 절을 넘기지 않게
    lastDone.current = Date.now()
    flush()
    const done: PS = { ...r, done: true, at: Date.now(), errs: al.dist }
    savePS(ch.b, ch.c, cur, done); p.onVerseDone(cur)
    // carry 필사 colors over to the shared highlights
    const ok = (k: number) => r.c[k] && al.map[k] >= 0 && !al.wrong[k]
    let i = 0
    while (i < r.t.length) {
      const c = r.c[i]
      if (ok(i)) { let j = i, last = i; while (j + 1 < r.t.length && r.c[j + 1] === c && (ok(j + 1) || isSp(r.t[j + 1]))) { j++; if (ok(j)) last = j }
        paint(ch.b, ch.c, ch.offs[cur] + al.map[i], ch.offs[cur] + al.map[last], c!); i = j + 1 } else i++
    }
    if (p.review) {
      const nx = [...p.review.set].sort((a, b) => a - b).find(k => k > cur && !doneSince(k))
      if (nx !== undefined) go(nx); else setRec(done)
      return
    }
    const nx = nextReal(ch, cur)   // "(없음)" 절은 건너뛰어요
    if (nx >= 0) go(nx); else { setRec(done); p.onChapterDone() }
  }

  /** 커서를 놓을 곳: 첫 번째로 틀린 글자 바로 앞, 또는 빠진 글자가 들어갈 자리 */
  function firstErr(al: Aligned, t: string): [number, number] {
    const got = new Set(al.map.filter(x => x >= 0))
    let miss = -1
    for (let k = 0; k < o.length; k++) if (!isSp(o[k]) && !isPunct(o[k]) && !got.has(k)) { let at = 0; for (let i = 0; i < t.length; i++) if (al.map[i] >= 0 && al.map[i] < k) at = i + 1; miss = at; break }
    for (let i = 0; i < t.length; i++) if (!isSp(t[i]) && al.wrong[i]) return miss >= 0 && miss <= i ? [miss, miss] : [i, i + 1]
    return miss >= 0 ? [miss, miss] : [t.length, t.length]
  }

  const posRef = useRef([-1, -1])
  /** 띄어쓰기·줄바꿈은 아예 입력되지 않게 지우고 커서 자리는 그대로 */
  function clean(el: HTMLTextAreaElement) {
    const raw = el.value, nw = raw.replace(/\s/g, '')
    if (nw !== raw) { const at = el.selectionStart - (raw.slice(0, el.selectionStart).match(/\s/g) || []).length; el.value = nw; try { el.setSelectionRange(at, at) } catch { /* */ } }
    if (nw !== recRef.current.t) update(nw)
  }
  // keep the hidden input at the caret so the keyboard and IME window appear in the right place
  useLayoutEffect(() => {
    const c = card.current?.querySelector('.caret') as HTMLElement | null, box = card.current
    if (c && box && inp.current) {
      const x = Math.round(c.offsetLeft), y = Math.round(c.offsetTop), last = posRef.current
      if (x !== last[0] || y !== last[1]) { posRef.current = [x, y]; inp.current.style.left = x + 'px'; inp.current.style.top = y + 'px' }
    }
  })

  // render the verse with typed letters laid over the faint original
  const t = rec.t
  const pending = (i: number) => i === t.length - 1 && (composing || isJamo(t[i]) || A.map[i] >= 0)
  const atK = new Array(o.length).fill(-1); const ins: Record<number, number[]> = {}; let prevK = -1
  for (let i = 0; i < t.length; i++) { if (isSp(t[i])) continue; if (A.map[i] >= 0) { atK[A.map[i]] = i; prevK = A.map[i] } else (ins[prevK] = ins[prevK] || []).push(i) }
  const caretK = focus && sel < t.length ? null : A.upto
  const caret = <span className="caret" key="caret" />
  const typed = (i: number, extra = '') => {
    const c = rec.c[i], w = A.wrong[i] && (showErr ? !(composing && i === t.length - 1) : !pending(i))
    // 틀린 글자는 그 자리에 들어가야 할 본문 글자를 빨갛게 보여 줘요 (더 쓴 글자는 빨간 줄)
    const show = w && !extra && A.map[i] >= 0 ? o[A.map[i]] : t[i]
    return [i === sel && focus ? caret : null, <span key={'t' + i} className={'tc' + extra + (w ? (extra ? ' xtra' : ' fix') : '') + (c ? ' h' : '')} style={c ? { ['--c' as any]: `var(--hl-${c})` } : undefined}>{show}</span>]
  }
  const nodes: any[] = [...(ins[-1] || []).map(i => typed(i, ' ins'))]
  for (let k = 0; k < o.length; k++) {
    if (k === caretK) nodes.push(caret)
    if (isSp(o[k])) {
      const L = k > 0 ? atK[k - 1] : -1, N = k + 1 < o.length ? atK[k + 1] : -1
      const c = L >= 0 && N >= 0 && rec.c[L] && rec.c[L] === rec.c[N] ? rec.c[L] : null
      nodes.push(c ? <span key={'s' + k} className="tc h" style={{ ['--c' as any]: `var(--hl-${c})` }}> </span> : ' ')
    } else if (atK[k] >= 0) nodes.push(typed(atK[k]))
    else nodes.push(<span key={'g' + k} className={k < A.upto && t.length && !isPunct(o[k]) ? 'fix' : 'g'}>{o[k]}</span>)
    ;(ins[k] || []).forEach(i => nodes.push(typed(i, ' ins')))
  }
  if (caretK !== null && caretK >= o.length) nodes.push(caret)
  const pend = t.length && A.wrong[t.length - 1] && pending(t.length - 1) ? 1 : 0
  const errs = Math.max(0, A.dist - pend)
  const real = ch.verses.reduce((k, _v, v) => k + (isNoVerse(ch, v) ? 0 : 1), 0)
  const doneCount = ch.verses.reduce((k, _v, v) => k + (!isNoVerse(ch, v) && getPS(ch.b, ch.c, v).done ? 1 : 0), 0)

  // other verses: done ones show what was typed (with shared highlight colors, tappable); others show the text
  const hls = useMemo(() => chapterHLs(ch.b, ch.c), [ch, p.ver])
  const hlAt = (q: number) => hls.find(h => h.s <= q && q <= h.e) || null
  const verseRow = (v: number) => {
    if (isNoVerse(ch, v)) return <div key={v} className="pv nov" data-v={v}><div className="n">{ch.verses[v][0]}</div><div className="ty">(없음) <small>{ch.verses[v][3][0] || ''}</small></div></div>
    const r = getPS(ch.b, ch.c, v), rc = p.review?.set.has(v)
    const st = rc ? { ['--mc' as any]: `var(--m-${p.review!.mode})` } : undefined
    const body: any[] = []
    {
      // 다 쓴 절도 본문 띄어쓰기 그대로 보여 줘요 (입력한 띄어쓰기는 반영하지 않음)
      const cs = ch.chars[v]; let run = '', curH: HLItem | null = null
      const flush = (k: number) => { if (run) body.push(curH ? <span key={k} className="h hl" data-h={curH.id} style={{ ['--c' as any]: `var(--hl-${curH.color})` }}>{run}</span> : run); run = '' }
      cs.forEach((c, j) => { const h = hlAt(ch.offs[v] + j); if (h !== curH) { flush(j); curH = h } run += c }); flush(cs.length)
    }
    if (r.done && r.errs) body.push(<span key="b" className="badge">틀린 글자 {r.errs}</span>)
    return <div key={v} className={'pv' + (r.done ? '' : ' todo') + (rc ? ' rec' : '')} style={st} data-v={v}><div className="n">{ch.verses[v][0]}</div><div className="ty">{body}</div></div>
  }
  const before = useMemo(() => ch.verses.map((_, v) => v < cur ? verseRow(v) : null), [ch, p.ver, cur, p.review, hls])
  const after = useMemo(() => ch.verses.map((_, v) => v > cur ? verseRow(v) : null), [ch, p.ver, cur, p.review, hls])
  const onListClick = (e: React.MouseEvent) => {
    const m = (e.target as HTMLElement).closest('.hl[data-h]') as HTMLElement | null
    if (m) { const h = hls.find(h => h.id === m.dataset.h); if (h) { p.onTapHL(h); return } }
    const r = (e.target as HTMLElement).closest('.pv') as HTMLElement | null; if (r && !isNoVerse(ch, +r.dataset.v!)) go(+r.dataset.v!)
  }

  return (<>
    <div className="prog"><span>{doneCount} / {real}절</span><div className="track"><div className="bar-fill" style={{ width: (doneCount / real * 100) + '%' }} /></div></div>
    <div onClick={onListClick}>{before}</div>
    <section className={'cur' + (focus ? ' focus' : '')} ref={card}>
      <div className="note" onClick={() => { inp.current?.focus({ preventScroll: true }); const L = inp.current!.value.length; inp.current!.setSelectionRange(L, L); setSel(L) }}>
        <span className="n">{ch.verses[cur][0]}</span><div className="lines">{nodes}</div>
      </div>
      <textarea ref={inp} id="pIn" rows={1} autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} aria-label="필사 입력"
        onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
        onCompositionStart={() => setComposing(true)}
        onCompositionEnd={e => {
          setComposing(false); const el = e.target as HTMLTextAreaElement
          setTimeout(() => {
            clean(el)
            if (wantEnter.current) { wantEnter.current = false; finish(false); return }
            if (allRight(recRef.current.t)) finish(true)
          })
        }}
        onSelect={e => setSel((e.target as HTMLTextAreaElement).selectionStart)}
        onInput={e => {
          const el = e.target as HTMLTextAreaElement, ne = e.nativeEvent as InputEvent
          const busy = ne.isComposing || composingRef.current
          const enter = el.value.includes('\n')
          if (!busy) clean(el); else update(el.value.replace(/\s/g, ''))
          setSel(el.selectionStart)
          if (enter) { if (busy) wantEnter.current = true; else finish(false); return }
          if (!busy && allRight(recRef.current.t)) finish(true)
        }}
        onKeyDown={e => {
          if (e.key === 'Tab') { e.preventDefault(); p.onCycle(e.shiftKey ? -1 : 1) }
          else if (e.key === 'Backspace' && !composing && !e.nativeEvent.isComposing && (e.target as HTMLTextAreaElement).selectionStart === 0 && (e.target as HTMLTextAreaElement).selectionEnd === 0) {
            // 맨 앞에서 지우면 앞 절로 돌아가 이어서 고쳐요
            const prevV = p.review ? [...p.review.set].sort((a, b) => b - a).find(k => k < cur) : (nextReal(ch, cur, -1) >= 0 ? nextReal(ch, cur, -1) : undefined)
            if (prevV !== undefined) { e.preventDefault(); go(prevV) }
          }
          else if (e.key === 'Enter') { if (e.nativeEvent.isComposing || e.keyCode === 229 || composingRef.current) wantEnter.current = true; else { e.preventDefault(); finish(false) } }
        }} />
      <div className="tools">
        <span className="stat">{t.replace(/\s/g, '').length}/{o.filter(c => !isSp(c)).length}자{t.length && errs ? ` · 틀림 ${errs}` : ''}</span>
        <button className="btn" onPointerDown={e => e.preventDefault()} onMouseDown={e => e.preventDefault()} onClick={() => finish(false)}>다음 절</button>
      </div>
    </section>
    <div onClick={onListClick}>{after}</div>
  </>)
}
