---
title: 구조 한눈에
about: Formpass가 무엇이고 어떤 조각이 어떻게 이어지는지(배치·데이터 흐름·패키지 지도·의존 방향·불변 규칙)
scope: ["**"]
read_when: 저장소를 처음 볼 때, 어느 패키지를 고쳐야 할지 모를 때
---

# 구조 한눈에

> 다루는 것: 시스템 전체 그림(배치, 데이터 모델, 제출·알림 흐름, 패키지 지도와 의존 방향, 불변 규칙).
> 언제 읽나: 저장소를 처음 볼 때, 어느 패키지를 고쳐야 할지 모를 때.
> 함께 볼 문서: [문서 지도](README.md), [README.md](../README.md), [GLOSSARY.md](../GLOSSARY.md).

## 요약

- **Formpass**(`jwc-form`)는 폼 정의(JSON)에서 공개 신청 화면·검증·회비·응답 시트·SMS 알림을 파생하는 서비스입니다.
- **배치**: Cloudflare Workers(Void + TanStack Start, `apps/web`) 하나가 공개 화면, 관리자 콘솔, 서버 함수, SMS·웹푸시 큐 소비자, 크론(정리, 입금 확인 푸시)을 함께 처리합니다.
- **데이터 소유권**: 폼 초안·불변 발행 버전·응답 식별 키·쓰기 락·발송 기록·관리자 인증·감사는 **D1**(`@jwc/db`), 답변 원문과 납입 여부 원본은 **`SubmissionStore`**(기본 Google Sheets)입니다.
- **의존 방향**: `routes → features → platform → packages`, `features/*/domain|model`은 I/O·UI·바깥 계층을 모르고, 패키지는 앱을 모릅니다(`vite.config.ts` 린트로 강제).
- **재노출 금지**: 모든 심볼은 정의한 파일에서 subpath로 직접 import합니다(`jwc/no-reexport`).

## 데이터 모델

```mermaid
erDiagram
  USER ||--o{ SESSION : "세션"
  USER ||--o{ ACCOUNT : "인증 계정"
  USER ||--o{ ADMIN_INVITES : "발급"
  FORMS ||--o{ FORM_VERSIONS : "불변 발행 스냅샷"
  FORMS ||--o{ SUBMISSION_KEYS : "응답 식별 키 · 락"
  SUBMISSION_KEYS ||--o{ MESSAGE_LOG : "SMS 발송 멱등 기록"
  SUBMISSION_KEYS ||--|| SUBMISSION_STORE : "원본 답변 · 납입 여부 (Sheets)"
```

- D1에는 답변·연락처·납입 여부를 두지 않습니다(`identityHash` HMAC, `revision`, `storedAt`, `writeLockUntil`만 보관).
- 상세 테이블·제약과 저장소 경계는 [DB와 저장소](rules/database.md).

## 배치

```mermaid
flowchart LR
  pub["신청자 브라우저"] -- "https" --> worker
  admin["관리자 브라우저"] -- "https (Better Auth 쿠키)" --> worker
  subgraph cf["Cloudflare Workers (apps/web · Void)"]
    worker["TanStack Start SSR · 서버 함수"]
    queue["Queue 소비자 (queues/sms.ts · queues/push.ts)"]
    cron["Cron (crons/maintenance.ts · 매일 00:30 UTC<br/>crons/payment-push-sync.ts · 3시간마다)"]
  end
  worker --> d1[("D1 (@jwc/db)")]
  cron --> d1
  queue --> d1
  worker --> sheets["Google Sheets API (@jwc/submission-store · @jwc/google)"]
  worker -- "AES-GCM 암호화 payload" --> queue
  queue -- "SMS_TRANSPORT=relay" --> relay["apps/sms-relay (국내 고정 IP)"]
  queue -. "SMS_TRANSPORT=solapi" .-> solapi["Solapi SMS REST"]
  relay --> solapi
  worker -. "선택" .-> ext["PostHog · Turnstile"]
```

## 데이터 흐름: 신청 제출과 SMS 알림

```mermaid
sequenceDiagram
  autonumber
  participant U as 신청자 브라우저
  participant W as apps/web (submit)
  participant D1 as D1 (@jwc/db)
  participant S as SubmissionStore (Sheets)
  participant Q as Cloudflare Queue
  participant SMS as Solapi SMS
  U->>W: 답변 제출 (+ 선택 Turnstile)
  W->>W: @jwc/form-core 검증 · 회비 판정 · 식별키 HMAC
  W->>D1: claimKey (formId, identityHash) + acquireWriteLock (CAS 임대)
  W->>S: 답변 행 저장 (신규 추가 또는 기존 행 갱신, paid 보존)
  W->>D1: markStored (storedAt 기록 + 임대 해제)
  W->>Q: AES-GCM 암호화 알림 payload 적재
  W-->>U: 완료 화면 (/f/$slug/done)
  Q->>D1: claimDelivery (idempotencyKey 원자 선점)
  Q->>SMS: 문자 발송
  Q->>D1: completeDelivery (providerMessageId 기록)
```

