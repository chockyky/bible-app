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
- 날짜·일차 계산은 `src/lib/plandate.ts`에서만 해요 (오늘 = 한국 자정 기준, 윤년 2/29 = 따라잡기 날, 유예기간 `GRACE_DAYS`).
- 진도는 다른 기록처럼 기기에 저장하고 로그인하면 동기화해요: `tp:{runId}` 한 번의 통독, `td:{runId}:{일차}` 하루 완료 (`src/lib/planstore.ts`).
- 시험: `npm test` (데이터 이어짐·일차 계산·상태 전환)

## Supabase
`supabase/schema.sql`을 SQL Editor에서 한 번 실행하세요. 로그인은 이메일+비밀번호예요. Authentication → Sign In / Providers → Email에서 **Confirm email**을 꺼 두세요(기본 메일 발송은 시간당 몇 통으로 제한돼요).
