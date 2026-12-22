import { createPortal } from 'react-dom'
import { Fragment, createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { BOOKS, bookName, loadBook, makeChapter, unit, type Chapter } from '../lib/bible'
import { allHLs, deleteHL, deleteLog, startRound, roundAt, roundLogs, hlText, logs, pal, saveSettings, settings, updateHL, type HLItem, type LogItem, type Mode } from '../lib/model'
import { DictBody } from './Dict'
import { tut } from '../lib/tut'
import { copyText } from '../lib/clip'
import { BibleSearch } from './Search'
import { VCOUNT } from '../data/vcount'
import { ALL_CH, myProgress, sum } from '../lib/church'
import { ProgressView } from './Progress'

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
  copy: <svg viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M15 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h3" /></svg>,
}
/** 칠한 글 + 줄 바꿔 (책 장:절) — 복사할 때 */
const hlCopy = (ch: Chapter, h: HLItem, toast: (m: string) => void) =>
  copyText(`${hlText(ch, h)}\n(${hlRef(ch, h)})`).then(ok => toast(ok ? '복사했어요' : '복사하지 못했어요'))
/** The floating menu above a tapped highlight: 사전 · 컬러 · 메모 · 복사 · 삭제 */
export function HLMenu({ ch, h, onClose, onDict, onMemo, toast }: { ch: Chapter; h: HLItem; onClose: () => void; onDict: () => void; onMemo: () => void; toast: (m: string) => void }) {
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
          <button onClick={() => { hlCopy(ch, h, toast); onClose() }}>{ICON.copy}복사</button>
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
        <input value={p.name} maxLength={12} aria-label="색 이름" onChange={e => save({ palette: s.palette.map(q => q.key === p.key ? { ...q, name: e.target.value } : q) })}
          onBlur={e => { if (!e.target.value.trim()) save({ palette: settings().palette.map(q => q.key === p.key ? { ...q, name: '이름 없음' } : q) }) }} />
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

const chCache = new Map<string, Chapter>()
type Order = 'bible' | 'new' | 'old'
const ORDERS: [Order, string, string][] = [['bible', '성경순', '창세기 1장 1절부터'], ['new', '최신순', '최근에 칠한 것부터'], ['old', '오래된순', '처음 칠한 것부터']]
/** 형광펜을 처음 칠한 때 (아이디 앞 8자리가 그 시각) */
const madeAt = (h: HLItem) => { const t = parseInt(h.id.slice(0, 8), 36); return t > 1.5e12 && t < 4e12 ? t : h.t || 0 }
const sortHL = (ord: Order) => ord === 'bible' ? (x: HLItem, y: HLItem) => x.b - y.b || x.c - y.c || x.s - y.s
  : ord === 'new' ? (x: HLItem, y: HLItem) => madeAt(y) - madeAt(x) : (x: HLItem, y: HLItem) => madeAt(x) - madeAt(y)
const ymd = (t: number) => { if (!t) return ''; const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
type XCols = { color: boolean; memo: boolean; date: boolean }
const XCOLS: [keyof XCols, string][] = [['color', '형광펜'], ['memo', '메모'], ['date', '칠한 날']]
/** 엑셀로 내보내기 — 고른 색(책은 모아보기에서 고른 책)의 형광펜을 한 줄씩. 형광펜·메모·칠한 날은 빼고 보낼 수도 있어요. */
function ExportPanel({ f, bk, ord, onClose, toast }: { f: string | null; bk: number | null; ord: Order; onClose: () => void; toast: (m: string) => void }) {
  const [c, setC] = useState<string | null>(f)
  const [cols, setCols] = useState<XCols>(() => { try { return { color: true, memo: true, date: true, ...JSON.parse(localStorage.getItem('md.xCols') || '{}') } } catch { return { color: true, memo: true, date: true } } })
  const setCol = (k: keyof XCols) => { const n = { ...cols, [k]: !cols[k] }; setCols(n); try { localStorage.setItem('md.xCols', JSON.stringify(n)) } catch { /* */ } }
  const palette = settings().palette
  const inBook = allHLs().filter(h => !bk || h.b === bk)
  const list = inBook.filter(h => !c || h.color === c).sort(sortHL(ord))
  // 파일 만드는 코드와 장 본문은 창을 열 때 미리 받아 둬요 (휴대폰 공유창은 누른 바로 그때 열어야 해서)
  const [mod, setMod] = useState<null | { hl: typeof import('../lib/hlexport'); x: typeof import('../lib/xlsx') }>(null)
  const [, loaded] = useState(0)
  useEffect(() => { let alive = true; Promise.all([import('../lib/hlexport'), import('../lib/xlsx')]).then(([hl, x]) => { if (alive) setMod({ hl, x }) }, () => {}); return () => { alive = false } }, [])
  const missing = [...new Set(inBook.map(h => `${h.b}:${h.c}`).filter(k => !chCache.has(k)))]
  useEffect(() => {
    if (!missing.length) return
    let alive = true
    Promise.all(missing.map(k => { const [b, cc] = k.split(':').map(Number); return loadBook(b).then(d => { chCache.set(k, makeChapter(d, cc)) }, () => {}) }))
      .then(() => { if (alive) loaded(n => n + 1) })
    return () => { alive = false }
  }, [missing.join(',')])
  const ready = !!mod && !missing.length
  const go = async () => {
    if (!mod || !list.length) return
    const cname = c ? pal(c).name : '전체'
    const title = [cname === '전체' ? '형광펜' : cname, bk && bookName(bk)].filter(Boolean).join(' · ')
    const sheet = mod.hl.hlSheet(list, (b, cc) => chCache.get(`${b}:${cc}`), k => pal(k).name, h => ymd(madeAt(h as HLItem)), cols, title)
    const name = `형광펜_${[cname, bk && bookName(bk), ymd(Date.now())].filter(Boolean).join('_')}.xlsx`.replace(/[\\/:*?"<>|]/g, ' ')
    const file = new File([mod.x.makeXlsx(sheet) as BlobPart], name, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
    const mobile = matchMedia('(pointer: coarse)').matches
    if (mobile && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: name }); onClose() } catch (e) { if ((e as Error).name !== 'AbortError') save(file) }
      return
    }
    save(file)
  }
  const copy = async () => {
    if (!mod || !list.length) return
    const cname = c ? pal(c).name : '전체'
    const title = ['형광펜', c && cname, bk && bookName(bk)].filter(Boolean).join(' · ')
    const text = mod.hl.hlPlain(list, (b, cc) => chCache.get(`${b}:${cc}`), k => pal(k).name, h => ymd(madeAt(h as HLItem)), cols, title)
    const ok = await copyText(text)
    toast(ok ? `${list.length}개를 복사했어요. 붙여 넣기 하면 돼요` : '복사하지 못했어요')
    if (ok) onClose()
  }
  const save = (file: File) => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000)
    toast('엑셀 파일을 저장했어요'); onClose()
  }
  return createPortal(<><div className="fscrim" onClick={onClose} />
    <div className="fpanel xpanel" role="dialog" aria-label="내보내기">
      <h3>내보내기</h3>
      <div className="sub">색</div>
      <div className="chips"><button className="chip big" aria-pressed={!c} onClick={() => setC(null)}>전체 <small>{inBook.length}</small></button>
        {palette.map(p => <button key={p.key} className="chip big" aria-pressed={c === p.key} onClick={() => setC(p.key)}><span className="dot" style={{ background: `var(--dot-${p.key})` }} />{p.name} <small>{inBook.filter(h => h.color === p.key).length}</small></button>)}</div>
      <div className="sub">같이 넣기</div>
      <div className="xcols">{XCOLS.map(([k, t]) => <label key={k}><input type="checkbox" checked={cols[k]} onChange={() => setCol(k)} />{t}</label>)}</div>
      <div className="fpfoot"><span className="xsum">{bk ? bookName(bk) + ' · ' : ''}{list.length}개</span><span className="xbtns"><button className="btn ghost" disabled={!list.length || !ready} onClick={copy}>복사</button><button className="btn" disabled={!list.length || !ready} onClick={go}>{ready || !list.length ? '엑셀 받기' : '준비 중…'}</button></span></div>
    </div></>, document.body)
}
/** 모아보기 — every highlight across the Bible. Tapping a card opens 사전·컬러·메모·복사·삭제 right inside the card. */
export function CollectPanel({ onGo, toast }: { onGo: (b: number, c: number, v: number) => void; ver: number; toast: (m: string) => void }) {
  const [f, setF] = useState<string | null>(null)
  const [bk, setBk] = useState<number | null>(() => { try { const n = Number(localStorage.getItem('md.colBook')); return n >= 1 && n <= 66 ? n : null } catch { return null } })
  const [ord, setOrd] = useState<Order>(() => { try { const o = localStorage.getItem('md.colOrder') as Order; return ORDERS.some(x => x[0] === o) ? o : 'bible' } catch { return 'bible' } })
  const pickBk = (n: number | null) => { setBk(n); try { localStorage.setItem('md.colBook', n ? String(n) : '') } catch { /* */ } }
  const pickOrd = (o: Order) => { setOrd(o); try { localStorage.setItem('md.colOrder', o) } catch { /* */ } }
  const [edit, setEdit] = useState(false)
  const [fOpen, setFOpen] = useState(false)
  const [xOpen, setXOpen] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const [act, setAct] = useState<'dict' | 'color' | 'memo' | null>(null)
  const [memo, setMemo] = useState('')
  const [, loaded] = useState(0)
  const [more, setMore] = useState(1)   // 100개씩 더 보기 (한꺼번에 많이 그리면 휴대폰이 느려져요)
  const inBook = allHLs().filter(h => !bk || h.b === bk)
  const list = inBook.filter(h => !f || h.color === f).sort(sortHL(ord))
  // 장 본문은 한 번 만들면 계속 써요 (형광펜이 바뀔 때마다 다시 만들지 않게)
  const chs = (k: string) => chCache.get(k)
  const shownList = list.slice(0, 100 * more)
  const missing = [...new Set(shownList.filter(h => !chCache.has(`${h.b}:${h.c}`)).map(h => `${h.b}:${h.c}`))]
  useEffect(() => {
    if (!missing.length) return
    let alive = true
    Promise.all(missing.map(k => { const [b, c] = k.split(':').map(Number); return loadBook(b).then(bk => { chCache.set(k, makeChapter(bk, c)) }, () => {}) }))
      .then(() => { if (alive) loaded(n => n + 1) })
    return () => { alive = false }
  }, [missing.join(',')])
  const palette = settings().palette, all = inBook, every = allHLs()
  const books = [...new Set(every.map(h => h.b))].sort((x, y) => x - y)
  const toggle = (h: HLItem) => { if (openId === h.id) { setOpenId(null); setAct(null) } else { setOpenId(h.id); setAct(null); setMemo(h.memo || '') } }
  return (<>
    <div className="ph"><h2>모아보기</h2></div>
    {!edit && <div className="fsum">
      <span>{[bk && bookName(bk), f && pal(f).name, ORDERS.find(o => o[0] === ord)![1], `${list.length}개`].filter(Boolean).map((x, i) => <Fragment key={i}>{i ? ' · ' : ''}<span className="nw">{x}</span></Fragment>)}
        {(bk || f) && <button className="linkbtn" onClick={() => { pickBk(null); setF(null) }}>모두 보기</button>}</span>
      <button className="chip fbtn" aria-expanded={fOpen} onClick={() => setFOpen(true)}>
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4" /></svg>
        골라 보기{(bk || f || ord !== 'bible') ? <b className="fcount">{[bk, f, ord !== 'bible'].filter(Boolean).length}</b> : null}</button>
      {every.length > 0 && <button className="chip fbtn" onClick={() => setXOpen(true)}>
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></svg>
        내보내기</button>}
    </div>}
    {xOpen && <ExportPanel f={f} bk={bk} ord={ord} onClose={() => setXOpen(false)} toast={toast} />}
    {fOpen && createPortal(<><div className="fscrim" onClick={() => setFOpen(false)} />
      <div className="fpanel" role="dialog" aria-label="골라 보기">
        <div className="sub">순서</div>
        <div className="seg fseg">{ORDERS.map(([k, t]) => <button key={k} aria-pressed={ord === k} onClick={() => pickOrd(k)}>{t}</button>)}</div>
        <div className="sub">색</div>
        <div className="chips"><button className="chip big" aria-pressed={!f} onClick={() => setF(null)}>전체 <small>{all.length}</small></button>
          {palette.map(p => <button key={p.key} className="chip big" aria-pressed={f === p.key} onClick={() => setF(p.key)}><span className="dot" style={{ background: `var(--dot-${p.key})` }} />{p.name} <small>{all.filter(h => h.color === p.key).length}</small></button>)}</div>
        <div className="sub">책</div>
        <div className="chips fbooks"><button className="chip big" aria-pressed={!bk} onClick={() => pickBk(null)}>모든 책 <small>{every.length}</small></button>
          {books.map(b => <button key={b} className="chip big" aria-pressed={bk === b} onClick={() => pickBk(b)}>{bookName(b)} <small>{every.filter(h => h.b === b).length}</small></button>)}</div>
        <div className="fpfoot"><button className="linkbtn" onClick={() => { setFOpen(false); setEdit(true) }}>✎ 형광펜 종류 편집</button><button className="btn" onClick={() => setFOpen(false)}>다 됐어요</button></div>
      </div></>, document.body)}
    {edit ? <div className="card"><PaletteEditor onDone={() => setEdit(false)} /></div> : <>
      {list.length ? <><div className="cards">{shownList.map(h => { const ch = chs(`${h.b}:${h.c}`); if (!ch) return null
        let v = ch.offs.length - 1; while (v > 0 && ch.offs[v] > h.s) v--
        const isOpen = openId === h.id
        return (<div key={h.id} className={'card hlcard' + (isOpen ? ' open' : '')}>
          <button className="hlhead" onClick={() => toggle(h)} aria-expanded={isOpen}>
            <span className="ref"><b>{hlRef(ch, h)}</b><span className="hcol"><i style={{ background: `var(--dot-${h.color})` }} />{pal(h.color).name}</span>{ord !== 'bible' && <span className="hdate">{dayLabel(madeAt(h))}</span>}</span>
            <span className="quote" style={{ ['--c' as any]: `var(--hl-${h.color})` }}>{hlText(ch, h)}</span>
            {h.memo && !isOpen && <span className="m"><small>메모</small>{h.memo}</span>}
          </button>
          {isOpen && <div className="acts">
            <div className="actrow">
              <button aria-pressed={act === 'dict'} onClick={() => setAct(act === 'dict' ? null : 'dict')}>{ICON.dict}사전</button>
              <button aria-pressed={act === 'color'} onClick={() => setAct(act === 'color' ? null : 'color')}><span className="swatch" style={{ background: `var(--dot-${h.color})` }} />컬러</button>
              <button aria-pressed={act === 'memo'} onClick={() => setAct(act === 'memo' ? null : 'memo')}>{ICON.memo}메모</button>
              <button onClick={() => hlCopy(ch, h, toast)}>{ICON.copy}복사</button>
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
        {missing.length > 0 && <p className="empty">본문을 불러오는 중…</p>}
        {list.length > shownList.length && <div className="row"><button className="btn ghost wide" onClick={() => setMore(m => m + 1)}>더 보기 ({(list.length - shownList.length).toLocaleString()}개 남음)</button></div>}</>
        : <p className="empty">{f || bk ? '고른 책·색으로 칠한 부분이 아직 없어요.' : '본문을 꾹 눌러 끌면(PC는 마우스로 끌면) 형광펜이 칠해지고, 여기에 모여요. 카드를 누르면 사전·컬러·메모·복사·삭제를 할 수 있어요.'}</p>}
    </>}
  </>)
}

export const MODES: Mode[] = ['read', 'listen', 'pilsa', 'recite']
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
  const by = new Map<number, string[]>(); let i = 0
  while (i < u.length) {
    let j = i; while (j + 1 < u.length && u[j + 1].b === u[i].b && u[j + 1].c === u[j].c + 1) j++
    const b = u[i].b; if (!by.has(b)) by.set(b, [])
    by.get(b)!.push(i === j ? `${u[i].c}` : `${u[i].c}–${u[j].c}`)
    i = j + 1
  }
  return [...by.entries()].map(([b, segs]) => `${BOOKS[b - 1].name} ${segs.join(', ')}${unit(b)}`).join(', ')
}
/** 장 목록 글: '마태복음 2장'처럼 책 단위로만 줄을 바꿔요 */
export const Rg = ({ s }: { s: string }) => {
  // (옛 아이폰은 정규식 뒤보기를 못 읽어서 앱이 안 열려요: 직접 나눠요)
  const parts: string[] = []
  for (const x of s.split(', ')) { const last = parts[parts.length - 1]; if (last !== undefined && !/[장편]$/.test(last)) parts[parts.length - 1] = last + ', ' + x; else parts.push(x) }
  return <>{parts.map((x, i, a) => <span key={i}><span className="nw">{x}{i < a.length - 1 ? ',' : ''}</span>{i < a.length - 1 ? ' ' : ''}</span>)}</>
}
const WD = '일월화수목금토'
/** '오늘 · 12월 7일 (월)', '12월 5일 (토)' */
export const dayTitle = (t: number) => { const d = new Date(t), l = dayLabel(t); return `${l.includes('월') ? l : `${l} · ${d.getMonth() + 1}월 ${d.getDate()}일`} (${WD[d.getDay()]})` }
export const dayKey = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
export type DaySum = { day: string; start: number; modes: { mode: Mode; ranges: string; start: number; end: number; items: LogItem[] }[] }
/** group records by day, then by 읽음/들음/필사/낭독 */
export function summarize<T extends Omit<LogItem, 'id'> & { id: string }>(list: T[]): DaySum[] {
  const days = new Map<string, T[]>()
  list.forEach(l => { const k = dayKey(l.start); if (!days.has(k)) days.set(k, []); days.get(k)!.push(l) })
  return [...days.entries()].map(([day, ls]) => ({
    day, start: Math.max(...ls.map(l => l.start)),
    modes: MODES.map(mode => {
      const it = ls.filter(l => l.mode === mode).sort((a, b) => a.start - b.start)
      return it.length ? { mode, ranges: chapterRanges(it), start: it[0].start, end: Math.max(...it.map(l => l.end)), items: it as unknown as LogItem[] } : null
    }).filter(Boolean) as DaySum['modes'],
  })).sort((a, b) => b.start - a.start)
}
export const span = (a: number, b: number) => { const x = hm(a), y = hm(b); return x === y ? x : `${x} ~ ${y.replace(x.slice(0, 2), '').trim()}` }

/** 한 번 앉아서 한 부분: 장을 다 했으면 '창세기 3장', 아니면 '창세기 3:1–11' */
const sitRef = (l: LogItem) => l.verses.length >= (VCOUNT[l.b - 1]?.[l.c - 1] || 999) ? `${bookName(l.b)} ${l.c}${unit(l.b)}` : logRef(l)
type LogRow = { k: string; mode: Mode; ranges: string; start: number; items: LogItem[] }
export function LogSheet({ onClose, onOpen }: { onClose: () => void; onOpen: (l: LogItem) => void }) {
  const [tab, setTab] = useState<'day' | 'all'>('day')
    const [edit, setEdit] = useState(false)
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [confirm, setConfirm] = useState(false)
  const [openK, setOpenK] = useState<string | null>(null)
  const [openD, setOpenD] = useState<string | null>(null)
  const [, redraw] = useState(0)
  const [nDays, setNDays] = useState(30)   // 날짜 30일씩 더 보기
  const all = logs().filter(l => !l.reviewOf)
  // 날마다: 읽음·들음·필사·낭독 한 줄씩
  const byDay = new Map<string, LogItem[]>()
  all.forEach(l => { const k = dayKey(l.start); if (!byDay.has(k)) byDay.set(k, []); byDay.get(k)!.push(l) })
  const dayList = [...byDay.entries()].sort((a, b) => a[0] < b[0] ? 1 : -1), moreDays = dayList.length - nDays
  const list = dayList.slice(0, nDays).flatMap(d => d[1])
  const days = dayList.slice(0, nDays).map(([day, ls]) => ({
    day, t: ls[0].start, ranges: chapterRanges(ls), first: Math.min(...ls.map(l => l.start)), last: Math.max(...ls.map(l => l.end)),
    rows: MODES.map(m => { const it = ls.filter(l => l.mode === m).sort((a, b) => a.start - b.start); return it.length ? { k: day + m, mode: m, ranges: chapterRanges(it), start: it[0].start, items: it } : null }).filter(Boolean) as LogRow[],
  }))
  const toggle = (id: string) => { const n = new Set(sel); n.has(id) ? n.delete(id) : n.add(id); setSel(n); setConfirm(false) }
  const finish = () => { setEdit(false); setSel(new Set()); setConfirm(false) }
  return (<Sheet onClose={onClose}>
    <div className="ph"><h2>기록</h2>{tab === 'day' && list.length > 0 && <button className="chip" aria-pressed={edit} onClick={() => edit ? finish() : setEdit(true)}>{edit ? '완료' : '편집'}</button>}</div>
    <div className="seg authseg lgtabs" role="tablist" aria-label="기록 보기">
      <button role="tab" aria-selected={tab === 'day'} onClick={() => setTab('day')}>날짜별</button>
      <button role="tab" aria-selected={tab === 'all'} onClick={() => { finish(); setTab('all') }}>전체</button>
    </div>
    {tab === 'all' ? <AllRecords onRound={() => redraw(n => n + 1)} /> : <>
    {!list.length && <p className="empty">아직 기록이 없어요. 읽거나 듣거나 필사·낭독하면 여기에 하루 단위로 쌓여요. 날짜를 누르면 읽음·들음·필사·낭독을 자세히 볼 수 있어요.</p>}
    {edit && list.length > 0 && <div className="selbar">
      <button className="chip" onClick={() => { setSel(sel.size === list.length ? new Set() : new Set(list.map(l => l.id))); setConfirm(false) }}>{sel.size === list.length ? '선택 해제' : '전체 선택'}</button>
      <span>{sel.size}개 선택</span>
      <button className={'btn danger' + (confirm ? ' sure' : '')} disabled={!sel.size}
        onClick={() => { if (!confirm) { setConfirm(true); return } sel.forEach(id => deleteLog(id)); finish() }}>{confirm ? `${sel.size}개 정말 삭제` : '삭제'}</button>
    </div>}
    {days.map(d => { const dOpen = edit || openD === d.day
      return (<section key={d.day} className={'lgday' + (dOpen ? ' open' : '')}>
      <button className="lgsum" onClick={() => { setOpenD(openD === d.day ? null : d.day); setOpenK(null) }} aria-expanded={dOpen}>
        <span className="dt">{dayTitle(d.t)}</span><span className="chev" aria-hidden="true">{dOpen ? '⌃' : '⌄'}</span>
        <span className="rg"><Rg s={d.ranges} /></span>
        <span className="meta"><span className="tm">{span(d.first, d.last)}</span><span className="mds">{d.rows.map(r => <span key={r.mode} className="md" style={{ ['--mc' as any]: `var(--m-${r.mode})` }}>{MODE[r.mode].k}</span>)}</span></span>
      </button>
      {dOpen && <div className="lgcard">{d.rows.map(r => { const open = edit || openK === r.k
        return (<div key={r.k} className={'lgrow' + (open ? ' open' : '')} style={{ ['--mc' as any]: `var(--m-${r.mode})` }}>
          <button className="lghead" onClick={() => setOpenK(openK === r.k ? null : r.k)} aria-expanded={open}>
            <span className="mk">{MODE[r.mode].k}</span><span className="rg"><Rg s={r.ranges} /></span><span className="tm">{hm(r.start)}</span><span className="chev" aria-hidden="true">{open ? '⌃' : '⌄'}</span>
          </button>
          {open && <div className="lgsits">{r.items.map(l => (
            <button key={l.id} className={'lgsit' + (sel.has(l.id) ? ' picked' : '')} onClick={() => edit ? toggle(l.id) : onOpen(l)}>
              {edit && <span className="ck" aria-hidden="true">{sel.has(l.id) ? '✓' : ''}</span>}
              <span className="tm">{hm(l.start)}</span><span className="rg">{sitRef(l)}</span>
              {!edit && <span className="go">다시 보기 ›</span>}
            </button>))}</div>}
        </div>) })}</div>}
    </section>) })}
    {moreDays > 0 && <div className="row"><button className="btn ghost wide" onClick={() => setNDays(n => n + 30)}>지난 기록 더 보기 ({moreDays}일 남음)</button></div>}
    </>}
  </Sheet>)
}

/** 기록 → 전체: 지금 1독의 말씀 진도, 또는 고른 해에 읽은 것. 방식별 장 수, 새로 1독 시작 */
function AllRecords({ onRound }: { onRound: () => void }) {
  const [ask, setAsk] = useState(false)
  const [year, setYear] = useState(0)   // 0 = 지금 1독
  const all = logs(), at = roundAt(), years = [...new Set(all.map(l => new Date(l.start).getFullYear()))].sort((a, b) => b - a)
  const ls = year ? all.filter(l => new Date(l.start).getFullYear() === year) : roundLogs()
  const p = myProgress(ls), full = !year && sum(p.books) >= ALL_CH, from = new Date(at)
  const per = MODES.map(m => [m, new Set(ls.filter(l => l.mode === m).map(l => l.b * 1000 + l.c)).size] as const)
  return (<>
    {years.length > 0 && <div className="chips years" role="group" aria-label="볼 기간">{[0, ...years].map(y => <button key={y} className="chip" aria-pressed={year === y} onClick={() => { setYear(y); setAsk(false) }}>{y ? `${y}년` : '지금 1독'}</button>)}</div>}
    <div className="sub">{year ? `${year}년에 읽은 말씀` : '나의 말씀 진도'}{!year && at > 0 && <small className="since"> · {from.getFullYear()}년 {from.getMonth() + 1}월 {from.getDate()}일부터</small>}</div>
    <div className="card"><ProgressView p={p} verb="마쳤어요" /></div>
    <p className="empty small" style={{ margin: '6px 2px 0' }}>읽기·듣기·필사·낭독을 모두 합쳐, 한 장의 90% 이상을 보면 그 장을 마친 걸로 세요.</p>
    <div className="sub">방식별로 함께한 장</div>
    <div className="card permode">{per.map(([m, n]) => <div key={m} style={{ ['--mc' as any]: `var(--m-${m})` }}><span className="mk">{MODE[m].k}</span><b>{n.toLocaleString()}장</b></div>)}</div>
    {!year && ls.length > 0 && <div className="resetbox">{!ask ? <button className={full ? 'btn wide big' : 'linkbtn'} onClick={() => setAsk(true)}>새로 1독 시작</button>
      : <div className="card"><p style={{ margin: '0 0 10px' }}>말씀 진도를 0%부터 다시 셀까요? <b>지금까지의 기록은 지워지지 않고</b>, 날짜별과 해마다 보기에 그대로 남아요. 읽기·낭독 체크 표시는 비워져요.</p>
        <div className="row" style={{ marginTop: 0 }}><button className="chip" onClick={() => setAsk(false)}>아니요</button>
          <button className="btn" onClick={() => { startRound(); setAsk(false); onRound() }}>새로 시작</button></div></div>}
    </div>}
  </>)
}

/** Book → chapter picker. Chapters show what you've done there. */
export function BookPicker({ cur, onClose, onPick, onGoVerse, startBook }: { cur: { b: number; c: number }; onClose: () => void; onPick: (b: number, c: number) => void; onGoVerse: (b: number, c: number, vi: number) => void; startBook?: number }) {
  const [b, setB] = useState<number | null>(startBook ?? null)
  const [searching, setSearching] = useState(false)
  const done = new Map<string, Set<string>>()
  roundLogs().forEach(l => { const k = `${l.b}:${l.c}`; if (!done.has(k)) done.set(k, new Set()); done.get(k)!.add(l.mode) })
  if (b) {
    const bk = BOOKS[b - 1]
    return (<Sheet onClose={onClose}>
      <h2 className="bkhead"><button className="pill" onClick={() => setB(null)} style={{ marginRight: 8 }}>‹ 책 목록</button>{bk.name}</h2>
      <div className="chgrid">{Array.from({ length: bk.chapters }, (_, i) => i + 1).map(c => {
        const d = done.get(`${b}:${c}`)
        return <button key={c} className={'chc' + (cur.b === b && cur.c === c ? ' now' : '')} onClick={() => onPick(b, c)}>
          {c}<span className="dots">{MODES.filter(m => d?.has(m)).map(m => <i key={m} style={{ background: `var(--m-${m})` }} />)}</span></button>
      })}</div>
      <p className="empty" style={{ fontSize: 12 }}>점: {MODES.map(m => <span key={m}><b style={{ color: `var(--m-${m})` }}>●</b> {MODE[m].k} </span>)}</p>
    </Sheet>)
  }
  return (<Sheet onClose={onClose}>
    <h2>성경 목록</h2>
    <BibleSearch onGo={onGoVerse} onActive={setSearching} />
    {!searching && [['구약', BOOKS.slice(0, 39)], ['신약', BOOKS.slice(39)]].map(([t, list]) => (
      <div key={t as string}><div className="sub">{t as string}</div>
        <div className="bkgrid">{(list as typeof BOOKS).map(bk => <button key={bk.no} className={'bkc' + (cur.b === bk.no ? ' now' : '')} onClick={() => setB(bk.no)}>{bk.name}</button>)}</div></div>))}
  </Sheet>)
}
export { refOf, unit }
