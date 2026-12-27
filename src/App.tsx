import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import './App.css'
import { VCOUNT } from './data/vcount'
import { BOOKS, audioUrl, isNoVerse, loadBook, loadTimings, makeChapter, nextChapter, prevChapter, unit, type Chapter, type Timing } from './lib/bible'
import { getVersion, subscribe } from './lib/items'
import { applyTheme, endLive, getRD, lastPlace, logs, markReviewed, pal, saveSettings, settings, track, type HLItem, type LogItem, type Mode } from './lib/model'
import ReadView from './components/ReadView'
import PilsaView from './components/PilsaView'
import ReciteView from './components/ReciteView'
import { BookPicker, CollectPanel, DictSheet, HLMenu, InPanel, LogSheet, MemoSheet, MODE, dayLabel, hm, logRef } from './components/Sheets'
import { AccountSheet, GroupSheet, NameNag, AudioNag, useSync } from './components/Cloud'
import { allAudioOn, cachedAudio, dropAudio, keepAudio, onAllAudio } from './lib/audioCache'
import { useAwake } from './lib/awake'
import { AuthScreen, InstallScreen, isMobile, isStandalone } from './components/Gate'
import Tutorial from './components/Tutorial'
import { tut } from './lib/tut'
import { cloudReady } from './lib/sync'
import { busy } from './lib/busy'
import { FontButton, usePinchFont } from './components/FontControl'
import { applyFont } from './lib/fonts'
import { IcBook, IcCal, IcDown, IcHistory, IcLeft, IcMarker, IcMemory, IcRight, IcSearch, IcUser, IcUsers } from './components/Icons'
import { BibleSearch } from './components/Search'
import { MemoryNag, MemoryPage } from './components/Memory'
import Tongdok, { liveViews, nextLabel, type TdFocus, type TdOpen } from './components/Tongdok'
import { pieces, rangeText, type Piece, type Plan } from './lib/plans.ts'
import { loadPlans, verseIdx, idxOf } from './lib/planload'
import { dateLabel, seoulToday } from './lib/plandate.ts'
import { nextUp, todayDay, view as tdView } from './lib/planlogic.ts'
import { carryYear, doneOf, hasRuns, runsOf, setDone } from './lib/planstore'

type SheetKind = null | 'books' | 'search' | 'memory' | 'tongdok' | 'log' | 'collect' | 'group' | 'account' | { memo: HLItem } | { dict: HLItem }
type LeftTab = 'books' | 'search' | 'memory' | 'tongdok' | 'log' | 'group' | 'collect' | 'account'
const ASK: Record<Mode, string> = { read: '읽을까요', listen: '들을까요', pilsa: '필사할까요', recite: '낭독할까요' }
const DONE: Record<Mode, string> = { read: '읽었어요', listen: '들었어요', pilsa: '필사했어요', recite: '낭독했어요' }
const LEFT_TABS: { k: LeftTab; i: () => React.ReactNode; t: string }[] = [{ k: 'books', i: () => <IcBook size={26} />, t: '성경' }, { k: 'log', i: () => <IcHistory size={26} />, t: '기록' }, { k: 'group', i: () => <IcUsers size={26} />, t: '그룹' }, { k: 'collect', i: () => <IcMarker size={26} />, t: '모아보기' }, { k: 'memory', i: () => <IcMemory size={26} />, t: '암송' }, { k: 'tongdok', i: () => <IcCal size={26} />, t: '통독' }, { k: 'account', i: () => <IcUser size={26} />, t: '내 정보' }]
const PAGE_TITLE: Record<string, string> = { books: '성경 목록', search: '말씀 검색', memory: '암송', tongdok: '통독', log: '기록', collect: '모아보기', group: '학장교회', account: '내 정보' }
const lsGet = (k: string, d: string) => { try { return localStorage.getItem(k) ?? d } catch { return d } }
const lsSet = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* */ } }
type Review = { log: LogItem; kind: 'read' | 'pilsa'; set: Set<number>; since: number }
const SPEEDS = [0.8, 1, 1.2, 1.5, 1.8]
const fmt = (x: number) => { x = Math.max(0, Math.floor(x || 0)); return Math.floor(x / 60) + ':' + String(x % 60).padStart(2, '0') }

