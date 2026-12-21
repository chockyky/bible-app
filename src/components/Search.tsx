// 성경 검색: 처음 검색할 때 66권을 내려받아(한 번 받으면 오프라인에서도 돼요) 본문에서 낱말을 찾아요.
import { useEffect, useMemo, useRef, useState } from 'react'
import { BOOKS, loadBook, type BookData } from '../lib/bible'

let all: BookData[] | null = null
let allP: Promise<BookData[]> | null = null
// 받는 중에 검색 화면을 닫았다 다시 열어도 몇 권 받았는지 이어서 보여요
let got = 0
const watchers = new Set<(n: number) => void>()
function loadAll(onProgress: (n: number) => void) {
  watchers.add(onProgress); onProgress(got)
  if (all) return Promise.resolve(all)
  if (!allP) {
    got = 0
    const out: BookData[] = new Array(66)
    const queue = BOOKS.map(b => b.no)
    const worker = async () => { for (let no = queue.shift(); no; no = queue.shift()) { out[no - 1] = await loadBook(no); got++; watchers.forEach(w => w(got)) } }
    allP = Promise.all(Array.from({ length: 6 }, worker)).then(() => (all = out)).catch(e => { allP = null; throw e })
  }
  return allP
}

type Hit = { b: number; c: number; vi: number; v: number; t: string }
export let lastQ = ''
let lastScope: Scope = 'all'
type Scope = 'all' | 'ot' | 'nt'
const PAGE = 100   // 한 번에 보이는 절 수 (더 보기로 늘려요)

export function BibleSearch({ onGo, onActive, focus }: { onGo: (b: number, c: number, vi: number) => void; onActive?: (on: boolean) => void; focus?: boolean }) {
  const [q, setQ] = useState(lastQ)
  const [scope, setScope] = useState<Scope>(lastScope)
  const [ready, setReady] = useState(!!all)
  const [prog, setProg] = useState(0)
  const [err, setErr] = useState(false)
  const [busy, setBusy] = useState(false)
  const [retry, setRetry] = useState(0)
  useEffect(() => () => { watchers.delete(setProg) }, [])
  const inp = useRef<HTMLInputElement>(null)
  const terms = q.trim().split(/\s+/).filter(t => t.length > 0)
  const active = terms.join('').length >= 2 || /^[가-힣]$/.test(q.trim())   // '빛'처럼 한 글자 낱말도 돼요
  const [show, setShow] = useState(PAGE)
  useEffect(() => { if (focus && !lastQ) inp.current?.focus() }, [])   // 다시 열었을 때는 찾은 목록을 가리지 않게 자판을 띄우지 않아요
  useEffect(() => { lastQ = q; lastScope = scope }, [q, scope])
  useEffect(() => { onActive?.(active) }, [active])
  useEffect(() => {
    if (!active || ready || busy) return
    setBusy(true); setErr(false)
    loadAll(setProg).then(() => setReady(true), () => setErr(true)).finally(() => setBusy(false))
  }, [active, ready, retry])
  const { hits, total, books } = useMemo(() => {
    const hits: Hit[] = []; const books = new Map<number, number>()
    if (!ready || !active || !all) return { hits, total: hits.length, books }
    for (const bk of all) {
      if ((scope === 'ot' && bk.no > 39) || (scope === 'nt' && bk.no < 40)) continue
      bk.chapters.forEach((vs, ci) => vs.forEach((v, vi) => {
        const t = v[2]
        if (terms.every(w => t.includes(w))) { books.set(bk.no, (books.get(bk.no) || 0) + 1); hits.push({ b: bk.no, c: ci + 1, vi, v: v[0], t }) }
      }))
    }
    return { hits, total: hits.length, books }
  }, [ready, q, scope])
  // 찾은 낱말을 칠해서 보여 줘요
  const mark = (t: string) => {
    const re = new RegExp('(' + terms.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'g')
    return t.split(re).map((x, i) => i % 2 ? <mark key={i}>{x}</mark> : x)
  }
  return (<div className="search">
    <form className="sbox" role="search" onSubmit={e => { e.preventDefault(); inp.current?.blur() }}>
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></svg>
      <input ref={inp} type="search" value={q} onChange={e => { setQ(e.target.value); setShow(PAGE) }} placeholder="성경 검색 (예: 사랑, 믿음 소망)" aria-label="성경 검색" enterKeyHint="search" />
      {q && <button type="button" className="sclear" aria-label="지우기" onClick={() => { setQ(''); inp.current?.focus() }}>✕</button>}
    </form>
    {active && <>
      <div className="chips sscope">{([['all', '전체'], ['ot', '구약'], ['nt', '신약']] as [Scope, string][]).map(([k, t]) => <button key={k} className="chip" aria-pressed={scope === k} onClick={() => { setScope(k); setShow(PAGE) }}>{t}</button>)}
        {ready && <span className="scount">{total.toLocaleString()}절</span>}</div>
      {err ? <p className="empty">성경 본문을 받지 못했어요. 인터넷 연결을 확인해 주세요. <button className="linkbtn" onClick={() => setRetry(r => r + 1)}>다시 시도</button></p>
        : !ready ? <p className="empty">처음 한 번만 성경 전체를 받아요… {prog} / 66권</p>
        : !total ? <p className="empty">찾는 말이 없어요. 띄어쓰기를 바꾸거나 낱말을 줄여 보세요.</p>
        : <>
          {books.size > 1 && <div className="sbooks">{[...books.entries()].map(([b, n]) => <span key={b}>{BOOKS[b - 1].short} {n}</span>)}</div>}
          <div className="shits">{hits.slice(0, show).map(h => <button key={`${h.b}:${h.c}:${h.vi}`} className="shit" onClick={() => onGo(h.b, h.c, h.vi)}>
            <span className="sref">{BOOKS[h.b - 1].name} {h.c}:{h.v}</span><span className="stx">{mark(h.t)}</span></button>)}</div>
          {total > show && <button className="btn ghost wide" onClick={() => setShow(n => n + PAGE)}>더 보기</button>}
        </>}
    </>}
  </div>)
}
