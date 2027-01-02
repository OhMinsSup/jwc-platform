---
title: 웹 화면과 UI
about: TanStack Start 라우트, Montage 디자인 시스템(@jwc/ui·@jwc/ui-patterns), React Effect, 검색 노출과 브랜드 규칙
scope:
  [
    "apps/web/src/routes/**",
    "apps/web/src/features/*/ui/**",
    "apps/web/src/features/form-engine/**",
    "apps/web/src/platform/ui/**",
    "apps/web/src/platform/{brand,metadata,search,structured-data,crawler-files}.ts",
    "packages/ui/**",
    "packages/ui-patterns/**",
    "packages/analytics/**",
    "packages/print-editor/**",
  ]
read_when: 화면 라우트, UI 컴포넌트, 디자인 토큰, 폼 입력, 메타데이터·검색 노출을 고칠 때
---

# 웹 화면과 UI

> 다루는 것: 라우트 구성, Montage v4.4.0 디자인 시스템과 `@jwc/ui`·`@jwc/ui-patterns`, React Effect, 검색 노출·브랜드 규칙.
> 언제 읽나: 프론트엔드 화면·컴포넌트·스타일·메타데이터를 추가하거나 고칠 때.
> 함께 볼 문서: [DESIGN.md](../../DESIGN.md), [폼 도메인](form-domain.md), [페이지 성능 검증 안내](../guides/performance.md).

## 요약

- 프리미티브는 `@ui-sdk/react`이며 **`@jwc/ui`가 유일한 어댑터 seam**입니다. 앱과 패턴 패키지에서 `@ui-sdk/*`를 직접 import하지 않습니다.
- 디자인 토큰은 Montage v4.4.0 CSS-first(`packages/ui/src/styles/globals.css`·`typography.css`)가 단일 소스이며, 임의 글꼴 크기·자간·HEX 색상 유틸리티는 린트 `jwc/no-arbitrary-design-tokens`가 차단합니다.
- `@jwc/ui-patterns`는 공통 UI 패턴뿐 아니라 제어형 폼 렌더러(`@jwc/ui-patterns/form/*`)와 에이전트 채팅 UI(`@jwc/ui-patterns/chat/*`)를 소유합니다. 앱(`apps/web`)은 초안 저장소(localStorage)·TanStack Query·Turnstile만 어댑터로 연결합니다.
- 폼 빌더 편집 상태는 **TanStack Store(`@tanstack/react-store`)**, 작성 중 초안은 **`platform/ui/browser-store`(동기 localStorage + `useSyncExternalStore`)**, 서버 데이터 조회·캐시·뮤테이션은 **TanStack Query(`@tanstack/react-query` + `@tanstack/react-router-ssr-query`)**로 관리합니다 (ADR-0037, ADR-0038).
- `useEffect`는 외부 시스템 동기화와 구독·해제에만 사용하며 남기는 이유를 코드에 적습니다. 파생 값은 렌더에서, 사용자 동작은 이벤트 핸들러에서 처리합니다.
- 검색·AI 노출은 기본 `noindex`이며 홈과 접수 중인 공개 폼만 `apps/web/src/platform/search.ts` 정책으로 노출합니다.

## UI 계층 구조

```mermaid
flowchart LR
  sdk["@ui-sdk/react · @ui-sdk/core"] --> ui["@jwc/ui (어댑터 · Montage 토큰)"]
  ui --> pat["@jwc/ui-patterns (재사용 조합 패턴)"]
  ui --> web["apps/web (routes · features/*/ui · form-engine)"]
  pat --> web
```

