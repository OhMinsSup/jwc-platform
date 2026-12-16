---
title: 시험
about: 단위·계약·E2E·성능·문서 시험의 위치, 도구, 실행 명령, 공개 더미 환경과 격리 원칙
scope:
  [
    "apps/web/test/**",
    "apps/web/e2e/**",
    "apps/web/playwright.config.ts",
    "packages/*/test/**",
    "packages/performance/**",
    "tooling/playwright/**",
    "scripts/security/*.test.ts",
  ]
read_when: 테스트를 추가·수정하거나 검증 명령을 실행할 때
---

# 시험

> 다루는 것: 단위·계약·E2E·성능·문서 테스트의 위치, 도구, 명령, 오프라인 더미 환경과 격리 규칙.
> 언제 읽나: 테스트를 작성·수정하거나 변경을 검증할 때.
> 함께 볼 문서: [작업 흐름](workflow.md), [DB와 저장소](database.md), [페이지 성능 검증 안내](../guides/performance.md).

## 요약

- 새 코드에는 새 테스트, 버그 수정에는 먼저 실패하는 회귀 테스트를 추가합니다.
- 모든 단위·계약 테스트는 `vite-plus/test`에서 import하고 루트 `pnpm test`(`vp test run`)로 실행합니다.
- 외부 시스템은 계약 테스트·가짜 어댑터·내장 `node:sqlite`로 대체해 결정적이고 독립적으로 실행합니다.
- E2E(`pnpm test:e2e`)는 성공 경로와 실패 경로를 모두 포함하며 공개 더미 `config/env/test/defaults.env`만 사용합니다.
- 실제 `config/env/development/.env`와 배포 자격 증명은 테스트에서 절대 읽지 않습니다.

## 시험 묶음과 명령

```mermaid
flowchart LR
  unit["pnpm test (vp test run)"] --> pkg["packages/*/test (계약 · 순수 · SQLite)"]
  unit --> web["apps/web/test (도메인 · 오케스트레이션 · 마이그레이션 · 문서)"]
  unit --> sec["scripts/security/*.test.ts"]
  e2e["pnpm test:e2e (apps/web)"] --> pw1["Playwright · :5179 · .void/e2e · memory store"]
  perf["pnpm test:performance (@jwc/performance)"] --> pw2["Playwright · :5181 · .void/performance · preview"]
```

| 명령                                | 대상                                             | 환경 공급원                         |
| ----------------------------------- | ------------------------------------------------ | ----------------------------------- |
| `pnpm test`                         | 전 패키지·앱·보안 스크립트 단위·계약 테스트      | 독립 fixture (`node:sqlite`·메모리) |
| `pnpm test:e2e`                     | `apps/web/e2e/*.spec.ts` (기능 E2E)              | `config/env/test/defaults.env`      |
| `pnpm -C apps/web test:e2e:install` | Playwright Chromium 설치                         | —                                   |
| `pnpm test:performance`             | `packages/performance/e2e/*.spec.ts` (로컬)      | `config/env/performance/.dev.vars`  |
| `pnpm verify`                       | `check` + `check:deps` + `check:unused` + `test` | —                                   |

## 테스트 위치와 도구

| 영역                          | 위치                                                        | 핵심 도구·어댑터                                                     |
| ----------------------------- | ----------------------------------------------------------- | -------------------------------------------------------------------- |
| D1 스키마·쿼리·오류           | `packages/db/test/`, `apps/web/test/auth-migration.test.ts` | `@jwc/db/testing` (`node:sqlite` + `drizzle-orm/sqlite-proxy`)       |
| 응답 저장소 계약              | `packages/submission-store/test/`                           | `describeSubmissionStoreContract` (`@jwc/submission-store/contract`) |
| Google Sheets 클라이언트      | `packages/google/test/`                                     | `fetch` 주입 + `@jwc/google/testing`                                 |
| UI 토큰·패턴                  | `packages/ui/test/`, `packages/ui-patterns/test/`           | jsdom + Testing Library (`getByRole` 우선)                           |
| 제출·알림·가입 오케스트레이션 | `apps/web/test/`                                            | 순수 runner 팩토리 + 가짜/계약 어댑터                                |
| 기능 E2E                      | `apps/web/e2e/`                                             | `@jwc/playwright-config/base`, `apps/web/playwright.config.ts`       |
| 성능 예산·글꼴 교체           | `packages/performance/{src,e2e,test}/`                      | `web-vitals` + CDP 4x CPU/네트워크 스로틀링, 라우트 커버리지 검사    |
| 문서 틀·링크·의존 그림        | `apps/web/test/docs.test.ts`                                | `docs/README.md`·`docs/architecture.md`·`package.json` 대조          |

## 주의 사항

- **`typecheck`·`dev`·E2E·성능 검사는 동시에 실행하지 않습니다**: `.void/` 메타데이터와 CPU를 공유하므로 순차 실행합니다.
- **Playwright 기본 설정 공유**: `apps/web/playwright.config.ts`와 `packages/performance/playwright.config.ts`는 모두 `@jwc/playwright-config/base`를 사용합니다.
- **단언 수 제한**: 단위 테스트는 `vitest/max-expects` (블록당 최대 5회)를 따르고, E2E(`apps/web/e2e/**`, `packages/performance/e2e/**`)는 Playwright 전용 예외를 적용합니다.

## 관련 파일

| 파일                                                                   | 무엇                             |
| ---------------------------------------------------------------------- | -------------------------------- |
| [vite.config.ts](../../vite.config.ts)                                 | `test.projects`와 E2E 린트 예외  |
| [tooling/playwright/src/base.ts](../../tooling/playwright/src/base.ts) | 공용 Playwright 설정 팩토리      |
| [packages/db/src/testing.ts](../../packages/db/src/testing.ts)         | `node:sqlite` 테스트 DB 어댑터   |
| [apps/web/test/docs.test.ts](../../apps/web/test/docs.test.ts)         | 문서 틀·링크·의존 그림 자동 검증 |