export default function App() {
  const ver = useSyncExternalStore(subscribe, getVersion)
  const s = settings()
  const tdOn = s.tongdok, colOn = s.collect   // 통독·모아보기 탭은 내 정보에서 켠 사람에게만 보여요
  const leftTabs = LEFT_TABS.filter(x => (x.k !== 'tongdok' || tdOn) && (x.k !== 'collect' || colOn))
  const [pos, setPos] = useState(s.pos)
  const [mode, setModeState] = useState<Mode>(s.mode)
  const [ch, setCh] = useState<Chapter | null>(null)
  const [tm, setTm] = useState<Timing | null>(null)
  const [loadErr, setLoadErr] = useState(false), [retry, setRetry] = useState(0)
  const chRef = useRef<Chapter | null>(null); chRef.current = ch
  const afterRender = useRef<(() => void) | null>(null)
  useEffect(() => { const f = afterRender.current; afterRender.current = null; if (f) requestAnimationFrame(f) }, [ch])
  useEffect(() => { if (!loadErr) return; const f = () => setRetry(r => r + 1); addEventListener('online', f); return () => removeEventListener('online', f) }, [loadErr])
  const [sheet, setSheet] = useState<SheetKind>(null)
  const [menuH, setMenuH] = useState<HLItem | null>(null)
  const [audNag, setAudNag] = useState(isMobile)   // 음성 받기 창이 떠 있는지
  const [nameNag, setNameNag] = useState(false)   // 이름 바꾸기 창이 떠 있는지 (암송 알림과 겹치지 않게)
  const [review, setReview] = useState<Review | null>(null)
  const [td, setTdState] = useState<{ plan: Plan; runId: string; day: number } | null>(null)   // 통독으로 읽는 중인 날
  const [tdFocus, setTdFocus] = useState<TdFocus | null>(null)
  // 통독 분량을 다 했을 때 묻는 창: 다 들음 · 다 체크함 · 다 씀 → 완료하면 'done'(다음 할 일)
  const [tdAsk, setTdAsk] = useState<null | 'heard' | 'checked' | 'pilsa' | 'done'>(null)
  const [tdPlans, setTdPlans] = useState<Plan[] | null>(null)   // 성경 화면의 '오늘 통독' 줄에 써요 (통독을 시작한 사람만 받아요)
  useEffect(() => { if (!tdPlans && hasRuns()) loadPlans().then(setTdPlans, () => {}) }, [ver, tdPlans])
  useEffect(() => { if (tdPlans) carryYear(tdPlans, seoulToday()) }, [tdPlans])
  const [tdHide, setTdHide] = useState(() => lsGet('md.tdHide', ''))
  // 체크하면서 읽기로 그날 마지막 장의 범위를 다 체크하는 순간 완료를 물어요 (원래 다 체크돼 있던 장은 묻지 않아요)
  const tdChkNow = useRef<{ k: string; all: boolean } | null>(null), tdChkWas = useRef<{ k: string; all: boolean } | null>(null)
  useEffect(() => {
    const n = tdChkNow.current, w = tdChkWas.current; tdChkWas.current = n
    if (n && w && n.k === w.k && n.all && !w.all) setTdAsk('checked')
  })
  const tdNav = useRef<{ next: Piece | null; toIdx: number } | null>(null)
  const goPieceRef = useRef<(x: Piece, play: boolean) => void>(() => {})
  const [toastMsg, setToast] = useState<string | null>(null)
  const [wideRaw, setWide] = useState(() => matchMedia('(min-width:1100px)').matches)
  // TV 모드: 큰 화면에 띄워 함께 읽기·듣기. 위 한 줄(책·장 · 읽기/듣기 · 글자 · 끝내기)과 본문만. 화면 폭·운영체제와 상관없이 같은 모양
  const [tv, setTvState] = useState(() => lsGet('md.tv', '') === '1')
  const [tvSize, setTvSize] = useState(() => +lsGet('md.tvSize', '') || 28)
  const wide = wideRaw && !tv
  const scrollTo = useRef<number | null>(null)
  const tdVno = useRef<number | null>(null)   // 통독: 장을 불러온 뒤 이 절(번호)로 이동
  const pendingMenu = useRef<HLItem | null>(null)
  useEffect(() => { if (menuH) tut('menu:open') }, [menuH])
  useEffect(() => { if (sheet && typeof sheet === 'object' && 'dict' in sheet) tut('dict:open') }, [sheet])
  const [pickBook, setPickBook] = useState<number | undefined>(undefined)
  const [pc, setPc] = useState(-1)   // 필사에서 지금 쓰는 형광펜 (-1 = 없음)
  // PC·태블릿: 왼쪽 = 메뉴 막대 + 펼침 패널 (성경 목록·기록·그룹·모아보기·통독·내 정보), 오른쪽은 본문만
  const [left, setLeftState] = useState<LeftTab | null>(() => (lsGet('md.left', '') || null) as LeftTab | null)
  const setLeft = (k: LeftTab | null) => { setLeftState(k); lsSet('md.left', k || '') }
  // 모아보기를 끄면 열려 있던 화면을 닫아요 (형광펜·메모는 그대로)
  useEffect(() => { if (colOn) return; setSheet(k => k === 'collect' ? null : k); if (left === 'collect') setLeft(null) }, [colOn, left])
  // 통독을 끄면 열려 있던 통독 화면·통독 읽기를 닫아요 (진도는 그대로 둬요)
  useEffect(() => {
    if (tdOn) return
    setSheet(k => k === 'tongdok' ? null : k); if (left === 'tongdok') setLeft(null)
    setTdState(null); setTdAsk(null)
  }, [tdOn, left])
  /** open a sheet on phones; on PC the same screen opens in the right panel */
  const open = (k: SheetKind) => {
    if (wide && typeof k === 'string') { setLeft(left === k && k !== 'books' && k !== 'tongdok' ? null : k); setSheet(null) }
    else setSheet(k)
  }
  const [memWeek, setMemWeek] = useState(false)   // 암송 알림에서 왔으면 '이번 주 암송'부터
  const toastT = useRef<number>(0)
  const [liveFs, setLiveFs] = useState<number | null>(null)   // 글자 크기를 바꾸는 동안의 임시 크기
  // 휴대폰: 옆으로 밀면 탭 이동 (성경 → 기록 → 그룹 → [모아보기] → 암송 → [통독] → 내 정보)
  // 화면 어디서든 오른쪽으로 끌면 앞 탭, 왼쪽으로 끌면 다음 탭.
  // 끄는 동안 화면이 손가락을 따라오고, 아래 탭 막대의 표시도 함께 움직여요.
  const [swDir, setSwDir] = useState<'' | 'l' | 'r'>('')
  const tabRef = useRef<HTMLElement>(null), indRef = useRef<HTMLElement>(null)
  const TAB_ORDER: SheetKind[] = [null, 'log', 'group', ...(colOn ? ['collect' as const] : []), 'memory', ...(tdOn ? ['tongdok' as const] : []), 'account']
  const tabIdx = sheet === 'books' || sheet === 'search' ? 0 : TAB_ORDER.indexOf(sheet)
  /** 탭 막대 표시를 pos(0~4, 소수도 돼요) 자리로 */
  const placeInd = (pos: number, anim: boolean) => {
    const nav = tabRef.current, ind = indRef.current; if (!nav || !ind || pos < 0) return
    const bs = nav.querySelectorAll('button'), i = Math.floor(pos), j = Math.min(bs.length - 1, i + 1), f = pos - i
    const c = (k: number) => { const b = bs[k] as HTMLElement; return b.offsetLeft + b.offsetWidth / 2 }
    const w = Math.min(96, (bs[i] as HTMLElement).offsetWidth - 8)   // 버튼 하나를 통째로 덮는 크기
    ind.style.transition = anim ? '' : 'none'
    ind.style.width = w + 'px'
    ind.style.transform = `translateX(${c(i) + (c(j) - c(i)) * f - w / 2}px)`
  }
  useLayoutEffect(() => { placeInd(tabIdx, true) })
  useEffect(() => {
    if (wide || tv || menuH || (sheet !== null && typeof sheet === 'object')) return
    const cur = tabIdx; if (cur < 0) return
    let x0 = 0, y0 = 0, t0 = 0, st: '' | 'wait' | 'h' = '', dir = 0, dx = 0
    // 가로로 움직이는 것(가로 목록·슬라이더·팝업 등) 위에서는 밀기를 쓰지 않아요
    const blocked = (el: Element | null) => {
      for (let e = el; e && e !== document.body; e = e.parentElement) {
        if (e.matches('input,textarea,select,[contenteditable="true"],.fpanel,.fscrim,#menu,.popmenu,.player,.scpop,.tabbar,.loupe,dialog,[role="dialog"]')) return true
        if (e.scrollWidth > e.clientWidth + 4 && /auto|scroll/.test(getComputedStyle(e).overflowX)) return true
      }
      return false
    }
    const movers = () => [...document.querySelectorAll<HTMLElement>('.app > main, .app > header')]
    const paint = (x: number, anim: boolean) => movers().forEach(m => { m.style.transition = anim ? 'transform .2s ease-out' : 'none'; m.style.transform = x ? `translateX(${x}px)` : '' })
    const reset = (anim: boolean) => {
      paint(0, anim); placeInd(cur, true)
      if (anim) setTimeout(() => movers().forEach(m => { m.style.transition = '' }), 220)
    }
    const ts = (e: TouchEvent) => {
      st = ''; if (e.touches.length !== 1) return
      const t = e.touches[0]; if (blocked(e.target as Element)) return
      // 화면 끝에서 시작하면 브라우저가 화면을 통째로 넘기지 않게 막아요 (버튼은 그대로 눌러져요)
      if ((t.clientX < 22 || t.clientX > innerWidth - 22) && e.cancelable && !(e.target as Element).closest('button,a,label,[role="button"]')) e.preventDefault()
      x0 = t.clientX; y0 = t.clientY; t0 = Date.now(); st = 'wait'
    }
    const tm = (e: TouchEvent) => {
      if (!st) return
      if (e.touches.length !== 1 || (e.defaultPrevented && st === 'wait')) { if (st === 'h') reset(true); st = ''; return }   // 형광펜 칠하는 중
      const t = e.touches[0]; dx = t.clientX - x0; const dy = t.clientY - y0
      if (st === 'wait') {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return
        // 끄는 방향으로 정해요: 왼쪽으로 끌면 다음 탭, 오른쪽으로 끌면 앞 탭 (그쪽에 탭이 있을 때만)
        dir = dx < 0 ? 1 : -1
        if (Math.abs(dx) >= 12 && Math.abs(dx) > Math.abs(dy) * 0.5 && cur + dir >= 0 && cur + dir < TAB_ORDER.length && !getSelection()?.toString()) st = 'h'   // 비스듬히 밀어도 돼요
        else if (Math.abs(dy) < 40 && Math.abs(dx) < 12) return   // 아직 정하지 않고 더 지켜봐요
        else { st = ''; return }
      }
      if (e.cancelable) e.preventDefault()
      const d = dir < 0 ? Math.max(0, dx) : Math.min(0, dx)
      paint(d, false); placeInd(cur + dir * Math.min(1, Math.abs(d) / (innerWidth * 0.55)), false)
    }
    const te = () => {
      if (st !== 'h') { st = ''; return }
      st = ''
      const dist = Math.max(0, dir < 0 ? dx : -dx), v = dist / Math.max(1, Date.now() - t0)   // 끌다가 반대로 되돌아오면 넘기지 않아요
      if (dist > innerWidth * 0.22 || (v > 0.35 && dist > 40)) {
        movers().forEach(m => { m.style.transition = ''; m.style.transform = '' })
        setSwDir(dir > 0 ? 'l' : 'r'); setSheet(TAB_ORDER[cur + dir])
        if (TAB_ORDER[cur + dir] !== null) window.scrollTo(0, 0)
      } else reset(true)
    }
    const tc = () => { if (st === 'h') reset(true); st = '' }
    document.addEventListener('touchstart', ts, { passive: false }); document.addEventListener('touchmove', tm, { passive: false })
    document.addEventListener('touchend', te); document.addEventListener('touchcancel', tc)
    return () => {
      document.removeEventListener('touchstart', ts); document.removeEventListener('touchmove', tm)
      document.removeEventListener('touchend', te); document.removeEventListener('touchcancel', tc)
    }
  }, [wide, tv, sheet, menuH, tdOn, colOn])
  useEffect(() => { if (!swDir) return; const t = setTimeout(() => setSwDir(''), 300); return () => clearTimeout(t) }, [swDir, sheet])
  // 이어서 하기: 읽기·듣기·필사·낭독마다 지난번에 멈춘 곳을 따로 기억해요 (기록에서 찾아요)
  type Resume = { mode: Mode; b: number; c: number; v: number; t: number; nb: number; nc: number; nv: number }
  const [resume, setResume] = useState<Resume | null>(null)
  const offered = useRef(new Set<Mode>())
  const prevPlace = useRef<Partial<Record<Mode, { b: number; c: number; v: number; t: number }>>>({})
  useEffect(() => { setResume(r => r && r.nb === pos.b && r.nc === pos.c ? r : null) }, [pos.b, pos.c])
  // 아래로 읽어 내려가면 위쪽 영역을 숨기고, 조금이라도 위로 올리면 다시 보여줌
  const [hideHead, setHideHead] = useState(false)
  // 처음 화면: 휴대폰은 설치 → 로그인 → 사용법. PC는 로그인 → 사용법
  const auth = useSync()
  const [browse, setBrowseState] = useState(() => { try { return sessionStorage.getItem('md.browse') === '1' } catch { return false } })
  const setBrowse = () => { try { sessionStorage.setItem('md.browse', '1') } catch { /* */ } setBrowseState(true) }
  const [tutOn, setTutOn] = useState(false)
  const startTutorial = () => { setSheet(null); setLeft(null); setModeState('read'); saveSettings({ mode: 'read' }); setTutOn(true); window.scrollTo(0, 0) }
  const gate = cloudReady && auth.ready && !auth.session && !browse ? (isMobile && !isStandalone() ? 'install' : 'auth') : null
  useEffect(() => {
    let last = scrollY, acc = 0
    const f = () => {
      const y = scrollY, d = y - last; last = y
      if (y < 60) { acc = 0; setHideHead(false); return }
      acc = (acc > 0) === (d > 0) ? acc + d : d
      if (acc > 24) setHideHead(true); else if (acc < -12) setHideHead(false)
    }
    addEventListener('scroll', f, { passive: true }); return () => removeEventListener('scroll', f)
  }, [])
  useEffect(() => { applyFont(s.readFont) }, [s.readFont])
  useEffect(() => { applyTheme(s.theme); if (s.theme !== 'auto') return; const q = matchMedia('(prefers-color-scheme: dark)'); const f = () => applyTheme('auto'); q.addEventListener('change', f); return () => q.removeEventListener('change', f) }, [s.theme])
  const toast = useCallback((m: string) => { setToast(m); clearTimeout(toastT.current); toastT.current = window.setTimeout(() => setToast(null), 1800) }, [])
  usePinchFont(settings().fontSize, setLiveFs, !tv)
  useEffect(() => { const q = matchMedia('(min-width:1100px)'); const f = () => setWide(q.matches); q.addEventListener('change', f); return () => q.removeEventListener('change', f) }, [])

  // load chapter text + audio timings
  useEffect(() => {
    let alive = true
    setLoadErr(false)
    // 음성 시간표는 본문과 따로 받아요 (못 받아도 본문은 보여요)
    loadTimings(pos.b).then(t => { if (alive) { tmFor.current = pos.b + ':' + pos.c; setTm(t[pos.c - 1]) } }, () => { if (alive) setTm(null) })
    loadBook(pos.b).then(bk => {
      if (!alive) return
      const nc = makeChapter(bk, pos.c)
      // 본문이 화면에 다 그려진 뒤에 스크롤해요 (긴 장은 그리는 데 시간이 걸려서)
      afterRender.current = () => {
        const pm = pendingMenu.current
        if (pm) { pendingMenu.current = null; scrollTo.current = null; showMenuFor(pm) }
        else if (tdVno.current !== null) { const i = idxOf(nc.verses, tdVno.current); tdVno.current = null; scrollTo.current = null; document.getElementById('v' + i)?.scrollIntoView({ block: 'center' }) }
        else if (scrollTo.current !== null) { document.getElementById('v' + scrollTo.current)?.scrollIntoView({ block: 'center' }); scrollTo.current = null }
        else {
          // 이어 읽기: 체크하면서 읽던 장이면 읽던 절로
          const st = settings(), rd = getRD(nc.b, nc.c)
          const el = st.mode === 'read' && st.checkRead && rd.cur > 0 ? document.getElementById('v' + rd.cur) : null
          if (el) el.scrollIntoView({ block: 'center' }); else if (scrollY > 0) window.scrollTo(0, 0)
        }
      }
      setCh(nc)
    }, () => {
      if (!alive) return
      const cur = chRef.current   // 이미 보던 장이 있으면 그대로 두고 알려 줘요
      if (cur) { toast('인터넷 연결을 확인해 주세요. 그 장을 불러오지 못했어요'); setPos({ b: cur.b, c: cur.c }) } else setLoadErr(true)
    })
    saveSettings({ pos }); endLive()
    return () => { alive = false }
  }, [pos.b, pos.c, retry])
  // 모아보기에서 항목을 누르면: 그 구절로 가서 사전·컬러·메모·복사·삭제 메뉴를 띄움
  function showMenuFor(h: HLItem) {
    requestAnimationFrame(() => {
      const el = [...document.querySelectorAll(`.hl[data-h="${h.id}"]`)].find(e => (e as HTMLElement).offsetParent) as HTMLElement | undefined
      el?.scrollIntoView({ block: 'center' })
      requestAnimationFrame(() => setMenuH(h))
    })
  }
  // 본문에서 보기: 그 구절로 가서 잠깐 반짝임
  const goFlash = (b: number, c: number, v: number) => {
    if (mode === 'listen' && !withRead) setMode('read')
    go(b, c, v)
    setTimeout(() => { const el = document.getElementById('v' + v); el?.classList.add('flash'); setTimeout(() => el?.classList.remove('flash'), 1600) }, 450)
  }
  // 검색 결과: 읽기로 가서 그 절을 반짝
  const goSearch = (b: number, c: number, v: number) => { if (mode === 'pilsa' || mode === 'recite') setMode('read'); goFlash(b, c, v) }
  const go = useCallback((b: number, c: number, v?: number) => { setSheet(null); setMenuH(null); scrollTo.current = v ?? null; if (b === pos.b && c === pos.c) { if (v !== undefined) document.getElementById('v' + v)?.scrollIntoView({ block: 'center', behavior: 'smooth' }) } else setPos({ b, c }) }, [pos])

  const setTv = (on: boolean) => {
    setTvState(on); lsSet('md.tv', on ? '1' : ''); setLiveFs(null)
    const d = document as Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => void }, el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void }
    try {
      if (on) { if (el.requestFullscreen) el.requestFullscreen().catch(() => {}); else el.webkitRequestFullscreen?.() }
      else if (d.fullscreenElement) d.exitFullscreen().catch(() => {}); else if (d.webkitFullscreenElement) d.webkitExitFullscreen?.()
    } catch { /* 전체 화면이 안 되는 기기 */ }
    window.scrollTo(0, 0)
  }
  useEffect(() => {
    document.documentElement.classList.toggle('tvmode', tv)
    if (!tv) { applyTheme(settings().theme); return }
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#3f5e4d')
    setSheet(null); setLeft(null); setMenuH(null); setResume(null)
    if (settings().mode !== 'read' && settings().mode !== 'listen') setMode('read')
    // 마우스를 3초 안 움직이면 화살표를 숨겨요
    const root = document.documentElement; let t = 0
    const mv = () => { root.classList.remove('nocur'); clearTimeout(t); t = window.setTimeout(() => root.classList.add('nocur'), 3000) }
    mv(); addEventListener('pointermove', mv)
    const fsOn = (e: Event) => {
      if ((e.target as Element | null)?.closest?.('.tvx')) return
      const d = document as Document & { webkitFullscreenElement?: Element }, el = root as HTMLElement & { webkitRequestFullscreen?: () => void }
      if (d.fullscreenElement || d.webkitFullscreenElement) return
      try { if (el.requestFullscreen) el.requestFullscreen().catch(() => {}); else el.webkitRequestFullscreen?.() } catch { /* */ }
    }
    addEventListener('pointerdown', fsOn, true); addEventListener('keydown', fsOn, true)
    return () => { removeEventListener('pointerdown', fsOn, true); removeEventListener('keydown', fsOn, true); removeEventListener('pointermove', mv); clearTimeout(t); root.classList.remove('nocur') }
  }, [tv])   // eslint-disable-line react-hooks/exhaustive-deps
  const setMode = (m: Mode) => { setResume(null); if (m === 'listen') tut('mode:listen'); if (m === 'pilsa') tut('mode:pilsa'); if (m === 'recite') tut('mode:recite'); setMenuH(null); setModeState(m); saveSettings({ mode: m }); endLive(); if (m !== 'listen') au.current.pause(); if (review && !((m === 'read' && review.kind === 'read') || (m === 'pilsa' && review.kind === 'pilsa'))) setReview(null) }

  // ---------- audio ----------
  const [player] = useState(() => new Audio()), au = useRef<HTMLAudioElement>(player)   // 재생기는 앱에서 하나만
  const [playing, setPlaying] = useState(-1)
  const [paused, setPaused] = useState(true)
  const getting = useSyncExternalStore(onAllAudio, allAudioOn)
  useAwake(tv || !paused || getting)   // 듣는 동안(과 TV 모드, 음성 전체를 받는 동안)은 화면이 저절로 꺼지지 않아요
  const [withRead, setWithRead] = useState(s.withRead)
  const [speed, setSpeed] = useState(s.speed)
  const [sleepAt, setSleepAt] = useState(0)
  const [, tick] = useState(0)   // 수면 타이머 남은 분 표시를 가끔 새로 고침
  useEffect(() => { if (!sleepAt) return; const i = setInterval(() => tick(n => n + 1), 20000); return () => clearInterval(i) }, [sleepAt])
  const autoplay = useRef(false)
  // 이어 듣기: 그 장의 음성과 시간표가 준비되면 정한 절로 옮겨요
  const tmFor = useRef(''), tmRef = useRef<Timing | null>(null); tmRef.current = tm
  const pendingSeek = useRef<{ k: string; v: number } | null>(null)
  const applySeek = () => {
    const p = pendingSeek.current, a = au.current, t = tmRef.current
    if (!p || a.dataset.k !== p.k || tmFor.current !== p.k || !t || a.readyState < 1) return
    pendingSeek.current = null; a.currentTime = t.s[p.v] ?? 0; setPlaying(p.v)
    document.getElementById('v' + p.v)?.scrollIntoView({ block: 'center' })
  }
  useEffect(applySeek, [tm])
  // 화면이 꺼져 있어도 다음 장으로 끊기지 않게: 듣는 동안 다음 장을 미리 받아 두고(nextA), 끝나는 그 자리에서 바로 이어 틀어요.
  // (소리가 잠깐이라도 끊기면 휴대폰이 앱을 재워서 듣기가 멈춰요)
  const speedRef = useRef(speed); speedRef.current = speed
  const nextA = useRef<{ k: string; src: string } | null>(null), prepAt = useRef({ k: '', t: 0 }), handed = useRef('')
  const setSrc = (k: string, src: string) => {
    const a = au.current, old = a.src
    a.preload = 'metadata'; a.dataset.k = k; a.src = src; a.playbackRate = speedRef.current
    if (old !== src) dropAudio(old)
    a.addEventListener('loadedmetadata', applySeek, { once: true })
  }
  useEffect(() => {
    // 저장된 장이면 휴대폰 안의 파일로, 아니면 인터넷으로 (처음 재생할 때 통째로 받아 저장해요)
    const a = au.current, k = pos.b + ':' + pos.c, url = audioUrl(pos.b, pos.c), h = handed.current; let alive = true
    setPlaying(-1)   // 새 장 본문이 먼저 그려져도 앞 장의 절 번호를 쓰지 않게 바로 비워요
    handed.current = ''
    if (h === k && a.dataset.k === k) { autoplay.current = false; return }   // 앞 장이 끝나면서 이미 이어 틀었어요
    const start = (src: string) => {
      if (!alive) { dropAudio(src); return }
      setSrc(k, src); setPlaying(-1)
      if (autoplay.current) { autoplay.current = false; a.play().catch(() => {}) }
      else { busy.audio = false; setPaused(true) }   // 장을 바꾸면 음성은 멈춘 상태 (재생 버튼 모양도 맞춰요)
    }
    cachedAudio(url).then(src => start(src || url), () => start(url))
    return () => { alive = false }
  }, [pos.b, pos.c])
  useEffect(() => {
    const a = au.current, cur = pos.b + ':' + pos.c
    /** 이 장이 끝나면 이어질 장 (통독 중에는 그날 범위 안에서만) */
    const upNext = (): [number, number] | null => { const tn = tdNav.current; return tn ? tn.next && [tn.next.b, tn.next.c] : nextChapter(pos.b, pos.c) }
    const prep = () => {
      const n = upNext(), k = n?.join(':'), now = Date.now(); if (!n || !k || k === cur || nextA.current?.k === k || (prepAt.current.k === k && now - prepAt.current.t < 30000)) return
      prepAt.current = { k, t: now }
      const url = audioUrl(n[0], n[1])
      loadBook(n[0]).catch(() => {}); loadTimings(n[0]).catch(() => {})
      keepAudio(audioUrl(pos.b, pos.c)).then(() => keepAudio(url)).then(() => cachedAudio(url)).then(src => {
        if (!src) return
        if (prepAt.current.k !== k || nextA.current?.k === k || a.dataset.k === k) { dropAudio(src); return }
        dropAudio(nextA.current?.src); nextA.current = { k, src }
        const n2 = tdNav.current ? null : nextChapter(n[0], n[1]); if (n2) keepAudio(audioUrl(n2[0], n2[1]))   // 그다음 장도 저장해 둬요
      })
    }
    const tu = () => {
      if (!tm || tmFor.current !== cur || a.dataset.k !== cur) return   // 다음 장 시간표를 받는 중이면 앞 장 시간표로 기록하지 않아요
      if (!a.paused) prep()
      let i = -1; for (let k = 0; k < tm.s.length; k++) if (tm.s[k] <= a.currentTime + 0.05) i = k
      setPlaying(i)
      const tn = tdNav.current
      if (tn && !a.paused && i > tn.toIdx) { a.pause(); en(); return }   // 통독: 그날 범위의 끝 절을 다 들었어요
      if (!a.paused && i >= 0) track('listen', pos.b, pos.c, i)
      if (sleepAt && Date.now() >= sleepAt) { a.pause(); setSleepAt(0); toast('수면 타이머로 멈췄어요') }
    }
    const pl = () => { busy.audio = true; setPaused(false); if (!a.src.startsWith('blob:')) keepAudio(audioUrl(pos.b, pos.c)); prep() }, pa = () => { busy.audio = false; setPaused(true) }
    const en = () => {
      const n = upNext(), k = n?.join(':')
      if (n && k && k !== cur) {   // 화면을 그리기 전에 소리부터 이어요
        const r = nextA.current?.k === k ? nextA.current.src : audioUrl(n[0], n[1])
        if (nextA.current?.k === k) nextA.current = null
        setSrc(k, r); handed.current = k; a.play().catch(() => {})
      }
      const tn = tdNav.current   // 통독 중: 그날 범위 안에서만 다음 장으로, 끝나면 멈추고 완료를 물어요
      if (tn) { if (tn.next) goPieceRef.current(tn.next, true); else { a.pause(); setTdAsk('heard') } return }
      if (n) { autoplay.current = true; setPos({ b: n[0], c: n[1] }) } else toast('요한계시록까지 다 들었어요') }
    /** 듣는 중에 인터넷이 끊기면: 저장해 둔 파일로 듣던 자리부터 이어요 */
    const recover = (fail: () => void) => {
      const k = a.dataset.k, t = a.currentTime, on = !a.paused, [b, c] = (k || '').split(':').map(Number)
      if (!b || a.src.startsWith('blob:')) { fail(); return }
      cachedAudio(audioUrl(b, c)).then(src => {
        if (!src) { fail(); return }
        if (a.dataset.k !== k || a.src.startsWith('blob:')) { dropAudio(src); return }
        setSrc(k!, src); if (t > 0) a.addEventListener('loadedmetadata', () => { a.currentTime = t }, { once: true })
        if (on) a.play().catch(() => {})
      })
    }
    const er = () => recover(() => { if (mode === 'listen') toast('이 장의 음성을 불러오지 못했어요') })
    const wa = () => { if (a.currentTime > 0 && !a.paused && !a.seeking) recover(() => {}) }
    a.addEventListener('timeupdate', tu); a.addEventListener('play', pl); a.addEventListener('pause', pa); a.addEventListener('ended', en); a.addEventListener('error', er); a.addEventListener('waiting', wa)
    return () => { a.removeEventListener('timeupdate', tu); a.removeEventListener('play', pl); a.removeEventListener('pause', pa); a.removeEventListener('ended', en); a.removeEventListener('error', er); a.removeEventListener('waiting', wa) }
  }, [tm, pos, sleepAt, mode, toast])
  useEffect(() => {
    try {
      if (!('mediaSession' in navigator) || !ch) return
      const ms = navigator.mediaSession
      ms.metadata = new MediaMetadata({ title: `${ch.name} ${ch.c}${unit(ch.b)}${ch.verses[playing] ? ` ${ch.verses[playing][0]}절` : ''}`, artist: '개역한글 · 학장교회성경읽기' })
      ms.setActionHandler('play', () => au.current.play()); ms.setActionHandler('pause', () => au.current.pause())
      ms.setActionHandler('previoustrack', () => seekVerse(playing - 1)); ms.setActionHandler('nexttrack', () => seekVerse(playing + 1))
    } catch { /* */ }
  }, [ch, playing])
  const seekVerse = (i: number) => { if (!tm) return; i = Math.max(0, Math.min(tm.s.length - 1, i)); au.current.currentTime = tm.s[i]; setPlaying(i); if (withRead) document.getElementById('v' + i)?.scrollIntoView({ block: 'center', behavior: 'smooth' }) }
  const togglePlay = () => { const a = au.current; if (a.paused) a.play().catch(() => toast('재생 버튼을 한 번 더 눌러 주세요')); else a.pause() }
  // PC 단축키: ← → 이전·다음 장, 듣기에서 스페이스 = 재생/멈춤 (글 쓰는 칸에서는 안 함)
  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {})
  keyRef.current = e => {
    const t = e.target as HTMLElement
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || t.closest('input,textarea,select,[contenteditable="true"]') || !ch || sheet || menuH) return
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const t2 = e.key === 'ArrowRight' ? nextChapter(ch.b, ch.c) : prevChapter(ch.b, ch.c)
      if (t2 && mode !== 'pilsa') { e.preventDefault(); go(t2[0], t2[1]) }
    } else if (e.key === ' ' && mode === 'listen') { e.preventDefault(); togglePlay() }
  }
  useEffect(() => { const f = (e: KeyboardEvent) => keyRef.current(e); addEventListener('keydown', f); return () => removeEventListener('keydown', f) }, [])

  // ---------- review (기록 → 다시 읽기 / 필사로 확인) ----------
  const reviewDone = useMemo(() => {
    if (!review) return 0
    const got = new Set<number>()
    logs().filter(l => l.reviewOf === review.log.id && l.mode === review.kind && l.start >= review.since).forEach(l => l.verses.forEach(v => review.set.has(v) && got.add(v)))
    return got.size
  }, [review, ver])
  useEffect(() => {
    if (!review) return
    const l = logs().find(x => x.id === review.log.id)
    if (l && !(l.reviewed || {})[review.kind] && reviewDone >= Math.ceil(review.set.size * 0.9)) { markReviewed(l.id, review.kind); toast(review.kind === 'read' ? '다시 읽기를 마쳤어요 · 복습 완료' : '필사로 확인을 마쳤어요 · 복습 완료') }
  }, [reviewDone])
  const startReview = (l: LogItem, kind: 'read' | 'pilsa') => {
    setSheet(null); endLive()
    setReview({ log: l, kind, set: new Set(l.verses), since: Date.now() })
    setModeState(kind); saveSettings({ mode: kind }); au.current.pause()
    scrollTo.current = l.verses[0]
    if (l.b !== pos.b || l.c !== pos.c) setPos({ b: l.b, c: l.c }); else if (kind === 'read') setTimeout(() => document.getElementById('v' + l.verses[0])?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 50)
  }
  const reviewHere = review && ch && review.log.b === ch.b && review.log.c === ch.c ? review : null
  const reviewBar = reviewHere && (
    <div className="rvbar" style={{ ['--mc' as any]: `var(--m-${review!.log.mode})` }}>
      <div className="rt">{MODE[review!.log.mode].i} {dayLabel(review!.log.start)} {hm(review!.log.start)}에 {MODE[review!.log.mode].p} 부분 · {logRef(review!.log)}</div>
      <div className="rs">{review!.kind === 'read' ? '다시 읽기' : '필사로 확인'} {reviewDone} / {review!.set.size}절{(logs().find(x => x.id === review!.log.id)?.reviewed || {})[review!.kind] ? ' · 복습 완료 ✓' : ''}</div>
      <div className="rb">{review!.kind === 'read' ? <button className="btn" onClick={() => startReview(review!.log, 'pilsa')}>필사로 확인</button> : <button className="btn" onClick={() => startReview(review!.log, 'read')}>다시 읽기</button>}
        <button className="btn ghost" onClick={() => setReview(null)}>끝내기</button></div>
    </div>)

  useEffect(() => {
    if (!ch || tutOn || review || !s.askResume || offered.current.has(mode)) return
    const L = lastPlace(mode); if (!L) return   // 기록이 아직 없으면(다른 기기에서 받아 오는 중일 수도) 다음에 다시
    offered.current.add(mode); prevPlace.current[mode] = L
    let nb = L.b, nc = L.c, nv = L.v + 1
    if (nv >= (VCOUNT[L.b - 1]?.[L.c - 1] || 0)) { const n = nextChapter(L.b, L.c); if (!n) return; nb = n[0]; nc = n[1]; nv = 0 }   // 그 장을 끝까지 했으면 다음 장 처음부터
    if (nb === pos.b && nc === pos.c && nv === 0) return
    setResume({ mode, ...L, nb, nc, nv })
  }, [mode, !!ch, tutOn, review, ver, s.askResume])
  useEffect(() => { if (!s.askResume) setResume(null) }, [s.askResume])
  const acceptResume = () => {
    const r = resume; if (!r) return
    setResume(null)
    if (r.mode === 'listen') {
      if (r.nb === pos.b && r.nc === pos.c) { seekVerse(r.nv); au.current.play().catch(() => toast('재생 버튼을 눌러 주세요')) }
      else { pendingSeek.current = { k: r.nb + ':' + r.nc, v: r.nv }; autoplay.current = true; go(r.nb, r.nc, r.nv) }
    } else go(r.nb, r.nc, r.nv)
  }

  // ---------- 통독: 그날 범위를 기존 읽기·듣기 화면으로 ----------
  function goPiece(x: Piece, play: boolean) {
    const k = x.b + ':' + x.c
    if (play) {
      autoplay.current = true
      if (x.from) verseIdx(x, x.from).then(i => { pendingSeek.current = { k, v: i }; applySeek() }, () => {})
    }
    setSheet(null); setMenuH(null); scrollTo.current = null
    if (x.b === pos.b && x.c === pos.c) {
      const c = chRef.current
      if (c && x.from) document.getElementById('v' + idxOf(c.verses, x.from))?.scrollIntoView({ block: 'center' }); else window.scrollTo(0, 0)
      if (play) { autoplay.current = false; if (!x.from) au.current.currentTime = 0; au.current.play().catch(() => {}) }
    } else { tdVno.current = x.from; setPos({ b: x.b, c: x.c }) }
  }
  goPieceRef.current = goPiece
  /** 통독 범위 열기 (keep: 필사 중에 다른 날로 넘어가면 필사 그대로) */
  function openTd(o: TdOpen, keep?: Mode) {
    const ps = pieces(o.plan.days[o.day - 1]); if (!ps.length) return
    setTdState({ plan: o.plan, runId: o.run.id, day: o.day }); setTdAsk(null); setReview(null); setResume(null)
    const m: Mode = o.listen ? 'listen' : keep === 'pilsa' || keep === 'listen' ? keep : 'read'
    if (mode !== m) setMode(m); else if (!o.listen) au.current.pause()
    goPiece(ps[0], o.listen)
  }
  /** 그날 완료. 창에서 눌렀으면 창이 '다음 할 일'로 바뀌어요 */
  function markTd(fromAsk = false) {
    const t = td, r = t && runsOf(t.plan.id).find(x => x.id === t.runId); if (!t || !r) return
    if (setDone(t.plan, r, t.day, true, seoulToday())) { setTdAsk(null); setTdState(null); setTdFocus({ planId: t.plan.id, celebrate: r.id }); open('tongdok') }
    else if (fromAsk && mode === 'listen' && !withRead) setTdAsk('done')   // 듣기만 할 때는 장 끝 카드가 없어서 창에서 다음 할 일을 보여 줘요
    else { setTdAsk(null); toast(`${t.day}일차 완료 ✓`); if (fromAsk) setTimeout(() => document.querySelector('.tddone')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 80) }
  }

  if (!ch) return <div className="loading">{loadErr
    ? <div className="lderr"><b>본문을 불러오지 못했어요</b><span>인터넷 연결을 확인해 주세요</span><button className="btn" onClick={() => setRetry(r => r + 1)}>다시 시도</button></div>
    : '학장교회성경읽기'}</div>
  const listening = mode === 'listen'
  const pm = prevPlace.current[mode]
  const lastMark = pm && pm.b === ch.b && pm.c === ch.c && (mode === 'read' || mode === 'listen')
    ? { vi: pm.v, label: `여기까지 ${DONE[mode]} · ${dayLabel(pm.t)} ${hm(pm.t)}` } : null
  const page = !wide && typeof sheet === 'string' && sheet in PAGE_TITLE
  const showRead = mode === 'read' || (listening && withRead)
  const tdRun = td ? runsOf(td.plan.id).find(r => r.id === td.runId) ?? null : null
  const tdDay = td ? td.plan.days[td.day - 1] : null
  const tdPs = td ? pieces(tdDay!) : []
  const tdIdx = td && tdRun ? tdPs.findIndex(x => x.b === ch.b && x.c === ch.c) : -1
  const inTd = tdIdx >= 0 && (mode === 'read' || mode === 'listen' || mode === 'pilsa')
  const tdPiece = inTd ? tdPs[tdIdx] : null
  const tdDone = !!(td && tdRun && doneOf(tdRun.id).has(td.day))
  const tdV = td && tdRun ? tdView(td.plan, tdRun, doneOf(tdRun.id), seoulToday()) : null
  const tdNext = tdDone && tdV ? nextUp(tdV, td!.day) : null
  const goTdNext = () => { if (td && tdRun && tdNext) openTd({ plan: td.plan, run: tdRun, day: tdNext.day, listen: mode === 'listen' }, mode) }
  tdNav.current = tdPiece ? { next: tdPs[tdIdx + 1] ?? null, toIdx: tdPiece.to !== null ? idxOf(ch.verses, tdPiece.to) : Infinity } : null
  const prev = inTd ? (tdIdx > 0 ? [tdPs[tdIdx - 1].b, tdPs[tdIdx - 1].c] as [number, number] : null) : prevChapter(ch.b, ch.c)
  const next = inTd ? (tdIdx < tdPs.length - 1 ? [tdPs[tdIdx + 1].b, tdPs[tdIdx + 1].c] as [number, number] : null) : nextChapter(ch.b, ch.c)
  let chkAll = false
  if (inTd && !next && !tdDone && mode === 'read' && s.checkRead && !reviewHere && tdPiece) {
    const rd = getRD(ch.b, ch.c), f = tdPiece.from ?? 1, t = tdPiece.to ?? Infinity
    chkAll = ch.verses.every((vv, vi) => isNoVerse(ch, vi) || (vv[1] || vv[0]) < f || vv[0] > t || rd.v.includes(vi))
  }
  tdChkNow.current = inTd && !next && td ? { k: `${td.day}:${ch.b}:${ch.c}`, all: chkAll } : null
  /** 장 넘기기: 통독 중이면 그날 범위의 장으로 (범위 시작 절로 이동) */
  const goCh = (t: [number, number], play = false) => { const x = inTd ? tdPs.find(y => y.b === t[0] && y.c === t[1]) : null; if (x) goPiece(x, play); else { if (play) autoplay.current = true; go(t[0], t[1]) } }
  const moveTd = (d: number) => { if (td && tdRun) openTd({ plan: td.plan, run: tdRun, day: td.day + d, listen: mode === 'listen' && !au.current.paused }, mode) }
  const tdBar = td && tdRun && tdDay && (mode === 'read' || mode === 'listen' || mode === 'pilsa') && (
    <div className="tdnav" role="navigation" aria-label="통독">
      <button className="tdarrow" aria-label="전날 분량" disabled={td.day <= 1} onClick={() => moveTd(-1)}><IcLeft /></button>
      <button className="tdlabel" aria-label="통독 달력 열기" onClick={() => { setTdFocus({ planId: td.plan.id, day: td.day }); open('tongdok') }}>
        <small>{td.plan.title} · {td.day}일차 · {dateLabel(tdV!.dateOf(td.day), false)}{tdDone ? ' · ✓ 완료' : ''}</small>
        <b>{rangeText(tdDay)}<IcDown /></b>
      </button>
      <button className="tdarrow" aria-label="다음날 분량" disabled={td.day >= td.plan.length} onClick={() => moveTd(1)}><IcRight /></button>
      <button className="tdx" aria-label="통독 그만 보기" title="통독 그만 보기" onClick={() => { setTdState(null); setTdAsk(null) }}>✕</button>
      {inTd ? tdPs.length > 1 && <div className="tdstep">{tdIdx + 1} / {tdPs.length}{unit(ch.b)}{tdPiece && (tdPiece.from || tdPiece.to) ? ` · ${tdPiece.from ?? 1}~${tdPiece.to ?? '끝'}절` : ''}</div>
        : <button className="tdreturn" onClick={() => goPiece(tdPs[0], false)}>통독 범위로 돌아가기 ›</button>}
    </div>)
  // 그날 마지막 장 끝: 완료 버튼, 완료했으면 다음 할 일 하나
  const tdEnd = td && tdDay && (tdDone
    ? <div className="tddone"><b>✓ {td.day}일차 완료</b>{tdNext && <div className="row"><button className="btn" onClick={goTdNext}>{nextLabel(tdV!, tdNext)}</button></div>}</div>
    : <button className="nextbtn tdfin" onClick={() => markTd()}><span><small>{td.day}일차 · {rangeText(tdDay)}</small>{mode === 'pilsa' ? '다 썼어요' : '다 읽었어요'}</span><b aria-hidden="true">✓</b></button>)
  // 성경 화면 위 '오늘 통독' 줄: 진행 중인 통독의 오늘 분량을 아직 안 했으면 (✕로 그날은 숨겨요)
  const today = seoulToday()
  const tdToday = tdOn && !td && tdPlans && tdHide !== today && (mode === 'read' || mode === 'listen') && !reviewHere
    ? liveViews(tdPlans, today).map(v => ({ v, day: todayDay(v) })).find(x => x.day > 0 && !x.v.done.has(x.day)) : null
  const tdTodayBar = tdToday && (
    <div className="tdtodaybar">
      <button className="tdgo" onClick={() => openTd({ plan: tdToday.v.plan, run: tdToday.v.run, day: tdToday.day, listen: listening })}>
        <small>{tdToday.day === tdToday.v.today ? '오늘 통독' : `통독 ${tdToday.day}일차`} · {tdToday.v.plan.title}</small>
        <b>{rangeText(tdToday.v.plan.days[tdToday.day - 1])}</b>
        <span className="go">{listening ? '듣기' : '읽기'} ›</span>
      </button>
      <button className="tdx" aria-label="오늘은 숨기기" title="오늘은 숨기기" onClick={() => { setTdHide(today); lsSet('md.tdHide', today) }}>✕</button>
    </div>)
  const fs = { ['--fs' as any]: tv ? `max(calc(${liveFs ?? tvSize} * min(0.1vw, 0.178vh)), ${((liveFs ?? tvSize) * 0.7).toFixed(1)}px)` : (liveFs ?? s.fontSize) + 'px' }
  const palette = s.palette
  const pcKey = pc < 0 ? null : palette[pc]?.key ?? null
  const penKey = mode === 'pilsa' ? pcKey : s.lastColor
  const hasTab = matchMedia('(hover:hover)').matches
  function cyclePen(d: number) {
    if (mode === 'pilsa') {
      const m = palette.length + 1, np = ((pc + 1 + d) % m + m) % m - 1; setPc(np)
      const k = np < 0 ? null : palette[np].key; toast(k ? `지금부터 ${pal(k).name}` : '형광펜 끔')
      requestAnimationFrame(() => (document.getElementById('pIn') as HTMLTextAreaElement | null)?.focus({ preventScroll: true }))
    } else {
      const i = palette.findIndex(p => p.key === s.lastColor), nk = palette[(i + 1) % palette.length].key
      saveSettings({ lastColor: nk }); toast(`기본 형광펜: ${pal(nk).name}`)
    }
  }

  return (<div className={'app' + (listening ? ' listening' : '') + (wide ? (left ? ' left-open' : ' left-rail') : '')} style={fs}>
    {!page && tv && <header className="tvhead"><div className="bar">
      <div className="booksel" role="group" aria-label="책과 장 고르기">
        <button className="bk" onClick={() => { setPickBook(undefined); open('books') }}><IcBook size={18} /><b>{ch.name}</b><IcDown /></button>
        <button className="cp" onClick={() => { setPickBook(ch.b); open('books') }}>{ch.c}{unit(ch.b)}<IcDown /></button>
      </div>
      <div className="seg" role="tablist" aria-label="모드">
        {(['read', 'listen'] as Mode[]).map(m => <button key={m} role="tab" aria-selected={mode === m} onClick={() => setMode(m)}>{MODE[m].tab}</button>)}
      </div>
      <FontButton size={tvSize} min={14} max={90} presets={[{ t: 'TV (멀리서)', z: 28 }, { t: '노트북 (가까이)', z: 22 }]} onLive={setLiveFs} onSave={z => { setTvSize(z); lsSet('md.tvSize', String(z)) }} />
      <button className="pill tvx" onClick={() => setTv(false)}>TV 모드 끝내기</button>
    </div></header>}
    {!page && !tv && <header className={hideHead && !menuH ? 'hid' : ''}><div className="bar">
      <div className="booksel" role="group" aria-label="책과 장 고르기">
        <button className="bk" onClick={() => { setPickBook(undefined); open('books') }}><IcBook size={18} /><b>{ch.name}</b><IcDown /></button>
        <button className="cp" onClick={() => { setPickBook(ch.b); open('books') }}>{ch.c}{unit(ch.b)}<IcDown /></button>
      </div>
      <div className="pn">
        <button aria-label="이전 장" disabled={!prev} onClick={() => prev && goCh(prev, inTd && listening && !au.current.paused)}><IcLeft />이전</button>
        <button aria-label="다음 장" disabled={!next} onClick={() => next && goCh(next, inTd && listening && !au.current.paused)}>다음<IcRight /></button>
      </div>
    </div><div className="bar bar2">
      <div className="seg" role="tablist" aria-label="모드">
        {(['read', 'listen', 'pilsa', 'recite'] as Mode[]).map(m => <button key={m} role="tab" aria-selected={mode === m} onClick={() => setMode(m)}>{MODE[m].tab}</button>)}
      </div>
      <FontButton size={s.fontSize} onLive={setLiveFs} />
      <button className="pill srch" aria-label="말씀 검색" title="말씀 검색" onClick={() => open('search')}><IcSearch size={20} /></button>
      {mode === 'pilsa' && <button className="pill pen" data-none={mode === 'pilsa' && !pcKey ? '1' : '0'} onPointerDown={e => e.preventDefault()} onMouseDown={e => e.preventDefault()} onClick={() => cyclePen(1)}
        aria-label={mode === 'pilsa' ? '필사 형광펜 바꾸기 (Tab)' : '기본 형광펜 바꾸기'} title={mode === 'pilsa' ? 'Tab으로도 바꿀 수 있어요' : '꾹 눌러 칠할 때 쓰는 색'}>
        <span className="dot" style={penKey ? { background: `var(--dot-${penKey})` } : undefined} /><span className="penname">{penKey ? pal(penKey).name : '형광펜 없음'}</span>{hasTab && <kbd>Tab</kbd>}
      </button>}
    </div></header>}

    {!page && showRead && <main>
      {reviewHere?.kind === 'read' && reviewBar}
      {tdBar || (!tv && tdTodayBar)}
      {inTd && tdIdx > 0 && tdPs[tdIdx - 1].b !== ch.b && <div className="tdbook" role="note">여기부터 {ch.name}</div>}
      <ReadView range={tdPiece ? { from: tdPiece.from, to: tdPiece.to } : null} ch={ch} ver={ver} playing={playing} listening={listening} activeId={menuH?.id || null} mark={lastMark}
        review={reviewHere ? { set: reviewHere.set, mode: reviewHere.log.mode } : null}
        onTapHL={h => setMenuH(cur => cur?.id === h.id ? null : h)} onTapMemo={h => setSheet({ memo: h })} onSeekVerse={i => { seekVerse(i); if (au.current.paused) au.current.play().catch(() => {}) }}
        onSeen={vi => track('read', ch.b, ch.c, vi, reviewHere?.kind === 'read' ? reviewHere.log.id : undefined)} trackReading={mode === 'read' && (!!reviewHere || !s.checkRead || tv)} checking={mode === 'read' && !reviewHere && !tv}  /* 체크하면서 읽을 때는 체크한 절만 읽은 기록으로 */
        toast={toast} onCloseMenu={() => setMenuH(null)}
        onSwipe={!wide ? undefined : d => { const t = d === 'next' ? next : prev; if (t) { goCh(t); toast(`${BOOKS[t[0] - 1].name} ${t[1]}${unit(t[0])}`) } }} />
      <div className="endcard">
        <div className="endtitle">{ch.name} {ch.c}{unit(ch.b)} 끝</div>
        {inTd && !next && tdEnd}
        {next && <button className="nextbtn" onClick={() => goCh(next, listening && !au.current.paused)}>
          <span><small>다음 {unit(next[0]) === '편' ? '편' : '장'}</small>{BOOKS[next[0] - 1].name} {next[1]}{unit(next[0])}</span><IcRight size={22} /></button>}
        {prev && !tv && <button className="prevbtn" onClick={() => goCh(prev)}><IcLeft size={16} />이전: {BOOKS[prev[0] - 1].name} {prev[1]}{unit(prev[0])}</button>}
        {wide && <p className="hint2">본문을 옆으로 밀거나 키보드 ← → 로도 장을 넘길 수 있어요</p>}
      </div>
    </main>}

    {!page && listening && !withRead && tv && <main>{tdBar}<TvSlide a={au.current} ch={ch} starts={tm && tmFor.current === ch.b + ':' + ch.c ? tm.s : null} playing={playing} /></main>}
    {!page && listening && !withRead && !tv && <main>{tdBar || tdTodayBar}<div className="lcard">
      <div className="lref">{ch.name} {ch.c}{unit(ch.b)}</div>
      <div className="lnum">{!ch.verses[playing] ? '장 안내' : `${ch.verses[playing][0]}절`}</div>
      <p className="ltext">{!ch.verses[playing] ? `${ch.name} ${ch.c}${unit(ch.b)}` : ch.verses[playing][2]}</p>
      {playing + 1 < ch.verses.length && ch.verses[playing + 1] && <p className="lnext">다음 {ch.verses[playing + 1][0]}절 · {ch.verses[playing + 1][2]}</p>}
    </div></main>}

    {!page && mode === 'pilsa' && <main>
      {reviewHere?.kind === 'pilsa' && reviewBar}
      {tdBar}
      <PilsaView key={`${ch.b}:${ch.c}:${reviewHere?.since || 0}`} ch={ch} ver={ver} review={reviewHere?.kind === 'pilsa' ? { set: reviewHere.set, since: reviewHere.since, mode: reviewHere.log.mode } : null}
        onVerseDone={vi => { track('pilsa', ch.b, ch.c, vi, reviewHere?.kind === 'pilsa' ? reviewHere.log.id : undefined); const tn = tdNav.current; if (inTd && !next && !tdDone && tn && vi >= tn.toIdx) setTdAsk('pilsa') }} onTapHL={h => setMenuH(h)} toast={toast} pcKey={pcKey} onCycle={cyclePen}
        onChapterDone={() => { toast(`${ch.name} ${ch.c}${unit(ch.b)} 필사를 마쳤어요`); if (inTd && !next && !tdDone) setTdAsk('pilsa') }} />
      {!reviewHere && next && <div className="chnav"><span /><button className="btn ghost" onClick={() => goCh(next)}>{next[0] === ch.b ? '' : BOOKS[next[0] - 1].name + ' '}{next[1]}{unit(next[0])} 필사하기 ›</button></div>}
      {!reviewHere && inTd && !next && <div className="endcard">{tdEnd}</div>}
    </main>}

    {!page && mode === 'recite' && <main>
      <ReciteView key={`${ch.b}:${ch.c}`} ch={ch} ver={ver} toast={toast} onVerseDone={vi => track('recite', ch.b, ch.c, vi)}
        onChapterDone={() => toast(`${ch.name} ${ch.c}${unit(ch.b)} 낭독을 마쳤어요`)} />
      {next && <div className="chnav"><span /><button className="btn ghost" onClick={() => go(next[0], next[1])}>{next[0] === ch.b ? '' : BOOKS[next[0] - 1].name + ' '}{next[1]}{unit(next[0])} 낭독하기 ›</button></div>}
    </main>}

    {listening && <div id="player"><div className="pin">
      <div className="ptop">
        <div className="seg small" role="group" aria-label="듣기 방식">
          <button aria-pressed={!withRead} onClick={() => { setWithRead(false); saveSettings({ withRead: false }) }}>{tv ? '한 절씩' : '듣기만'}</button>
          <button aria-pressed={withRead} onClick={() => { setWithRead(true); saveSettings({ withRead: true }) }}>{tv ? '장 전체' : '읽기 같이'}</button>
        </div>
        {!tv && <PTime a={au.current} d={tm?.d || 0} />}
      </div>
      {tv ? <PLine a={au.current} d={tm?.d || 0} /> : <PSeek a={au.current} d={tm?.d || 0} />}
      <div className="pctl">
        <button className="pb" aria-label="재생 속도" onClick={() => { const n = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]; setSpeed(n); au.current.playbackRate = n; saveSettings({ speed: n }) }}>{speed.toFixed(1)}×</button>
        <button className="pb" aria-label="이전 절" onClick={() => seekVerse(playing >= 0 && tm && au.current.currentTime - tm.s[playing] < 2 ? playing - 1 : Math.max(playing, 0))}><svg viewBox="0 0 24 24"><path d="M6 5v14M19 5L9 12l10 7z" /></svg></button>
        <button className="pb main" aria-label={paused ? '재생' : '일시정지'} onClick={togglePlay}><svg viewBox="0 0 24 24">{paused ? <path d="M8 5l11 7-11 7z" /> : <path d="M6 5.5h3v13H6zM15 5.5h3v13h-3z" />}</svg></button>
        <button className="pb" aria-label="다음 절" onClick={() => seekVerse(playing + 1)}><svg viewBox="0 0 24 24"><path d="M18 5v14M5 5l10 7-10 7z" /></svg></button>
        <button className="pb" aria-label="수면 타이머" onClick={() => { const opts = [0, 10, 20, 30, 60]; const cur = sleepAt ? Math.round((sleepAt - Date.now()) / 6e4) : 0; const nx = opts[(opts.findIndex(m => m >= cur) + 1) % opts.length] || 0; setSleepAt(nx ? Date.now() + nx * 6e4 : 0); toast(nx ? `${nx}분 뒤에 멈춰요` : '수면 타이머를 껐어요') }}>{sleepAt ? `${Math.max(1, Math.round((sleepAt - Date.now()) / 6e4))}분` : '타이머'}</button>
      </div>
    </div></div>}

    {page && <main key={String(sheet)} className={'page' + (sheet === 'books' ? ' books' : '') + (swDir ? ' sw-' + swDir : '')}>
      <button className="back" onClick={() => setSheet(null)}><IcLeft />본문으로</button>
      {sheet !== 'books' && <h1 className="ptitle">{PAGE_TITLE[sheet as string]}</h1>}
      <InPanel.Provider value={true}>
        {sheet === 'books' && <BookPicker key={pickBook ?? 0} cur={pos} startBook={pickBook} onClose={() => setSheet(null)} onPick={(b, c) => go(b, c)} onGoVerse={goSearch} />}
        {sheet === 'search' && <BibleSearch focus onGo={goSearch} />}
        {sheet === 'memory' && <MemoryPage ver={ver} onGo={goSearch} openAccount={() => setSheet('account')} start={memWeek} onStarted={() => setMemWeek(false)} />}
        {sheet === 'tongdok' && tdOn && <Tongdok ver={ver} toast={toast} onOpen={openTd} focus={tdFocus} onFocusUsed={() => setTdFocus(null)} />}
        {sheet === 'log' && <LogSheet onClose={() => setSheet(null)} onOpen={l => startReview(l, 'read')} />}
        {sheet === 'collect' && colOn && <CollectPanel onGo={goFlash} ver={ver} toast={toast} />}
        {sheet === 'group' && <GroupSheet onClose={() => setSheet(null)} toast={toast} openAccount={() => setSheet('account')} />}
        {sheet === 'account' && <AccountSheet onClose={() => setSheet(null)} toast={toast} onTutorial={startTutorial} onTv={() => setTv(true)} />}
      </InPanel.Provider>
    </main>}

    {resume && !page && !menuH && <div className="resume" role="dialog" aria-label="이어서 하기" style={{ ['--mc' as any]: `var(--m-${resume.mode})` }}>
      <b>이전에 {MODE[resume.mode].p} 곳부터 {ASK[resume.mode]}?</b>
      <span className="rs1">{BOOKS[resume.b - 1].name} {resume.c}{unit(resume.b)} {resume.v + 1}절까지 {DONE[resume.mode]} · {dayLabel(resume.t)} {hm(resume.t)}</span>
      <span className="rs2">→ {resume.nb === resume.b && resume.nc === resume.c ? `${resume.nv + 1}절부터` : `${BOOKS[resume.nb - 1].name} ${resume.nc}${unit(resume.nb)} ${resume.nv ? resume.nv + 1 + '절부터' : '처음부터'}`}</span>
      <div className="row"><button className="btn ghost" onClick={() => setResume(null)}>아니요</button><button className="btn" onClick={acceptResume}>예, 이어서</button></div>
    </div>}
    {tdAsk && td && !page && <div className="resume" role="dialog" aria-label={`${td.day}일차 통독`} style={{ ['--mc' as any]: `var(--m-${mode})` }}>
      {tdAsk === 'done' || tdDone ? <>
        <b>✓ {td.day}일차 완료</b>
        <div className="row"><button className="btn ghost" onClick={() => setTdAsk(null)}>닫기</button>{tdNext && <button className="btn" onClick={goTdNext}>{nextLabel(tdV!, tdNext)}</button>}</div>
      </> : <>
        <b>{td.day}일차 분량을 다 {tdAsk === 'heard' ? '들었어요' : tdAsk === 'pilsa' ? '썼어요' : '읽었어요'}</b>
        <span className="rs1">{tdDay && rangeText(tdDay)}</span>
        <div className="row"><button className="btn ghost" onClick={() => setTdAsk(null)}>닫기</button><button className="btn" onClick={() => markTd(true)}>완료</button></div>
      </>}
    </div>}
    {!wide && !tv && <nav className="tabbar" aria-label="메뉴" ref={tabRef}>
      <i className="tabind" ref={indRef} aria-hidden="true" />
      <button aria-current={!page} onClick={() => setSheet(null)}><IcBook />성경</button>
      <button aria-current={sheet === 'log'} onClick={() => setSheet('log')}><IcHistory />기록</button>
      <button aria-current={sheet === 'group'} onClick={() => setSheet('group')}><IcUsers />그룹</button>
      {colOn && <button aria-current={sheet === 'collect'} onClick={() => setSheet('collect')}><IcMarker />모아보기</button>}
      <button aria-current={sheet === 'memory'} onClick={() => setSheet('memory')}><IcMemory />암송</button>
      {tdOn && <button aria-current={sheet === 'tongdok'} onClick={() => setSheet('tongdok')}><IcCal />통독</button>}
      <button aria-current={sheet === 'account'} onClick={() => setSheet('account')}><IcUser />내 정보</button>
    </nav>}

    {wide && <nav id="rail" aria-label="메뉴">
      {leftTabs.map(x => <button key={x.k} aria-pressed={left === x.k} title={x.t} onClick={() => setLeft(left === x.k ? null : x.k)}><span>{x.i()}</span>{x.t}</button>)}
    </nav>}
    {wide && left && <aside id="left" aria-label={PAGE_TITLE[left]}>
      <div className="ptitle"><b>{left === 'group' ? '그룹' : PAGE_TITLE[left]}</b><button className="fold" aria-label="패널 접기" title="접기" onClick={() => setLeft(null)}>«</button></div>
      <div className="sbody"><InPanel.Provider value={true}>
        {left === 'books' && <BookPicker key={pickBook ?? 0} cur={pos} startBook={pickBook} onClose={() => {}} onPick={(b, c) => go(b, c)} onGoVerse={goSearch} />}
        {left === 'search' && <BibleSearch focus onGo={goSearch} />}
        {left === 'memory' && <MemoryPage ver={ver} onGo={goSearch} openAccount={() => setLeft('account')} start={memWeek} onStarted={() => setMemWeek(false)} />}
        {left === 'tongdok' && tdOn && <Tongdok ver={ver} toast={toast} onOpen={openTd} focus={tdFocus} onFocusUsed={() => setTdFocus(null)} />}
        {left === 'log' && <LogSheet onClose={() => {}} onOpen={l => startReview(l, 'read')} />}
        {left === 'collect' && colOn && <CollectPanel onGo={goFlash} ver={ver} toast={toast} />}
        {left === 'group' && <GroupSheet onClose={() => {}} toast={toast} openAccount={() => setLeft('account')} />}
        {left === 'account' && <AccountSheet onClose={() => {}} toast={toast} onTutorial={startTutorial} onTv={() => setTv(true)} />}
      </InPanel.Provider></div>
    </aside>}

    {menuH && <HLMenu key={menuH.id} ch={ch} h={menuH} toast={toast} onClose={() => setMenuH(null)} onDict={() => { setSheet({ dict: menuH }); setMenuH(null) }} onMemo={() => { setSheet({ memo: menuH }); setMenuH(null) }} />}
    {sheet && typeof sheet === 'object' && 'memo' in sheet && <MemoSheet ch={ch} h={sheet.memo} toast={toast} onClose={() => setSheet(null)} />}
    {sheet && typeof sheet === 'object' && 'dict' in sheet && <DictSheet ch={ch} h={sheet.dict} onClose={() => setSheet(null)} onGo={goFlash} />}
    {!gate && <NameNag toast={toast} hold={tutOn} onShow={setNameNag} />}
    {!gate && isMobile && <AudioNag toast={toast} hold={tutOn || nameNag || tv || !au.current.paused} onShow={setAudNag} />}
    {!gate && <MemoryNag ver={ver} hold={tutOn || nameNag || audNag || tv || !au.current.paused || sheet === 'memory' || (wide && left === 'memory')} onGo={() => { setMemWeek(true); open('memory') }} />}
    {tutOn && !gate && <Tutorial sheetOpen={!!(sheet && typeof sheet === 'object')} onClose={() => setTutOn(false)} />}
    {gate === 'install' && <InstallScreen toast={toast} onBrowse={setBrowse} />}
    {gate === 'auth' && <AuthScreen toast={toast} onBrowse={setBrowse} onDone={() => { let done = false; try { done = localStorage.getItem('md.tutDone') === '1' } catch { /* */ } if (!done) setTimeout(startTutorial, 300) }} />}
    {toastMsg && <div className="toast" role="status">{toastMsg}</div>}
  </div>)
}

