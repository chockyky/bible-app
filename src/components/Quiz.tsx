// 서술 대회 준비: 플래시카드 (화면 전체). 휴대폰 = 위아래 + 아래 큰 버튼, 패드 = 큰 카드 두 장, PC = 왼쪽 문제·오른쪽 정답 + 글쇠
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { loadBook } from '../lib/bible'
import { versesIn } from '../lib/memory'
import { phrases } from '../lib/phrase'
import { gradeText, refKey, refText, type Part, type Ref4 } from '../lib/quarter'

export type QuizMode = 'write' | 'recall'
type Grade = ReturnType<typeof gradeText>
const Marked = ({ p }: { p: Part[] }) => <>{p.map(([t, w], i) => w ? <mark key={i}>{t}</mark> : <span key={i}>{t}</span>)}</>

/** 화면기억법: 줄과 덩어리가 늘 같은 자리에 오게. 줄은 절대 바꾸지 않고, 말씀 전체가 한 화면에 들어오도록 글씨 크기만 맞춰요 */
function Picture({ g }: { g: string[][] }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = ref.current!, card = el.parentElement!
    const fit = () => {
      el.style.fontSize = ''
      const cs = getComputedStyle(card), base = parseFloat(getComputedStyle(el).fontSize)
      const w = card.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), h = card.getBoundingClientRect().top + card.clientHeight - parseFloat(cs.paddingBottom) - el.getBoundingClientRect().top + card.scrollTop
      const lw = Math.max(...[...el.querySelectorAll('span')].map(s => s.getBoundingClientRect().width))
      el.style.fontSize = Math.max(16, Math.floor(base * Math.min(1, w / lw, h / el.offsetHeight) * 10) / 10) + 'px'
    }
    fit(); document.fonts?.ready.then(() => { if (ref.current) fit() })
    const ro = new ResizeObserver(fit); ro.observe(card); return () => ro.disconnect()
  }, [g])
  return <div className="qzpic" ref={ref}>{g.map((x, i) => <div key={i}>{x.map((l, k) => <p key={k}><span>{l}</span></p>)}</div>)}</div>
}

