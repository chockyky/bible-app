import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { BOOKS, bookName, loadBook, makeChapter, unit, type Chapter } from '../lib/bible'
import { allHLs, deleteHL, deleteLog, hlText, logs, pal, saveSettings, settings, updateHL, type HLItem, type LogItem } from '../lib/model'
import { DICT } from '../data/dict'
import { tut } from '../lib/tut'

/** On PC the same screens render inside the right-hand panel instead of a bottom sheet. */
export const InPanel = createContext(false)
export function Sheet({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  const inline = useContext(InPanel)
  useEffect(() => { if (inline) return; const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }; addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [onClose, inline])
  if (inline) return <div className="panel-body">{children}</div>
  return (<><div id="scrim" onClick={onClose} /><div className="sheet" role="dialog"><button className="sclose" aria-label="닫기" onClick={onClose}>✕</button><div className="in"><div className="grab" />{children}</div></div></>)
}

const ICON = {
  dict: <svg viewBox="0 0 24 24"><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z" /><path d="M5 17a3 3 0 0 1 3-3h11" /></svg>,
  memo: <svg viewBox="0 0 24 24"><path d="M15.5 4.5l4 4L9 19H5v-4z" /><path d="M13.5 6.5l4 4" /></svg>,
  del: <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" /></svg>,
  go: <svg viewBox="0 0 24 24"><path d="M5 12h13M13 6l6 6-6 6" /></svg>,
}
/** The floating menu above a tapped highlight: 사전 · 컬러 · 메모 · 삭제 */
export function HLMenu({ h, onClose, onDict, onMemo, toast }: { h: HLItem; onClose: () => void; onDict: () => void; onMemo: () => void; toast: (m: string) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const [colors, setColors] = useState(false)
  useLayoutEffect(() => {
    const el = ref.current!; const marks = [...document.querySelectorAll(`.hl[data-h="${h.id}"]`)].filter(m => (m as HTMLElement).offsetParent)
    if (!marks.length) { el.style.top = '120px'; el.style.left = Math.max(8, (document.documentElement.clientWidth - el.offsetWidth) / 2) + 'px'; return }
    const r1 = marks[0].getBoundingClientRect(), rN = marks[marks.length - 1].getBoundingClientRect()
    const mw = el.offsetWidth, mh = el.offsetHeight, vw = document.documentElement.clientWidth
    let top = r1.top - mh - 10; if (top < 110) top = rN.bottom + 10
    el.style.top = top + 'px'; el.style.left = Math.min(Math.max(8, (r1.left + rN.right) / 2 - mw / 2), vw - mw - 8) + 'px'
  })
  useEffect(() => {
    const down = (e: PointerEvent) => { const t = e.target as HTMLElement; if (!ref.current?.contains(t) && !t.closest('.hl')) onClose() }
    const sc = () => onClose()
    document.addEventListener('pointerdown', down); addEventListener('scroll', sc, { passive: true })
    return () => { document.removeEventListener('pointerdown', down); removeEventListener('scroll', sc) }
  }, [onClose])
  const palette = settings().palette
  return (
    <div id="menu" ref={ref} className={colors ? 'colors' : ''}>
      {colors ? palette.map(pp => (
        <button key={pp.key} onClick={() => { tut('hl:color'); updateHL(h, { color: pp.key }); saveSettings({ lastColor: pp.key }); onClose(); toast(`${pp.name}(으)로 바꿨어요`.replace('(으)로', josaRo(pp.name))) }}>
          <span className={'swatch' + (pp.key === h.color ? ' sel' : '')} style={{ background: `var(--dot-${pp.key})` }} />{pp.name}
        </button>)) : (<>
          <button onClick={onDict}>{ICON.dict}사전</button>
          <button onClick={() => setColors(true)}><span className="swatch" style={{ background: `var(--dot-${h.color})` }} />컬러</button>
          <button onClick={onMemo}>{ICON.memo}메모</button>
          <button onClick={() => { tut('hl:delete'); deleteHL(h.id); onClose(); toast('형광펜을 지웠어요') }}>{ICON.del}삭제</button>
        </>)}
    </div>)
}
export const josaRo = (w: string) => { const c = w.charCodeAt(w.length - 1) - 0xac00; if (c < 0 || c > 11171) return '(으)로'; const j = c % 28; return j === 0 || j === 8 ? '로' : '으로' }
const refOf = (ch: { b: number; c: number }, vs: number[], verses?: Chapter['verses']) => {
  const nums = verses ? vs.map(v => verses[v][0]) : vs.map(v => v + 1)
  const r: [number, number][] = []
  nums.forEach(n => { if (r.length && r[r.length - 1][1] === n - 1) r[r.length - 1][1] = n; else r.push([n, n]) })
  return `${bookName(ch.b)} ${ch.c}:` + r.map(([a, b]) => a === b ? `${a}` : `${a}–${b}`).join(', ')
}
export const hlRef = (ch: Chapter, h: HLItem) => {
  let a = ch.offs.length - 1; while (a > 0 && ch.offs[a] > h.s) a--
  let b = ch.offs.length - 1; while (b > 0 && ch.offs[b] > h.e) b--
  return refOf(ch, Array.from({ length: b - a + 1 }, (_, i) => a + i), ch.verses)
}

export function MemoSheet({ ch, h, onClose, toast }: { ch: Chapter; h: HLItem; onClose: () => void; toast: (m: string) => void }) {
  const [v, setV] = useState(h.memo || '')
  return (<Sheet onClose={onClose}>
    <h2>메모</h2><div className="ref">{hlRef(ch, h)} · {pal(h.color).name}</div>
    <div className="quote" style={{ ['--c' as any]: `var(--hl-${h.color})` }}>{hlText(ch, h)}</div>
    <label htmlFor="memoBox" className="sub" style={{ display: 'block', marginTop: 0 }}>무슨 의미인지 적어 보세요</label>
    <textarea id="memoBox" autoFocus value={v} onChange={e => setV(e.target.value)} placeholder="예: 말 한마디도 하나님 앞에서 책임이 있다" />
    <div className="row"><button className="btn ghost" onClick={onClose}>취소</button>
      <button className="btn" onClick={() => { tut('hl:memo'); updateHL(h, { memo: v.trim() }); onClose(); toast(v.trim() ? '메모를 저장했어요' : '메모를 지웠어요') }}>저장</button></div>
  </Sheet>)
}

let namesP: Promise<Record<string, [string, number, number[][]]>> | null = null
const loadNames = () => (namesP ||= fetch(`${import.meta.env.BASE_URL}names.json`).then(r => r.json()))
// 인물·지명 설명 (이름 → [[인물|지명, 영어 이름, 설명], …]) 과 성경 용어·옛말 설명
type Desc = Record<string, [string, string, string][]>
type Term = { w: string; c: string; en: string; d: string; n: number }
let descP: Promise<Desc> | null = null, termsP: Promise<Term[]> | null = null
const loadDesc = () => (descP ||= fetch(`${import.meta.env.BASE_URL}names-desc.json`).then(r => r.json()).catch(() => ({})))
const loadTerms = () => (termsP ||= fetch(`${import.meta.env.BASE_URL}terms.json`).then(r => r.json()).catch(() => []))
const JOSA = /^(이|가|을|를|의|과|와|은|는|에|에서|으로|로|도|만|이라|이요|이니)?$/
/** 칠한 글 안에 용어가 있나 (한 글자 말은 그 말만 칠했을 때만: 종·점·홀처럼 다른 낱말 속에 흔히 들어 있어서) */
const hasTerm = (txt: string, w: string) => w.length > 1 ? txt.includes(w) : txt.trim().startsWith(w) && JOSA.test(txt.trim().slice(1))
/** 사전 내용: 옛말·성경 용어, 인명·지명, 이 절의 다른 단어, 개역한글 각주 */
export function DictBody({ ch, h, onGo, quote = true }: { ch: Chapter; h: HLItem; onGo: (b: number, c: number, v: number) => void; quote?: boolean }) {
  const [names, setNames] = useState<Record<string, [string, number, number[][]]> | null>(null)
  const [desc, setDesc] = useState<Desc>({})
  const [terms, setTerms] = useState<Term[]>([])
  useEffect(() => { loadNames().then(setNames); loadDesc().then(setDesc); loadTerms().then(setTerms) }, [])
  const txt = hlText(ch, h)
  let a = ch.offs.length - 1; while (a > 0 && ch.offs[a] > h.s) a--
  let b = ch.offs.length - 1; while (b > 0 && ch.offs[b] > h.e) b--
  const vtxt = ch.verses.slice(a, b + 1).map(v => v[2]).join(' ')
  // 용어: 길게 맞는 말부터, 같은 말이 앱에 직접 쓴 풀이(DICT)에도 있으면 하나만
  const tHit = terms.filter(t => hasTerm(txt, t.w)).sort((x, y) => y.w.length - x.w.length).slice(0, 8)
  const tw = new Set(tHit.map(t => t.w))
  const hit = DICT.filter(d => !tw.has(d.w) && d.k.some(k => txt.includes(k)))
  // 이 절의 다른 단어: 너무 흔한 말(저희·가로되 등)은 빼고 몇 개만
  const tNear = terms.filter(t => !tw.has(t.w) && t.w.length > 1 && t.n < 700 && vtxt.includes(t.w)).sort((x, y) => y.w.length - x.w.length).slice(0, 6)
  const nw = new Set([...tw, ...tNear.map(t => t.w)])
  const near = DICT.filter(d => !hit.includes(d) && !nw.has(d.w) && d.k.some(k => vtxt.includes(k))).slice(0, 4)
  const termCard = (t: Term) => <div className="dict" key={'t' + t.w}><h3>{t.w}{t.en && <em className="en">{t.en}</em>}<span>{t.c}</span></h3><p className="pdesc">{t.d}</p></div>
  const nm = names ? Object.keys(names).filter(w => w.length > 1 && txt.includes(w)).sort((x, y) => y.length - x.length).slice(0, 6) : []
  const notes = [...new Set(ch.verses.slice(a, b + 1).flatMap(v => v[3]))]
  return (<>
    {quote && <div className="quote" style={{ ['--c' as any]: `var(--hl-${h.color})` }}>{txt}</div>}
    {tHit.map(termCard)}
    {hit.map(d => <div className="dict" key={d.w}><h3>{d.w}</h3><p>{d.d}</p></div>)}
    {nm.map(w => { const [t, n, refs] = names![w]; return (
      <div className="dict" key={w}><h3>{w}{desc[w]?.[0]?.[1] && <em className="en">{desc[w][0][1]}</em>}<span>{t} · 성경에 {n}번</span></h3>
        {(desc[w] || []).map(([k, , d], i) => <p className="pdesc" key={i}>{desc[w].length > 1 && <b className="dk">{k}</b>}{d}</p>)}
        <div className="chips" style={{ marginTop: 6 }}>{refs.slice(0, 12).map(([rb, rc, rv], i) =>
          <button key={i} className="chip" onClick={() => onGo(rb, rc, rv - 1)}>{BOOKS[rb - 1].short} {rc}:{rv}</button>)}</div></div>) })}
    {(nm.some(w => desc[w]) || tHit.length > 0) && <p className="src">설명: GODpia 성경사전(㈜아가페출판사)을 참고해 새로 요약</p>}
    {!hit.length && !tHit.length && !nm.length && <p className="empty">칠한 부분에서 사전에 있는 단어를 찾지 못했어요.</p>}
    {(near.length > 0 || tNear.length > 0) && <><div className="sub">이 절의 다른 단어</div>{tNear.map(termCard)}{near.map(d => <div className="dict" key={d.w}><h3>{d.w}</h3><p>{d.d}</p></div>)}</>}
    {notes.length > 0 && <><div className="sub">개역한글 각주</div>{notes.map(n => <div className="dict" key={n}><p>{n}</p></div>)}</>}
  </>)
}
export function DictSheet({ ch, h, onClose, onGo }: { ch: Chapter; h: HLItem; onClose: () => void; onGo: (b: number, c: number, v: number) => void }) {
  return <Sheet onClose={onClose}><h2>사전</h2><DictBody ch={ch} h={h} onGo={(b, c, v) => { onClose(); onGo(b, c, v) }} /></Sheet>
}

const ALL_COLORS = ['yellow', 'pink', 'green', 'blue', 'purple', 'orange']
/** 형광펜 종류 편집: 이름·순서·기본 색, 색 추가/삭제 */
export function PaletteEditor({ onDone }: { onDone: () => void }) {
  const [s, setS] = useState(settings())
  const save = (p: Partial<typeof s>) => { saveSettings(p); setS(settings()) }
  const move = (i: number, d: number) => { const j = i + d; if (j < 0 || j >= s.palette.length) return; const a = [...s.palette];[a[i], a[j]] = [a[j], a[i]]; save({ palette: a }) }
  const unused = ALL_COLORS.filter(k => !s.palette.some(p => p.key === k))
  return (<div className="paled">
    <p className="empty" style={{ margin: '0 0 10px' }}>동그라미를 누르면 <b>기본 색</b>이 돼요(꾹 눌러 칠할 때 쓰는 색). 필사의 Tab은 이 순서대로 바뀌어요.</p>
    <div className="palette">{s.palette.map((p, i) => (
      <label key={p.key}>
        <button className="pill" style={{ padding: 6 }} aria-label={`${p.name}을 기본 색으로`} onClick={() => save({ lastColor: p.key })}><span className={'dot' + (p.key === s.lastColor ? ' sel' : '')} style={{ background: `var(--dot-${p.key})`, width: 18, height: 18 }} /></button>
        <input value={p.name} aria-label="색 이름" onChange={e => save({ palette: s.palette.map(q => q.key === p.key ? { ...q, name: e.target.value || '이름 없음' } : q) })} />
        <button className="mv" aria-label="위로" onClick={() => move(i, -1)}>↑</button><button className="mv" aria-label="아래로" onClick={() => move(i, 1)}>↓</button>
        <button className="mv" aria-label="이 색 빼기" disabled={s.palette.length <= 1} onClick={() => { const pa = s.palette.filter(q => q.key !== p.key); save({ palette: pa, lastColor: s.lastColor === p.key ? pa[0].key : s.lastColor }) }}>✕</button>
      </label>))}</div>
    {unused.length > 0 && <><div className="sub">색 추가</div><div className="chips">{unused.map(k => <button key={k} className="chip" onClick={() => save({ palette: [...s.palette, { key: k, name: '새 형광펜' }] })}><span className="dot" style={{ background: `var(--dot-${k})` }} />추가</button>)}</div></>}
    <p className="empty" style={{ fontSize: 12 }}>뺀 색으로 이미 칠한 곳은 그대로 남아요.</p>
    <div className="row"><button className="btn" onClick={onDone}>완료</button></div>
  </div>)
}

/** small drop-down: a button that opens a list underneath */
export function Pop({ label, aria, children, right = true }: { label: React.ReactNode; aria: string; children: (close: () => void) => React.ReactNode; right?: boolean }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { if (!open) return; const d = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }; document.addEventListener('pointerdown', d); return () => document.removeEventListener('pointerdown', d) }, [open])
  return (<div className="pop" ref={ref}>
    <button className="chip popbtn" aria-label={aria} aria-expanded={open} onClick={() => setOpen(!open)}>{label}</button>
    {open && <div className={'popmenu' + (right ? ' r' : '')} role="menu">{children(() => setOpen(false))}</div>}
  </div>)
}

