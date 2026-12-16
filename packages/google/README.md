# @jwc/google

Google API 최소 클라이언트와 Google 형식 규칙(`./spreadsheet-ref`: 스프레드시트 ID·주소, 탭 이름 제한 — 순수 함수라 앱 `domain`에서도 사용). 서비스 계정 JWT·토큰 공급자와 Sheets v4 REST(요청별 재시도 정책)를 제공하며, `fetch` 주입으로 계약 테스트할 수 있습니다. 테스트용 가짜 Sheets는 `./testing`에 있습니다. 공통 규칙은 [서버 구조](../../docs/rules/server.md)에 있습니다.

## 규칙

- 앱(`apps/*`)을 import하지 않는다(린트 강제).
- Google API 응답은 `zod`로 검증한다. 형식이 다르면 재시도 가능한 오류로 던진다.
- 재시도 정책: 같은 결과를 내는 요청(읽기·덮어쓰기)은 `429`·`5xx`, 중복이 생기는 요청(행 추가·탭 생성)은 `429`만 재시도한다.
- `fetch`와 재시도 정책은 주입 가능하게 둔다(계약 테스트). 비밀값(개인 키, 토큰)을 오류 문장이나 로그에 넣지 않는다.

## 확장

새 API는 같은 `request(path, schema, init)` 헬퍼로 추가하고 `test/`에 기록된 `fetch`로 계약 테스트를 쓴다.

## 검증

- `pnpm -C packages/google typecheck`
- `pnpm test` (루트, `vite.config.ts`의 `test.projects`에 포함)
