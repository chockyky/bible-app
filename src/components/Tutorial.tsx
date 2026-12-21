// 사용법 배우기: 직접 해 보면서 넘어가는 안내 카드
import { useEffect, useState } from 'react'
import type { TutEvent } from '../lib/tut'

type Step = { t: string; d: string; wait?: TutEvent }
const STEPS: Step[] = [
  { t: '학장교회성경읽기 사용법', d: '직접 해 보면서 배워요. 2분이면 돼요. 아래 안내대로 따라 해 보세요.' },
  { t: '형광펜 칠하기', d: '본문 글자를 꾹 누른 채 오른쪽으로 끌어 보세요. (PC는 마우스로 끌기) 손을 떼면 형광펜이 칠해져요. 칠하다가 왼쪽으로 되돌아가면 취소돼요.', wait: 'hl:paint' },
  { t: '칠한 곳 누르기', d: '방금 칠한 곳을 한 번 눌러 보세요. 사전 · 컬러 · 메모 · 복사 · 삭제 메뉴가 떠요.', wait: 'menu:open' },
  { t: '사전 보기', d: '메뉴에서 사전을 눌러 보세요. 옛말 풀이, 인명·지명, 각주를 볼 수 있어요. 다 보면 창을 닫아요.', wait: 'dict:open' },
  { t: '색 바꾸기', d: '칠한 곳을 다시 누르고 컬러를 눌러 다른 색으로 바꿔 보세요. 중요한 곳·모르는 곳을 색으로 나눠요.', wait: 'hl:color' },
  { t: '메모 남기기', d: '칠한 곳을 누르고 메모를 눌러 한 줄 적고 저장해 보세요. 메모는 그 절 아래에 보여요.', wait: 'hl:memo' },
  { t: '지우기', d: '칠한 곳을 누르고 삭제를 눌러 보세요. 칠한 것과 메모가 지워져요.', wait: 'hl:delete' },
  { t: '글자 크기', d: '위쪽 "가가" 버튼을 눌러 글자 크기를 바꿔 보세요. 휴대폰은 본문을 두 손가락으로 벌려도 돼요.', wait: 'font:change' },
  { t: '체크하면서 읽기', d: '본문 위 "체크하면서 읽기"를 켜고, 읽을 절을 한 번 눌러 보세요(노랗게 표시). 다 읽으면 한 번 더 누르거나 오른쪽 동그라미를 눌러 체크해요.', wait: 'read:check' },
  { t: '듣기', d: '위쪽 "듣기"를 눌러 보세요. 재생하면 지금 읽는 절이 표시되고, 끝나면 다음 장으로 이어져요.', wait: 'mode:listen' },
  { t: '필사', d: '"필사"를 눌러 보세요. 흐린 원문 위에 그대로 덧써요. 어절을 다 쓰면 스페이스로 넘어가고(오타가 있으면 안 넘어가요), Enter를 누르면 틀린 곳으로 가요. Tab으로 형광펜 색을 바꾸며 쓸 수 있어요.', wait: 'mode:pilsa' },
  { t: '낭독', d: '"낭독"을 눌러 보세요. 마이크 버튼을 누르고 소리 내어 읽으면 들린 만큼 본문이 채워지고, 한 절을 다 읽으면 다음 절로 넘어가요.', wait: 'mode:recite' },
  { t: '그룹', d: '아래(PC는 왼쪽) "그룹"을 눌러 보세요. 학장교회 멤버들이 오늘 몇 시에 몇 장을 읽었는지 볼 수 있어요.', wait: 'page:group' },
  { t: '다 배웠어요!', d: '읽음·들음·필사·낭독은 "기록"에 자동으로 쌓여요. 성경 화면 위 돋보기로 낱말을 검색할 수 있어요. 내 정보 → 사용법 배우기에서 언제든 다시 볼 수 있어요.' },
]

export default function Tutorial({ onClose, sheetOpen }: { onClose: () => void; sheetOpen: boolean }) {
  const [i, setI] = useState(0)
  const [done, setDone] = useState(false)
  const step = STEPS[i]
  useEffect(() => {
    setDone(false)
    if (!step.wait) return
    const f = (e: Event) => { if ((e as CustomEvent).detail === step.wait) setDone(true) }
    addEventListener('md-tut', f); return () => removeEventListener('md-tut', f)
  }, [i])
  useEffect(() => { if (done) { const t = setTimeout(() => setI(n => Math.min(n + 1, STEPS.length - 1)), 900); return () => clearTimeout(t) } }, [done])
  const last = i === STEPS.length - 1
  const finish = () => { try { localStorage.setItem('md.tutDone', '1') } catch { /* */ } onClose() }
  // 창(사전·메모)이 열려 있으면 가리지 않게 위쪽에 한 줄로만
  if (sheetOpen) return (
    <div className="tut mini" role="status"><span className="tutn">{i + 1} / {STEPS.length}</span><b>{done ? '잘했어요! ✓' : step.t}</b><span className="mhint">다 보면 ✕로 창을 닫아요</span></div>)
  return (
    <div className="tut" role="dialog" aria-label="사용법 배우기">
      <div className="tuthead"><span className="tutn">{i + 1} / {STEPS.length}</span><button className="linkbtn" onClick={finish}>그만하기</button></div>
      <b>{done ? '잘했어요! ✓' : step.t}</b>
      <p>{step.d}</p>
      <div className="tutbar"><i style={{ width: `${(i + (done ? 1 : 0)) / (STEPS.length - 1) * 100}%` }} /></div>
      <div className="row" style={{ marginTop: 8 }}>
        {!step.wait || last ? <button className="btn" onClick={() => last ? finish() : setI(i + 1)}>{i === 0 ? '시작하기' : last ? '끝내기' : '다음'}</button>
          : <button className="btn ghost" onClick={() => setI(i + 1)}>건너뛰기</button>}
      </div>
    </div>)
}
