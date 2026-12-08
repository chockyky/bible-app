// 통독 날짜 계산은 모두 여기서만 해요. '오늘'은 기기 시간대와 상관없이 한국(서울) 자정 기준.
// 날짜는 'YYYY-MM-DD' 글자로 다뤄요 (시간대 때문에 하루가 밀리지 않게).
export type YMD = string

/** 기간이 끝난 뒤 '유예기간'(이어서 읽을 수 있게 기다려 주는 날 수) */
export const GRACE_DAYS = 14
const KST = 9 * 3600e3   // 한국은 서머타임이 없어서 늘 UTC+9
const DAY = 864e5

/** 지금 한국 날짜 */
export const seoulToday = (now = Date.now()): YMD => new Date(now + KST).toISOString().slice(0, 10)
const utc = (s: YMD) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10))
const fmt = (t: number): YMD => new Date(t).toISOString().slice(0, 10)
export const addDays = (s: YMD, n: number): YMD => fmt(utc(s) + n * DAY)
/** b − a (날 수) */
export const diffDays = (a: YMD, b: YMD) => Math.round((utc(b) - utc(a)) / DAY)
/** 0=일요일 … 6=토요일 */
export const weekday = (s: YMD) => new Date(utc(s)).getUTCDay()
export const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0
export const yearOf = (s: YMD) => +s.slice(0, 4)
export const isYMD = (s: unknown): s is YMD => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && fmt(utc(s)) === s

// ---------- 시작일형 (95일 등): 시작한 날이 1일차 ----------
/** 일차 = (오늘 − 시작일) + 1. 1보다 작으면 시작 전, 길이보다 크면 기간이 지난 것 */
export const relDay = (start: YMD, today: YMD) => diffDays(start, today) + 1
export const relDate = (start: YMD, day: number): YMD => addDays(start, day - 1)
export const relEnd = (start: YMD, length: number): YMD => addDays(start, length - 1)

// ---------- 날짜 고정형 (1년 통독): 일정은 평년 365일 ----------
// 윤년 2월 29일은 읽을 분량이 없는 '따라잡기 날'(0)이고, 3월 1일부터는 날짜대로 가요.
/** 날짜 → 일정의 몇째 날(1~365). 2월 29일은 0 */
export function calDay(s: YMD) {
  const y = yearOf(s), md = s.slice(5)
  if (md === '02-29') return 0
  const doy = diffDays(`${y}-01-01`, s) + 1
  return isLeap(y) && md > '02-29' ? doy - 1 : doy
}
/** 그해 일정의 몇째 날 → 날짜 */
export function calDate(year: number, day: number): YMD {
  const s = addDays(`${year}-01-01`, day - 1)
  return isLeap(year) && s.slice(5) >= '02-29' ? addDays(s, 1) : s
}

/** 화면에 보일 날짜: "12월 8일 (화)" */
export const dateLabel = (s: YMD, withDay = true) => `${+s.slice(5, 7)}월 ${+s.slice(8, 10)}일` + (withDay ? ` (${'일월화수목금토'[weekday(s)]})` : '')
