# @jwc/observability

관측성: 요청 범위(`requestId`), 이벤트 카탈로그 기반 허용 목록 로거, 오류 추적·제품 이벤트 PostHog 서버 전송(HTTP batch), 워커 진입점 감싸기. 이벤트 표는 앱이 데이터로 넘깁니다. 공통 규칙은 [서버 구조](../../docs/rules/server.md)와 [보안·비밀값](../../docs/rules/security.md)에 있습니다.

## 규칙

- 앱(`apps/*`)을 import하지 않는다(린트 강제).
- 이벤트 표(카탈로그)는 앱이 데이터로 넘긴다. 로거는 선언된 필드만 내보내고 전화번호 형태 문자열을 가린다.
- 관측이 서비스를 막지 않는다: PostHog 전송은 범위가 끝난 뒤 `waitUntil`로 보내고, 실패는 결과 값으로만 돌려준다.
- 사용자 문장이 아니라 오류 코드와 정리된 내부 문장만 오류 추적에 보낸다.

## 확장

새 이벤트는 앱의 [events.ts](../../apps/web/src/platform/server/telemetry/events.ts)에 필드와 함께 한 줄 추가한다(이 패키지는 바꾸지 않는다).

## 검증

- `pnpm -C packages/observability typecheck`
- `pnpm test` (루트, `vite.config.ts`의 `test.projects`에 포함)