## 패키지 지도

| 자리                        | 이름                     | 하는 일                                                                                                                         | 규칙                                           |
| --------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| `apps/web`                  | `web`                    | 공개 신청·관리자 콘솔(TanStack Start), 서버 함수, 큐·크론, Void 진입점                                                          | [server](rules/server.md), [web](rules/web.md) |
| `apps/sms-relay`            | `sms-relay`              | 국내 고정 IP 서버의 문자 중계(Node·Hono): 서명 확인, 중복 막기, Solapi 호출 ([ADR-0039](adr/0039-sms-relay-domestic-egress.md)) | [server](rules/server.md)                      |
| `packages/common`           | `@jwc/common`            | 인코딩, Web Crypto(HKDF·AES-GCM·HMAC), 서버 사이 서명 요청, 레코드 키, FormData, 로그·분석 허용 목록                            | [workflow](rules/workflow.md)                  |
| `packages/db`               | `@jwc/db`                | D1 Drizzle 스키마·도메인 쿼리·오류 분류·`node:sqlite` 테스트 어댑터                                                             | [database](rules/database.md)                  |
| `packages/form-core`        | `@jwc/form-core`         | 폼 정의 스키마, 검증, 조건 분기, 회비·면제, 시트 코덱, 알림 변수(순수)                                                          | [form-domain](rules/form-domain.md)            |
| `packages/form-builder`     | `@jwc/form-builder`      | 폼 편집기 순수 리듀서, 참조 전파, 오류 목록, 질문 타입별 편집 표                                                                | [form-domain](rules/form-domain.md)            |
| `packages/print-editor`     | `@jwc/print-editor`      | 이미지 인쇄 편집기 모델: 문서 스키마, 용지·배치 기하, 편집 동작, 되돌리기(순수)                                                 | [web](rules/web.md)                            |
| `packages/google`           | `@jwc/google`            | 서비스 계정 JWT·토큰, Sheets v4 REST 클라이언트, 시트 주소·탭 규칙                                                              | [database](rules/database.md)                  |
| `packages/submission-store` | `@jwc/submission-store`  | `SubmissionStore` 포트, Google Sheets·메모리 어댑터, 계약 테스트                                                                | [database](rules/database.md)                  |
| `packages/observability`    | `@jwc/observability`     | 요청 범위(`requestId`), 카탈로그 로거, PostHog 서버 전송, 워커 래퍼                                                             | [server](rules/server.md)                      |
| `packages/security`         | `@jwc/security`          | 요청 판정, CSP·보안 헤더 정책, 고정 창 속도 제한 엔진, Turnstile 검증                                                           | [security](rules/security.md)                  |
| `packages/analytics`        | `@jwc/analytics`         | 브라우저 PostHog 동적 로더, 카탈로그 필터, URL 정리, Web Vitals 수집                                                            | [web](rules/web.md)                            |
| `packages/ui`               | `@jwc/ui`                | `@ui-sdk/react` 어댑터 + Montage v4.4.0 시맨틱 토큰·타이포 스케일                                                               | [web](rules/web.md)                            |
| `packages/ui-patterns`      | `@jwc/ui-patterns`       | `@jwc/ui`·`@jwc/form-core` 기반 재사용 UI 패턴(공통 컨트롤·폼 렌더러·에이전트 채팅 UI)                                          | [web](rules/web.md)                            |
| `packages/sms`              | `@jwc/sms`               | 문자 발송 seam(`SmsSender`)과 어댑터(Solapi 직접·중계 서버·로그), Worker↔중계 서버 요청·응답 계약                               | [server](rules/server.md)                      |
| `packages/solapi`           | `@jwc/solapi`            | Solapi 문자 발송 v4 REST 클라이언트(HMAC 인증, 응답 식별자 읽기)                                                                | [server](rules/server.md)                      |
| `packages/web-push`         | `@jwc/web-push`          | Web Crypto 기반 Web Push(VAPID·aes128gcm) 암호화, 구독 검증, HTTP 발송 어댑터                                                   | [server](rules/server.md)                      |
| `packages/performance`      | `@jwc/performance`       | Core Web Vitals 실험실 측정 엔진과 `apps/web` 프로덕션 성능 예산 스위트                                                         | [testing](rules/testing.md)                    |
| `tooling/playwright`        | `@jwc/playwright-config` | 워크스페이스 공용 Playwright 베이스 설정(`ko-KR`, `Asia/Seoul`, CI)                                                             | [testing](rules/testing.md)                    |
| `tooling/lint-plugins`      | —                        | Oxlint 전용 규칙(`jwc/no-reexport`, `jwc/no-arbitrary-design-tokens`)                                                           | [workflow](rules/workflow.md)                  |
| `infra/sms-relay`           | —                        | 중계 서버 인프라(Terraform): Lightsail 서울 고정 IP, Cloudflare Tunnel·DNS, 배포 스크립트                                       | [deploy](rules/deploy.md)                      |

