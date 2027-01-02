# @jwc/db

D1(SQLite) Drizzle 테이블 스키마(`src/schema/*`), 도메인별 쿼리 모듈(`forms`, `submissions`, `lookup-verifications`, `push-subscriptions`, `admin-invites`, `audit`, `rate-limit`), SQLite 오류 분류(`errors`), `node:sqlite` 테스트 어댑터(`testing`)의 단일 원본. 설계와 규칙은 [데이터베이스](../../docs/rules/database.md), [ADR-0034](../../docs/adr/0034-db-schema-package.md), [ADR-0036](../../docs/adr/0036-db-query-modules-in-package.md)에 있습니다.

## 공개 경로

| import                         | 역할                                                               |
| ------------------------------ | ------------------------------------------------------------------ |
| `@jwc/db/client`               | `Database` seam 타입과 `createDb`                                  |
| `@jwc/db/schema/<도메인>`      | Drizzle 테이블 스키마 (`auth`, `forms`, `security`, `submissions`) |
| `@jwc/db/forms`                | 폼·버전·상태·응답 시트 설정 쿼리 팩토리                            |
| `@jwc/db/submissions`          | 응답 키·선점·발송·알림 기록 쿼리 팩토리                            |
| `@jwc/db/lookup-verifications` | 신청 내역 확인 인증번호 쿼리 팩토리                                |
| `@jwc/db/push-subscriptions`   | 기기 웹푸시 구독 쿼리 팩토리                                       |
| `@jwc/db/admin-invites`        | 관리자 초대·수락·허용 목록 쿼리 팩토리                             |
| `@jwc/db/audit`                | 감사 기록 쿼리 팩토리                                              |
| `@jwc/db/rate-limit`           | D1 속도 제한 버킷 저장소                                           |
| `@jwc/db/errors`               | SQLite 오류 코드 분류 (`isUniqueViolation` 등)                     |
| `@jwc/db/testing`              | `node:sqlite` 기반 테스트 DB 어댑터 (`createSqliteTestDb`)         |

## 규칙

- 앱(`apps/*`), `void/*`, 외부 서비스 클라이언트(`@jwc/google`, `better-auth`, `@jwc/observability`)를 import하지 않는다. `drizzle-orm`과 Node 내장 모듈(`testing.ts`의 `node:sqlite`)만 사용한다.
- 배럴 파일·재노출 금지(`jwc/no-reexport`). 모든 사용처는 위 subpath에서 직접 import한다.
- 모든 쿼리 모듈은 `Database` seam을 인자로 받는 팩토리로 제공하고, 새 쿼리·제약은 `test/repositories.test.ts`에서 `createSqliteTestDb`로 실제 SQLite 동작을 검증한다.
- 새 테이블을 추가하면 `apps/web/db/schema.ts`(Void 진입 브릿지)에도 named export를 추가하고 `pnpm -C apps/web db:generate`로 마이그레이션을 생성·검토한다.
- 답변·연락처·납입 여부 원본은 `SubmissionStore`다. D1 스키마와 쿼리에 응답 원문을 두지 않는다([ADR-0006](../../docs/adr/0006-submission-store-adapter.md)).

## 검증

- `pnpm typecheck` (루트, Vite+ 번들 tsrs 타입 검사)
- `pnpm test` (루트, `vite.config.ts`의 `test.projects`에 포함)
