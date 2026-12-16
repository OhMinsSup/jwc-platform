# ADR-0034: D1 Drizzle 스키마를 `@jwc/db` 패키지로 분리

- 상태: 채택 (Accepted)
- 작성일: 2026-12-17
- 관련 결정: ADR-0006(응답 저장소), ADR-0007(패키지·기능 구조, 재노출 예외 일부 갱신), ADR-0033(패키지 경계 재정리)

## Problem 1-Pager

- **배경**: D1(SQLite) Drizzle 테이블 11개(`user`, `session`, `account`, `verification`, `forms`, `formVersions`, `submissionKeys`, `messageLog`, `rateLimitBuckets`, `adminInvites`, `auditLog`)가 `apps/web/db/schema.ts` 한 파일(259 LOC)에 모여 `void/schema-d1`을 직접 import하고 있었다. 앱 서버 코드는 Void가 주입하는 가상 별칭 `@schema`로만 테이블을 참조했다.
- **문제**: (1) 테이블 정의가 `apps/web`과 Void 가상 모듈(`void/schema-d1`, `@schema`)에 결합돼 다른 앱·워커·스크립트·단위 테스트에서 스키마를 독립적으로 import하거나 검증하기 어렵다. (2) 인증·폼·응답 키·보안 4개 도메인이 한 파일에 섞여 300 LOC 제한에 근접했다.
- **목표**: D1 Drizzle 테이블 정의를 공용 패키지 `@jwc/db`(`packages/db`)로 옮겨 도메인별 subpath로 공개하고, `apps/web/src/**`는 `@schema` 대신 `@jwc/db/schema/*`를 직접 import한다.
- **비목표**: 테이블·컬럼·인덱스·제약 변경, 기존 마이그레이션 수정, Zod 검증 스키마 이동, 쿼리 동작 변경.
- **제약**: Void 1.17(`discoverSchema`, `void db generate/migrate`, `void deploy` 드리프트 검사)은 `<appRoot>/db/schema.ts`와 `<appRoot>/db/migrations/`를 고정 경로로 읽는다. 기존 마이그레이션 스냅샷과의 Drizzle 드리프트는 0건이어야 한다.

## 결정

### 1. `@jwc/db` 패키지 구조

`packages/db`에 `drizzle-orm` 기반 순수 SQLite 테이블 정의를 도메인별 4개 모듈로 나눈다(`void/*` 의존 없음).

| Subpath                      | 테이블                                         |
| ---------------------------- | ---------------------------------------------- |
| `@jwc/db/schema/auth`        | `user`, `session`, `account`, `verification`   |
| `@jwc/db/schema/forms`       | `forms`, `formVersions`                        |
| `@jwc/db/schema/submissions` | `submissionKeys`, `messageLog`                 |
| `@jwc/db/schema/security`    | `rateLimitBuckets`, `adminInvites`, `auditLog` |

`apps/web/src/**`의 모든 서버 저장소와 인증 모듈은 `@schema` 대신 위 subpath에서 직접 import한다. `vite.config.ts`의 `LAYER_RULES`(`IO_MODULES`)에 `@jwc/db/*`를 추가해 `features/*/domain|model`이 DB 스키마를 import하지 못하게 막는다.

### 2. Void 진입 브릿지(`apps/web/db/schema.ts`)

Void가 스키마를 발견하고 `.void/db.d.ts`, `void db generate/migrate`, 배포 전 드리프트 검사를 실행할 수 있도록 `apps/web/db/schema.ts`는 `@jwc/db/schema/*`의 테이블을 명시적 named export로만 연결하는 얇은 진입 파일로 유지한다. `apps/web/db/migrations/` 역시 Void 경로 규칙에 따라 그대로 둔다.

`vite.config.ts`의 `OVERRIDES`에 `apps/web/db/schema.ts` 한 파일만 `jwc/no-reexport: "off"` 예외로 기록한다.

## 대안 비교

- **A) `@jwc/db` 도메인별 모듈 + `apps/web/db/schema.ts` Void 진입 브릿지 + 앱은 `@jwc/db/schema/*` 직접 import (채택)**
  - 장점: `@jwc/db`가 Void 없이 독립 테스트·재사용 가능, 앱 코드의 `@schema` 가상 별칭 의존 제거, 파일 크기 분산.
  - 단점: `apps/web/db/schema.ts` 한 파일에 `jwc/no-reexport` 예외가 필요.
  - 위험: `drizzle-kit` 및 Void 배포 드리프트 검사가 워크스페이스 `.ts`를 해석하는지 검증 필요 → `void prepare`, `drizzle-kit` 드리프트 검사, `apps/web build`, E2E로 확인.
- **B) `packages/db/src/schema.ts` 단일 파일로만 이동하고 앱은 계속 `@schema` 사용**
  - 장점: 앱 import 변경이 없음.
  - 단점: 도메인 분리가 안 되고 앱 코드가 계속 `@schema` 가상 별칭에 묶인다.
  - 위험: 테이블 추가 시 300 LOC 제한 초과.
- **C) `apps/web/db/schema.ts`를 제거하고 `void.config.ts`로 패키지 경로 지정**
  - 장점: 브릿지 파일이 없음.
  - 단점: Void 1.17은 `db/schema.ts` 경로를 고정해 설정으로 바꿀 수 없다.
  - 위험: `void/db` 타입 생성·마이그레이션·배포 드리프트 검사 불가.

## 영향도

- D1 테이블·컬럼·인덱스·SQL 마이그레이션 변화 없음(드리프트 0건).
- `apps/web`의 직접 의존성에서 `drizzle-orm`이 `@jwc/db`로 이동한다.
- 새 테이블 추가 시 `packages/db/src/schema/*`에 정의하고 `apps/web/db/schema.ts`에 named export를 추가한 뒤 `pnpm -C apps/web db:generate`를 실행한다.
