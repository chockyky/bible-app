# 학장교회성경읽기 — 작업 안내 (Claude Code용)

학장교회 멤버들이 쓰는 성경 읽기·듣기·필사·낭독 앱(PWA)이에요. 이 파일은 누가 어느 계정으로 작업하든 같은 규칙을 지키도록 남겨 둔 안내예요.

## 꼭 지킬 규칙
- **답은 항상 한국어로**, 쉬운 말로 해요. 사용자는 개발자가 아니에요.
- 화면 글에서는 "성도" 대신 **"멤버"**라고 써요.
- **"최고 관리자"라는 말·표시는 앱 어디에도 보이지 않게** 해요. 멤버들은 그런 계정이 있는 줄 몰라야 해요. 그 계정은 멤버 목록에서 그냥 한 사람으로 보여요. 화면에 보이는 자격 표시는 "관리자" 하나뿐이에요.
- 화면은 단순하게: **꼭 필요한 버튼과 글만** 둬요. 버튼과 설명을 늘리지 말아요.
- 사용자가 고르라고 하지 않은 것은 바꾸지 않아요. 부탁받은 부분만 고쳐요.
- 통독:
  - 일정 파일(`src/data/plans/*.json`)은 고치지 않아요.
  - 사용자 진도는 확인 없이 지우지 않아요. 탭을 숨길 때도 진도는 그대로 둬요.
  - 일정을 저절로 미루지 않아요.
  - 초기화 창에는 "되돌릴 수 없어요"를 보여 주고, 두 번 확인받아요.
  - 다른 성경 앱의 화면·로고·문구를 따라 하지 않아요.
- 기존의 읽기·듣기·필사·낭독 동작은 따로 부탁받지 않으면 바꾸지 않아요.
- 비밀 키(우리말샘 API 키 등)나 개인 이메일은 저장소·커밋·화면에 넣지 않아요. `.env.production`에 있는 Supabase 주소와 공개(anon) 키는 원래 앱에 들어가는 값이라 괜찮아요.
- 커밋 메시지에 AI 모델 이름은 넣지 않아요.

## 배포
- **main에 push하면 Cloudflare Workers가 자동으로 배포**해요.
  - 앱 주소: https://malsseum.per100g.workers.dev
  - 설정 파일: `wrangler.jsonc`, `worker/app.js`
- 예전 주소(malsseum-f9zn.netlify.app)는 새 주소로 보내기만 해요. 화면은 `old-address/`, 설정은 `netlify.toml`이에요.
- 음성 파일은 별도 Worker(https://malsseum-audio.per100g.workers.dev/)에서 받아요. 코드는 `worker/audio.js`이고, 설명은 `worker/README.md`에 있어요.
- 배포한 뒤에는 실제 사이트의 `assets/index-*.js`에 바뀐 내용이 들어갔는지 확인해요.

## 서버 (Supabase)
- 프로젝트 ref는 `zfmwigdhrkpoqtmlcqwr`이에요.
- **SQL은 사용자가 직접 Supabase → SQL Editor에서 실행**해요. 그래서 바꿀 때는 이렇게 해요.
  1. `supabase/*.sql` 파일을 만들거나 고쳐요. 여러 번 실행해도 괜찮게 만들어요.
  2. 그 파일을 사용자에게 보내고, 붙여 넣는 방법을 알려 줘요.
- 실행 순서와 각 파일의 설명은 README의 "Supabase" 부분과 각 파일 첫 줄 주석에 있어요.
- 권한:
  - 멤버는 `profiles`에서 `nickname`만 직접 고칠 수 있어요.
  - 나머지 값은 `security definer` 함수(RPC)로만 바꿔요. 예: `set_admin`, `set_hide_log`, `set_memory`, `rename_me`.
- 로그인 방식:
  - 이름으로 로그인해요. 아이디는 성의 영어 표기에 번호를 붙여요(예: kim1).
  - 이메일은 `{아이디}@hakjang.kr`로 만들어요.
  - 비밀번호는 숫자 4자리이고, 서버로 보낼 때 뒤에 `-hakjang`을 붙여요.
- 역할(`profiles.role`): `member`, `admin`, `super`. `super`는 앱 화면에 절대 표시하지 않아요.

## 코드 구조
- React 19 + Vite + TypeScript로 만든 PWA예요.
- 기록은 기기(IndexedDB)에 먼저 저장해요. 로그인하면 Supabase `items` 테이블과 동기화해요.
- 주요 파일:
  - `src/App.tsx`: 화면 전체, 탭, 플레이어, TV 모드
  - `src/components/`: 화면별 컴포넌트 (`Cloud.tsx` = 로그인·내 정보·그룹, `Tongdok.tsx` = 통독)
  - `src/lib/`: 데이터와 로직 (`sync.ts` = 로그인·동기화, `plan*.ts` = 통독, `model.ts` = 설정·기록)
  - `public/bible`, `public/timings`: 본문 데이터, 절마다 음성이 시작하는 시간
- 기기 안에만 두는 설정은 localStorage의 `md.*` 키에 저장해요. 예: TV 모드 `md.tv`.

## 확인하는 방법
```bash
npm install
npm run build     # 타입 검사 + 빌드
npm test          # 단위 시험 (통독 일차 계산 등)
npx vite preview --port 4173   # 빌드한 앱 띄우기 → Playwright로 화면 확인
```
- **업데이트할 때마다 휴대폰(320·360·390px), 패드(768·1024px), 컴퓨터(1280px) 화면을 모두 띄워 눈으로 확인해요.** 가로로 넘치지 않는지, 글이 이상한 곳에서 줄바꿈되지 않는지 봐요.
- 시험 브라우저(크롬)와 아이폰(사파리)은 줄바꿈이 달라요. `4/4`처럼 빗금이 든 말은 아이폰에서 나뉘니 `.nw`로 묶어요.
- Supabase 요청은 Playwright `page.route`로 가짜 응답을 만들어 시험해요. 실제 서버 데이터는 건드리지 않아요.
- 자세한 기능 설명(통독, TV 모드, 모아보기 내보내기 등)은 `README.md`에 있어요.
