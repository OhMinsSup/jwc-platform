---
title: 페이지 성능 검증 안내
about: @jwc/performance를 이용한 전 페이지 모바일 Core Web Vitals 실험실 측정과 글꼴 교체 회귀 검사 절차
scope: ["packages/performance/**", "docs/performance/**"]
read_when: 페이지 성능 예산이나 글꼴 교체 레이아웃 안정성을 로컬에서 검증할 때
---

# 페이지 성능 검증 안내

> 다루는 것: Core Web Vitals 모바일 실험실 예산 검사(`@jwc/performance`), 글꼴 교체 회귀 검사, 운영 RUM과의 차이.
> 언제 읽나: 화면 번들·글꼴·렌더링을 바꾼 뒤 로컬에서 성능 회귀를 확인할 때.
> 함께 볼 문서: [시험 규칙](../rules/testing.md), [웹 화면과 UI 규칙](../rules/web.md), [2026-11-09 기준선 보고서](../performance/pages-2026-11-09.md).

## 요약

- Google의 Core Web Vitals Good 기준(**LCP ≤ 2,500ms, INP ≤ 200ms, CLS ≤ 0.1**)을 전 페이지(공개·인증·관리자·404 17개 화면)에 적용합니다.
- 실행은 로컬 단독 명령 `pnpm test:performance`(또는 `pnpm -C packages/performance test:performance`)를 사용하며, 디버깅 시 `PERFORMANCE_SAMPLES=1`로 표본 수를 줄일 수 있습니다.
- `apps/web`의 production 빌드를 공개 더미 환경(`config/env/performance/.dev.vars`)과 별도 D1(`.void/performance`)·메모리 응답 저장소·로컬 gzip 프록시(`:5181`) 위에서 측정합니다.
- 같은 스위트에서 375px·412px·1280px 글꼴 폭 교체 CLS 회귀 검사도 실행합니다.

## 측정 조건과 명령

| 항목          | 설정                                                                                       |
| ------------- | ------------------------------------------------------------------------------------------ |
| 기기·네트워크 | Pixel 7 viewport, cold cache, CPU 4x 제한, 다운로드 1.6Mbps · 업로드 0.75Mbps · 지연 150ms |
| 표본·집계     | 페이지당 기본 5회 직렬 측정, nearest-rank p75 및 min/max 기록                              |
| 실행 명령     | `pnpm test:performance` (`PERFORMANCE_SAMPLES=1 pnpm test:performance`)                    |
| 글꼴 검사만   | `pnpm -C packages/performance test:performance --grep '관리자 목록의 글꼴'`                |
| 산출물        | `packages/performance/test-results/**/vitals.json` (세션·신청 ID·답변 미포함)              |

- `typecheck`·`dev`·`test:e2e`와 동시에 실행하지 않습니다(공유 `.void` 상태와 CPU 간섭 방지).
- 새 화면 라우트가 `apps/web/src/routes/`에 추가되면 `packages/performance/test/coverage.test.ts`가 시나리오 누락을 실패로 알립니다.
- 다음 paint 없이 문서를 떠나는 링크 클릭은 INP 미보고로 남기며 0으로 대체하지 않습니다.

## 실험실 측정과 운영 지표의 차이

- 실험실 5회 p75는 회귀 탐지용이며 실제 사용자 28일 CrUX 75백분위를 대신하지 않습니다.
- 운영에서 PostHog 키가 설정되면 `@jwc/analytics`가 DOM attribution과 신청 ID를 제거한 LCP·INP·CLS 숫자만 수집합니다(문서 수명 기준).

## 관련 파일

| 파일                                                                                     | 무엇                               |
| ---------------------------------------------------------------------------------------- | ---------------------------------- |
| [packages/performance/README.md](../../packages/performance/README.md)                   | `@jwc/performance` 패키지 구조     |
| [docs/performance/pages-2026-11-09.md](../performance/pages-2026-11-09.md)               | 2026-11-09 전 페이지 기준선 보고서 |
| [docs/adr/0016-page-performance-budgets.md](../adr/0016-page-performance-budgets.md)     | 성능 예산 결정 기록                |
| [docs/adr/0017-font-swap-layout-stability.md](../adr/0017-font-swap-layout-stability.md) | 글꼴 교체 회귀 분석                |