/** 재생 시간은 이 작은 부분만 1초에 몇 번씩 다시 그려요 (앱 전체를 다시 그리지 않게) */
function useAudioTime(a: HTMLAudioElement) {
  const [t, setT] = useState(a.currentTime)
  useEffect(() => {
    const f = () => setT(a.currentTime)
    a.addEventListener('timeupdate', f); a.addEventListener('emptied', f); a.addEventListener('loadedmetadata', f)
    return () => { a.removeEventListener('timeupdate', f); a.removeEventListener('emptied', f); a.removeEventListener('loadedmetadata', f) }
  }, [a])
  return t
}
function PTime({ a, d }: { a: HTMLAudioElement; d: number }) {
  const t = useAudioTime(a), dur = a.duration || d
  return <span className="ptime">{fmt(t)} / {fmt(dur)}</span>
}
/** TV: 숫자 없이 얇은 진행 선만 */
function PLine({ a, d }: { a: HTMLAudioElement; d: number }) {
  const t = useAudioTime(a), dur = a.duration || d
  return <i className="pline" aria-hidden="true" style={{ width: dur ? `${Math.min(100, t / dur * 100)}%` : 0 }} />
}
/** TV 한 절씩: 위에 몇 절, 아래 말씀 (길면 조금 작게). 읽는 소리보다 조금 먼저(LEAD초) 다음 절로 넘겨요 */
const LEAD = 0.8
function TvSlide({ a, ch, starts, playing }: { a: HTMLAudioElement; ch: Chapter; starts: number[] | null; playing: number }) {
  const [t, setT] = useState(a.currentTime)
  useEffect(() => {
    let iv = 0
    const f = () => setT(a.currentTime)
    const on = () => { clearInterval(iv); iv = window.setInterval(f, 100) }, off = () => { clearInterval(iv); f() }
    if (!a.paused) on()
    a.addEventListener('play', on); a.addEventListener('pause', off); a.addEventListener('seeked', f); a.addEventListener('emptied', f)
    return () => { clearInterval(iv); a.removeEventListener('play', on); a.removeEventListener('pause', off); a.removeEventListener('seeked', f); a.removeEventListener('emptied', f) }
  }, [a])
  let i = playing
  if (starts) { const at = t + (a.paused ? 0.05 : LEAD); i = -1; for (let k = 0; k < starts.length; k++) if (starts[k] <= at) i = k; i = Math.max(i, playing) }
  const v = ch.verses[i], txt = v ? v[2] : `${ch.name} ${ch.c}${unit(ch.b)}`
  return (<div className="lcard tvslide" key={`${ch.b}:${ch.c}:${i}`}>
    <div className="lnum">{v ? `${v[0]}절` : '장 안내'}</div>
    <p className="ltext" style={{ fontSize: `calc(var(--fs) * ${txt.length > 220 ? .8 : txt.length > 120 ? 1 : 1.25})` }}>{txt}</p>
  </div>)
}
function PSeek({ a, d }: { a: HTMLAudioElement; d: number }) {
  const t = useAudioTime(a), dur = a.duration || d
  return <input type="range" id="pSeek" min={0} max={1000} value={dur ? Math.round(t / dur * 1000) : 0} aria-label="재생 위치" onChange={e => { if (dur) a.currentTime = +e.target.value / 1000 * dur }} />
}
