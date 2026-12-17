# ADR-0037: 폼·채팅 UI의 `@jwc/ui-patterns` 이전 및 TanStack Query·Store 통합

- **상태**: 채택 (2026-12-17). 작성 중 초안 저장(결정 2의 초안 부분)은 [ADR-0038](0038-compiled-form-layout-and-feature-order.md)이 대체
- **관련 문서**: [구조 한눈에](../architecture.md), [웹 화면과 UI](../rules/web.md), [ADR-0032](0032-tanstack-form-for-admin-forms.md), [ADR-0033](0033-package-boundaries-and-column-tables.md)

## 배경과 문제

1. `apps/web/src/features/form-engine/`에 기본 폼 렌더러(`fields/*`, `field-view`, `review-view`, `entry-question`, `step-parts`)와 OpenBot 기반 에이전트 채팅 UI(`chat/*`, `chat.css`)가 앱 전용 어댑터(`store`, `useSubmit`, Turnstile, 라우터)와 섞여 있어, UI 모듈을 앱 컨텍스트 없이 단독 테스트·재사용하기 어려웠다.
2. 클라이언트 상태는 Zustand(`store.ts`, `editor-store.ts`), 폼 입력은 TanStack Form, 라우팅은 TanStack Router/Start, 서버 데이터 갱신은 수동 `useState(pending/error)` + `router.invalidate()`로 흩어져 있어 상태·캐시·무효화 규칙의 국소성(locality)이 떨어졌다.

## 결정

1. **제어형 Form / Chat UI 모듈을 `@jwc/ui-patterns`로 이동·심화한다**
   - `@jwc/ui-patterns`가 `@jwc/form-core`에 의존하고 `./form/*`, `./chat/*` 서브패스 모듈과 통합 `./styles.css`(`chat.css` 포함)를 제공한다.
   - `FormStepView`와 `ChatView`는 저장소·라우터·서버 함수를 모르는 순수 제어형 깊은 모듈(deep module)로 설계하고, `apps/web/src/features/form-engine/form-runner.tsx`는 얇은 어댑터로만 남긴다.
2. **클라이언트 상태를 TanStack Store(`@tanstack/react-store`)로 통일하고 Zustand를 제거한다**
   - 작성 중 초안(`features/form-engine/store.ts`, `sessionStorage` 동기화)과 폼 빌더 편집 스냅샷(`features/form-builder/ui/editor-store.ts`)을 `createStore` + `useSelector`로 전환한다.
3. **서버 데이터 조회·캐시·변경을 TanStack Query(`@tanstack/react-query` + `@tanstack/react-router-ssr-query`)로 통합한다**
   - `getRouter()`에서 요청마다 독립 `QueryClient`를 생성하고 `setupRouterSsrQueryIntegration` + `defaultPreloadStaleTime: 0`을 연결해 SSR 격리와 자동 dehydrate/hydrate를 보장한다.
   - 기능별 `queries.ts`(`forms`, `submissions`, `admin-access`)에 쿼리 키·옵션을 모아 두고, 라우트 로더(`fetchQuery`) + 화면(`useSuspenseQuery`) + 변경(`useMutation` + 대상 쿼리 `invalidateQueries`)으로 일관되게 관리한다.

## 결과

- **장점**: UI 모듈이 앱·저장소에서 완전히 분리되어 `@jwc/ui-patterns` 단위에서 독립 검증 가능해졌고, 상태/캐시/라우팅/폼 전체가 TanStack 스택 하나로 일관화되었다.
- **트레이드오프**: `@jwc/ui-patterns`가 `@jwc/form-core`를 의존하게 되지만, `@jwc/form-core`는 순수 도메인 패키지이므로 의존 방향(`form-core → ui-patterns → web`)과 순환 없음 불변식을 그대로 유지한다.
