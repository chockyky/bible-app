import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { CUT, autoCut, phrases } from './phrase.ts'
import { BUILTIN, refKey } from './quarter.ts'

const verses = (b: number, c: number, a: number, z: number): string[] => JSON.parse(readFileSync(new URL(`../../public/bible/${b}.json`, import.meta.url), 'utf8')).chapters[c - 1].filter((v: [number]) => v[0] >= a && v[0] <= z).map((v: [number, number, string]) => v[2])
test('분기 말씀은 모두 손으로 끊어 두었고, 말씀 글자와 똑같아요', () => {
  for (const r of BUILTIN['2026-4']) { const k = refKey(r), v = verses(...r); assert.ok(CUT[k], k); assert.equal(CUT[k].replace(/\/+/g, ' '), v.join(' ')); assert.ok(CUT[k].split('//').length <= 4, k); for (const g of CUT[k].split('//')) assert.ok(g.split('/').length <= 3, g); for (const x of CUT[k].split(/\/+/)) assert.ok(x.replace(/[\s.,]/g, '').length <= 15, x); assert.equal(phrases(k, v).flat().join(' '), v.join(' ')) }
})
test('자동으로 끊어도 글자가 빠지거나 줄이 너무 길지 않아요', () => {
  for (const b of [19, 43, 45, 66]) for (const ch of JSON.parse(readFileSync(new URL(`../../public/bible/${b}.json`, import.meta.url), 'utf8')).chapters) for (const v of ch) {
    const l = autoCut(v[2]).flat(); assert.equal(l.join(' '), v[2].split(/\s+/).filter(Boolean).join(' '))
    for (const x of l) assert.ok(x.replace(/[\s.,!?·]/g, '').length <= 15 || !x.includes(' '), x)
  }
})
