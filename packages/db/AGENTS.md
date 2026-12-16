# packages/db AGENTS.md

D1(SQLite) Drizzle 테이블 스키마(`schema/*`), 도메인별 쿼리 모듈(`forms`, `submissions`, `admin-invites`, `audit`, `rate-limit`), SQLite 오류 분류(`errors`), `node:sqlite` 테스트 어댑터(`testing`)의 단일 원본.

저장소 루트 `AGENTS.md`(공통 규칙), `docs/adr/0007`(패키지 경계), `docs/adr/0034`(스키마 분리), `docs/adr/0036`(쿼리 모듈 통합)을 우선으로 따른다.

## 규칙

- 앱(`apps/*`), `void/*`, 외부 서비스 클라이언트(`@jwc/google`, `better-auth`, `@jwc/observability`)를 import하지 않는다. `drizzle-orm`과 Node 내장 모듈(`testing.ts`의 `node:sqlite`)만 사용한다.
- 배럴 파일·재노출 금지(`jwc/no-reexport`). 모든 사용처는 명시적 subpath(`@jwc/db/forms`, `@jwc/db/schema/auth` 등)에서 직접 import한다.
- 모든 쿼리 모듈은 `Database` seam(`src/client.ts`)을 인자로 받는 팩토리로 제공하고, 새 쿼리나 제약은 `test/repositories.test.ts`에서 `createSqliteTestDb`로 실제 SQLite 동작을 검증한다.
- 새 테이블을 추가하면 `apps/web/db/schema.ts`(Void 진입 브릿지)에도 named export를 추가하고 `pnpm -C apps/web db:generate`로 마이그레이션을 생성·검토한다.
- 답변/연락처/납입 여부 원본은 `SubmissionStore`다. D1 스키마와 쿼리에 응답 원문을 두지 않는다(`docs/adr/0006`).

## 검증

- `pnpm -C packages/db typecheck:tsc`
- `pnpm test` (루트, 이 패키지는 `vite.config.ts`의 `test.projects`에 포함)
