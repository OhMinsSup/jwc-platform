# @jwc/analytics

브라우저 제품 분석(PostHog) 래퍼. 이벤트·기능 플래그 카탈로그, URL 정리, 경로+플래그 기반 세션 리플레이, Core Web Vitals 숫자 수집을 맡습니다. `posthog-js`는 처음 사용할 때 동적으로 불러옵니다. 공통 규칙은 [웹·UI](../../docs/rules/web.md)와 [보안·비밀값](../../docs/rules/security.md)에 있습니다.

## 규칙

- 앱(`apps/*`)을 import하지 않는다(린트 강제).
- 브라우저 전용이며 키가 없거나 SSR이면 아무 일도 하지 않는다. `posthog-js`를 불러오는 동안의 호출은 순서대로 최대 50개 모아 뒀다가 로드 직후 보낸다(첫 화면 이벤트 유실 방지).
- 개인정보 기본값: 자동 수집 끔, 익명 프로필 없음, 리플레이는 플래그 + 허용 경로에서만 켜고 모든 입력·글자를 가린다.
- 이벤트·플래그 표와 URL 정리 규칙은 앱(`apps/web/src/platform/analytics/events.ts`)이 데이터로 넘긴다.
- Core Web Vitals는 LCP·INP·CLS 숫자만 수집한다. 상세 이벤트·DOM attribution은 제거하고 URL 정리도 동일하게 적용한다. 문서 수명 지표를 SPA 내부 이동별 지표로 해석하지 않는다.

## 확장

새 이벤트·플래그는 앱 [events.ts](../../apps/web/src/platform/analytics/events.ts) 표에 추가한다.

## 검증

- `pnpm -C packages/analytics typecheck`
- `pnpm test` (루트, `vite.config.ts`의 `test.projects`에 포함)
