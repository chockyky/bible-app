import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Chapter } from '../lib/bible'
import { align, isJamo, isSp, sameText } from '../lib/align'
import { chapterHLs, getPS, paint, pal, savePS, settings, type HLItem, type PS } from '../lib/model'

type Props = {
  ch: Chapter; ver: number; review: { set: Set<number>; since: number; mode: string } | null
  onVerseDone: (vi: number) => void; onTapHL: (h: HLItem) => void; toast: (m: string) => void; onChapterDone: () => void
}

export default function PilsaView(p: Props) {
  const { ch } = p
  const n = ch.verses.length
  const firstOpen = () => {
    if (p.review) { const k = [...p.review.set].sort((a, b) => a - b).find(v => !doneSince(v)); return k ?? [...p.review.set][0] }
    for (let v = 0; v < n; v++) if (!getPS(ch.b, ch.c, v).done) return v
    return n - 1
  }
  const doneSince = (v: number) => { const r = getPS(ch.b, ch.c, v); return r.done && (!p.review || (r.at || 0) >= p.review.since) }
  const [cur, setCur] = useState(firstOpen)
  const [pc, setPc] = useState(-1)
  const [rec, setRec] = useState<PS>(() => fresh(cur))
  const [composing, setComposing] = useState(false)
  const [sel, setSel] = useState(0)
  const [focus, setFocus] = useState(false)
  const inp = useRef<HTMLTextAreaElement>(null)
  const card = useRef<HTMLElement>(null)
  const palette = settings().palette
  const pcKey = pc < 0 ? null : palette[pc]?.key ?? null

  function fresh(v: number): PS {
    const r = getPS(ch.b, ch.c, v)
    if (p.review && p.review.set.has(v) && r.done && (r.at || 0) < p.review.since) return { t: '', c: [], done: false, errs: 0 } // 복습은 새로 쓰기
    return r
  }
  useEffect(() => { const v = firstOpen(); go(v, false) }, [ch, p.review?.since])
  function go(v: number, scroll = true) {
    setCur(v); const r = fresh(v); setRec(r)
    if (inp.current) { inp.current.value = r.t; try { inp.current.setSelectionRange(r.t.length, r.t.length) } catch { /* */ } }
    setSel(r.t.length)
    requestAnimationFrame(() => {
      if (scroll) card.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      try { inp.current?.focus({ preventScroll: true }) } catch { /* */ }
    })
  }
  const o = ch.chars[cur]
  const A = useMemo(() => align(o, rec.t, true), [o, rec.t])

  function update(nw: string) {
    const old = rec.t
    let a = 0; while (a < old.length && a < nw.length && old[a] === nw[a]) a++
    let b = 0; while (b < old.length - a && b < nw.length - a && old[old.length - 1 - b] === nw[nw.length - 1 - b]) b++
    const c = [...rec.c.slice(0, a), ...new Array(nw.length - a - b).fill(pcKey), ...rec.c.slice(old.length - b)]
    const r: PS = { ...rec, t: nw, c, done: rec.done && nw === old }
    setRec(r); savePS(ch.b, ch.c, cur, r)
    return r
  }
  function finish(auto: boolean, r = rec) {
    if (!r.t.trim()) { p.toast('한 글자라도 쓰고 넘어가요'); return }
    const al = align(o, r.t, false)
    const done: PS = { ...r, done: true, at: Date.now(), errs: al.dist }
    savePS(ch.b, ch.c, cur, done); p.onVerseDone(cur)
    // carry 필사 colors over to the shared highlights
    const ok = (k: number) => r.c[k] && al.map[k] >= 0 && !al.wrong[k]
    let i = 0, painted = false
    while (i < r.t.length) {
      const c = r.c[i]
      if (ok(i)) { let j = i, last = i; while (j + 1 < r.t.length && r.c[j + 1] === c && (ok(j + 1) || isSp(r.t[j + 1]))) { j++; if (ok(j)) last = j }
        paint(ch.b, ch.c, ch.offs[cur] + al.map[i], ch.offs[cur] + al.map[last], c!); painted = true; i = j + 1 } else i++
    }
    p.toast(auto ? (painted ? '다 맞게 썼어요 · 형광펜도 저장했어요' : '다 맞게 썼어요') : (al.dist ? `틀린 글자 ${al.dist}개, 다음 절로 넘어가요` : '다음 절로 넘어가요'))
    if (p.review) {
      const nx = [...p.review.set].sort((a, b) => a - b).find(k => k > cur && !doneSince(k))
      if (nx !== undefined) go(nx); else setRec(done)
      return
    }
    if (cur < n - 1) go(cur + 1); else { setRec(done); p.onChapterDone() }
  }
  const cycle = (d: number) => { const m = palette.length + 1; const np = ((pc + 1 + d) % m + m) % m - 1; setPc(np); const k = np < 0 ? null : palette[np].key; p.toast(k ? `지금부터 ${pal(k).name}` : '형광펜 끔') }

  // keep the hidden input at the caret so the keyboard and IME window appear in the right place
  useLayoutEffect(() => {
    const c = card.current?.querySelector('.caret') as HTMLElement | null, box = card.current
    if (c && box && inp.current) { const r = c.getBoundingClientRect(), b = box.getBoundingClientRect(); inp.current.style.left = r.left - b.left + 'px'; inp.current.style.top = r.top - b.top + 'px' }
  })

  // render the verse with typed letters laid over the faint original
  const t = rec.t
  const pending = (i: number) => i === t.length - 1 && (composing || isJamo(t[i]) || A.map[i] >= 0)
  const atK = new Array(o.length).fill(-1); const ins: Record<number, number[]> = {}; let prevK = -1
  for (let i = 0; i < t.length; i++) { if (isSp(t[i])) continue; if (A.map[i] >= 0) { atK[A.map[i]] = i; prevK = A.map[i] } else (ins[prevK] = ins[prevK] || []).push(i) }
  const caretK = focus && sel < t.length ? null : A.upto
  const caret = <span className="caret" key="caret" />
  const typed = (i: number, extra = '') => {
    const c = rec.c[i], w = A.wrong[i] && !pending(i)
    return [i === sel && focus ? caret : null, <span key={'t' + i} className={'tc' + extra + (w ? ' x' : '') + (c ? ' h' : '')} style={c ? { ['--c' as any]: `var(--hl-${c})` } : undefined}>{t[i]}</span>]
  }
  const nodes: any[] = [...(ins[-1] || []).map(i => typed(i, ' ins'))]
  for (let k = 0; k < o.length; k++) {
    if (k === caretK) nodes.push(caret)
    if (isSp(o[k])) {
      const L = k > 0 ? atK[k - 1] : -1, N = k + 1 < o.length ? atK[k + 1] : -1
      const c = L >= 0 && N >= 0 && rec.c[L] && rec.c[L] === rec.c[N] ? rec.c[L] : null
      nodes.push(c ? <span key={'s' + k} className="tc h" style={{ ['--c' as any]: `var(--hl-${c})` }}> </span> : ' ')
    } else if (atK[k] >= 0) nodes.push(typed(atK[k]))
    else nodes.push(<span key={'g' + k} className={'g' + (k < A.upto && t.length ? ' miss' : '')}>{o[k]}</span>)
    ;(ins[k] || []).forEach(i => nodes.push(typed(i, ' ins')))
  }
  if (caretK !== null && caretK >= o.length) nodes.push(caret)
  const pend = t.length && A.wrong[t.length - 1] && pending(t.length - 1) ? 1 : 0
  const errs = Math.max(0, A.dist - pend)
  const doneCount = ch.verses.reduce((k, _v, v) => k + (getPS(ch.b, ch.c, v).done ? 1 : 0), 0)

  // other verses: done ones show what was typed (with shared highlight colors, tappable); others show the text
  const hls = chapterHLs(ch.b, ch.c)
  const hlAt = (q: number) => hls.find(h => h.s <= q && q <= h.e) || null
  const verseRow = (v: number) => {
    const r = getPS(ch.b, ch.c, v), rc = p.review?.set.has(v)
    const st = rc ? { ['--mc' as any]: `var(--m-${p.review!.mode})` } : undefined
    let body: any[] = []
    if (r.done) {
      const al = align(ch.chars[v], r.t, false)
      for (let i = 0; i < r.t.length; i++) {
        const mp = al.map[i]; const h = mp >= 0 ? hlAt(ch.offs[v] + mp) : null
        const c = h ? h.color : (mp < 0 ? r.c[i] : null)
        body.push(c || al.wrong[i] ? <span key={i} className={(c ? 'h' : '') + (h ? ' hl' : '') + (al.wrong[i] ? ' x' : '')} data-h={h?.id} style={c ? { ['--c' as any]: `var(--hl-${c})` } : undefined}>{r.t[i]}</span> : r.t[i])
      }
      if (r.errs) body.push(<span key="b" className="badge">틀린 글자 {r.errs}</span>)
    } else {
      const cs = ch.chars[v]; let run = '', curH: HLItem | null = null
      const flush = (k: number) => { if (run) body.push(curH ? <span key={k} className="h hl" data-h={curH.id} style={{ ['--c' as any]: `var(--hl-${curH.color})` }}>{run}</span> : run); run = '' }
      cs.forEach((c, j) => { const h = hlAt(ch.offs[v] + j); if (h !== curH) { flush(j); curH = h } run += c }); flush(cs.length)
    }
    return <div key={v} className={'pv' + (r.done ? '' : ' todo') + (rc ? ' rec' : '')} style={st} data-v={v}><div className="n">{ch.verses[v][0]}</div><div className="ty">{body}</div></div>
  }
  const onListClick = (e: React.MouseEvent) => {
    const m = (e.target as HTMLElement).closest('.hl[data-h]') as HTMLElement | null
    if (m) { const h = hls.find(h => h.id === m.dataset.h); if (h) { p.onTapHL(h); return } }
    const r = (e.target as HTMLElement).closest('.pv') as HTMLElement | null; if (r) go(+r.dataset.v!)
  }
  const hasTab = typeof matchMedia !== 'undefined' && matchMedia('(hover:hover)').matches

  return (<>
    <div className="prog"><span>{doneCount} / {n}절</span><div className="track"><div className="bar-fill" style={{ width: (doneCount / n * 100) + '%' }} /></div></div>
    <div onClick={onListClick}>{ch.verses.map((_, v) => v < cur ? verseRow(v) : null)}</div>
    <section className={'cur' + (focus ? ' focus' : '')} ref={card}>
      <div className="note" onClick={() => { inp.current?.focus({ preventScroll: true }); const L = inp.current!.value.length; inp.current!.setSelectionRange(L, L); setSel(L) }}>
        <span className="n">{ch.verses[cur][0]}</span><div className="lines">{nodes}</div>
      </div>
      <textarea ref={inp} id="pIn" rows={1} autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} aria-label="필사 입력"
        onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
        onCompositionStart={() => setComposing(true)}
        onCompositionEnd={e => { setComposing(false); const v = (e.target as HTMLTextAreaElement).value; setTimeout(() => { if (sameText(v, ch.verses[cur][2]) && !isSp(v.slice(-1) || ' ')) finish(true, { ...rec, t: v }) }) }}
        onSelect={e => setSel((e.target as HTMLTextAreaElement).selectionStart)}
        onInput={e => {
          const el = e.target as HTMLTextAreaElement, nw = el.value.replace(/\n/g, ''); if (nw !== el.value) el.value = nw
          const r = update(nw); setSel(el.selectionStart)
          const ne = e.nativeEvent as InputEvent
          if (!ne.isComposing && !composing && sameText(nw, ch.verses[cur][2]) && !isSp(nw.slice(-1))) finish(true, r)
        }}
        onKeyDown={e => {
          if (e.key === 'Tab') { e.preventDefault(); cycle(e.shiftKey ? -1 : 1) }
          else if (e.key === 'Enter' && !e.nativeEvent.isComposing && e.keyCode !== 229) { e.preventDefault(); finish(false) }
        }} />
      <div className="tools">
        <button className="pill" data-none={pcKey ? '0' : '1'} id="penCycle" onPointerDown={e => e.preventDefault()} onMouseDown={e => e.preventDefault()}
          onClick={() => { cycle(1); inp.current?.focus({ preventScroll: true }) }} aria-label="형광펜 바꾸기 (Tab)">
          <span className="dot" style={pcKey ? { background: `var(--dot-${pcKey})` } : undefined} />{pcKey ? pal(pcKey).name : '형광펜 없음'}{hasTab && <kbd>Tab</kbd>}
        </button>
        <span className="stat">{t.replace(/\s/g, '').length}/{o.filter(c => !isSp(c)).length}자{t.length && errs ? ` · 틀림 ${errs}` : ''}</span>
        <button className="btn" onPointerDown={e => e.preventDefault()} onMouseDown={e => e.preventDefault()} onClick={() => finish(false)}>다음 절</button>
      </div>
    </section>
    <div onClick={onListClick}>{ch.verses.map((_, v) => v > cur ? verseRow(v) : null)}</div>
  </>)
}
