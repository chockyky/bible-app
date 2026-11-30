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

## Supabase
`supabase/schema.sql`을 SQL Editor에서 한 번 실행하세요. 로그인은 이메일+비밀번호예요. Authentication → Sign In / Providers → Email에서 **Confirm email**을 꺼 두세요(기본 메일 발송은 시간당 몇 통으로 제한돼요).