/** 모아보기 — every highlight across the Bible. Tapping a card opens 사전·컬러·메모·삭제 right inside the card. */
export function CollectPanel({ onGo, ver, toast }: { onGo: (b: number, c: number, v: number) => void; ver: number; toast: (m: string) => void }) {
  const [f, setF] = useState<string | null>(null)
  const [edit, setEdit] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const [act, setAct] = useState<'dict' | 'color' | 'memo' | null>(null)
  const [memo, setMemo] = useState('')
  const [chs, setChs] = useState<Record<string, Chapter>>({})
  const list = allHLs().filter(h => !f || h.color === f).sort((x, y) => x.b - y.b || x.c - y.c || x.s - y.s)
  useEffect(() => {
    const need = [...new Set(list.map(h => h.b))]
    ;(async () => {
      const out: Record<string, Chapter> = {}
      for (const b of need) { const bk = await loadBook(b); list.filter(h => h.b === b).forEach(h => { out[`${b}:${h.c}`] ||= makeChapter(bk, h.c) }) }
      setChs(out)
    })()
  }, [ver, f])
  const palette = settings().palette, all = allHLs()
  const toggle = (h: HLItem) => { if (openId === h.id) { setOpenId(null); setAct(null) } else { setOpenId(h.id); setAct(null); setMemo(h.memo || '') } }
  return (<>
    <div className="ph"><h2>모아보기</h2>
      {!edit && <div className="phr">
        <Pop aria="색으로 골라 보기" label={<>{f ? <><span className="dot" style={{ background: `var(--dot-${f})` }} />{pal(f).name}</> : '전체'} <small>{f ? all.filter(h => h.color === f).length : all.length}</small> ▾</>}>
          {close => <>
            <button role="menuitem" aria-checked={!f} onClick={() => { setF(null); close() }}>전체<small>{all.length}</small></button>
            {palette.map(p => <button key={p.key} role="menuitem" aria-checked={f === p.key} onClick={() => { setF(p.key); close() }}><span className="dot" style={{ background: `var(--dot-${p.key})` }} />{p.name}<small>{all.filter(h => h.color === p.key).length}</small></button>)}
          </>}
        </Pop>
        <Pop aria="모아보기 메뉴" label="⋯">{close => <button role="menuitem" onClick={() => { setEdit(true); close() }}>✎ 형광펜 종류 편집</button>}</Pop>
      </div>}
    </div>
    {edit ? <div className="card"><PaletteEditor onDone={() => setEdit(false)} /></div> : <>
      {list.length ? <div className="cards">{list.slice(0, 300).map(h => { const ch = chs[`${h.b}:${h.c}`]; if (!ch) return null
        let v = ch.offs.length - 1; while (v > 0 && ch.offs[v] > h.s) v--
        const isOpen = openId === h.id
        return (<div key={h.id} className={'card hlcard' + (isOpen ? ' open' : '')}>
          <button className="hlhead" onClick={() => toggle(h)} aria-expanded={isOpen}>
            <span className="ref">{hlRef(ch, h)} · {pal(h.color).name}</span>
            <span className="quote" style={{ ['--c' as any]: `var(--hl-${h.color})` }}>{hlText(ch, h)}</span>
            {h.memo && !isOpen && <span className="m">{h.memo}</span>}
          </button>
          {isOpen && <div className="acts">
            <div className="actrow">
              <button aria-pressed={act === 'dict'} onClick={() => setAct(act === 'dict' ? null : 'dict')}>{ICON.dict}사전</button>
              <button aria-pressed={act === 'color'} onClick={() => setAct(act === 'color' ? null : 'color')}><span className="swatch" style={{ background: `var(--dot-${h.color})` }} />컬러</button>
              <button aria-pressed={act === 'memo'} onClick={() => setAct(act === 'memo' ? null : 'memo')}>{ICON.memo}메모</button>
              <button onClick={() => { tut('hl:delete'); deleteHL(h.id); setOpenId(null); toast('형광펜을 지웠어요') }}>{ICON.del}삭제</button>
              <button onClick={() => onGo(h.b, h.c, v)}>{ICON.go}본문</button>
            </div>
            {act === 'dict' && <div className="actbody"><DictBody ch={ch} h={h} onGo={onGo} quote={false} /></div>}
            {act === 'color' && <div className="actbody chips">{palette.map(pp => <button key={pp.key} className="chip" aria-pressed={pp.key === h.color} onClick={() => { tut('hl:color'); updateHL(h, { color: pp.key }); setAct(null); toast(`${pp.name}${josaRo(pp.name)} 바꿨어요`) }}><span className="dot" style={{ background: `var(--dot-${pp.key})` }} />{pp.name}</button>)}</div>}
            {act === 'memo' && <div className="actbody">
              <textarea autoFocus value={memo} onChange={e => setMemo(e.target.value)} placeholder="무슨 의미인지 적어 보세요" style={{ minHeight: 90 }} />
              <div className="row"><button className="btn ghost" onClick={() => setAct(null)}>취소</button><button className="btn" onClick={() => { tut('hl:memo'); updateHL(h, { memo: memo.trim() }); setAct(null); toast(memo.trim() ? '메모를 저장했어요' : '메모를 지웠어요') }}>저장</button></div>
            </div>}
          </div>}
        </div>) })}</div>
        : <p className="empty">{f ? '이 색으로 칠한 부분이 아직 없어요.' : '본문을 꾹 눌러 끌면(PC는 마우스로 끌면) 형광펜이 칠해지고, 여기에 모여요. 카드를 누르면 사전·컬러·메모·삭제를 할 수 있어요.'}</p>}
    </>}
  </>)
}

