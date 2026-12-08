// 필사 입력 규칙 (한 글자씩 맞춰 쓰기)
// - 입력한 글자는 정답과 자리마다 그대로 겹쳐요 (띄어쓰기 포함).
// - 스페이스 = 어절 확정. 오타가 남아 있으면 확정이 안 되고, 확정한 어절은 지울 수 없어요.
// - 띄어쓰기 자리에 친 글자는 조용히 무시(저장 안 함, 틀림 아님, 안내 없음). 글자 자리에 공백은 거부. 붙여넣기·끌어 놓기는 거부(isPaste).
// - 문장부호(, ( ) 「 」 등)는 자판에서 치기 어려워서 그 자리에 오면 저절로 채워요.
// - 글자를 조합하는 중(천지인 등)에는 판단하지 않고, 조합이 끝난 순간에만 판단해요.
// 성경 본문에 실제로 나오는 문장부호만 (천지인 자판이 잠깐 넣는 ·, : 같은 점은 부호가 아니에요)
export const isPunct = (c: string) => /[,()\[\]…―「」!]/.test(c)
/** 아직 다 안 된 글자: 낱자(ㅇ, ㅏ)나 천지인 점(·, ‥, :) — 다음 획에서 바뀌어요 */
export const isPart = (c: string) => /[ㄱ-ㆎ·‥ㆍᆢ:∙•]/.test(c)

/** 예전 버전에서 빠뜨린 띄어쓰기 자리에 넣던 표시. 지금은 쓰지 않고, 저장된 글을 불러올 때 띄어쓰기로 바꿔요 */
export const MISS = '␣'
/** 띄어쓰기 칸에 끼어든 글자가 있으면 그 앞까지만 남겨요 (예전에 받아 둔 글 때문에 입력이 잠기지 않게) */
export function tidy(t: string, ans: string) {
  for (let j = 0; j < t.length; j++) if (ans[j] === ' ' && t[j] !== ' ' && !(isPart(t[j]) && j === t.length - 1)) return t.slice(0, j)
  return t
}

export type Judge =
  | { kind: 'ok'; value: string; caret: number }          // 받아들임
  | { kind: 'reject'; value: string; caret: number; why?: Why }      // 거부: 직전 값으로 되돌림
  | { kind: 'jump'; value: string; caret: number }        // 가운데서 스페이스: 커서만 앞으로

export type Why = 'locked' | 'typo' | 'notEnd' | 'long' | 'midDelete'
export const WHY: Record<Why, string> = { locked: '앞 어절은 이미 확정됐어요', typo: '틀린 글자를 고쳐야 넘어가요', notEnd: '아직 어절이 끝나지 않았어요', long: '절 끝이에요', midDelete: '가운데 글자는 지우지 말고 바꿔 써요' }
/** 붙여넣기·끌어 놓기, 또는 조합 없이 한 번에 3글자 이상 들어온 입력 */
export const isPaste = (inputType: string | undefined) => /^insertFrom(Paste|Drop|Yank)/.test(inputType || '')

/** 확정되어 지울 수 없는 길이: 마지막 공백(과 그 뒤 저절로 채운 부호)까지 */
export function lockOf(v: string) { let k = v.lastIndexOf(' ') + 1; while (k > 0 && k < v.length && isPunct(v[k])) k++; return k }

/** 실제로 잠그는 길이: 확정된 어절이라도 오타가 있으면(예전 방식 글) 거기서부터는 고칠 수 있게 */
export function lockAt(v: string, ans?: string) { const l = lockOf(v); if (!ans) return l; const w = firstWrong(v, ans); return w < 0 ? l : Math.min(l, w) }
/** 처음으로 정답과 다른 자리 (없으면 -1) */
export function firstWrong(v: string, ans: string) { for (let k = 0; k < v.length; k++) if (v[k] !== ans[k]) return k; return -1 }

/** 정답에서 지금 자리부터 이어지는 문장부호 (공백 앞까지) */
function punctRun(ans: string, k: number) { let s = ''; while (k < ans.length && isPunct(ans[k])) s += ans[k++]; return s }

/** 커서 자리(caret, 넣은 글자 바로 뒤)로 보아 v가 ok에 글자를 끼워 넣은 것이면 그 자리, 아니면 -1 */
function insertedAt(ok: string, v: string, caret: number) {
  const grow = v.length - ok.length, at = caret - grow
  return grow > 0 && at >= 0 && v.slice(0, at) === ok.slice(0, at) && v.slice(caret) === ok.slice(at) ? at : -1
}
/** 가운데에 끼워 넣은 글자는 밀어내지 않고 그 자리 글자를 바꿔요(덮어쓰기). 조합 중 화면 표시에도 써요 */
export function overlay(ok: string, v: string, caret: number) {
  const at = insertedAt(ok, v, caret)
  if (at < 0 || at >= ok.length) return v
  const ins = v.slice(at, caret)
  return ok.slice(0, at) + ins + ok.slice(at + ins.length)
}

