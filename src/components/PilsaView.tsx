import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Chapter } from '../lib/bible'
import { WHY, firstWrong, isPart, isPunct, isPaste, judge, overlay, respace } from '../lib/typing'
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
    const a = ch.verses[v][2]
    if (!r.done && r.t && [...r.t].some((x, k) => (x === ' ') !== (a[k] === ' '))) { const t = respace(r.t, a); return { ...r, t, c: new Array(t.length).fill(null) } }   // 예전 방식으로 쓰던 글
    return r
  }
  useEffect(() => { const v = firstOpen(); go(v, false) }, [ch, p.review?.since])
  function go(v: number, scroll = true) {
    flush(); setShowErr(false); setGhost(null); setCur(v); const r = fresh(v); setRec(r); recRef.current = r; okRef.current = r.t; seenLen.current = r.t.length
    if (inp.current) { inp.current.value = r.t; try { inp.current.setSelectionRange(r.t.length, r.t.length) } catch { /* */ } }
    setSel(r.t.length)
    requestAnimationFrame(() => {
      if (scroll) card.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      try { inp.current?.focus({ preventScroll: true }) } catch { /* */ }
    })
  }
  const o = ch.chars[cur]
  const ans = ch.verses[cur][2]   // 정답 (띄어쓰기·문장부호 포함)
  const okRef = useRef(rec.t)     // 마지막으로 받아들인 값 (조합 중인 글자는 빼고)
  const seenLen = useRef(rec.t.length)   // 직전 입력 때 길이 (붙여넣기 판단)
  const carry = useRef('')               // 앞 절 끝에서 넘쳐 이 절로 옮길 글자
  const [hint, setHint] = useState('')   // 입력을 막았을 때 짧은 안내
  const [ghost, setGhost] = useState<{ at: number; tail: string } | null>(null)   // Enter로 지운 뒷부분 (다시 칠 때까지 흐리게)
  const hintT = useRef(0)
  const say = (m: string) => { setHint(m); clearTimeout(hintT.current); hintT.current = window.setTimeout(() => setHint(''), 1800) }
  // 다음 절로 넘어온 뒤, 넘친 글자를 이 절 입력으로 넣고 판단해요 (조합이 끝난 뒤라 안전)
  useEffect(() => {
    const c = carry.current, el = inp.current; if (!c || !el) return
    carry.current = ''; el.value = okRef.current + c; try { el.setSelectionRange(el.value.length, el.value.length) } catch { /* */ }
    seenLen.current = el.value.length; settle(el)
  }, [cur])

  /** 글자별 형광펜 색을 바뀐 부분만 새로 매겨요 */
  function update(nw: string, save = true) {
    const old = recRef.current
    let a = 0; while (a < old.t.length && a < nw.length && old.t[a] === nw[a]) a++
    let b = 0; while (b < old.t.length - a && b < nw.length - a && old.t[old.t.length - 1 - b] === nw[nw.length - 1 - b]) b++
    const c = [...old.c.slice(0, a), ...new Array(nw.length - a - b).fill(pcKey), ...old.c.slice(old.t.length - b)]
    const r: PS = { ...old, t: nw, c, done: old.done && nw === old.t }
    recRef.current = r; setRec(r); if (save) saveSoon(cur, r)
    return r
  }
  const place = (a0: number, a1 = a0) => {
    const el = inp.current; if (!el) return
    const f = () => { try { if (document.activeElement !== el) el.focus({ preventScroll: true }); el.setSelectionRange(a0, a1) } catch { /* */ } setSel(a0) }
    f(); requestAnimationFrame(f)
  }
  /** 조합이 끝난 순간(또는 조합 없이 친 순간) 규칙대로 판단 */
  function settle(el: HTMLTextAreaElement) {
    if (composingRef.current) return
    const raw = el.value, enter = /\n/.test(raw), nl = (raw.slice(0, el.selectionStart).match(/\n/g) || []).length
    // 절 끝을 넘어 이어 친 글자: 이 절은 끝내고, 넘친 글자는 다음 절로 옮겨요
    const flat = raw.replace(/\n/g, '')
    if (flat.length > ans.length && flat.startsWith(ans)) {
      carry.current = flat.slice(ans.length).replace(/^\s+/, '')
      el.value = ans; seenLen.current = ans.length; okRef.current = ans
      if (ans !== recRef.current.t) update(ans)
      finish(true); return
    }
    let j = judge(okRef.current, raw.replace(/\n/g, ''), ans, el.selectionStart - nl)
    if (j.kind === 'reject') {
      // 거부할 때는 방금 친 것(스페이스 등)만 빼고, 그 전에 화면에 있던 글은 그대로 둬요
      const shown = recRef.current.t, k = judge(okRef.current, shown, ans, shown.length)
      if (k.kind === 'ok' && k.value.length > j.value.length) j = { kind: 'reject', value: k.value, caret: k.value.length }
    }
    if (j.kind !== 'ok' || j.value !== raw) { el.value = j.value; try { el.setSelectionRange(j.caret, j.caret) } catch { /* */ } }
    seenLen.current = el.value.length
    if (j.kind === 'reject' && j.why) say(WHY[j.why])
    okRef.current = j.value
    if (j.value !== recRef.current.t) update(j.value)
    setSel(j.caret)
    if (j.value !== recRef.current.t) return
    if (enter || wantEnter.current) { wantEnter.current = false; finish(false); return }
    if (j.value === ans) finish(true)
  }
  function finish(_auto: boolean, r = recRef.current) {
    if (!r.t) return
    if (r.t !== ans) {
      const k = firstWrong(r.t, ans)
      if (k >= 0) {
        // 첫 오타부터 뒤는 지우고 커서를 그 자리에 둬요 (늘 끝에서만 치게 해서 어떤 자판이든 안정적으로)
        // 지운 글자는 다시 칠 때까지 흐리게 보여 주고, 틀린 글자는 빨간 바탕 + 위쪽 정답으로 표시
        const el = inp.current, keep = r.t.slice(0, k)
        setGhost({ at: k, tail: r.t.slice(k) }); setShowErr(true)
        okRef.current = keep; if (el) { el.value = keep; seenLen.current = keep.length }
        update(keep); place(keep.length); return
      }
      else { setShowErr(false); place(r.t.length) }        // 오타 없이 덜 썼으면 쓴 데 끝으로
      flush(); savePS(ch.b, ch.c, cur, r)
      return
    }
    if (Date.now() - lastDone.current < 300) return   // 같은 Enter가 두 번 들어와 두 절을 넘기지 않게
    lastDone.current = Date.now()
    flush()
    const done: PS = { ...r, done: true, at: Date.now(), errs: 0 }
    savePS(ch.b, ch.c, cur, done); p.onVerseDone(cur)
    // 필사하며 칠한 형광펜을 본문 형광펜으로 옮겨요 (같은 색 사이의 공백·부호는 이어서)
    let k = 0
    while (k < r.t.length) {
      const c = r.c[k]
      if (c && !/\s/.test(r.t[k])) {
        let e = k; for (let q = k + 1; q < r.t.length; q++) { if (r.c[q] === c && !/\s/.test(r.t[q])) e = q; else if (!(/\s/.test(r.t[q]) || isPunct(r.t[q]))) break }
        paint(ch.b, ch.c, ch.offs[cur] + k, ch.offs[cur] + e, c); k = e + 1
      } else k++
    }
    if (p.review) {
      const nx = [...p.review.set].sort((a, b) => a - b).find(k => k > cur && !doneSince(k))
      if (nx !== undefined) go(nx); else setRec(done)
      return
    }
    const nx = nextReal(ch, cur)   // "(없음)" 절은 건너뛰어요
    if (nx >= 0) go(nx); else { setRec(done); p.onChapterDone() }
  }

  const posRef = useRef([-1, -1])
  // 숨은 입력칸을 커서 자리에 두어 자판·조합 창이 제자리에 뜨게, 줄이 바뀌면 화면도 따라가요
  useLayoutEffect(() => {
    const c = card.current?.querySelector('.atc, .caret') as HTMLElement | null, box = card.current
    if (c && box && inp.current) {
      const x = Math.round(c.offsetLeft), y = Math.round(c.offsetTop), last = posRef.current
      if (x !== last[0] || y !== last[1]) {
        posRef.current = [x, y]; inp.current.style.left = x + 'px'; inp.current.style.top = y + 'px'
        if (focus && y > last[1] && last[1] >= 0) { const r = c.getBoundingClientRect(), vh = window.visualViewport?.height || innerHeight; if (r.bottom > vh - 24) scrollBy({ top: r.bottom - vh + 80, behavior: 'smooth' }) }
      }
    }
  })

  // 정답 글자 위에 친 글자를 자리마다 겹쳐 그려요
  const t = rec.t
  // 커서는 다음에 칠 글자의 왼쪽에 그려요 (어절이 다음 줄로 넘어가면 커서도 같이 넘어가요)
  const caretAt = focus ? sel : t.length
  const nodes: React.ReactNode[] = []
  let errs = 0
  const total = Math.max(o.length, t.length)
  for (let k = 0; k < total; k++) {
    const a = o[k], x = t[k], at = k === caretAt ? ' atc' : ''
    if (x === undefined && ghost && k >= ghost.at && k < ghost.at + ghost.tail.length) {
      const gx = ghost.tail[k - ghost.at], first = k === ghost.at
      if (first && gx !== a) errs++
      nodes.push(gx === ' ' ? ' ' : <span key={k} className={(first && gx !== a ? 'tc bad bg' : 'ghost') + at}>{gx}{first && gx !== a && a && a !== ' ' && <i className="tip" aria-hidden="true">{a}</i>}</span>)
      continue
    }
    if (x === undefined) { nodes.push(a === ' ' ? (at ? <span key={k} className="sp atc"> </span> : ' ') : <span key={k} className={'g' + at}>{a}</span>); continue }
    if (x === ' ' && a === ' ') {
      const L = rec.c[k - 1], N = rec.c[k + 1], hc = L && L === N ? L : null
      nodes.push(hc || at ? <span key={k} className={'sp' + (hc ? ' tc h' : '') + at} style={hc ? { ['--c' as any]: `var(--hl-${hc})` } : undefined}> </span> : ' '); continue
    }
    const pend = (composing && k === sel - 1) || (isPart(x) && k >= t.length - 2),   // 만드는 중인 글자(천지인 낱자·점)는 틀림으로 세지 않아요
      good = x === a, c = rec.c[k]
    if (!good && !pend) errs++
    // 틀리면 위쪽에 정답 글자를 늘 보여 줘요 (조합 중인 글자도)
    nodes.push(<span key={k} className={'tc' + (good ? ' ok' : pend ? ' pend' : ' bad' + (showErr ? ' bg' : '')) + (c ? ' h' : '') + at} style={c ? { ['--c' as any]: `var(--hl-${c})` } : undefined}>
      {x}{!good && a && a !== ' ' && <i className="tip" aria-hidden="true">{a}</i>}</span>)
  }
  if (caretAt >= total) nodes.push(<span className="caret" key="caret" />)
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
      <div className="tools top">
        {hint ? <span className="stat hint" role="status">{hint}</span> : <span className="stat">{t.replace(/\s/g, '').length}/{o.filter(c => c !== ' ').length}자{errs ? ` · 틀림 ${errs}` : ''}</span>}
        <button className="btn" onPointerDown={e => e.preventDefault()} onMouseDown={e => e.preventDefault()} onClick={() => finish(false)}>다음 절</button>
      </div>
      <div className="note" onClick={() => { inp.current?.focus({ preventScroll: true }); const L = inp.current!.value.length; inp.current!.setSelectionRange(L, L); setSel(L) }}>
        <span className="n">{ch.verses[cur][0]}</span><div className="lines">{nodes}</div>
      </div>
      <textarea ref={inp} id="pIn" rows={1} autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} aria-label="필사 입력"
        onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
        onCompositionStart={e => {
          // 새 글자를 조합하기 시작할 때, 그 앞까지 친 글은 다 된 글자라 미리 받아 둬요 (값은 건드리지 않음)
          const el = e.target as HTMLTextAreaElement, v = el.value.replace(/\n/g, '')
          if (!composingRef.current && v !== okRef.current) { const j = judge(okRef.current, v, ans, Math.min(el.selectionStart, v.length)); if (j.kind === 'ok' && j.value === v) okRef.current = v }
          setComposing(true)
        }}
        onCompositionEnd={e => { setComposing(false); const el = e.target as HTMLTextAreaElement; setTimeout(() => settle(el)) }}
        onSelect={e => {
          // 가운데서 고치지 않고 늘 끝에서 쳐요 (Enter를 누르면 틀린 곳부터 지워져요)
          const el = e.target as HTMLTextAreaElement
          if (!composingRef.current && el.selectionStart !== el.value.length) {   // 커서는 늘 끝에
            try { el.setSelectionRange(el.value.length, el.value.length) } catch { /* */ } setSel(el.value.length) }
          else setSel(el.selectionStart)
        }}
        onInput={e => {
          const el = e.target as HTMLTextAreaElement, ne = e.nativeEvent as InputEvent
          if (ghost) setGhost(null)
          const busy = ne.isComposing || composingRef.current, grew = el.value.length - seenLen.current
          seenLen.current = el.value.length
          if (isPaste(ne.inputType, grew, busy)) {   // 붙여넣기 막기
            el.value = okRef.current; seenLen.current = el.value.length; try { el.setSelectionRange(el.value.length, el.value.length) } catch { /* */ }
            update(okRef.current); say('붙여넣기는 안 돼요'); return
          }
          if (busy) {   // 조합 중: 판단하지 않고 보여 주기만
            if (el.value.includes('\n')) wantEnter.current = true
            // 가운데에서 조합 중인 글자도 밀지 않고 그 자리에 겹쳐 보여 줘요
            const nl = (el.value.slice(0, el.selectionStart).match(/\n/g) || []).length
            update(overlay(okRef.current, el.value.replace(/\n/g, ''), el.selectionStart - nl), false); setSel(el.selectionStart - nl)
          } else settle(el)
        }}
        onKeyDown={e => {
          if (e.key === 'Tab') { e.preventDefault(); p.onCycle(e.shiftKey ? -1 : 1) }
          else if (e.key === 'Enter') { if (e.nativeEvent.isComposing || e.keyCode === 229 || composingRef.current) wantEnter.current = true; else { e.preventDefault(); finish(false) } }
        }} />
    </section>
    <div onClick={onListClick}>{after}</div>
  </>)
}
