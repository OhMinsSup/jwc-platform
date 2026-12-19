/**
 * 서버 이벤트 카탈로그 (데이터). 이벤트마다 남길 수 있는 필드를 선언한다.
 * - 로그와 PostHog는 선언된 필드만 내보낸다(허용 목록, @jwc/observability). 선언하지 않은 키는 타입 오류이고, 런타임에도 버린다.
 * - 필드 값은 원시값(문자열/숫자/불리언/null)만. 답변, 전화번호, 이름, 문자 본문, 토큰은 필드로 두지 않는다.
 * - analytics: PostHog에 제품 이벤트로도 보낸다 (이름은 snake_case 그대로).
 * - submissionId는 열람 권한 토큰이므로 필드로 선언하지 않는다. 상관관계는 requestId·traceId로 확인한다.
 */

import type { EventCatalog } from "@jwc/observability/catalog";

export const SERVER_EVENTS = {
	"submission.stored": {
		fields: ["formId", "revision", "isNew"],
		analytics: true,
	},
	"submission.paid_changed": {
		fields: ["paid"],
		analytics: true,
	},
	/** 신청 내역 찾기: 폼 수와 찾은 수만 (이름·번호는 남기지 않는다) */
	"submission.lookup_requested": {
		fields: ["formsChecked", "matched"],
		analytics: true,
	},
	"submission.lookup_verified": {
		fields: ["matched"],
		analytics: true,
	},
	"submission.lookup_read_failed": { fields: ["code", "error"] },
	"submission.lookup_failed": { fields: ["code", "error"] },
	"notification.enqueue_failed": {
		fields: ["kind", "code", "error"],
		analytics: true,
	},
	"form.created": { fields: ["formId", "template"], analytics: true },
	"form.published": { fields: ["formId", "version"], analytics: true },
	"form.status_changed": { fields: ["formId", "status"], analytics: true },
	"form.listing_changed": { fields: ["formId", "listed"], analytics: true },
	"form.sheet_changed": {
		fields: ["formId", "customSpreadsheet"],
		analytics: true,
	},
	"form.sheet_migrated": {
		fields: ["formId", "migratedRows", "convertedCells", "validationIssues"],
		analytics: true,
	},
	"form.draft_upgraded": {
		fields: ["formId", "changes"],
		analytics: true,
	},
	"form.deleted": {
		fields: ["formId", "status", "published"],
		analytics: true,
	},
	"definition.corrupted": {
		fields: ["formId", "versionId", "issues"],
		analytics: true,
	},
	"sms.delivered": {
		fields: ["kind", "mode"],
		analytics: true,
	},
	"sms.receipt_record_failed": { fields: ["kind", "error"] },
	"sms.processed": { fields: ["kind", "result", "traceId"] },
	"sms.failed": {
		fields: ["kind", "code", "attempts", "error", "traceId"],
		analytics: true,
	},
	"push.subscribed": { fields: ["subscriptionId"], analytics: true },
	"push.unsubscribed": { fields: ["removed"] },
	"push.enqueued": { fields: ["kind", "count"], analytics: true },
	"push.enqueue_failed": { fields: ["kind", "code", "error"] },
	"push.delivered": { fields: ["kind", "mode"], analytics: true },
	"push.expired_removed": { fields: ["kind"] },
	"push.processed": { fields: ["kind", "result", "traceId"] },
	"push.failed": {
		fields: ["kind", "code", "attempts", "error", "traceId"],
		analytics: true,
	},
	"push.payment_synced": {
		fields: ["formsChecked", "notified", "failedForms"],
		analytics: true,
	},
	"push.payment_sync_failed": {
		fields: ["formId", "code", "error"],
		analytics: true,
	},
	"admin.invite_created": { fields: ["inviteId"], analytics: true },
	"admin.signed_up": { fields: ["userId", "path"], analytics: true },
	/** reason = 내부 거절 사유, authCode = Better Auth 오류 코드 (이메일/코드는 남기지 않는다) */
	"admin.signup_rejected": {
		fields: ["reason", "authCode"],
		analytics: true,
	},
	"audit.record_failed": { fields: ["action", "code", "error"] },
	"server_fn.completed": {
		fields: ["operation", "durationMs"],
		analytics: true,
	},
	"server_fn.failed": {
		fields: ["operation", "code", "error", "durationMs"],
		analytics: true,
	},
	"scheduled.unknown_cron": { fields: ["cron"] },
	"queue.unknown": { fields: ["queue", "size"] },
	"telemetry.flush_failed": { fields: ["status", "error"] },
} as const satisfies EventCatalog;
