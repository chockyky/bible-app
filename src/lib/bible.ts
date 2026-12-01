import { BOOKS } from '../data/books'
export { BOOKS }
export type Verse = [number, number, string, string[]] // verse, verse_end, text, footnotes
export type BookData = { no: number; code: string; name: string; chapters: Verse[][] }
export type Timing = { d: number; s: number[] }

const books = new Map<number, Promise<BookData>>()
const timings = new Map<number, Promise<Timing[]>>()
const base = import.meta.env.BASE_URL
export const loadBook = (no: number) => {
  if (!books.has(no)) books.set(no, fetch(`${base}bible/${no}.json`).then(r => r.json()))
  return books.get(no)!
}
export const loadTimings = (no: number) => {
  if (!timings.has(no)) timings.set(no, fetch(`${base}timings/${no}.json`).then(r => r.json()))
  return timings.get(no)!
}
const AUDIO = (import.meta.env.VITE_AUDIO_BASE as string | undefined) || `${base}audio/`
export const audioUrl = (b: number, c: number) => `${AUDIO}${b}/${String(c).padStart(3, '0')}.mp3`

/** A chapter prepared for character-level work: highlights are stored as character offsets inside the chapter. */
export type Chapter = { b: number; c: number; name: string; verses: Verse[]; chars: string[][]; offs: number[]; total: number }
export function makeChapter(book: BookData, c: number): Chapter {
  const verses = book.chapters[c - 1]
  const chars = verses.map(v => Array.from(v[2]))
  const offs: number[] = []; let o = 0
  for (const cs of chars) { offs.push(o); o += cs.length }
  return { b: book.no, c, name: book.name, verses, chars, offs, total: o }
}
export function verseOf(ch: Chapter, p: number) { let i = ch.offs.length - 1; while (i > 0 && ch.offs[i] > p) i--; return i }
export const unit = (b: number) => (b === 19 ? '편' : '장')
export const bookName = (b: number) => BOOKS[b - 1].name
export function nextChapter(b: number, c: number): [number, number] | null {
  if (c < BOOKS[b - 1].chapters) return [b, c + 1]
  return b < 66 ? [b + 1, 1] : null
}
export function prevChapter(b: number, c: number): [number, number] | null {
  if (c > 1) return [b, c - 1]
  return b > 1 ? [b - 1, BOOKS[b - 2].chapters] : null
}
/** 개역한글에서 본문이 "(없음)"인 절 (어떤 사본에만 있는 절). 필사·낭독·체크는 건너뛰어요. */
export const isNoVerse = (ch: Chapter, v: number) => ch.verses[v]?.[2].trim() === '(없음)'
/** v 다음(또는 앞)에 있는 실제 절, 없으면 -1 */
export function nextReal(ch: Chapter, v: number, d = 1) { for (let k = v + d; k >= 0 && k < ch.verses.length; k += d) if (!isNoVerse(ch, k)) return k; return -1 }
