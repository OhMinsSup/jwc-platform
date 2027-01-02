---
title: DB와 저장소
about: D1(@jwc/db) 스키마·쿼리·오류·마이그레이션과 SubmissionStore(Google Sheets) 응답 원본 경계
scope:
  [
    "packages/db/**",
    "packages/submission-store/**",
    "packages/google/**",
    "apps/web/db/**",
    "apps/web/src/platform/server/db.ts",
    "apps/sms-relay/src/server/db/**",
    "apps/sms-relay/drizzle/**",
  ]
read_when: D1 테이블·쿼리·마이그레이션·응답 시트 저장소 어댑터를 바꿀 때
---

# DB와 저장소

> 다루는 것: D1(`@jwc/db`)과 `SubmissionStore`(Google Sheets)의 데이터 소유권, 쿼리 seam, 마이그레이션 절차.
> 언제 읽나: 스키마·SQL 쿼리·마이그레이션·Google Sheets 저장소 어댑터를 수정할 때.
> 함께 볼 문서: [구조 한눈에](../architecture.md), [폼 도메인](form-domain.md), [개발·배포·운영 안내](../guides/deploy.md).

## 요약

- **데이터 소유권이 둘로 나뉩니다**: 폼 정의·버전·응답 식별 키·쓰기 락·발송 기록·관리자 인증·감사는 **D1**, 답변 원문과 납입 여부 원본은 **`SubmissionStore`**(기본 Google Sheets)입니다.
- **저장소 작업에는 마감이 있습니다**: 응답 읽기·쓰기 하나는 재시도까지 포함해 `STORE_DEADLINE_MS`(`@jwc/submission-store`) 안에 끝나거나 `unavailable`로 실패합니다. 같은 응답의 쓰기 락은 이 값에서 계산해 더 길게 둡니다. 그래야 늦은 쓰기가 다음 쓰기와 겹쳐 행이 두 번 생기지 않습니다.
- D1 테이블 스키마(`schema/*`), 도메인 쿼리(`forms`, `submissions`, `admin-invites`, `audit`, `rate-limit`), SQLite 오류 분류(`errors`), `node:sqlite` 테스트 어댑터(`testing`)는 **`@jwc/db`** 한 곳에 둡니다.
- `apps/web`에서 `void/db`를 import하는 곳은 [apps/web/src/platform/server/db.ts](../../apps/web/src/platform/server/db.ts) 하나뿐이며, [apps/web/db/schema.ts](../../apps/web/db/schema.ts)는 Void(`void db generate/migrate`·배포 드리프트 검사) 전용 진입 브릿지입니다.
- 서비스는 `SubmissionStore` 포트에만 의존하며 Google 공급자 오류는 `SubmissionStoreError`로 변환해 경계 밖으로 내보냅니다.

## D1과 응답 저장소 경계

```mermaid
flowchart LR
  subgraph app["apps/web"]
    bind["platform/server/db.ts (유일한 void/db)"]
    bridge["db/schema.ts (Void 진입 브릿지) · db/migrations/"]
    svc["features/*/server/*"]
  end
  subgraph pkg["@jwc/db (void 비의존)"]
    schema["schema/{auth,forms,submissions,security}"]
    queries["forms · submissions · admin-invites · audit · rate-limit"]
    err["errors (isUniqueViolation · databaseErrorCode)"]
    testdb["testing (node:sqlite + sqlite-proxy)"]
  end
  svc --> bind --> queries --> schema
  queries --> err
  bridge --> schema
  svc --> port["@jwc/submission-store (SubmissionStore 포트)"] --> google["@jwc/google (Sheets REST)"]
```

## D1 테이블 지도 (`@jwc/db`)

| 스키마 모듈                  | 테이블                                                                     | 핵심 불변식                                                                                                           |
| ---------------------------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `@jwc/db/schema/auth`        | `user`, `session`, `account`, `verification`                               | `user_bootstrap_uq` (최초 관리자 1명 부분 유니크), 사용자 삭제 시 연쇄 삭제                                           |
| `@jwc/db/schema/forms`       | `forms`, `form_versions`                                                   | 가상 생성 열(`spreadsheet_key`, `sheet_name_key`) 복합 유니크, 발행 버전 불변, `draft_revision`이 같을 때만 초안 저장 |
| `@jwc/db/schema/submissions` | `submission_keys`, `message_log`, `push_subscriptions`                     | `(form_id, identity_hash)` 유니크, CAS 쓰기 락, `idempotency_key` 멱등 선점, 구독은 신청·기기마다 하나                |
| `@jwc/db/schema/security`    | `rate_limit_buckets`, `admin_invites`, `audit_log`, `lookup_verifications` | 코드 해시만 저장, `audit_log`는 관리자 탈퇴 후에도 보존(FK 없음)                                                      |

