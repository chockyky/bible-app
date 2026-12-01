// 낭독: 소리 내어 읽으면 음성 인식으로 듣고, 본문과 웬만큼 비슷하면 본문 글자 그대로 채워 줘요(오타 없음).
// 너무 다르게 들리면 아무것도 채우지 않아요. 한 절을 다 읽으면 다음 절로 넘어가요.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Chapter } from '../lib/bible'
import { getRC, saveRC } from '../lib/model'

type Props = { ch: Chapter; ver: number; toast: (m: string) => void; onVerseDone: (vi: number) => void; onChapterDone: () => void }

const SR: any = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
const isHan = (c: string) => c >= '가' && c <= '힣'

// 숫자를 한글로 (음성 인식이 "12"처럼 숫자로 적어 주는 경우)
const DG = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구']
function sino(n: number): string {
  if (n === 0) return '영'
  const big = [['조', 1e12], ['억', 1e8], ['만', 1e4]] as const
  for (const [u, v] of big) if (n >= v) return sino(Math.floor(n / v)) + u + (n % v ? sino(n % v) : '')
  let s = ''; const units = [['천', 1000], ['백', 100], ['십', 10]] as const
  for (const [u, v] of units) { const d = Math.floor(n / v) % 10; if (d) s += (d === 1 ? '' : DG[d]) + u }
  return s + DG[n % 10]
}
export const norm = (t: string) => t.replace(/\d+/g, d => sino(+d)).split('').filter(isHan).join('')

/** 절의 마지막 몇 글자가 실제로 들렸는지 (앞부분만 읽고 끝난 걸로 치지 않게) */
function hasEnd(o: string, h: string) {
  const L = Math.min(4, o.length), f = o.slice(-L), n = h.length
  let prev = new Uint16Array(n + 1)   // 들린 말 어디서 시작해도 됨
  for (let j = 1; j <= L; j++) {
    const row = new Uint16Array(n + 1); row[0] = j
    for (let i = 1; i <= n; i++) row[i] = Math.min(prev[i - 1] + (h[i - 1] === f[j - 1] ? 0 : 1), prev[i] + 1, row[i - 1] + 1)
    prev = row
  }
  return Math.min(...prev) <= (L >= 3 ? 1 : 0)
}
/** 본문 남은 부분(o)과 들린 말(h)을 맞춰 봐요. 들린 말 앞쪽의 엉뚱한 말이나 이미 맞춘 말은 건너뛰어요.
 *  j = 본문을 몇 글자 더 읽었는지, used = 들린 말을 어디까지 썼는지 */
function match(o: string, h: string) {
  const n = h.length, m = o.length
  if (!n || !m) return { j: 0, done: false, used: 0 }
  const D: Uint16Array[] = []
  for (let i = 0; i <= n; i++) D.push(new Uint16Array(m + 1))   // D[i][0] = 0: 들린 말 어디서 시작해도 됨
  for (let j = 0; j <= m; j++) D[0][j] = j
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++)
    D[i][j] = Math.min(D[i - 1][j - 1] + (h[i - 1] === o[j - 1] ? 0 : 1), D[i - 1][j] + 1, D[i][j - 1] + 1)
  const tol = (x: number) => x <= 2 ? 0 : x <= 5 ? 1 : Math.floor(x * 0.3) + 1
  // 남은 부분을 끝까지 읽었나
  let bi = 1
  for (let i = 1; i <= n; i++) if (D[i][m] < D[bi][m]) bi = i
  if (D[bi][m] <= tol(m) && hasEnd(o, h.slice(0, bi))) return { j: m, done: true, used: bi }
  // 아직 읽는 중: 들린 말 끝이 본문 어디까지와 맞는지 (같으면 더 멀리)
  let bj = 0
  for (let j = 2; j <= m; j++) if (!bj || D[n][j] <= D[n][bj]) bj = j
  if (bj && D[n][bj] <= tol(bj)) return { j: bj, done: false, used: n }
  return { j: 0, done: false, used: 0 }
}

