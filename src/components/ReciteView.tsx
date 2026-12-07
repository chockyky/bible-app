// 낭독: 소리 내어 읽으면 음성 인식으로 듣고, 본문과 웬만큼 비슷하면 본문 글자 그대로 채워 줘요(오타 없음).
// 너무 다르게 들리면 아무것도 채우지 않아요. 한 절을 다 읽으면 다음 절로 넘어가요.
import { useEffect, useMemo, useRef, useState } from 'react'
import { isNoVerse, nextReal, type Chapter } from '../lib/bible'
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

/** 본문 남은 부분(o)과 들린 말(h)에서 서로 맞는 구간을 찾아요(국소 정렬).
 *  앞쪽이 틀리게 들려도 뒤에 맞는 말이 있으면 거기까지 읽은 걸로 쳐요.
 *  j = 본문을 몇 글자 더 읽었는지, used = 들린 말을 어디까지 썼는지 */
function match(o: string, h: string) {
  const n = h.length, m = o.length
  if (!n || !m) return { j: 0, done: false, used: 0 }
  const need = m < 3 ? 2 * m : 5            // 맞는 글자 3개쯤 이어지면 인정 (맞음 +2, 틀림·빠짐 -1)
  // 점수와 함께 맞춘 구간이 시작한 자리(들린 말 si, 본문 sj)를 같이 들고 다녀요
  let prev = new Int16Array(m + 1), pSi = new Int16Array(m + 1), pSj = new Int16Array(m + 1), bj = 0, bi = 0, bv = 0
  for (let i = 1; i <= n; i++) {
    const row = new Int16Array(m + 1), rSi = new Int16Array(m + 1), rSj = new Int16Array(m + 1), hc = h[i - 1]
    for (let j = 1; j <= m; j++) {
      const eq = hc === o[j - 1]
      const d = prev[j - 1] + (eq ? 2 : -1), u = prev[j] - 1, l = row[j - 1] - 1
      let v = 0, si = i - 1, sj = j - 1
      if (d > 0 && d >= u && d >= l) { v = d; if (prev[j - 1] > 0) { si = pSi[j - 1]; sj = pSj[j - 1] } }
      else if (u > 0 && u >= l) { v = u; si = pSi[j]; sj = pSj[j] }
      else if (l > 0) { v = l; si = rSi[j - 1]; sj = rSj[j - 1] }
      row[j] = v; rSi[j] = si; rSj[j] = sj
      // 앞쪽이 안 들린 만큼(들린 말 앞부분 si)만 본문을 건너뛸 수 있고, 들린 글자 수보다 너무 앞서가지 않게
      if (eq && v >= need && sj <= si + 3 && j - sj <= i - si + 3 + ((i - si) >> 2) && (v > bv || (v === bv && j > bj))) { bj = j; bi = i; bv = v }   // 가장 잘 맞는 구간의 끝
    }
    prev = row; pSi = rSi; pSj = rSj
  }
  if (!bj) return { j: 0, done: false, used: 0 }
  const done = bj >= m - (m >= 6 ? 1 : 0)   // 마지막 한 글자는 안 들려도 다 읽은 걸로
  return { j: done ? m : bj, done, used: bi }
}

