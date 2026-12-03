# ADR-0030: 원티드 Montage v4.4.0 디자인 언어 채택 (CSS-first + `@ui-sdk/react` 통합)

- 상태: 채택 (Accepted, ADR-0008 대체)
- 작성일: 2026-12-03

## Problem 1-Pager

- **배경**: ADR-0029에서 `@jwc/ui` 프리미티브를 `@ui-sdk/react` + `presentation="auto"`로 통합한 뒤, 원티드 웹 디자인 시스템 **Montage (`@montage-ui/*` v4.4.0)** 를 프로젝트 디자인 언어로 적용하고자 한다.
- **문제**:
  1. `@montage-ui/core@4.4.0`은 Emotion CSS-in-JS + Radix 13개 패키지 + `@floating-ui/react` + `dayjs`(8.6MB dist)와 Next.js 전용 캐시(`@montage-ui/nextjs`), `data-theme="dark"` JS 토글에 묶여 있어 TanStack Start + Cloudflare Workers SSR, CSP, ADR-0016 성능 예산, ADR-0029 `presentation="auto"` 바텀 시트와 정면 충돌한다.
  2. 기존 typie 토큰은 `packages/ui/src/styles/globals.css`, `packages/ui-patterns/src/styles/patterns.css`, `apps/web/src/styles.css` 세 곳에 중복 정의되어 있었고, 임의 크기(`text-[*px]`)·자간(`tracking-[...]`) 누수가 50곳 이상 흩어져 있었다.
  3. `StatusBadge`가 원시 Tailwind 클래스를 받아 도메인 레이어(`form-status.ts`)에 UI 스타일 문자열이 누수되어 있었다.
- **목표**: 런타임 CSS-in-JS 없이 Tailwind v4 CSS-first 단일 시맨틱 토큰 심(`packages/ui/src/styles/globals.css` + `typography.css`) 위에 Montage v4.4.0의 공식 색상·반투명 선·5단계 엘리베이션·타이포그래피 스케일·컴포넌트 지오메트리를 구현한다.
- **비목표**: `@montage-ui/core` 런타임 패키지 설치, JS 다크모드 토글 도입, 관리자 인증 표기(`JWC`) 변경(ADR-0022 유지).
- **제약**: ADR-0016 CWV 예산(LCP ≤ 2500ms, INP ≤ 200ms, CLS ≤ 0.1), ADR-0017 글꼴 교체 CLS 회귀 금지(`PageHeader` `basis-48`), ADR-0022 브랜드 자산 계약(`brand-assets.test.ts`), ADR-0029 `@ui-sdk/react` + `presentation="auto"` seam을 모두 보존한다.

## 대안 비교

| 대안                                                                                 | 장점                                                                                                              | 단점 / 위험                                                                                                                                         | 결론     |
| ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| **A) `@montage-ui/core` 직접 설치**                                                  | 공식 React 컴포넌트 API를 그대로 사용                                                                             | Emotion 런타임 주입(Cloudflare Workers + TanStack Start SSR 스트리밍 부적합), Radix 중복 번들(8.6MB), `presentation="auto"` 상실, JS 다크 토글 필요 | 기각     |
| **B) Tailwind v4 CSS-first로 Montage v4.4.0 디자인 언어 구현 (`@jwc/ui` seam 유지)** | 0KB 런타임 CSS-in-JS, `@ui-sdk/react` `presentation="auto"` 유지, `prefers-color-scheme` CSP 호환, 단일 토큰 소스 | Montage 신규 토큰/컴포넌트 규격을 CSS 토큰과 `@jwc/ui` 어댑터로 직접 동기화해야 함                                                                  | **채택** |

## 결정

| 항목                        | 값 / 규격                                                                                                                                                                                      |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 토큰 단일 소스              | `packages/ui/src/styles/globals.css`(색·반경·엘리베이션) + `packages/ui/src/styles/typography.css`(`@utility type-*`). `patterns.css`와 `apps/web/src/styles.css`의 중복 토큰·미사용 토큰 제거 |
| 캔버스 · 표면               | 라이트: 캔버스 `#f7f7f8`, 카드 `#ffffff`, 상승 `#ffffff`, 딤머 `#17171985` / 다크: 캔버스 `#0f0f10`, 카드 `#1b1c1e`, 상승 `#212225`, 딤머 `#171719bd`                                          |
| 글자 위계 (WCAG AA ≥ 4.5:1) | Montage CoolNeutral 팔레트 기반: 라이트 `#171719` / `#5a5c63` / `#70737c`, 다크 `#f7f7f8` / `#aeb0b6` / `#989ba2`                                                                              |
| 반투명 선                   | `--rule` `#70737c14`/`#70737c38`, `--border` `#70737c29`/`#70737c47`, `--input` `#70737c38`/`#70737c52`, `--border-strong` `#70737c52`/`#70737c73`                                             |
| 브랜드 주 강조색            | Montage Blue `#0066ff`(hover `#005eeb`, active `#0054d1`, subtle `#0066ff0d`, halo `#0066ff1f`) / 다크 `#3385ff`(`#1a75ff`, `#0066ff`, `#3385ff14`, `#3385ff2e`)                               |
| 상태 팔레트                 | Positive `#00bf40`/`#1ed45a`, Cautionary `#ff9200`/`#ffa938`, Negative `#e52222`/`#ff6363`, Info `#0066ff`/`#3385ff` + 8% 반투명 면(`*-soft`)·연한 테두리(`*-line`)                            |
| 글꼴 · 타이포               | 원티드 공식 **Wanted Sans Variable 1.0.3** 단일 체계(`suit.css` 제거). Montage 공식 16단계 `@utility type-display2` ~ `type-caption2`                                                          |
| 반경 · 엘리베이션           | 반경 6/8/10/12/16/20px(`sm`~`3xl`), 5단계 엘리베이션 그림자(`shadow-elev-xs`~`xl`)                                                                                                             |
| 피드백 · 배지               | `Callout` → Montage `SectionMessage`(12px 반경, 8% 반투명 상태 면). `StatusBadge` → Montage `ContentBadge`(6px 반경, 의미 어조 `tone` 기반 — 도메인 레이어에서 CSS 클래스 제거)                |
| 셸 · 인증                   | `AuthCard`: `.bg-grid` 제거, 중립 캔버스 + 상승 카드(`rounded-3xl shadow-elev-sm`). `AdminShell`: 흰 표면 사이드바 + 활성 메뉴 `bg-primary-subtle text-primary`                                |

## 영향 및 검증

- `apps/web/src/platform/brand.ts`, `public/site.webmanifest`, `public/favicon.svg`, `scripts/brand-image-sources.ts`, `test/brand-assets.test.ts`를 `#f7f7f8`/`#0f0f10` 캔버스와 `packages/ui/src/styles/globals.css` 단일 소스에 동기화한다.
- `apps/web/e2e/performance/font-swap.spec.ts`는 `wanted-05.css`의 핵심 한글 서브셋(`split.88.woff2`)으로 글꼴 교체 CLS 회귀를 계속 검증한다.
