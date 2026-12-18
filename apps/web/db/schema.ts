/**
 * Void D1 스키마 진입 브릿지 (ADR-0034).
 *
 * Void(`void/db`, `void db generate/migrate`, `void deploy` 드리프트 검사)는
 * `apps/web/db/schema.ts`를 고정 경로로 읽는다. 실제 테이블 정의는 `@jwc/db`에 두고,
 * 앱 코드는 `@schema` 대신 `@jwc/db/schema/*`에서 직접 import한다.
 */
export { account, session, user, verification } from "@jwc/db/schema/auth";
export { forms, formVersions } from "@jwc/db/schema/forms";
export {
	adminInvites,
	auditLog,
	lookupVerifications,
	rateLimitBuckets,
} from "@jwc/db/schema/security";
export {
	messageLog,
	pushSubscriptions,
	submissionKeys,
} from "@jwc/db/schema/submissions";