| 항목                       | 규칙                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | 자리                                                                                                                              |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| 시맨틱 토큰·타이포         | `type-*` 스케일과 시맨틱 색 토큰만 사용 (`text-[15px]`·`bg-[#…]` 린트 차단)                                                                                                                                                                                                                                                                                                                                                                                                                                      | `packages/ui/src/styles/{globals,typography}.css`                                                                                 |
| 모바일 오버레이            | `Dialog`·`Select`·`DropdownMenu`·`DatePickerRoot`는 기본 `presentation="auto"`(모바일 바텀 시트)                                                                                                                                                                                                                                                                                                                                                                                                                 | `packages/ui/src/lib/presentation.ts`                                                                                             |
| 화면 키보드·안전 영역      | viewport `interactive-widget=resizes-content`(Android) + 루트 `useDocumentViewport`가 `<html>`에 `--keyboard-inset`·`--visual-viewport-*`·`data-keyboard`를 씀(iOS). 하단 고정 입력은 `bottom: var(--keyboard-inset)`, 입력 글자는 모바일 16px 이상(iOS 확대 방지). 채팅은 답을 보낼 때 같은 이벤트 안에서 다음 입력창으로 포커스를 넘겨(`commitKeepingKeyboard`) 키보드를 닫지 않고, 스크롤과 겹치는 View Transition은 쓰지 않음. 좌우 safe area는 `body` 패딩, body 밖 오버레이(시트·서랍·전체 화면)는 각자 둠 | `packages/ui/src/lib/viewport.ts`, `packages/ui-patterns/src/chat/keyboard-handoff.ts`, `e2e/{mobile-keyboard,safe-area}.spec.ts` |
| 밀어내기 서랍(push drawer) | 왼쪽 내비게이션 서랍은 `<Drawer push>`로 열어 가장 가까운 `PushDrawerScope`(공개 틀·관리자 틀·전체 화면 미리보기)를 서랍 폭(`min(85vw, 20rem)`)만큼 함께 밀어냄(끌기 진행률도 따라감). 서랍 내용 폭은 `PUSH_DRAWER_CONTENT_CLASS`로 맞춤. 서랍 뿌리와 Outlet은 Scope가 늘 들고 있음 — 라이브러리 Outlet은 연결된 서랍이 붙거나 떨어질 때 감싼 화면을 다시 만들어 상태를 잃기 때문. 한 Scope에 push 서랍은 하나                                                                                                   | `packages/ui/src/components/push-drawer.tsx`, `e2e/push-drawer.spec.ts`                                                           |
| 뒤 화면을 쓰는 바텀 시트   | 시트를 연 채 뒤 화면도 만져야 하면 `<Drawer driver="pointer" modal={false}>`와 `<DrawerContent showBackdrop={false}>`를 함께 씀. 터치의 기본 방식(scroll-snap)은 화면 전체를 덮어 뒤를 누를 수 없음                                                                                                                                                                                                                                                                                                              | `apps/web/src/features/widgets/ui/print/panel-sheet.tsx`, `e2e/print-mobile.spec.ts`                                              |
| 아이콘                     | `lucide-react`만 사용, UI 텍스트에 이모지 금지                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `packages/ui`, `apps/web`                                                                                                         |
| 안내·상태·입력             | `Callout`, `StatusBadge`, `DatePicker`/`TimePicker`/`DateTimePicker`, `DateTimeText` 사용                                                                                                                                                                                                                                                                                                                                                                                                                        | `packages/ui-patterns/src/components/`                                                                                            |
| 폼·채팅 UI 모듈            | 제어형 `FormStepView`·`ChatView`·`chat.css`를 `@jwc/ui-patterns`가 소유                                                                                                                                                                                                                                                                                                                                                                                                                                          | `packages/ui-patterns/src/{form,chat}/`                                                                                           |
| 상태·서버 데이터           | 클라이언트 상태는 TanStack Store(`createStore`/`useSelector`), 서버 데이터·변경은 TanStack Query                                                                                                                                                                                                                                                                                                                                                                                                                 | `apps/web/src/{router.tsx,features/*/queries.ts}`                                                                                 |
| 관리자 정적 폼             | TanStack Form(`@tanstack/react-form`)으로 필드 상태·오류 처리                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `apps/web/src/features/*/ui/`                                                                                                     |
| 라이브 카탈로그            | 비노출 경로 `/design-system`에서 토큰·오버레이·패턴 확인                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `apps/web/src/routes/design-system.tsx`                                                                                           |

## 위젯 (`/lab`)

위젯은 코드로 하나씩 만들어 배포하는 화면입니다. 화면에서는 **Labs**라고 부르고, 공개 머리 줄과 관리자 메뉴에서 들어갑니다. 검색에는 노출하지 않습니다(`noindex`, robots 차단). 서버 함수와 D1을 쓰지 않고, 데이터는 이 브라우저에만 둡니다.

