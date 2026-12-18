import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { user } from "./auth";

/** 고정 창 요청 제한. 키는 규칙 + 대상 HMAC이며 만료 행은 크론이 지운다. */
export const rateLimitBuckets = sqliteTable(
	"rate_limit_buckets",
	{
		key: text("key").primaryKey(),
		count: integer("count").notNull(),
		windowStart: integer("window_start").notNull(),
	},
	(table) => [index("rate_limit_buckets_window_idx").on(table.windowStart)],
);

/** 이메일에 묶인 일회용 초대. 코드 원문은 저장하지 않는다. */
export const adminInvites = sqliteTable(
	"admin_invites",
	{
		id: text("id").primaryKey(),
		/** HMAC(코드) */
		codeHash: text("code_hash").notNull().unique(),
		/** 소문자로 정규화한 이메일 */
		email: text("email").notNull(),
		createdBy: text("created_by")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		createdAt: integer("created_at").notNull(),
		expiresAt: integer("expires_at").notNull(),
		/** 사용(가입 완료) 시각. null이면 미사용 */
		usedAt: integer("used_at"),
	},
	(table) => [index("admin_invites_email_idx").on(table.email)],
);

/** 관리자 감사 기록. 개인정보 없이 대상 id와 작업 종류만 남긴다. */
export const auditLog = sqliteTable(
	"audit_log",
	{
		id: text("id").primaryKey(),
		/** 작업한 관리자 user.id (탈퇴해도 기록은 남긴다: FK 없음) */
		actorId: text("actor_id").notNull(),
		action: text("action").notNull(),
		targetType: text("target_type").notNull(),
		targetId: text("target_id").notNull(),
		/** 작업 요약 (원시값만, 개인정보 금지) */
		detail: text("detail", { mode: "json" }),
		requestId: text("request_id"),
		at: integer("at").notNull(),
	},
	(table) => [index("audit_log_at_idx").on(table.at)],
);

/** 신청 내역 불러오기 SMS 6자리 인증. 전화번호·이름·코드 원문은 저장하지 않고 HMAC 해시만 둔다. */
export const lookupVerifications = sqliteTable(
	"lookup_verifications",
	{
		id: text("id").primaryKey(),
		phoneHash: text("phone_hash").notNull(),
		nameHash: text("name_hash").notNull(),
		codeHash: text("code_hash").notNull(),
		attempts: integer("attempts").notNull().default(0),
		createdAt: integer("created_at").notNull(),
		expiresAt: integer("expires_at").notNull(),
		usedAt: integer("used_at"),
	},
	(table) => [
		index("lookup_verifications_expires_idx").on(table.expiresAt),
		index("lookup_verifications_phone_idx").on(table.phoneHash),
	],
);
