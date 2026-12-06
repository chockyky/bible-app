import { useEffect, useState } from 'react'
import { BOOKS, type Chapter } from '../lib/bible'
import { hlText, type HLItem } from '../lib/model'
import { DICT } from '../data/dict'

/* 사전: 칠한 어절마다 기본형 낱말 하나씩 (말하며 → 말하다).
   뜻 번호(①②③)는 사전 차례 그대로 두고, 이 구절 문맥에 맞는 뜻을 맨 위에 보여 줘요.
   데이터: public/lex (만드는 곳: bible/scripts/build_lex.py) */
type Desc = Record<string, [string, string, string][]>
type Term = { w: string; c: string; en: string; d: string; n: number; h?: string; g?: 1 }
type Names = Record<string, [string, number, number[][]]>
type Occ = [number, number, string?]   // [어절 번호, 낱말 번호(음수면 인물·지명 -(번호+1)), 문맥 차례]
type Sense = [string, string[]]        // [앞말, 뜻 목록]

const BASE = import.meta.env.BASE_URL
const get = <T,>(u: string): Promise<T> => fetch(BASE + u).then(r => { if (!r.ok) throw new Error(u); return r.json() })
const once = <T,>(f: () => Promise<T>) => { let p: Promise<T> | null = null; return () => (p ||= f().catch(e => { p = null; throw e })) }
const per = <T,>(f: (k: number) => Promise<T>) => { const m = new Map<number, Promise<T>>(); return (k: number) => { let p = m.get(k); if (!p) { p = f(k).catch(e => { m.delete(k); throw e }); m.set(k, p) } return p } }
export const loadNames = once(() => get<Names>('names.json'))
const loadDesc = once(() => get<Desc>('names-desc.json').catch(() => ({} as Desc)))
const loadTerms = once(() => get<Term[]>('terms.json').catch(() => [] as Term[]))
const loadWords = once(() => get<[string, string][]>('lex/w.json'))
const loadLex = per(b => get<Record<string, Occ[]>>(`lex/b/${b}.json`))
const loadShard = per(k => get<Record<string, Sense>>(`lex/s/${k}.json`))

export const circ = (i: number) => i <= 20 ? String.fromCodePoint(0x2460 + i - 1) : i <= 35 ? String.fromCodePoint(0x3251 + i - 21) : `(${i})`
const ORD = '0123456789abcdefghijklmnopqrstuvwxyz'
const orderOf = (o: string | undefined, n: number) => {
  const a = o ? [...o].map(c => ORD.indexOf(c)).filter(k => k >= 0 && k < n) : []
  return [...a, ...Array.from({ length: n }, (_, k) => k).filter(k => !a.includes(k))]
}
/** 칠한 범위에 걸친 어절들: [절 차례, 어절 번호, 어절 글자] */
function pickedWords(ch: Chapter, h: HLItem) {
  const out: [number, number, string][] = []
  for (let vi = 0; vi < ch.chars.length; vi++) {
    const base = ch.offs[vi], cs = ch.chars[vi]
    if (base > h.e || base + cs.length - 1 < h.s) continue
    let j = -1, st = -1
    for (let i = 0; i <= cs.length; i++) {
      const sp = i === cs.length || /\s/.test(cs[i])
      if (!sp && st < 0) { st = i; j++ }
      if (sp && st >= 0) {
        if (base + i - 1 >= h.s && base + st <= h.e) out.push([vi, j, cs.slice(st, i).join('')])
        st = -1
      }
    }
  }
  return out
}

type Card = { key: string; name: boolean; id: number; ord?: string; surf: string }
const MAX_SHOW = 3     // 처음에 보여 줄 뜻 수 (나머지는 '다른 뜻 더 보기')
const MAX_CARDS = 10   // 처음에 보여 줄 낱말 수

function Senses({ list, tag }: { list: { n: number; t: string; k?: string }[]; tag?: boolean }) {
  const top = list.slice(0, MAX_SHOW), rest = list.slice(MAX_SHOW)
  const row = (s: { n: number; t: string; k?: string }, i: number) => (
    <p className={'pdesc sense' + (i === 0 && list.length > 1 ? ' best' : '')} key={s.n}>
      {list.length > 1 && <b className="num">{circ(s.n)}</b>}{tag && s.k && <b className="dk">〔{s.k}〕</b>}{s.t}</p>)
  return (<>
    {top.map(row)}
    {rest.length > 0 && <details className="more"><summary>다른 뜻 {rest.length}개 더 보기</summary>{rest.map((s, i) => row(s, i + MAX_SHOW))}</details>}
  </>)
}

