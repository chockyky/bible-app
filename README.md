# 말씀동행

개역한글 성경을 **읽고 · 듣고 · 필사**하는 웹앱(PWA). 형광펜·메모·사전, 읽음/들음/필사 기록과 복습, 이메일 로그인 동기화, 그룹 성경 읽기.

## 개발
```bash
npm install
cp .env.example .env.local   # Supabase 값과 음성 주소를 넣으면 로그인·그룹·전체 음성이 켜져요
npm run dev
```
- `public/bible/<책번호>.json` 본문, `public/timings/<책번호>.json` 장별 길이와 절 시작 시간, `public/names.json` 인명·지명.
- 음성은 `VITE_AUDIO_BASE/<책번호>/<장 3자리>.mp3` 에서 읽어요. 비어 있으면 `public/audio/`(개발용, git 제외).

## 통독
- 일정: `src/data/plans/*.json` (같은 형식 파일을 넣으면 저절로 목록에 올라와요. 파일 내용은 고치지 않아요). 화면 이름·설명은 `src/lib/plans.ts`의 `OURS`.
- 날짜·일차 계산은 `src/lib/plandate.ts`에서만 해요 (오늘 = 한국 자정 기준, 윤년 2/29 = 쉬는 날(밀린 것 읽기), 유예기간 `GRACE_DAYS`).
- 진도는 다른 기록처럼 기기에 저장하고 로그인하면 동기화해요: `tp:{runId}` 한 번의 통독, `td:{runId}:{일차}` 하루 완료 (`src/lib/planstore.ts`).
- 153일 통독은 우리가 만든 일정이에요(`src/data/plans/tongdok-153.json`): 95일 통독이 나눈 자리(단락)는 모두 지키고, 그 안을 장 경계에서 더 나눠 하루 분량(글자 수)을 고르게 맞췄어요. 다시 만들기: `node scripts/make-153.mjs`.
- 일정이 비어 있는 계획(받은 파일의 miracle-153)은 화면에 보이지 않아요.
- 성경 화면 위 '오늘 통독' 줄: 진행 중인 통독의 오늘 분량을 아직 안 했을 때만 보여요(✕ = 그날만 숨김, `md.tdHide`).
- 일정 다시 맞추기(시작일형만): 밀린 첫날이 오늘이 되게 시작일을 옮겨요. 처음 시작일은 `from`에 남겨 걸린 날을 계산해요.
- 1년 통독은 해가 바뀌면 지난해에 하던 사람만 새해 것이 1월 1일부터 저절로 이어져요(`carryYear`). '그만하기'를 하면 이어지지 않아요.
- 시험: `npm test` (데이터 이어짐·일차 계산·상태 전환·다시 맞추기·다음 할 일)

## Supabase
`supabase/schema.sql`을 SQL Editor에서 한 번 실행하세요. 로그인은 이메일+비밀번호예요. Authentication → Sign In / Providers → Email에서 **Confirm email**을 꺼 두세요(기본 메일 발송은 시간당 몇 통으로 제한돼요).
