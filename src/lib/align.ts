// Align typed 필사 text against the verse with edit distance, ignoring spaces on both sides.
// live = the verse is still being typed, so the untyped tail costs nothing.
export const isSp = (c: string) => /\s/.test(c)
/** 문장부호는 안 써도 돼요(쓰면 맞는 글자로 쳐요) */
export const isPunct = (c: string) => /[,.!?()\[\]…―「」'"·:;]/.test(c)
export type Aligned = { dist: number; map: number[]; wrong: boolean[]; upto: number }
export function align(o: string[], t: string, live: boolean): Aligned {
  const oi: number[] = [], ti: number[] = []
  o.forEach((c, k) => { if (!isSp(c)) oi.push(k) })
  for (let k = 0; k < t.length; k++) if (!isSp(t[k])) ti.push(k)
  const n = ti.length, m = oi.length, D: Int16Array[] = []
  for (let i = 0; i <= n; i++) { D.push(new Int16Array(m + 1)); D[i][0] = i }
  const skip = (j: number) => isPunct(o[oi[j]]) ? 0 : 1
  for (let j = 1; j <= m; j++) D[0][j] = D[0][j - 1] + skip(j - 1)
  const eq = (i: number, j: number) => t[ti[i]] === o[oi[j]]
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++)
    D[i][j] = Math.min(D[i - 1][j - 1] + (eq(i - 1, j - 1) ? 0 : 1), D[i - 1][j] + 1, D[i][j - 1] + skip(j - 1))
  let j = m
  if (live) { let b = 0; for (let k = 0; k <= m; k++) if (D[n][k] <= D[n][b]) b = k; j = b }
  const dist = D[n][j], map = new Array(t.length).fill(-1), wrong = new Array(t.length).fill(false)
  ti.forEach(k => { wrong[k] = true })
  const upto = j ? oi[j - 1] + 1 : 0
  let i = n
  while (i > 0 && j > 0) {
    if (D[i][j] === D[i - 1][j - 1] + (eq(i - 1, j - 1) ? 0 : 1)) { map[ti[i - 1]] = oi[j - 1]; wrong[ti[i - 1]] = !eq(i - 1, j - 1); i--; j-- }
    else if (D[i][j] === D[i - 1][j] + 1) i--
    else j--
  }
  return { dist, map, wrong, upto }
}
export const sameText = (a: string, b: string) => a.replace(/\s/g, '') === b.replace(/\s/g, '')
export const isJamo = (c: string) => /[ㄱ-ㆎ]/.test(c)