## 의존 방향

화살표는 "왼쪽을 오른쪽이 씀"입니다(`package.json`의 `dependencies` 기준, [문서 시험](../apps/web/test/docs.test.ts)이 실제 파일과 대조합니다).

```mermaid
flowchart LR
  common --> analytics
  common --> form-builder
  form-core --> form-builder
  common --> google
  form-core --> performance
  playwright-config --> performance
  common --> submission-store
  form-core --> submission-store
  google --> submission-store
  common --> observability
  form-core --> ui-patterns
  ui --> ui-patterns
  common --> sms
  solapi --> sms
  common --> solapi
  common --> web-push
  analytics --> web
  common --> web
  db --> web
  form-builder --> web
  form-core --> web
  google --> web
  observability --> web
  print-editor --> web
  security --> web
  sms --> web
  submission-store --> web
  ui --> web
  ui-patterns --> web
  web-push --> web
```

앱 내부 층 방향(`vite.config.ts` `LAYER_RULES`가 강제):

```mermaid
flowchart LR
  packages["packages/*"] --> platform["apps/web/src/platform/*"] --> features["apps/web/src/features/*"] --> routes["apps/web/src/routes/*"]
```

기능끼리는 `FEATURE_ORDER`에서 앞선 기능만 import합니다(순환 금지):

```mermaid
flowchart LR
  ds[design-system] --> wg[widgets] --> aa[admin-access] --> forms --> fb[form-builder] --> push --> sub[submissions] --> fe[form-engine]
```

## 불변 규칙(어기면 시험·린트가 실패)

| 규칙                                                                          | 지키는 곳                                                        |
| ----------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| **배럴 파일과 재노출 금지** (`export * from`, `export { x } from`)            | `tooling/lint-plugins/jwc.ts` (`jwc/no-reexport`)                |
| **임의 글꼴 크기·자간·HEX 색상 유틸리티 금지**                                | `tooling/lint-plugins/jwc.ts` (`jwc/no-arbitrary-design-tokens`) |
| **의존 방향 고정** (패키지→앱, platform→features, 기능 순서, domain→I/O 금지) | `vite.config.ts` (`LAYER_RULES`, `FEATURE_ORDER`)                |
| **크기·복잡도 상한** (파일 ≤ 300, 함수 ≤ 50, 매개변수 ≤ 5, 복잡도 ≤ 10)       | `vite.config.ts` (`PROJECT_LIMITS`)                              |
| **공유 의존성은 `pnpm-workspace.yaml` catalog 단일 관리**                     | `pnpm check:deps` (`syncpack.config.ts`)                         |
| **미사용 파일·export·의존성 0건**                                             | `pnpm check:unused` (`knip.config.ts`)                           |
| **실제 `.env`는 테스트에서 읽지 않음** (공개 더미만 주입)                     | `apps/web/test/development-environment.test.ts`                  |
| **문서 틀·상대 링크·패키지 의존 그림 일치**                                   | [apps/web/test/docs.test.ts](../apps/web/test/docs.test.ts)      |

## 관련 파일

| 파일                                                        | 무엇                              |
| ----------------------------------------------------------- | --------------------------------- |
| [vite.config.ts](../vite.config.ts)                         | 포맷·린트·층 규칙·테스트 프로젝트 |
| [tsconfig.base.json](../tsconfig.base.json)                 | 워크스페이스 공용 TypeScript 설정 |
| [pnpm-workspace.yaml](../pnpm-workspace.yaml)               | 워크스페이스 목록과 catalog 버전  |
| [apps/web/test/docs.test.ts](../apps/web/test/docs.test.ts) | 문서 틀·링크·의존 그림 검증       |
