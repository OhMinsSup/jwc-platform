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
		/** 입금 확인 웹푸시 적재 시각 (콘솔 토글과 3시간 시트 동기화의 중복 발송 방지) */
		paymentPushNotifiedAt: integer("payment_push_notified_at"),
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

/** 신청자 기기 웹푸시 구독. 개인정보 없이 submission_id + 익명 device_id + 암호화된 구독 정보만 보관한다. */
export const pushSubscriptions = sqliteTable(
	"push_subscriptions",
	{
		id: text("id").primaryKey(),
		submissionId: text("submission_id")
			.notNull()
			.references(() => submissionKeys.id, { onDelete: "cascade" }),
		/** 브라우저가 생성한 128비트 무작위 기기 식별자. 같은 기기에서 재구독하면 덮어쓴다 */
		deviceId: text("device_id").notNull(),
		/** endpoint의 HMAC 해시 (평문 URL을 인덱스에 남기지 않고 중복 판별) */
		endpointHash: text("endpoint_hash").notNull(),
		/** DATA_KEY(HKDF)로 AES-GCM 암호화한 { endpoint, keys: { p256dh, auth } } */
		encryptedSubscription: text("encrypted_subscription").notNull(),
		createdAt: integer("created_at").notNull(),
		updatedAt: integer("updated_at").notNull(),
	},
	(table) => [
		uniqueIndex("push_subscriptions_submission_device_uq").on(
			table.submissionId,
			table.deviceId,
		),
		uniqueIndex("push_subscriptions_submission_endpoint_uq").on(
			table.submissionId,
			table.endpointHash,
		),
		index("push_subscriptions_submission_idx").on(table.submissionId),
	],
);