| 차례 | 할 일                                                                                                                                                                         | 자리                                                    |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| 1    | 위젯 화면을 정적 라우트로 추가(동적 ID 없음). 틀은 `PublicShell`로 감싸고, 작은 화면을 꽉 채우는 편집기는 `immersive`를 준다                                                  | `apps/web/src/routes/lab/<위젯>.tsx`                    |
| 2    | 화면은 `ui/`에, 편집 모델처럼 큰 순수 로직은 위젯 이름의 패키지로 추가(예: `@jwc/print-editor`)                                                                               | `apps/web/src/features/widgets/ui/`, `packages/<위젯>/` |
| 3    | 목록에 이름·설명·경로 한 줄 추가(빠지면 `widgets.test.ts` 실패)                                                                                                               | `apps/web/src/features/widgets/catalog.ts`              |
| 4    | 저장이 필요하면 작은 값은 `browserStore`, 파일처럼 큰 값은 IndexedDB(`ui/print/print-storage.ts` 참고) 사용. 키는 `jwc-form-widget:<위젯>:v1`, 저장 모양이 바뀌면 버전을 올림 | `apps/web/src/platform/ui/browser-store.ts`             |
| 5    | 성능 시나리오 한 줄 추가(빠지면 `coverage.test.ts` 실패)                                                                                                                      | `packages/performance/e2e/pages.ts`                     |

위젯에서 이미지를 줄이거나 바꾸는 무거운 일은 Web Worker에 맡깁니다(`ui/print/image-optimizer.ts`, `optimize.worker.ts`). 올린 원본은 그대로 저장하고 줄인 것은 메모리에만 두며, 준비되기 전이거나 워커를 쓸 수 없으면 원본을 씁니다. 화질을 올린 직후처럼 줄인 것이 고른 화질에 모자라면 화면에는 잠깐 보여도 인쇄물에는 쓰지 않습니다.

위젯이 저장한 작업은 덮거나 지우기 전에 지킵니다. 저장한 작업을 읽지 못했으면 저장하지 않고, 화면을 떠난 뒤에 끝난 일은 버리며, 여러 탭에서 열면 마지막에 연 탭만 저장합니다(`ui/print/print-session.ts`, `print-storage.ts`).

## 검색 노출 · 브랜드 · 분석

- **검색 정책**: `apps/web/src/platform/search.ts` 한 곳에서 정합니다. 새 화면은 root의 `noindex`를 그대로 두고, 공개 색인 대상만 `indexableHead`·`jsonLdScript`를 사용합니다. 개인 신청 내역·토큰·질의 문자열은 canonical과 구조화 데이터에 넣지 않습니다.
- **브랜드 자산**: 서비스 이름은 `apps/web/src/platform/brand.ts`, 파비콘·앱 아이콘·OG 이미지는 `apps/web/public/favicon.svg` 원본에서 `pnpm -C apps/web brand:images`로 생성합니다.
- **브라우저 분석(`@jwc/analytics`)**: PostHog 키가 없거나 SSR이면 무동작합니다. 자동 수집을 끄고 URL에서 신청 ID를 제거하며, Web Vitals는 LCP·INP·CLS 숫자만 수집합니다.

## 관련 파일

| 파일                                                                     | 무엇                              |
| ------------------------------------------------------------------------ | --------------------------------- |
| [DESIGN.md](../../DESIGN.md)                                             | Montage v4.4.0 디자인 규격 전체   |
| [packages/ui/README.md](../../packages/ui/README.md)                     | `@jwc/ui` 어댑터와 `@ui-sdk` 표   |
| [packages/ui-patterns/README.md](../../packages/ui-patterns/README.md)   | `@jwc/ui-patterns` 조합 패턴 목록 |
| [packages/analytics/README.md](../../packages/analytics/README.md)       | `@jwc/analytics` 브라우저 분석    |
| [apps/web/src/platform/search.ts](../../apps/web/src/platform/search.ts) | 검색·AI 노출 및 canonical 정책    |