export function Quiz({ cards, mode, pic, onGrade, onClose }: { cards: Ref4[]; mode: QuizMode; pic?: boolean; onGrade: (key: string, ok: boolean) => void; onClose: () => void }) {
  const [list, setList] = useState(cards)            // 이번에 푸는 카드
  const [i, setI] = useState(0), [open, setOpen] = useState(false)
  const [typed, setTyped] = useState(''), [g, setG] = useState<Grade | null>(null)
  const [res, setRes] = useState<Record<string, boolean>>({})
  const [text, setText] = useState<Map<string, { t: string; g: string[][] }> | null>(null), [err, setErr] = useState(false), [n, setN] = useState(0)
  const root = useRef<HTMLDivElement>(null), ta = useRef<HTMLTextAreaElement>(null), at = useRef(0)
  useEffect(() => {
    let on = true; setErr(false)
    Promise.all(cards.map(async r => { const v = versesIn(await loadBook(r[0]), r[1], r[2], r[3]).map(x => x[2]); return [refKey(r), { t: v.join(' '), g: phrases(refKey(r), v) }] as const }))
      .then(l => { if (on) setText(new Map(l)) }, () => { if (on) setErr(true) })
    return () => { on = false }
  }, [cards, n])
  // 뒤 화면은 멈춰 두고, 화면 글쇠판이 올라오면 보이는 만큼만 써요
  useLayoutEffect(() => {
    const app = document.getElementById('root'), el = root.current!, vv = window.visualViewport, ov = document.documentElement.style.overflow
    if (app) app.inert = true
    document.documentElement.style.overflow = 'hidden'
    const fit = () => { if (vv && vv.scale < 1.05) { el.style.top = vv.offsetTop + 'px'; el.style.height = vv.height + 'px' } }
    fit(); vv?.addEventListener('resize', fit); vv?.addEventListener('scroll', fit)
    return () => { if (app) app.inert = false; document.documentElement.style.overflow = ov; vv?.removeEventListener('resize', fit); vv?.removeEventListener('scroll', fit) }
  }, [])
  const card = list[i], key = card ? refKey(card) : '', answer = text?.get(key)?.t ?? '', end = i >= list.length
  const ready = !!text && !end, writing = ready && mode === 'write' && !open
  useLayoutEffect(() => { if (writing) ta.current?.focus({ preventScroll: true }) }, [writing, i])
  // 두 번 눌려서 다음 단계까지 넘어가지 않게
  const once = () => { const t = performance.now(); if (t - at.current < 250) return false; at.current = t; return true }
  const mark = (ok: boolean) => { setRes(r => ({ ...r, [key]: ok })); onGrade(key, ok) }
  const reveal = (v = typed) => {
    if (!ready || open || !once()) return
    if (mode === 'write') { const x = gradeText(answer, v); setTyped(v); setG(x); mark(x.ok) }
    setOpen(true)
  }
  const next = () => { setOpen(false); setTyped(''); setG(null); setI(i + 1) }
  const judge = (ok: boolean) => { if (ready && open && once()) { mark(ok); next() } }
  const again = (l: Ref4[]) => { if (!once()) return; setList(l); setI(0); setRes({}); setOpen(false); setTyped(''); setG(null) }
  const keys = useRef<(e: KeyboardEvent) => void>(() => {})
  keys.current = e => {
    e.stopPropagation()   // 뒤 화면의 단축키(← → 스페이스)가 움직이지 않게
    if (e.isComposing || e.keyCode === 229 || e.ctrlKey || e.metaKey || e.altKey) return   // 한글을 만드는 중의 Enter는 아래 onChange에서 받아요
    if (e.key === 'Escape') { e.preventDefault(); onClose(); return }
    if ((e.target as Element).closest?.('button')) return
    const enter = e.key === 'Enter'
    if (enter) e.preventDefault()
    if (e.repeat || !ready) return
    if (!open) { if (enter || (mode === 'recall' && e.key === ' ')) { e.preventDefault(); reveal(ta.current?.value) } }
    else if (mode === 'write') { if (enter && once()) next() }
    else if (e.key === '1') judge(false)
    else if (e.key === '2') judge(true)
  }
  useEffect(() => { const f = (e: KeyboardEvent) => keys.current(e); addEventListener('keydown', f, true); return () => removeEventListener('keydown', f, true) }, [])

  const wrong = list.filter(r => res[refKey(r)] === false), right = list.length - wrong.length
  return createPortal(<div ref={root} className={'qz ' + mode + (open ? ' open' : '') + (pic && mode === 'recall' ? ' pic' : '')} role="dialog" aria-modal="true" aria-label="서술 대회 준비하기">
    <div className="qztop">
      <button className="qzx" aria-label="그만하기" onClick={onClose}><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
      <div className="qzbar"><i style={{ width: `${Math.min(i + (open ? 1 : 0), list.length) / list.length * 100}%` }} /></div>
      <b>{Math.min(i + 1, list.length)} / {list.length}</b>
    </div>
    {err ? <div className="qzmsg"><p>말씀을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.</p><button className="btn" onClick={() => setN(n + 1)}>다시 시도</button></div>
      : !text ? <div className="qzmsg"><p>불러오는 중…</p></div>
      : end ? <div className="qzend">
        <svg viewBox="0 0 120 120" role="img" aria-label={`맞음 ${right}, 틀림 ${wrong.length}`}><circle cx="60" cy="60" r="48" pathLength={list.length} className="w" /><circle cx="60" cy="60" r="48" pathLength={list.length} strokeDasharray={`${right} ${list.length}`} className="r" /><text x="60" y="69" textAnchor="middle">{right}/{list.length}</text></svg>
        <h2>{wrong.length ? '다 풀었어요' : '모두 맞았어요!'}</h2>
        <p className="qzsum"><span className="r">맞음 {right}</span><span className="w">틀림 {wrong.length}</span></p>
        {!!wrong.length && <p className="qzwr">{wrong.map(refText).join(' · ')}</p>}
        <div className="qzbtns">
          {!!wrong.length && <button className="btn" onClick={() => again(wrong)}>틀린 것만 다시 풀기</button>}
          <button className={wrong.length ? 'btn ghost' : 'btn'} onClick={() => again(cards)}>처음부터 다시 풀기</button>
          <button className="btn ghost" onClick={onClose}>끝내기</button>
        </div>
      </div>
      : <>
        <div className="qzbody" key={i}>
          <section className="qzcard q" onClick={() => { if (mode === 'recall') reveal() }}>
            <h2>{refText(card)}</h2>
            {writing && <textarea ref={ta} value={typed} rows={4} aria-label={`${refText(card)} 외워서 쓰기`} placeholder="외운 말씀을 써 보세요" autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} enterKeyHint="done"
              onChange={e => { const v = e.target.value; if (v.includes('\n')) reveal(v.replace(/\n+/g, ' ')); else setTyped(v) }} />}
            {mode === 'write' && g && <div className="qzmine"><small>내가 쓴 글</small><p>{typed.trim() ? <Marked p={g.typed} /> : '쓰지 않았어요'}</p></div>}
          </section>
          {open ? <section className="qzcard a" aria-live="polite">
            <small className={g ? g.ok ? 'r' : 'w' : ''}>{g ? g.ok ? '맞았어요!' : '틀렸어요' : '정답'}</small>
            {pic && mode === 'recall' ? <Picture g={text.get(key)!.g} /> : <p>{g ? <Marked p={g.answer} /> : answer}</p>}
          </section> : <section className="qzcard ghost" aria-hidden="true" onClick={() => { if (mode === 'recall') reveal() }}>정답</section>}
        </div>
        <div className="qzfoot">
          {!open ? <button key="s" className="btn" onClick={() => reveal(ta.current?.value)}>정답 보기<kbd>Enter</kbd></button>
            : mode === 'write' ? <button key="n" className="btn" onClick={() => { if (once()) next() }}>{i + 1 < list.length ? '다음' : '결과 보기'}<kbd>Enter</kbd></button>
            : <><button key="w" className="btn no" onClick={() => judge(false)}>틀렸어요<kbd>1</kbd></button><button key="r" className="btn" onClick={() => judge(true)}>맞았어요<kbd>2</kbd></button></>}
        </div>
      </>}
  </div>, document.body)
}