/** 직전 확정값(ok)에서 새 값(v)으로 바뀐 것을 판단. caret = 입력 뒤 커서 자리 */
export function judge(ok: string, v: string, ans: string, caret = v.length): Judge {
  if (v === ok) return { kind: 'ok', value: ok, caret: Math.min(caret, ok.length) }
  const back = { value: ok, caret: ok.length }
  const lock = lockAt(ok, ans)
  let a: number, ins: string, del: string, atEnd: boolean, out: string, at2: number, end = -1

  const at = insertedAt(ok, v, caret)
  if (at >= 0 && at < ok.length) {
    // 가운데에 글자를 쳤어요
    ins = v.slice(at, caret)
    if (/^\s+$/.test(ins)) return { kind: 'jump', ...back }          // 가운데서 스페이스: 커서만 쓴 데 끝으로
    if (at < lock) return { kind: 'reject', ...back, why: 'locked' }                 // 확정된 어절은 못 건드려요
    const letters = ins.replace(/\s+$/, '')                          // 글자 + 스페이스를 빨리 친 경우
    if (/\s/.test(letters)) return { kind: 'reject', ...back, why: 'notEnd' }
    out = ok.slice(0, at) + letters + ok.slice(at + letters.length)   // 덮어쓰기
    a = at; del = ''; atEnd = false; end = at + letters.length
    at2 = ins.length > letters.length ? out.length : at + letters.length
  } else {
    // 앞에서 같은 길이 a, 뒤에서 같은 길이 s
    a = 0; while (a < ok.length && a < v.length && ok[a] === v[a]) a++
    let s = 0; while (s < ok.length - a && s < v.length - a && ok[ok.length - 1 - s] === v[v.length - 1 - s]) s++
    ins = v.slice(a, v.length - s); del = ok.slice(a, ok.length - s); atEnd = s === 0
    if (!atEnd && del === '' && /^\s+$/.test(ins)) return { kind: 'jump', ...back }
    if (a < lock) return { kind: 'reject', ...back, why: 'locked' }
    if (atEnd && ins === '') {
      // 끝에서 지우기: 저절로 채운 부호만 지웠으면 그 앞 글자까지 같이 지워요
      out = v
      if ([...del].every(isPunct) && out.length > lock) out = out.slice(0, -1)
    } else if (atEnd) {
      // 끝에 덧붙이기: 사용자가 건너뛴 문장부호는 저절로 넣어요
      out = v.slice(0, a)
      for (const x of ins) {
        // 띄어쓰기 칸에 잠깐 들어온 획(천지인 ㅇ, · 등)은 다음 글자가 오면 버려요
        const L = out.length - 1
        if (L >= 0 && ans[L] === ' ' && isPart(out[L]) && !isPart(x)) out = out.slice(0, -1)
        // 직접 친 문장부호: 그 자리 부호와 같으면 받고, 아니면(저절로 채운 부호를 또 친 것 등) 무시
        if (/[.,!?()\[\]…―「」'";]/.test(x) && ans[out.length] !== x) continue
        const run = punctRun(ans, out.length)
        if (run && !run.startsWith(x)) {
          const alone = out.endsWith(' ')                     // " … "처럼 부호만 있는 어절이면 뒤 띄어쓰기도 같이
          out += run
          if (alone && ans[out.length] === ' ' && x !== ' ') out += ' '
        }
        else if (ans[out.length] === ' ' && x !== ' ' && /(^| )[,()\[\]…―「」!]+$/.test(out)) out += ' '   // 이미 채운 " … " 뒤
        // 띄어쓰기를 칠 자리에 친 글자는 무시해요 (스페이스를 쳐야 다음 어절로). 절 끝 뒤는 해당 없음
        if (ans[out.length] === ' ' && x !== ' ' && !isPart(x)) continue
        out += x
      }
    } else if (ins.length >= del.length && ins.length > 0) {
      // 가운데 글자를 골라서 바꿨어요 (선택한 글자를 바꿔 치기): 남는 글자도 밀지 않고 덮어써요
      out = ok.slice(0, a) + ins + ok.slice(a + ins.length); end = a + ins.length
    } else return { kind: 'reject', ...back, why: 'midDelete' }   // 가운데서 지우기는 막고 커서를 끝으로 (흔한 성경쓰기 방식과 같이)
    at2 = atEnd ? out.length : a + ins.length
  }

  if (out.length > ans.length) return { kind: 'reject', ...back, why: 'long' }
  // 바뀐 부분만 살펴요 (예전에 받아 둔 글에 틀린 데가 있어도 입력이 잠기지 않게)
  for (let j = a; j < (end < 0 ? out.length : Math.min(end, out.length)); j++) {
    const c = out[j], sp = c === ' ', asp = ans[j] === ' '
    if (asp && !sp && isPart(c) && j >= out.length - 2) continue   // 천지인: 글자를 만드는 중 잠깐 넘친 것
    if (sp !== asp) return sp ? { kind: 'reject', ...back, why: 'notEnd' } : { kind: 'reject', ...back }   // 글자 자리에 공백 / 공백 자리에 글자(조용히 무시)
    if (sp) {   // 띄어 쓰면 그 어절 확정: 이 어절에 오타가 남아 있으면 확정 안 됨
      let w = j; while (w > 0 && out[w - 1] !== ' ') w--
      if (out.slice(w, j) !== ans.slice(w, j)) return { kind: 'reject', ...back, why: 'typo' }
    }
  }
  // 끝에 글자를 더한 뒤 바로 이어지는 문장부호는 미리 채워 둬요 (예: "땅이" 다음 ",")
  const ws = out.lastIndexOf(' ') + 1   // 지금 어절의 시작
  if (atEnd && ins !== '' && !isPart(out[out.length - 1] || '') && out.slice(ws) === ans.slice(ws, out.length)) { out += punctRun(ans, out.length); at2 = out.length }
  return { kind: 'ok', value: out, caret: Math.min(at2, out.length) }
}

/** 예전 방식(띄어쓰기 없이 저장)으로 쓰던 글을 새 방식으로 옮겨요 */
export function respace(t: string, ans: string) {
  const bare = [...t].filter(x => !/\s/.test(x) && !isPunct(x))
  let out = '', p = 0
  for (const a of ans) {
    if (p >= bare.length) break
    if (a === ' ' || isPunct(a)) out += a
    else out += bare[p++]
  }
  return out
}
