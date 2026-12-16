# ADR-0035: 공용 Playwright 설정과 `@jwc/performance` 패키지 분리

- 상태: 채택 (Accepted)
- 작성일: 2026-12-17
- 관련 결정: ADR-0007(패키지 경계), ADR-0016(페이지 성능 예산), ADR-0017(글꼴 교체 레이아웃 안정성)

## Problem 1-Pager

- **배경**: `apps/web`에 Playwright 설정 파일이 2개(`playwright.config.ts`, `playwright.performance.config.ts`) 공존하고, `apps/web/e2e/performance/`에 성능 측정·프록시·시드·스펙 13개 파일이 기능 E2E 폴더 아래 섞여 있었다. 제품 코드가 쓰지 않는 `web-vitals` 의존성도 `apps/web`에 들어 있었고, 두 설정이 로캘·시간대·CI 환경 판별을 중복 정의했다.
- **문제**: (1) 기능 E2E가 `testIgnore: "**/performance/**"`로 성능 스펙을 피해 가야 하는 구조였다. (2) 성능 측정 엔진(`web-vitals`, CDP 스로틀링, nearest-rank p75, 리소스 진단)과 성능 스펙이 `apps/web`에 결합돼 독립 관리·재사용이 어렵다. (3) `configure-preview.mjs`가 이전 `.cloudflare/output/v0/` 경로에만 고정돼 있었다.
- **목표**: 공용 Playwright 베이스 설정을 `tooling/playwright`(`@jwc/playwright-config`)로, 성능 측정 엔진과 성능 Playwright 스위트를 `packages/performance`(`@jwc/performance`)로 분리하고 `apps/web`에는 기능 E2E `playwright.config.ts` 하나만 남긴다.
- **비목표**: 기능 E2E 시나리오 변경, Core Web Vitals 예산 수치 변경, CI에 성능 검사 추가(로컬 전용 유지).
- **제약**: `packages/*/src/**`는 `apps/*`를 import하지 않는다(`LAYER_RULES`). 공유 의존성(`@playwright/test`, `dotenv-cli`)은 `pnpm-workspace.yaml` `catalog:`로 관리한다(`syncpack`).

## 결정

### 1. `tooling/playwright` (`@jwc/playwright-config`)

워크스페이스 공용 Playwright 설정 유틸(`./base`)을 둔다.

- `PLAYWRIGHT_LOCALE` (`ko-KR`), `PLAYWRIGHT_TIMEZONE` (`Asia/Seoul`), `DEFAULT_SERVER_START_TIMEOUT_MS` (`120_000`)
- `isCiEnvironment()` (Zod 경계 검증)
- `createPlaywrightConfig(config)` (공용 `use.locale`/`use.timezoneId` 기본값 병합)

### 2. `packages/performance` (`@jwc/performance`)

- `src/`: 앱을 모르는 순수 실험실 측정 코어(`budgets`, `statistics`, `metrics`, `diagnostics`, `measure`).
- `e2e/` + `playwright.config.ts`: `apps/web` 프로덕션 preview 대상 시나리오(`pages.spec.ts`, `font-swap.spec.ts`), 자체 fixture·시드·gzip 프록시·preview 바인딩 패치(`configure-preview.mjs`는 `.cloudflare/output/v1`과 `v0`를 순서대로 탐색).
- `test/` + `vitest.config.ts`: p75 집계 테스트, `apps/web/src/routes` 커버리지 누락 검사, `with-env:performance` 오프라인 환경 선택 검사.

### 3. `apps/web` 정리

- `playwright.performance.config.ts`, `e2e/performance/`, `test/performance-*.test.ts`, `web-vitals` 의존성 제거.
- `apps/web/playwright.config.ts`는 기능 E2E 전용으로 `@jwc/playwright-config/base`를 사용(`testIgnore` 제거).
- 루트 `package.json`에 `test:e2e`, `test:performance` 스크립트 추가.

## 대안 비교

- **A) `tooling/playwright` + `packages/performance` 분리 (채택)**
  - 장점: `apps/web`에 Playwright 설정 1개만 남고 `web-vitals`가 빠진다. 공용 Playwright 설정과 성능 측정 코어·스위트의 책임 경계가 명확하다.
  - 단점: 워크스페이스 패키지가 2개 늘고 성능 시드가 `WEB_APP_DIR` 기준 `cwd`로 `apps/web` 빌드/D1 명령을 실행한다.
  - 위험: `cwd`·경로 오설정으로 preview/D1 시드 실패 가능 → 단위 테스트와 실제 성능 스위트 실행으로 검증.
- **B) 측정 엔진만 `packages/performance`로 빼고 `playwright.performance.config.ts`·스펙은 `apps/web`에 유지**
  - 장점: `apps/web` 상대 경로가 짧다.
  - 단점: `apps/web`에 Playwright 설정 2개와 `e2e/performance/`가 그대로 남는다.

## 영향도

- 기능 E2E 실행 명령(`pnpm -C apps/web test:e2e`)과 CI 워크플로는 그대로 유지된다.
- 성능 검사 실행 명령은 `pnpm test:performance` (또는 `pnpm -C packages/performance test:performance`)로 통일된다.