export function FontSize() {
  const [z, setZ] = useState(settings().fontSize)
  return (<><div className="sub">글자 크기</div>
    <div className="chips">{[17, 19, 21, 23].map(v => <button key={v} className="chip" aria-pressed={z === v} onClick={() => { saveSettings({ fontSize: v }); setZ(v) }}>{v === 17 ? '작게' : v === 19 ? '보통' : v === 21 ? '크게' : '아주 크게'}</button>)}</div></>)
}

export const MODE = { read: { k: '읽음', p: '읽은', i: '', tab: '읽기' }, listen: { k: '들음', p: '들은', i: '', tab: '듣기' }, pilsa: { k: '필사', p: '필사한', i: '', tab: '필사' }, recite: { k: '낭독', p: '낭독한', i: '', tab: '낭독' } } as const
export const hm = (t: number) => { const d = new Date(t), h = d.getHours(); return `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}` }
export function dayLabel(t: number) {
  const d = new Date(t), a = new Date(); a.setHours(0, 0, 0, 0)
  const diff = Math.round((a.getTime() - new Date(d).setHours(0, 0, 0, 0)) / 864e5)
  return diff === 0 ? '오늘' : diff === 1 ? '어제' : `${d.getMonth() + 1}월 ${d.getDate()}일`
}
export const logRef = (l: { b: number; c: number; verses: number[] }) => refOf(l, l.verses)
/** "창세기 1–3장, 마태복음 1장" from a set of chapters */
export function chapterRanges(chs: { b: number; c: number }[]) {
  const u = [...new Map(chs.map(x => [x.b * 1000 + x.c, x])).values()].sort((x, y) => x.b - y.b || x.c - y.c)
  const out: string[] = []; let i = 0
  while (i < u.length) {
    let j = i; while (j + 1 < u.length && u[j + 1].b === u[i].b && u[j + 1].c === u[j].c + 1) j++
    const b = u[i].b, nm = BOOKS[b - 1].name
    out.push(i === j ? `${nm} ${u[i].c}${unit(b)}` : `${nm} ${u[i].c}–${u[j].c}${unit(b)}`)
    i = j + 1
  }
  return out.join(', ')
}
export const dayKey = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
export type DaySum = { day: string; start: number; modes: { mode: 'read' | 'listen' | 'pilsa'; ranges: string; start: number; end: number; items: LogItem[] }[] }
/** group records by day, then by 읽음/들음/필사 */
export function summarize<T extends Omit<LogItem, 'id'> & { id: string }>(list: T[]): DaySum[] {
  const days = new Map<string, T[]>()
  list.forEach(l => { const k = dayKey(l.start); if (!days.has(k)) days.set(k, []); days.get(k)!.push(l) })
  return [...days.entries()].map(([day, ls]) => ({
    day, start: Math.max(...ls.map(l => l.start)),
    modes: (['read', 'listen', 'pilsa'] as const).map(mode => {
      const it = ls.filter(l => l.mode === mode).sort((a, b) => a.start - b.start)
      return it.length ? { mode, ranges: chapterRanges(it), start: it[0].start, end: Math.max(...it.map(l => l.end)), items: it as unknown as LogItem[] } : null
    }).filter(Boolean) as DaySum['modes'],
  })).sort((a, b) => b.start - a.start)
}
export const span = (a: number, b: number) => { const x = hm(a), y = hm(b); return x === y ? x : `${x} ~ ${y.replace(x.slice(0, 2), '').trim()}` }

