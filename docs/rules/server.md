---
title: 서버 구조
about: apps/web의 기능 단위(features/platform) 구조, 의존 방향, 서버 함수 경계, 오류 카탈로그, 관측성, 큐·크론
scope:
  [
    "apps/web/src/features/**",
    "apps/web/src/platform/**",
    "apps/web/queues/**",
    "apps/web/crons/**",
    "apps/web/server.ts",
    "packages/observability/**",
  ]
read_when: 서버 함수, 기능 서비스, 오류 분류, 로그·PostHog 관측, SMS 큐·크론을 바꿀 때
---

# 서버 구조

> 다루는 것: `apps/web` 서버 계층 배치, 의존 방향, 서버 함수·오류·관측·큐·크론 규칙.
> 언제 읽나: 서버 로직, 서버 함수, 오류 처리, 로그/분석, 큐·크론을 추가하거나 고칠 때.
> 함께 볼 문서: [DB와 저장소](database.md), [보안과 비밀값](security.md), [구조 한눈에](../architecture.md).

## 요약

- `apps/web/src/`는 기능 단위(`features/<기능>/`)와 공통 기반(`platform/`)으로 나눕니다.
- 의존 방향 `routes → features → platform → packages`, 기능 사이 순서(`FEATURE_ORDER`: 앞선 기능만 import), `features/*/domain|model`의 순수성(I/O·UI·바깥 계층 금지)은 `vite.config.ts`가 린트로 강제합니다. 두 기능이 함께 쓰는 화면 조각(Turnstile 확인, 브라우저 저장)은 `platform/ui`에 둡니다.
- 환경 변수는 `platform/server/runtime.ts`, `void/db`는 `platform/server/db.ts` 한 곳에서만 읽고 조립합니다.
- 모든 서버 실패는 오류 카탈로그(`platform/server/errors/catalog.ts`)로 분류하고, 사용자에게는 `DomainError` 문장만 노출합니다.
- 로그·분석 이벤트는 카탈로그에 먼저 선언하고, 큐 payload는 `encryptJson`으로 암호화합니다.

## 앱 계층 구조

```mermaid
flowchart LR
  routes["src/routes/ (파일 라우트)"] --> fns["features/*/functions*.ts (zod · toResult · audited)"]
  fns --> srv["features/*/server/ (해석기 · 조립)"]
  srv --> dom["features/*/domain|model/ (순수 판단 · I/O 금지)"]
  srv --> plat["src/platform/server/ (db · runtime · log · errors · security)"]
  plat --> pkgs["packages/*"]
```

| 경로                                | 역할                                                                                                                                          |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/features/<기능>/domain/`       | 순수 판단 함수와 공용 표·변환 (`form-builder`는 `model/` 사용). I/O·UI·`platform` 금지                                                        |
| `src/features/<기능>/server/`       | domain 결과를 실행하는 해석기. D1은 `platform/server/db.ts`, env는 `runtime.ts` 사용                                                          |
| `src/features/<기능>/functions*.ts` | TanStack Start 서버 함수 경계: zod 검증 → `adminOnly` → `toResult` → `audited`                                                                |
| `src/features/<기능>/ui/`           | 기능 전용 UI 컴포넌트 (2개 화면 이상 재사용 시 `@jwc/ui-patterns`로 이동)                                                                     |
| `src/platform/server/`              | `db.ts`, `runtime.ts`, `log.ts`, `errors/`, `telemetry/`, `security/`, `server-fn.ts`, `validation.ts`, `queue-config.ts`, `sms-transport.ts` |
| `queues/`, `crons/`, `server.ts`    | Cloudflare Workers 큐·크론 소비자와 `fetch` 진입점                                                                                            |

## 기능 모듈 목록

| 기능            | 책임                                                                                                                                                                 |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `forms`         | 폼 생성·초안·발행·상태, 정의 로드, 응답 시트 경계(`response-sheet.ts`), 폼 목록 UI                                                                                   |
| `submissions`   | 제출 계획·회비 집계(`domain/`), 제출·알림·신청 내역·관리자 목록·납입 변경(`server/`), 표 UI                                                                          |
| `push`          | 웹푸시 구독·발송 큐·입금 확인 알림(`server/`), 기기 알림 켜기와 공지 발송 UI                                                                                         |
| `design-system` | 디자인 시스템 카탈로그 화면(`/design-system`)                                                                                                                        |
| `admin-access`  | Better Auth·세션·`adminOnly`(클라이언트 번들 누수 방지용 독립 파일), 초대·가입, 감사 기록                                                                            |
| `form-builder`  | 관리자 폼 편집기 UI (순수 모델은 `@jwc/form-builder`)                                                                                                                |
| `form-engine`   | 정의 기반 공개 폼 렌더러 (필드 타입 → 컴포넌트 표)                                                                                                                   |
| `widgets`       | 브라우저에서만 동작하는 위젯의 표(`catalog.ts`)와 `/lab` 화면. 인쇄 편집기의 순수 모델은 `@jwc/print-editor`. 서버 함수·D1을 쓰지 않음([만드는 법](web.md#위젯-lab)) |

## 오류 · 관측 · 큐 규칙

- **오류 경계**: `classifyError`는 `DomainError`, `SubmissionStoreError`, `RateLimitExceededError`, `SmsSendError`, `ZodError`를 카탈로그 코드로 매핑하고, DB 원인 사슬은 `@jwc/db/errors`의 안전한 진단 코드만 기록합니다(SQL·파라미터 원문 전송 금지).
- **감사 기록**: 상태를 바꾸는 관리자 서버 함수는 `audited(admin, result => entry, run)`로 선언합니다. `detail`에는 원시값(id·버전·상태·불리언)만 넣고 개인정보를 넣지 않습니다.
- **관측 카탈로그**: 서버 이벤트는 `platform/server/telemetry/events.ts`, 클라이언트 이벤트는 `platform/analytics/events.ts`에 허용 필드를 먼저 선언합니다. PostHog 전송은 `waitUntil`에서 비동기 실행하며 서비스 요청을 막지 않습니다.
- **큐와 크론**: `queues/*.ts` 옵션과 `crons/*.ts`의 `cron`은 Void가 정적으로 읽으므로 리터럴만 씁니다. 배치·재시도 설정은 `src/platform/server/queue-config.ts` 한 곳에서 관리합니다. Void 래퍼가 `server.ts`를 거치지 않고 핸들러를 직접 부르므로, 새 핸들러는 자기 안에서 `observeTask`로 감쌉니다([ADR-0002](../adr/0002-rewrite-implementation-decisions.md)).
- **미들웨어 번들 경계**: `features/admin-access/server/admin-only.ts`는 TanStack Start 클라이언트 번들 트리쉐이킹을 위해 `session.ts`/`auth.ts`와 분리 유지합니다.

## 관련 파일

| 파일                                                                                                       | 무엇                               |
| ---------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| [apps/web/src/platform/server/runtime.ts](../../apps/web/src/platform/server/runtime.ts)                   | 유일한 `void/env` 읽기·어댑터 조립 |
| [apps/web/src/platform/server/errors/classify.ts](../../apps/web/src/platform/server/errors/classify.ts)   | 오류 분류와 내부 메시지 정규화     |
| [apps/web/src/platform/server/telemetry/events.ts](../../apps/web/src/platform/server/telemetry/events.ts) | 서버 로그 이벤트 카탈로그          |
| [packages/observability/README.md](../../packages/observability/README.md)                                 | `@jwc/observability` 모듈 개요     |