## `@jwc/db` 작성 규칙

- **`void/*`·`apps/*`·외부 클라이언트(`@jwc/google`, `better-auth`, `@jwc/observability`) 금지**: `drizzle-orm`과 테스트 어댑터의 `node:sqlite`만 사용합니다.
- **모든 쿼리 모듈은 `Database` seam(`@jwc/db/client`)을 인자로 받는 팩토리**: 운영 `DrizzleD1Database`(`void/db`)와 테스트 `createSqliteTestDb` 두 어댑터를 동일하게 통과시킵니다.
- **실제 SQLite 계약 테스트 필수**: 새 쿼리나 제약은 `packages/db/test/repositories.test.ts`와 `apps/web/test/auth-migration.test.ts`에서 검증합니다.

## D1 마이그레이션 절차

1. `packages/db/src/schema/*`를 수정합니다(새 테이블이면 `apps/web/db/schema.ts`에도 named export 추가).
2. `pnpm -C apps/web with-env:test void db generate`로 SQL 마이그레이션을 생성합니다.
3. `apps/web/db/migrations/` SQL의 삭제·데이터 복사·인덱스·이전 코드 호환성을 검토합니다.
4. `pnpm verify`와 `pnpm test:e2e`로 마이그레이션 호환성을 확인합니다. 운영 적용은 `void deploy`가 수행합니다.

## 문자 중계 서버 SQLite (`apps/sms-relay`)

- D1이 아니라 중계 서버 VM의 SQLite 파일 하나(`/data/relay.sqlite`)이고, 24시간 중복 막기 기록(`replies`)만 둡니다. 번호·내용은 저장하지 않습니다.
- 스키마는 `apps/sms-relay/src/server/db/schema.ts`(Drizzle), 연결은 `src/server/db/sqlite.ts`(`node:sqlite` + `drizzle-orm/sqlite-proxy`) 한 곳입니다. 네이티브 SQLite 모듈은 쓰지 않습니다.
- 스키마를 바꾸면 `pnpm -C apps/sms-relay db:generate --name <이름>`으로 `apps/sms-relay/drizzle/`에 마이그레이션을 만듭니다. 서버가 시작할 때 적용하지 않은 것만 트랜잭션 하나로 적용합니다. 스키마와 마지막 마이그레이션이 다르면 `test/server/idempotency.test.ts`가 실패합니다.

## `SubmissionStore`와 `@jwc/google` 규칙

- `paid`를 생략한 쓰기는 운영자가 시트에서 바꾼 기존 납입 여부를 보존해야 합니다(회비 면제 대상은 시트 납입여부 `면제`, 변경 불가).
- 재시도 정책(`@jwc/google`): 멱등 요청(읽기·덮어쓰기)은 429·5xx, 중복 생성 위험 요청(행 추가·탭 생성)은 429만 재시도합니다.
- 새 저장소 어댑터는 `@jwc/submission-store/contract`의 `describeSubmissionStoreContract`를 통과해야 합니다.

## 관련 파일

| 파일                                                                             | 무엇                            |
| -------------------------------------------------------------------------------- | ------------------------------- |
| [packages/db/README.md](../../packages/db/README.md)                             | `@jwc/db` 모듈·subpath 개요     |
| [apps/web/src/platform/server/db.ts](../../apps/web/src/platform/server/db.ts)   | 앱 유일한 `void/db` 바인딩 지점 |
| [apps/web/db/schema.ts](../../apps/web/db/schema.ts)                             | Void D1 스키마 진입 브릿지      |
| [packages/submission-store/README.md](../../packages/submission-store/README.md) | `SubmissionStore` 포트·어댑터   |
| [packages/google/README.md](../../packages/google/README.md)                     | Google Sheets REST 클라이언트   |