export function LogSheet({ onClose, onOpen }: { onClose: () => void; onOpen: (l: LogItem) => void }) {
  const [f, setF] = useState<string | null>(null)
  const [edit, setEdit] = useState(false)
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [confirm, setConfirm] = useState(false)
  const [openK, setOpenK] = useState<string | null>(null)
  const list = logs().filter(l => !f || l.mode === f).slice(0, 400)
  const days = summarize(list)
  const toggle = (id: string) => { const n = new Set(sel); n.has(id) ? n.delete(id) : n.add(id); setSel(n); setConfirm(false) }
  const finish = () => { setEdit(false); setSel(new Set()); setConfirm(false) }
  return (<Sheet onClose={onClose}>
    <div className="ph"><h2>기록</h2>{list.length > 0 && <button className="chip" aria-pressed={edit} onClick={() => edit ? finish() : setEdit(true)}>{edit ? '완료' : '편집'}</button>}</div>
    <div className="chips"><button className="chip" aria-pressed={!f} onClick={() => setF(null)}>전체</button>
      {(Object.keys(MODE) as (keyof typeof MODE)[]).map(k => <button key={k} className="chip" aria-pressed={f === k} onClick={() => setF(k)}><span className="dot" style={{ background: `var(--m-${k})` }} />{MODE[k].k}</button>)}</div>
    {!list.length && <p className="empty">아직 기록이 없어요. 읽거나 듣거나 필사하면 여기에 하루 단위로 쌓여요. 줄을 누르면 그때 한 부분을 다시 읽거나 필사로 확인할 수 있어요.</p>}
    {edit && list.length > 0 && <div className="selbar">
      <button className="chip" onClick={() => { setSel(sel.size === list.length ? new Set() : new Set(list.map(l => l.id))); setConfirm(false) }}>{sel.size === list.length ? '선택 해제' : '전체 선택'}</button>
      <span>{sel.size}개 선택</span>
      <button className={'btn danger' + (confirm ? ' sure' : '')} disabled={!sel.size}
        onClick={() => { if (!confirm) { setConfirm(true); return } sel.forEach(id => deleteLog(id)); finish() }}>{confirm ? `${sel.size}개 정말 삭제` : '삭제'}</button>
    </div>}
    {days.map(d => (<div key={d.day} className="dayblk">
      <div className="lg-day">{dayLabel(d.start)}</div>
      {d.modes.map(m => { const k = d.day + m.mode, open = edit || openK === k
        return (<div key={k} className={'sum' + (open ? ' open' : '')} style={{ ['--mc' as any]: `var(--m-${m.mode})` }}>
          <button className="sumrow" onClick={() => setOpenK(openK === k ? null : k)} aria-expanded={open}>
            <span className="mk">{MODE[m.mode].k}</span><span className="rg">{m.ranges}</span><span className="tm">{span(m.start, m.end)}</span>
          </button>
          {open && <div className="sumitems">{m.items.map(l => { const rv = l.reviewed || {}
            return (<div key={l.id} className={'lg sub' + (edit ? ' editing' : '') + (sel.has(l.id) ? ' picked' : '')} onClick={() => edit ? toggle(l.id) : onOpen(l)}>
              {edit && <span className="ck" aria-hidden="true">{sel.has(l.id) ? '✓' : ''}</span>}
              <span className="tm">{hm(l.start)}</span><span className="rg">{logRef(l)}</span>
              <span className="go">{rv.read || rv.pilsa ? '복습 ✓' : l.reviewOf ? '복습' : edit ? '' : '다시 보기 ›'}</span>
            </div>) })}</div>}
        </div>) })}
    </div>))}
  </Sheet>)
}

