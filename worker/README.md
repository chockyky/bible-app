# 음성 Worker

`audio.js`는 비공개 R2 버킷 `malsseum-audio`의 `<책번호>/<장 3자리>.mp3`만 내보내요(Range 지원).
무료 Workers 요금제의 하루 요청 한도가 상한이라, 한도를 넘으면 그날 요청이 막힐 뿐 요금이 생기지 않아요.
R2 공개 주소(r2.dev)는 꺼 두세요.

배포: Cloudflare API `PUT /accounts/<id>/workers/scripts/malsseum-audio` (R2 바인딩 `AUDIO` → `malsseum-audio`), workers.dev 하위 도메인 사용.
