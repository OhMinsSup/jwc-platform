import {
	index,
	integer,
	sqliteTable,
	text,
	uniqueIndex,
} from "drizzle-orm/sqlite-core";

import { forms } from "./forms";

/** 응답 원본은 SubmissionStore. D1에는 유니크 키, 알림 revision, 쓰기 락만 둔다. */
export const submissionKeys = sqliteTable(
	"submission_keys",
	{
		id: text("id").primaryKey(),
		formId: text("form_id")
			.notNull()
			.references(() => forms.id, { onDelete: "cascade" }),
		/** identity 필드 정규화 값의 HMAC (원문 복원 불가) */
		identityHash: text("identity_hash").notNull(),
		/** 제출/수정마다 1씩 증가. 알림 멱등 키에 쓴다 */
		revision: integer("revision").notNull().default(1),
		/** 처음 키를 만든 시각 = 최초 제출 시각 */
		createdAt: integer("created_at").notNull(),
		/** 저장소에 처음 저장된 시각. null이면 키만 있고 저장 전 실패한 상태(다음 제출을 신규로 본다) */
		storedAt: integer("stored_at"),
		/** 저장소 쓰기 임대 락 만료 시각 (같은 응답 동시 쓰기 방지) */
		writeLockUntil: integer("write_lock_until"),
	},
	(table) => [
		uniqueIndex("submission_keys_form_identity_uq").on(
			table.formId,
			table.identityHash,
		),
		index("submission_keys_form_idx").on(table.formId),
	],
);

/** SMS 발송 사실. 큐의 중복 발송은 idempotencyKey로 막고 알림 상태는 여기서 파생한다. */
export const messageLog = sqliteTable(
	"message_log",
	{
		id: text("id").primaryKey(),
		submissionId: text("submission_id")
			.notNull()
			.references(() => submissionKeys.id, { onDelete: "cascade" }),
		kind: text("kind", {
			enum: ["onCreate", "onUpdate", "onReminder"],
		}).notNull(),
		idempotencyKey: text("idempotency_key").notNull(),
		status: text("status", { enum: ["sent", "logged", "failed"] }).notNull(),
		providerMessageId: text("provider_message_id"),
		error: text("error"),
		createdAt: integer("created_at").notNull(),
	},
	(table) => [
		uniqueIndex("message_log_idempotency_uq").on(table.idempotencyKey),
		index("message_log_submission_kind_idx").on(table.submissionId, table.kind),
	],
);