export default function ReciteView(p: Props) {
  const { ch } = p
  const n = ch.verses.length
  const rc = useMemo(() => getRC(ch.b, ch.c), [ch, p.ver])
  const firstOpen = () => { const r = getRC(ch.b, ch.c); for (let v = 0; v < n; v++) if (!isNoVerse(ch, v) && !r.v.includes(v)) return v; return Math.max(0, nextReal(ch, -1)) }
  const [cur, setCur] = useState(firstOpen)
  const [got, setGot] = useState(0)          // 지금 절에서 채워진 글자 수 (한글 기준)
  const [on, setOn] = useState(false)
  const card = useRef<HTMLElement>(null)

  // 본문에서 한글만 뽑고, 원래 글자 위치를 기억
  const prep = (v: number) => { const idx: number[] = []; ch.chars[v].forEach((c, k) => { if (isHan(c)) idx.push(k) }); return { o: idx.map(k => ch.chars[v][k]).join(''), idx } }
  const P = useMemo(() => prep(cur), [ch, cur])

  // 음성 인식 상태 (렌더와 상관없이 이어지는 값들)
  const S = useRef({ rec: null as any, on: false, committed: '', sess: '', anchor: 0, cur, got: 0, quick: 0 })
  S.current.cur = cur; S.current.got = got
  const heardAll = () => S.current.committed + S.current.sess

  function goVerse(v: number, scroll = true) {
    S.current.anchor = heardAll().length; S.current.cur = v; S.current.got = 0
    setCur(v); setGot(0)
    if (scroll) requestAnimationFrame(() => card.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }))
  }
  function process() {
    const s = S.current
    for (let guard = 0; guard < 4; guard++) {
      const v = s.cur, { o } = prep(v), all = heardAll(), h = all.slice(s.anchor)
      const r = match(o.slice(s.got), h)
      // 마지막 어절은 앞 글자만 들려도 다 읽은 걸로 쳐요 (끝말이 잘 안 들리는 경우가 많아서)
      const last = [...(ch.verses[v][2].trim().split(/\s+/).pop() || '')].filter(isHan).length
      const slack = last >= 2 ? Math.min(3, last - 1) : 0   // 마지막 어절은 첫 글자만 들려도
      const reach = r.j > 0 && s.got + r.j >= o.length - slack
      if (r.done || reach) {
        const done = getRC(ch.b, ch.c); saveRC(ch.b, ch.c, { v: [...done.v, v] }); p.onVerseDone(v)
        s.anchor += r.used
        const nx = nextReal(ch, v)   // "(없음)" 절은 건너뛰어요
        if (nx < 0) { s.got = o.length; setGot(o.length); stop(); p.onChapterDone(); return }
        s.cur = nx; s.got = 0; setCur(nx); setGot(0)
        requestAnimationFrame(() => card.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }))
        continue   // 이어서 읽은 말이 있으면 다음 절에도 채워요
      }
      if (r.j > 0) { s.got += r.j; setGot(s.got); s.anchor += Math.max(0, r.used - 2) }  // 끝 두 글자는 고쳐 들릴 수 있어 남겨 둠
      return
    }
  }
  function start() {
    if (!SR) { p.toast('이 브라우저는 음성 인식이 안 돼요'); return }
    const s = S.current
    const rec = new SR(); rec.lang = 'ko-KR'; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 1
    rec.onresult = (e: any) => {
      let t = ''; for (let k = 0; k < e.results.length; k++) t += e.results[k][0].transcript
      s.sess = norm(t); process()
    }
    rec.onerror = (e: any) => {
      const samsung = /SamsungBrowser/i.test(navigator.userAgent)
      const msg: Record<string, string> = {
        'not-allowed': '마이크 사용을 허용해 주세요',
        'service-not-allowed': samsung ? '삼성 인터넷은 음성 인식이 안 될 수 있어요. 크롬으로 열어 주세요' : '마이크 사용을 허용해 주세요',
        'network': '인터넷 연결을 확인해 주세요',
        'audio-capture': '마이크를 찾지 못했어요',
        'language-not-supported': '이 브라우저는 한국어 음성 인식이 안 돼요. 크롬으로 열어 주세요',
      }
      if (msg[e.error]) { p.toast(msg[e.error]); stop() }
    }
    let t0 = Date.now()
    rec.onstart = () => { t0 = Date.now() }
    rec.onresult = ((f: any) => (e: any) => { s.quick = 0; f(e) })(rec.onresult)
    rec.onend = () => {
      s.committed += s.sess; s.sess = ''
      // 켜자마자 꺼지기를 계속 되풀이하면(마이크를 못 쓰는 경우) 멈추고 알려요
      s.quick = Date.now() - t0 < 800 ? (s.quick || 0) + 1 : 0
      if (s.on && s.quick >= 5) { p.toast('음성 인식이 자꾸 멈춰요. 마이크 권한을 확인하거나 크롬으로 열어 주세요'); stop(); return }
      if (s.on) setTimeout(() => { if (s.on) try { rec.start() } catch { /* */ } }, 30)   // 말을 멈춰도 계속 듣기
    }
    s.rec = rec; s.on = true; s.anchor = heardAll().length
    try { rec.start(); setOn(true) } catch { p.toast('마이크를 켜지 못했어요'); s.on = false }
  }
  function stop() { const s = S.current; s.on = false; try { s.rec?.stop() } catch { /* */ } setOn(false) }
  useEffect(() => () => { const s = S.current; s.on = false; try { s.rec?.abort() } catch { /* */ } }, [])

  const real = ch.verses.reduce((k, _v, v) => k + (isNoVerse(ch, v) ? 0 : 1), 0)
  const doneCount = rc.v.filter(v => !isNoVerse(ch, v)).length
  const shown = got ? P.idx[got - 1] + 1 : 0   // 원래 글자 기준 어디까지 보여 줄지
  const row = (v: number) => {
    if (isNoVerse(ch, v)) return <div key={v} className="pv nov"><div className="n">{ch.verses[v][0]}</div><div className="ty">(없음) <small>{ch.verses[v][3][0] || ''}</small></div></div>
    const d = rc.v.includes(v)
    return <div key={v} className={'pv' + (d ? '' : ' todo')} data-v={v} onClick={() => { goVerse(v) }}><div className="n">{ch.verses[v][0]}</div><div className="ty">{ch.verses[v][2]}</div></div>
  }
  if (!SR) return (<div className="card rcno">
    <p className="big">이 브라우저에서는 낭독을 쓸 수 없어요</p>
    <p>음성 인식이 되는 <b>크롬</b>(안드로이드·PC)이나 아이폰 <b>Safari</b>에서 열어 주세요. 홈 화면에 추가한 앱에서 안 되면 Safari로 열어 보세요.</p>
  </div>)
  return (<>
    <div className="prog"><span>{doneCount} / {real}절</span><div className="track"><div className="bar-fill" style={{ width: (doneCount / real * 100) + '%', background: 'var(--m-recite)' }} /></div></div>
    <div>{ch.verses.map((_, v) => v < cur ? row(v) : null)}</div>
    <section className={'cur rc' + (on ? ' focus' : '')} ref={card}>
      <div className="note"><span className="n">{ch.verses[cur][0]}</span>
        <div className="lines">{ch.chars[cur].map((c, k) => <span key={k} className={k < shown ? 'tc' : 'g'}>{c}</span>)}</div>
      </div>
      <div className="tools">
        <button className="btn ghost sm" disabled={!got} onClick={() => goVerse(cur, false)}>이 절 처음부터</button>
        <button className={'mic' + (on ? ' on' : '')} aria-pressed={on} aria-label={on ? '낭독 멈추기' : '낭독 시작'} onClick={() => on ? stop() : start()}>
          <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></svg>
          <span>{on ? '멈추기' : '낭독 시작'}</span>
        </button>
        <button className="btn ghost sm" disabled={nextReal(ch, cur) < 0} onClick={() => goVerse(nextReal(ch, cur))}>건너뛰기</button>
      </div>
    </section>
    <div>{ch.verses.map((_, v) => v > cur ? row(v) : null)}</div>
  </>)
}
