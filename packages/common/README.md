# @jwc/common

앱·패키지 공용 순수 유틸. 인코딩(base64·hex, 무작위 id), Web Crypto(HKDF 용도별 키, AES-GCM, HMAC), 서버 사이 서명 요청(`./signed-request`), 상수 레코드 키, FormData 텍스트 읽기를 제공합니다. 런타임 의존성이 없으며 Workers·브라우저·Node 어디서나 동작합니다. 공통 규칙은 [언어와 코드 스타일](../../docs/rules/language.md)에 있습니다.

## 규칙

- 앱(`apps/*`)을 import하지 않는다(린트 강제).
- 런타임 의존성 없이 Web 표준 API만 쓴다.
- 도메인 개념(폼, 응답)을 넣지 않는다. 두 곳 이상에서 쓰는 범용 함수만 둔다.
- `./testing`은 테스트 지원(가짜 `fetch`, 실패 단언) 전용이다. 운영 코드에서 import하지 않는다.

## 확장

새 유틸은 모듈별 subpath export(`./<이름>`)로 추가하고 테스트를 함께 둔다.

## 검증

- `pnpm -C packages/common typecheck`
- `pnpm test` (루트, `vite.config.ts`의 `test.projects`에 포함)
