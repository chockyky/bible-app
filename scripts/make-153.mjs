// 153일 통독 일정 만들기: 95일 통독이 나눈 자리(이야기 단락)는 그대로 두고,
// 그 안을 장 경계에서 더 나눠 153일로 만들어요. 하루 분량(글자 수)이 되도록 고르게.
// 실행: node scripts/make-153.mjs  →  src/data/plans/tongdok-153.json
import { readFileSync, writeFileSync } from 'node:fs'
const R = new URL('..', import.meta.url).pathname
const src = JSON.parse(readFileSync(R + 'src/data/plans/tongdok-plans.json', 'utf8'))
const P95 = src.plans.find(p => p.id === 'reformation-95')
const N = 153
const no = Object.fromEntries(src.books.map((b, i) => [b.code, i + 1]))
const name = Object.fromEntries(src.books.map(b => [b.code, b.name]))
const bible = [null]; for (let i = 1; i <= 66; i++) bible.push(JSON.parse(readFileSync(`${R}public/bible/${i}.json`, 'utf8')))

// 95일의 하루(블록) → 장 조각들 [{book, c, from, to, w}]
const blocks = P95.days.map(d => {
  const ps = []
  for (const s of d.segments) for (let c = s.start.c; c <= s.end.c; c++) {
    const from = c === s.start.c && s.start.v ? s.start.v : null, to = c === s.end.c && s.end.v ? s.end.v : null
    const w = bible[no[s.book]].chapters[c - 1].filter(v => v[0] >= (from ?? 1) && v[0] <= (to ?? 1e9)).reduce((k, v) => k + v[2].replace(/\s/g, '').length, 0)
    ps.push({ book: s.book, c, from, to, w })
  }
  return ps
})
const total = blocks.flat().reduce((k, p) => k + p.w, 0), target = total / N
const sq = x => (x - target) ** 2

// 블록 하나를 k일로 나누는 가장 고른 방법 (장 경계에서만)
function splitBest(ps, k) {
  const n = ps.length; if (k > n) return null
  const pre = [0]; for (const p of ps) pre.push(pre.at(-1) + p.w)
  const dp = Array.from({ length: k + 1 }, () => new Array(n + 1).fill(Infinity)), at = Array.from({ length: k + 1 }, () => new Array(n + 1).fill(-1))
  dp[0][0] = 0
  for (let j = 1; j <= k; j++) for (let i = j; i <= n; i++) for (let m = j - 1; m < i; m++) {
    const v = dp[j - 1][m] + sq(pre[i] - pre[m]); if (v < dp[j][i]) { dp[j][i] = v; at[j][i] = m }
  }
  const cuts = []; for (let j = k, i = n; j > 0; i = at[j][i], j--) cuts.unshift(i)
  return { cost: dp[k][n], cuts }
}
// 153일을 95개 블록에 나눠 주기 (전체가 가장 고르게)
const MAXK = 6
const opt = blocks.map(ps => Array.from({ length: MAXK + 1 }, (_, k) => k ? splitBest(ps, k) : null))
let best = new Array(N + 1).fill(Infinity); best[0] = 0
const pick = []
for (const o of opt) {
  const nb = new Array(N + 1).fill(Infinity), ch = new Array(N + 1).fill(0)
  for (let t = 0; t <= N; t++) if (best[t] < Infinity) for (let k = 1; k <= MAXK && t + k <= N; k++) if (o[k]) {
    const v = best[t] + o[k].cost; if (v < nb[t + k]) { nb[t + k] = v; ch[t + k] = k }
  }
  pick.push(ch); best = nb
}
const ks = []; for (let b = blocks.length - 1, t = N; b >= 0; b--) { const k = pick[b][t]; ks.unshift(k); t -= k }

// 날마다 segments·label·chapters
const days = []
blocks.forEach((ps, bi) => {
  const { cuts } = opt[bi][ks[bi]]; let s = 0
  for (const e of cuts) { days.push(makeDay(days.length + 1, ps.slice(s, e))); s = e }
})
function makeDay(day, ps) {
  const segs = []
  for (const p of ps) {
    const last = segs.at(-1)
    if (last && last.book === p.book && !last.end.v && !p.from && last.end.c === p.c - 1) last.end = p.to ? { c: p.c, v: p.to } : { c: p.c }
    else segs.push({ book: p.book, start: p.from ? { c: p.c, v: p.from } : { c: p.c }, end: p.to ? { c: p.c, v: p.to } : { c: p.c } })
  }
  const ref = r => r.v ? `${r.c}:${r.v}` : `${r.c}`
  const label = segs.map(g => {
    const u = g.book === 'psa' ? '편' : '장'
    if (!g.start.v && !g.end.v) return g.start.c === g.end.c ? `${name[g.book]} ${g.start.c}${u}` : `${name[g.book]} ${g.start.c}~${g.end.c}${u}`
    return `${name[g.book]} ${ref(g.start)}~${ref(g.end)}`
  }).join(' · ')
  const chapters = ps.reduce((k, p) => k + (p.from || p.to ? 0.5 : 1), 0)
  return { day, segments: segs, label, chapters }
}
const out = {
  meta: { note: '95일 통독의 단락 나눔을 그대로 두고, 그 안을 장 경계에서 더 나눠 153일로 만든 일정 (scripts/make-153.mjs)' },
  books: src.books,
  plans: [{ id: 'hakjang-153', name: '153일 통독', type: 'relative', length: N, description: '시작한 날부터 153일 동안 성경 전체를 읽어요.', days }],
}
writeFileSync(R + 'src/data/plans/tongdok-153.json', JSON.stringify(out))
const w = days.map(d => d.segments.reduce((k, s) => k, 0))
const ws = []; { let i = 0; blocks.forEach((ps, bi) => { let s = 0; for (const e of opt[bi][ks[bi]].cuts) { ws.push(ps.slice(s, e).reduce((k, p) => k + p.w, 0)); s = e; i++ } }) }
const m = ws.reduce((a, b) => a + b) / ws.length, sd = Math.sqrt(ws.reduce((a, b) => a + (b - m) ** 2, 0) / ws.length)
console.log(`${days.length}일, 하루 평균 ${m.toFixed(0)}자 (±${(sd / m * 100).toFixed(0)}%), 가장 적은 날 ${Math.min(...ws)}자, 가장 많은 날 ${Math.max(...ws)}자, 하루 평균 ${(days.reduce((k, d) => k + d.chapters, 0) / N).toFixed(1)}장`)