/** Book → chapter picker. Chapters show what you've done there. */
export function BookPicker({ cur, onClose, onPick, startBook }: { cur: { b: number; c: number }; onClose: () => void; onPick: (b: number, c: number) => void; startBook?: number }) {
  const [b, setB] = useState<number | null>(startBook ?? null)
  const done = new Map<string, Set<string>>()
  logs().forEach(l => { const k = `${l.b}:${l.c}`; if (!done.has(k)) done.set(k, new Set()); done.get(k)!.add(l.mode) })
  if (b) {
    const bk = BOOKS[b - 1]
    return (<Sheet onClose={onClose}>
      <h2 className="bkhead"><button className="pill" onClick={() => setB(null)} style={{ marginRight: 8 }}>‹ 책 목록</button>{bk.name}</h2>
      <div className="chgrid">{Array.from({ length: bk.chapters }, (_, i) => i + 1).map(c => {
        const d = done.get(`${b}:${c}`)
        return <button key={c} className={'chc' + (cur.b === b && cur.c === c ? ' now' : '')} onClick={() => onPick(b, c)}>
          {c}<span className="dots">{d?.has('read') && <i style={{ background: 'var(--m-read)' }} />}{d?.has('listen') && <i style={{ background: 'var(--m-listen)' }} />}{d?.has('pilsa') && <i style={{ background: 'var(--m-pilsa)' }} />}</span></button>
      })}</div>
      <p className="empty" style={{ fontSize: 12 }}>점: <b style={{ color: 'var(--m-read)' }}>●</b> 읽음 <b style={{ color: 'var(--m-listen)' }}>●</b> 들음 <b style={{ color: 'var(--m-pilsa)' }}>●</b> 필사</p>
    </Sheet>)
  }
  return (<Sheet onClose={onClose}>
    <h2>성경 목록</h2>
    {[['구약', BOOKS.slice(0, 39)], ['신약', BOOKS.slice(39)]].map(([t, list]) => (
      <div key={t as string}><div className="sub">{t as string}</div>
        <div className="bkgrid">{(list as typeof BOOKS).map(bk => <button key={bk.no} className={'bkc' + (cur.b === bk.no ? ' now' : '')} onClick={() => setB(bk.no)}>{bk.name}</button>)}</div></div>))}
  </Sheet>)
}
export { refOf, unit }
