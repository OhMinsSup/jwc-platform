# ADR-0036: D1 쿼리 모듈을 `@jwc/db`로 통합하고 `apps/web`에 단일 `void/db` 어댑터 유지

- 상태: 채택 (Accepted)
- 작성일: 2026-12-17
- 관련 결정: ADR-0006(응답 저장소), ADR-0007(패키지·기능 구조, D1 저장소 위치 갱신), ADR-0034(`@jwc/db` 스키마 분리)

## Problem 1-Pager

- **배경**: ADR-0034에서 D1 테이블 스키마를 `@jwc/db`로 옮겼지만, 실제 SQL 쿼리는 `apps/web`의 6개 파일(`forms-repository.ts`, `submission-keys-repository.ts`, `admin-invites-repository.ts`, `audit.ts`, `rate-limit.ts`, `auth.ts`)에 남아 `void/db`를 직접 import하고 있었다.
- **문제**: (1) Vitest 환경에는 `void` 플러그인이 없어 30개 이상의 핵심 SQL 쿼리(업서트, CAS 쓰기 락, `db.batch` 발행, 생성 열 유니크 충돌, 고정 창 속도 제한)가 단위 테스트 0% 상태였다. (2) `isUniqueViolation`은 `apps/web` 오류 분류기에, 시트 탭 비교는 `@jwc/google/spreadsheet-ref`에 결합돼 영속성 seam이 새고 있었다.
- **목표**: 모든 D1 SQL 쿼리와 SQLite 오류 분류를 `@jwc/db`에 모으고, `apps/web`은 `platform/server/db.ts` 한 곳에서만 `void/db`를 바인딩해 저장소 인스턴스를 import해 사용한다.
- **비목표**: Better Auth 어댑터/쿠키, 감사 로깅(`audited`), 속도 제한 정책(`RATE_LIMITS`·HMAC), `SubmissionStore`를 `@jwc/db`로 끌어들이지 않는다.
- **제약**: `better-sqlite3: false` 유지, 배럴·재노출 금지(`jwc/no-reexport`), 파일 ≤ 300 LOC·함수 ≤ 50 LOC, `apps/web/db/migrations/` 유지.

## 결정

### 1. `@jwc/db`의 `Database` seam과 도메인 쿼리 모듈

- `@jwc/db/client`: 비동기 SQLite `select`/`insert`/`update`/`delete` + 원자적 `batch`를 요구하는 `Database` 구조적 인터페이스를 정의한다. 운영의 `DrizzleD1Database`(`void/db`)와 테스트의 `SqliteRemoteDatabase`(`node:sqlite` + `drizzle-orm/sqlite-proxy`) 두 어댑터가 모두 이 seam을 만족한다.
- `@jwc/db/errors`: `causeChain`, `databaseErrorCode`, `isUniqueViolation`을 단일 소스로 관리한다.
- 도메인별 쿼리 팩토리: `@jwc/db/forms`, `@jwc/db/submissions`, `@jwc/db/admin-invites`, `@jwc/db/audit`, `@jwc/db/rate-limit`. `forms.listFormsBySheetName`은 `@jwc/google` 대신 스키마의 가상 생성 열 `forms.sheetNameKey`를 조회한다.
- `@jwc/db/testing`: Node 24/26 내장 `node:sqlite` `DatabaseSync` + `drizzle-orm/sqlite-proxy` 기반 `createSqliteTestDb(migrationsSql)`를 제공해 새 네이티브 의존성 없이 실제 SQLite 계약 테스트와 운영 마이그레이션 호환 테스트를 실행한다.

### 2. `apps/web`의 단일 `void/db` 조합 지점

- `apps/web/src/platform/server/db.ts`가 앱 내 유일한 `void/db` import 지점이다(`authDatabase`, `formsRepo`, `submissionsRepo`, `adminInvitesRepo`, `auditRepo`, `rateLimitStore` 노출).
- `forms-repository.ts`, `submission-keys-repository.ts`, `admin-invites-repository.ts` 3개 파일을 삭제한다.
- `audit.ts`(감사 로그/예외 처리), `rate-limit.ts`(HMAC/정책 표), `auth.ts`(Better Auth/쿠키)는 앱 런타임 조합만 남기고 SQL은 `@jwc/db`에 위임한다.

## 대안 비교

- **A) `@jwc/db` 바인딩 팩토리 + `apps/web/src/platform/server/db.ts` 단일 `void/db` 어댑터 (채택)**
  - 장점: 스키마·SQL·오류 분류가 한 패키지에 모이고, 운영(D1) + 테스트(`node:sqlite`) 두 어댑터로 실 SQLite 단위 테스트 가능. `apps/web` 호출처는 얕은 래퍼 없이 바로 import해 사용.
  - 단점: ADR-0007의 "D1 저장소는 앱에 남김" 문구를 갱신해야 함.
- **B) 자유 함수 `fn(db, ...)`만 `@jwc/db`로 이동**
  - 장점: 팩토리 객체가 없다.
  - 단점: `apps/web`에 30+개 얕은 래퍼를 유지하거나 14+개 호출처에 `void/db`를 흩뿌리게 된다.
- **C) Better Auth·`audited`·`createRateLimiter`·`SubmissionStore`까지 `@jwc/db`에 통합**
  - 단점: ADR-0006/0007 위반이며 `@jwc/db`가 앱 런타임·프레임워크에 과결합된다.

## 영향도

- `apps/web/src/`에서 `void/db` import가 6개 파일 → 1개 파일(`platform/server/db.ts`)로 축소된다.
- D1 스키마·마이그레이션·런타임 동작 변화 없음.
- `@jwc/db` 단위 테스트와 `apps/web` 마이그레이션 호환 테스트가 모든 핵심 SQL 제약을 실제 SQLite로 검증한다.
