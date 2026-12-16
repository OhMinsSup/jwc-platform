# @jwc/performance

Core Web Vitals 실험실 측정 엔진(`src/`)과 `apps/web` 프로덕션 모바일 성능 예산·글꼴 교체 회귀 검사 스위트(`e2e/`, `playwright.config.ts`). 조건·예산·실행 안내는 [성능 측정 안내서](../../docs/guides/performance.md), 결정 기록은 [ADR-0016](../../docs/adr/0016-page-performance-budgets.md), [ADR-0017](../../docs/adr/0017-font-swap-layout-stability.md), [ADR-0035](../../docs/adr/0035-playwright-config-and-performance-package.md)에 있습니다.

## 구조

- `src/`: 앱을 모르는 범용 실험실 측정 코어(`budgets`, `statistics`, `metrics`, `diagnostics`, `measure`). `apps/*`를 import하지 않는다(린트 강제).
- `e2e/`: `apps/web` 프로덕션 preview 대상 시나리오, D1 시드, gzip 프록시, Playwright 스펙(`pages.spec.ts`, `font-swap.spec.ts`).
- `test/`: Vitest 단위 테스트(p75 집계, `apps/web` 라우트 커버리지 누락 검사, 오프라인 환경 선택 검증).

## 규칙

- 공개 더미 환경(`config/env/performance/.dev.vars`)과 별도 로컬 D1(`apps/web/.void/performance`)만 사용한다. 실제 `.env`나 원격 토큰을 읽지 않는다.
- 성능 보고서(`test-results/**/vitals.json`)에 세션·신청 ID·답변·개인정보를 남기지 않는다.
- `typecheck`·E2E·`dev`와 동시에 실행하지 않는다(공유 `.void` 상태 및 CPU 간섭 방지).

## 명령

- `pnpm test` (루트, 단위 테스트 `test/*.test.ts`)
- `pnpm test:performance` 또는 `pnpm -C packages/performance test:performance` (로컬 전용, `PERFORMANCE_SAMPLES=1`로 표본 수 조정 가능)
- `pnpm -C packages/performance test:performance --grep '관리자 목록의 글꼴'` (글꼴 교체 회귀 검사 단독 실행)
