// 필사 입력 규칙 (GODpia 성경쓰기 방식)
// - 입력한 글자는 정답과 자리마다 그대로 겹쳐요 (띄어쓰기 포함).
// - 스페이스 = 어절 확정. 오타가 남아 있으면 확정이 안 되고, 확정한 어절은 지울 수 없어요.
// - 공백 자리에 글자, 글자 자리에 공백은 거부. 입력 한 번에 3글자 이상 들어오면 거부(붙여넣기 막기, isPaste).
// - 문장부호(, ( ) 「 」 등)는 자판에서 치기 어려워서 그 자리에 오면 저절로 채워요.
// - 글자를 조합하는 중(천지인 등)에는 판단하지 않고, 조합이 끝난 순간에만 판단해요.
import { isPunct } from './align'

export type Judge =
  | { kind: 'ok'; value: string; caret: number }          // 받아들임
  | { kind: 'reject'; value: string; caret: number }      // 거부: 직전 값으로 되돌림 (+진동)
  | { kind: 'jump'; value: string; caret: number }        // 가운데서 스페이스: 커서만 앞으로

/** 붙여넣기·끌어 놓기, 또는 조합 없이 한 번에 3글자 이상 들어온 입력 */
export const isPaste = (inputType: string | undefined, grew: number, composing: boolean) =>
  /^insertFrom(Paste|Drop)/.test(inputType || '') || (!composing && grew > 2)

/** 확정되어 지울 수 없는 길이: 마지막 공백(과 그 뒤 저절로 채운 부호)까지 */
export function lockOf(v: string) { let k = v.lastIndexOf(' ') + 1; while (k > 0 && k < v.length && isPunct(v[k])) k++; return k }

/** 실제로 잠그는 길이: 확정된 어절이라도 오타가 있으면(예전 방식 글) 거기서부터는 고칠 수 있게 */
export function lockAt(v: string, ans?: string) { const l = lockOf(v); if (!ans) return l; const w = firstWrong(v, ans); return w < 0 ? l : Math.min(l, w) }
/** 처음으로 정답과 다른 자리 (없으면 -1) */
export function firstWrong(v: string, ans: string) { for (let k = 0; k < v.length; k++) if (v[k] !== ans[k]) return k; return -1 }

/** 정답에서 지금 자리부터 이어지는 문장부호 (공백 앞까지) */
function punctRun(ans: string, k: number) { let s = ''; while (k < ans.length && isPunct(ans[k])) s += ans[k++]; return s }

/** 직전 확정값(ok)에서 새 값(v)으로 바뀐 것을 판단 */
export function judge(ok: string, v: string, ans: string): Judge {
  if (v === ok) return { kind: 'ok', value: ok, caret: ok.length }
  const back = { value: ok, caret: ok.length }
  // 바뀐 구간: 앞에서 같은 길이 a, 뒤에서 같은 길이 s
  let a = 0; while (a < ok.length && a < v.length && ok[a] === v[a]) a++
  let s = 0; while (s < ok.length - a && s < v.length - a && ok[ok.length - 1 - s] === v[v.length - 1 - s]) s++
  const ins = v.slice(a, v.length - s), del = ok.slice(a, ok.length - s)
  const lock = lockAt(ok, ans)
  const atEnd = s === 0

  // 가운데서 스페이스: 값은 그대로, 커서만 쓴 데 끝으로
  if (!atEnd && del === '' && /^\s+$/.test(ins)) return { kind: 'jump', ...back }
  // 확정된 어절은 건드릴 수 없어요
  if (a < lock) return { kind: 'reject', ...back }

  let out: string
  if (atEnd && ins === '' && del !== '') {
    // 끝에서 지우기: 저절로 채운 부호만 지웠으면 그 앞 글자까지 같이 지워요
    out = v
    if (/^[^\s]+$/.test(del) && [...del].every(isPunct) && out.length > lock) out = out.slice(0, -1)
  } else if (atEnd) {
    // 끝에 덧붙이기: 사용자가 건너뛴 문장부호는 저절로 넣어요
    out = v.slice(0, a)
    for (const x of ins) {
      const run = punctRun(ans, out.length)
      if (run && !run.startsWith(x)) out += run
      else if (isPunct(x) && ans[out.length] === ' ' && isPunct(out[out.length - 1] || '')) continue   // 부호를 한 번 더 친 것은 무시
      out += x
    }
  } else out = v   // 지금 어절 안에서 고치기(바꾸기·넣기·지우기)

  if (out.length > ans.length) return { kind: 'reject', ...back }
  for (let j = Math.min(a, lock); j < out.length; j++) {
    const sp = out[j] === ' ', asp = ans[j] === ' '
    if (sp !== asp) return { kind: 'reject', ...back }                                  // 공백 자리에 글자 / 글자 자리에 공백
    if (sp && j >= a && out.slice(0, j) !== ans.slice(0, j)) return { kind: 'reject', ...back }   // 오타가 남은 어절은 확정 안 됨
  }
  // 끝에 글자를 더한 뒤 바로 이어지는 문장부호는 미리 채워 둬요 (예: "땅이" 다음 ",")
  if (atEnd && ins !== '' && out.slice(lockOf(out)) === ans.slice(lockOf(out), out.length)) out += punctRun(ans, out.length)
  return { kind: 'ok', value: out, caret: atEnd ? out.length : a + ins.length }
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