/** 사전 내용: 칠한 어절의 기본형 낱말(문맥에 맞는 뜻부터), 인명·지명, 성경 용어, 이 절의 다른 용어, 개역한글 각주 */
export function DictBody({ ch, h, onGo, quote = true }: { ch: Chapter; h: HLItem; onGo: (b: number, c: number, v: number) => void; quote?: boolean }) {
  const [names, setNames] = useState<Names | null>(null)
  const [desc, setDesc] = useState<Desc>({})
  const [terms, setTerms] = useState<Term[]>([])
  const [words, setWords] = useState<[string, string][] | null>(null)
  const [lex, setLex] = useState<Record<string, Occ[]> | null>(null)
  const [senses, setSenses] = useState<Record<number, Sense>>({})
  const [err, setErr] = useState(false)
  const [allCards, setAllCards] = useState(false)
  useEffect(() => {
    loadNames().then(setNames).catch(() => setNames({})); loadDesc().then(setDesc); loadTerms().then(setTerms)
    loadWords().then(setWords).catch(() => setErr(true))
  }, [])
  useEffect(() => { setLex(null); loadLex(ch.b).then(setLex).catch(() => setErr(true)) }, [ch.b])

  const txt = hlText(ch, h)
  let a = ch.offs.length - 1; while (a > 0 && ch.offs[a] > h.s) a--
  let b = ch.offs.length - 1; while (b > 0 && ch.offs[b] > h.e) b--
  const picked = pickedWords(ch, h)
  const vkey = (vi: number) => `${ch.c}:${ch.verses[vi][0]}`

  // 칠한 어절 → 낱말 (같은 낱말은 한 번만, 본문 차례대로)
  const cards: Card[] = []
  if (lex && words) {
    const seen = new Set<string>()
    for (const [vi, j, surf] of picked) for (const [ej, id, ord] of lex[vkey(vi)] || []) {
      if (ej !== j) continue
      const name = id < 0, wid = name ? -id - 1 : id, key = (name ? 'n' : 'w') + wid
      if (seen.has(key) || !words[wid]) continue
      seen.add(key); cards.push({ key, name, id: wid, ord, surf })
    }
  }
  const need = [...new Set(cards.filter(c => !c.name).map(c => c.id % 64))].join(',')
  useEffect(() => {
    if (!need) return
    let live = true
    Promise.all(need.split(',').map(Number).map(k => loadShard(k).then(s => [k, s] as const))).then(rs => {
      if (!live) return
      setSenses(old => { const n = { ...old }; for (const [, s] of rs) for (const id in s) n[+id] = s[id]; return n })
    }).catch(() => live && setErr(true))
    return () => { live = false }
  }, [need])

  const head = (c: Card) => words![c.id][0]
  // 성경 용어: 어미 풀이(가라사대 …)는 그 낱말 안의 메모로, 나머지는 기본형 낱말과 같으면 그 카드 안에
  const tHit = terms.filter(t => t.w.length > 1 ? txt.includes(t.w) : false)
  const gNotes = tHit.filter(t => t.g)
  const heads = new Set(cards.map(head))
  const termOf = (w: string) => tHit.find(t => !t.g && (t.h || t.w) === w)
  const tCards = tHit.filter(t => !t.g && !heads.has(t.h || t.w)).sort((x, y) => y.w.length - x.w.length).slice(0, 6)
  // 띄어 쓴 이름(시몬 베드로, 길르앗 라못)은 글자로 찾아요
  const multi = names ? Object.keys(names).filter(w => w.includes(' ') && txt.includes(w) && desc[w]) : []
  const shown = allCards ? cards : cards.slice(0, MAX_CARDS)

  const nameCard = (w: string, ord: string | undefined, key: string) => {
    const ss = desc[w] || [], info = names?.[w]
    const list = orderOf(ord, ss.length).map(k => ({ n: k + 1, t: ss[k][2], k: ss[k][0] }))
    return (
      <div className="dict" key={key}><h3>{w}{ss[0]?.[1] && <em className="en">{ss[0][1]}</em>}<span>{info ? `${info[0]} · 성경에 ${info[1]}번` : ss[0]?.[0]}</span></h3>
        <Senses list={list} tag={new Set(ss.map(s => s[0])).size > 1} />
        {info && <div className="chips" style={{ marginTop: 6 }}>{info[2].slice(0, 12).map(([rb, rc, rv], i) =>
          <button key={i} className="chip" onClick={() => onGo(rb, rc, rv - 1)}>{BOOKS[rb - 1].short} {rc}:{rv}</button>)}</div>}
      </div>)
  }
  const wordCard = (c: Card) => {
    const [w, pos] = words![c.id], s = senses[c.id]
    const notes = gNotes.filter(t => c.surf.includes(t.w))
    const t = termOf(w), app = DICT.find(d => d.w === w)
    const ss = s?.[1] || []
    const hasBible = ss.some(x => x.startsWith('〔성경〕'))
    const extra = !hasBible ? (t?.d || app?.d) : undefined
    if (s && !ss.length && !notes.length && !extra) return null
    const list = orderOf(c.ord, ss.length).map(k => ({ n: k + 1, t: ss[k] }))
    return (
      <div className="dict" key={c.key}><h3>{w}<span>{pos}</span></h3>
        {notes.map(n => <p className="gnote" key={n.w}>‘{n.w}’: {n.d}</p>)}
        {extra && <p className="pdesc"><b className="dk">〔성경〕</b>{extra}</p>}
        {s?.[0] && <p className="pre">{s[0]}</p>}
        {!s ? <p className="pdesc muted">뜻을 불러오는 중…</p> : <Senses list={list} />}
      </div>)
  }
  const termCard = (t: Term) => <div className="dict" key={'t' + t.w}><h3>{t.h || t.w}{t.en && <em className="en">{t.en}</em>}<span>{t.c}</span></h3><p className="pdesc">{t.d}</p></div>

  // 이 절의 다른 성경 용어 (칠하지 않은 어절의 기본형 중 앱 용어 설명이 있는 것)
  const near: Term[] = []
  if (lex && words) {
    const inCard = new Set([...heads, ...tHit.map(t => t.h || t.w)])
    const byHead = new Map(terms.filter(t => !t.g).map(t => [t.h || t.w, t]))
    for (let vi = a; vi <= b; vi++) for (const [, id] of lex[vkey(vi)] || []) {
      if (id < 0 || !words[id]) continue
      const t = byHead.get(words[id][0])
      if (t && !inCard.has(words[id][0]) && t.n < 700 && !near.includes(t)) near.push(t)
    }
  }
  const notes = [...new Set(ch.verses.slice(a, b + 1).flatMap(v => v[3]))]
  const loading = !err && (!lex || !words)
  const hasDict = cards.some(c => !c.name)
  return (<>
    {quote && <div className="quote" style={{ ['--c' as any]: `var(--hl-${h.color})` }}>{txt}</div>}
    {loading && <p className="empty">사전을 불러오는 중…</p>}
    {err && !cards.length && <p className="empty">사전을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.</p>}
    {multi.map(w => nameCard(w, undefined, 'm' + w))}
    {shown.map(c => c.name ? nameCard(head(c), c.ord, c.key) : wordCard(c))}
    {!allCards && cards.length > MAX_CARDS && <button className="btn ghost more-cards" onClick={() => setAllCards(true)}>낱말 {cards.length - MAX_CARDS}개 더 보기</button>}
    {tCards.map(termCard)}
    {gNotes.filter(t => !cards.some(c => !c.name && c.surf.includes(t.w))).map(t => <div className="dict" key={'g' + t.w}><h3>{t.w}<span>옛 말투</span></h3><p className="pdesc">{t.d}</p></div>)}
    {!loading && !cards.length && !tCards.length && !multi.length && <p className="empty">칠한 부분에서 사전에 있는 단어를 찾지 못했어요.</p>}
    {(hasDict || cards.length > 0) && <p className="src">뜻풀이: 우리말샘(국립국어원, CC BY-SA) · 인물·지명·성경 용어: 말씀동행{cards.some(c => c.ord) ? ' · 맨 위 뜻은 이 구절의 문맥으로 고른 것이에요' : ''}</p>}
    {near.length > 0 && <><div className="sub">이 절의 다른 성경 용어</div>{near.slice(0, 6).map(termCard)}</>}
    {notes.length > 0 && <><div className="sub">개역한글 각주</div>{notes.map(n => <div className="dict" key={n}><p>{n}</p></div>)}</>}
  </>)
}