export default function ReciteView(p: Props) {
  const { ch } = p
  const n = ch.verses.length
  const rc = useMemo(() => getRC(ch.b, ch.c), [ch, p.ver])
  const firstOpen = () => { const r = getRC(ch.b, ch.c); for (let v = 0; v < n; v++) if (!r.v.includes(v)) return v; return 0 }
  const [cur, setCur] = useState(firstOpen)
  const [got, setGot] = useState(0)          // 지금 절에서 채워진 글자 수 (한글 기준)
  const [on, setOn] = useState(false)
  const [heard, setHeard] = useState('')
  const card = useRef<HTMLElement>(null)

  // 본문에서 한글만 뽑고, 원래 글자 위치를 기억
  const prep = (v: number) => { const idx: number[] = []; ch.chars[v].forEach((c, k) => { if (isHan(c)) idx.push(k) }); return { o: idx.map(k => ch.chars[v][k]).join(''), idx } }
  const P = useMemo(() => prep(cur), [ch, cur])

  // 음성 인식 상태 (렌더와 상관없이 이어지는 값들)
  const S = useRef({ rec: null as any, on: false, committed: '', sess: '', anchor: 0, cur, got: 0 })
  S.current.cur = cur; S.current.got = got
  const heardAll = () => S.current.committed + S.current.sess

  function goVerse(v: number, scroll = true) {
    S.current.anchor = heardAll().length; S.current.cur = v; S.current.got = 0
    setCur(v); setGot(0); setHeard('')
    if (scroll) requestAnimationFrame(() => card.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }))
  }
  function process() {
    const s = S.current
    for (let guard = 0; guard < 4; guard++) {
      const v = s.cur, { o } = prep(v), all = heardAll(), h = all.slice(s.anchor)
      const r = match(o.slice(s.got), h)
      if (r.done) {
        const done = getRC(ch.b, ch.c); saveRC(ch.b, ch.c, { v: [...done.v, v] }); p.onVerseDone(v)
        s.anchor += r.used
        if (v >= n - 1) { s.got = o.length; setGot(o.length); stop(); p.onChapterDone(); return }
        s.cur = v + 1; s.got = 0; setCur(v + 1); setGot(0); setHeard('')
        requestAnimationFrame(() => card.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }))
        continue   // 이어서 읽은 말이 있으면 다음 절에도 채워요
      }
      if (r.j > 0) { s.got += r.j; setGot(s.got); s.anchor = Math.max(s.anchor, all.length - 3) }  // 끝 몇 글자는 고쳐 들릴 수 있어 남겨 둠
      return
    }
  }
  function start() {
    if (!SR) { p.toast('이 브라우저는 음성 인식이 안 돼요'); return }
    const s = S.current
    const rec = new SR(); rec.lang = 'ko-KR'; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 1
    rec.onresult = (e: any) => {
      let t = ''; for (let k = 0; k < e.results.length; k++) t += e.results[k][0].transcript
      s.sess = norm(t); setHeard(t.trim().slice(-40)); process()
    }
    rec.onerror = (e: any) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { p.toast('마이크 사용을 허용해 주세요'); stop() }
      else if (e.error === 'network') { p.toast('인터넷 연결을 확인해 주세요'); stop() }
    }
    rec.onend = () => {
      s.committed += s.sess; s.sess = ''
      if (s.on) setTimeout(() => { if (s.on) try { rec.start() } catch { /* */ } }, 200)   // 말을 멈춰도 계속 듣기
    }
    s.rec = rec; s.on = true; s.anchor = heardAll().length
    try { rec.start(); setOn(true) } catch { p.toast('마이크를 켜지 못했어요'); s.on = false }
  }
  function stop() { const s = S.current; s.on = false; try { s.rec?.stop() } catch { /* */ } setOn(false) }
  useEffect(() => () => { const s = S.current; s.on = false; try { s.rec?.abort() } catch { /* */ } }, [])

  const doneCount = rc.v.length
  const shown = got ? P.idx[got - 1] + 1 : 0   // 원래 글자 기준 어디까지 보여 줄지
  const row = (v: number) => {
    const d = rc.v.includes(v)
    return <div key={v} className={'pv' + (d ? '' : ' todo')} data-v={v} onClick={() => { goVerse(v) }}><div className="n">{ch.verses[v][0]}</div><div className="ty">{ch.verses[v][2]}</div></div>
  }
  if (!SR) return (<div className="card rcno">
    <p className="big">이 브라우저에서는 낭독을 쓸 수 없어요</p>
    <p>음성 인식이 되는 <b>크롬</b>(안드로이드·PC)이나 아이폰 <b>Safari</b>에서 열어 주세요. 홈 화면에 추가한 앱에서 안 되면 Safari로 열어 보세요.</p>
  </div>)
  return (<>
    <div className="prog"><span>{doneCount} / {n}절</span><div className="track"><div className="bar-fill" style={{ width: (doneCount / n * 100) + '%', background: 'var(--m-recite)' }} /></div></div>
    <div>{ch.verses.map((_, v) => v < cur ? row(v) : null)}</div>
    <section className={'cur rc' + (on ? ' focus' : '')} ref={card}>
      <div className="note"><span className="n">{ch.verses[cur][0]}</span>
        <div className="lines">{ch.chars[cur].map((c, k) => <span key={k} className={k < shown ? 'tc' : 'g'}>{c}</span>)}</div>
      </div>
      <div className="heard" aria-live="polite">{on ? (heard ? <>들린 말 · {heard}</> : '듣고 있어요. 소리 내어 읽어 주세요') : '마이크 버튼을 누르고 이 절을 소리 내어 읽어요'}</div>
      <div className="tools">
        <button className="btn ghost sm" disabled={!got} onClick={() => goVerse(cur, false)}>이 절 처음부터</button>
        <button className={'mic' + (on ? ' on' : '')} aria-pressed={on} aria-label={on ? '낭독 멈추기' : '낭독 시작'} onClick={() => on ? stop() : start()}>
          <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></svg>
          <span>{on ? '멈추기' : '낭독 시작'}</span>
        </button>
        <button className="btn ghost sm" disabled={cur >= n - 1} onClick={() => goVerse(cur + 1)}>건너뛰기</button>
      </div>
    </section>
    <div>{ch.verses.map((_, v) => v > cur ? row(v) : null)}</div>
  </>)
}
