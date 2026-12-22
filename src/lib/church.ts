// 학장교회: 이름 → 아이디 앞부분(성의 영어 표기), 읽기 진도(장 · 구약 · 신약 · 책별)
import { BOOKS } from '../data/books'
import { VCOUNT } from '../data/vcount'
import { roundLogs, type LogItem } from './model'

// ---------- 성 → 영어 ----------
const SURNAME: Record<string, string> = {
  김: 'kim', 이: 'lee', 리: 'lee', 박: 'park', 최: 'choi', 정: 'jung', 강: 'kang', 조: 'cho', 윤: 'yoon', 장: 'jang', 임: 'lim', 림: 'lim',
  한: 'han', 오: 'oh', 서: 'seo', 신: 'shin', 권: 'kwon', 황: 'hwang', 안: 'ahn', 송: 'song', 류: 'ryu', 유: 'yoo', 전: 'jeon', 홍: 'hong',
  고: 'ko', 문: 'moon', 양: 'yang', 손: 'son', 배: 'bae', 백: 'baek', 허: 'heo', 남: 'nam', 심: 'shim', 노: 'noh', 로: 'noh', 하: 'ha',
  곽: 'kwak', 성: 'sung', 차: 'cha', 주: 'joo', 우: 'woo', 구: 'koo', 민: 'min', 진: 'jin', 지: 'ji', 엄: 'eom', 채: 'chae', 원: 'won',
  천: 'cheon', 방: 'bang', 공: 'kong', 현: 'hyun', 함: 'ham', 변: 'byun', 염: 'yeom', 여: 'yeo', 추: 'choo', 도: 'do', 소: 'so', 석: 'seok',
  선: 'sun', 설: 'seol', 마: 'ma', 길: 'gil', 연: 'yeon', 위: 'wi', 표: 'pyo', 명: 'myung', 기: 'ki', 반: 'ban', 나: 'na', 라: 'na',
  왕: 'wang', 금: 'keum', 옥: 'ok', 육: 'yook', 인: 'in', 맹: 'maeng', 제: 'je', 모: 'mo', 탁: 'tak', 국: 'kook', 어: 'eo', 은: 'eun',
  편: 'pyun', 용: 'yong', 예: 'ye', 경: 'kyung', 봉: 'bong', 사: 'sa', 부: 'boo', 가: 'ka', 복: 'bok', 태: 'tae', 목: 'mok', 형: 'hyung',
  피: 'pi', 두: 'doo', 감: 'kam', 빈: 'bin', 동: 'dong', 온: 'on', 호: 'ho', 범: 'bum', 승: 'seung', 상: 'sang', 시: 'si', 갈: 'kal',
  간: 'kan', 견: 'kyun', 계: 'kye', 단: 'dan', 당: 'dang', 대: 'dae', 독: 'dok', 돈: 'don', 묵: 'muk', 미: 'mi', 판: 'pan', 팽: 'paeng',
  풍: 'pung', 학: 'hak', 해: 'hae', 화: 'hwa', 후: 'hoo', 흥: 'heung', 아: 'ah', 야: 'ya', 저: 'jeo', 좌: 'jwa', 증: 'jeung', 즙: 'jeup',
}
const SURNAME2: Record<string, string> = { 남궁: 'namgung', 제갈: 'jegal', 황보: 'hwangbo', 선우: 'sunwoo', 독고: 'dokgo', 사공: 'sagong', 서문: 'seomun', 동방: 'dongbang', 어금: 'eogeum', 망절: 'mangjeol' }
// 표에 없는 성은 로마자 표기법으로
const CHO = ['g', 'kk', 'n', 'd', 'tt', 'r', 'm', 'b', 'pp', 's', 'ss', '', 'j', 'jj', 'ch', 'k', 't', 'p', 'h']
const JUNG = ['a', 'ae', 'ya', 'yae', 'eo', 'e', 'yeo', 'ye', 'o', 'wa', 'wae', 'oe', 'yo', 'u', 'wo', 'we', 'wi', 'yu', 'eu', 'ui', 'i']
const JONG = ['', 'k', 'k', 'k', 'n', 'n', 'n', 't', 'l', 'k', 'm', 'l', 'l', 'l', 'p', 'l', 'm', 'p', 'p', 't', 't', 'ng', 't', 't', 'k', 't', 'p', 't']
const rr = (s: string) => Array.from(s).map(ch => { const k = ch.charCodeAt(0) - 0xac00; if (k < 0 || k > 11171) return ''; return CHO[Math.floor(k / 588)] + JUNG[Math.floor(k % 588 / 28)] + JONG[k % 28] }).join('')
/** '김민수' → 'kim', '남궁현' → 'namgung' */
export function loginPrefix(name: string) {
  const n = name.replace(/\s/g, '')
  if (n.length >= 3 && SURNAME2[n.slice(0, 2)]) return SURNAME2[n.slice(0, 2)]
  const p = SURNAME[n[0]] || rr(n[0] || '') || n.toLowerCase().replace(/[^a-z]/g, '').slice(0, 10)
  return p || 'user'
}

/** 실제 이름(한글 2~20자, 띄어쓰기 빼고)인지 */
export const nameOk = (n: string) => /^[가-힣]{2,20}$/.test(n.replace(/\s+/g, ''))
/** '0000'처럼 한글이 하나도 없는 이름 → 실제 이름으로 바꾸라고 권해요 */
export const needsName = (n?: string | null) => !/[가-힣]/.test(n || '')

// ---------- 읽기 진도 ----------
/** 한 장에서 '읽기'로 본 절이 이만큼 넘으면 읽은 장 */
export const READ_RATIO = 0.9
export const OT = 39
const TOTAL = (from: number, to: number) => BOOKS.slice(from, to).reduce((s, b) => s + b.chapters, 0)
export const OT_CH = TOTAL(0, OT), NT_CH = TOTAL(OT, 66), ALL_CH = OT_CH + NT_CH
export const isRead = (b: number, c: number, n: number) => { const t = VCOUNT[b - 1]?.[c - 1] || 0; return t > 0 && n >= Math.ceil(t * READ_RATIO) }
/** 책마다 읽은 장 수 */
export type Progress = { books: number[]; last: number }
export function progressFrom(rows: { b: number; c: number; n: number; last?: number }[]): Progress {
  const books = new Array(66).fill(0); let last = 0
  for (const r of rows) { if (isRead(r.b, r.c, r.n)) books[r.b - 1]++; if (r.last && r.last > last) last = r.last }
  return { books, last }
}
/** 내 기록으로 (읽기·듣기·필사·낭독을 모두 합쳐서). 따로 정하지 않으면 지금 1독의 기록 */
export function myProgress(list: LogItem[] = roundLogs()): Progress {
  const m = new Map<string, { b: number; c: number; v: Set<number>; last: number }>()
  for (const l of list) {
    const k = l.b + ':' + l.c; let e = m.get(k); if (!e) m.set(k, e = { b: l.b, c: l.c, v: new Set(), last: 0 })
    l.verses.forEach(v => e!.v.add(v)); e.last = Math.max(e.last, l.end)
  }
  return progressFrom([...m.values()].map(e => ({ b: e.b, c: e.c, n: e.v.size, last: e.last })))
}
export const sum = (a: number[], from = 0, to = 66) => a.slice(from, to).reduce((s, x) => s + x, 0)
/** 0~100, 0보다 크면 최소 1% */
export const pct = (n: number, d: number) => { if (!n || !d) return 0; const p = Math.floor(n / d * 100); return p < 1 ? 1 : p }
