import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * 중계 서버 SQLite 스키마. 바꾼 뒤 `pnpm -C apps/sms-relay db:generate`로 drizzle/ 아래 마이그레이션을 만든다.
 * 번호·내용은 두지 않는다.
 */

/** idempotencyKey별 발송 결과 (24시간 기억) */
export const replies = sqliteTable(
	"replies",
	{
		key: text("key").primaryKey(),
		status: integer("status").notNull(),
		/** 중계 응답 본문(JSON 문자열) */
		body: text("body").notNull(),
		createdAt: integer("created_at").notNull(),
	},
	(table) => [index("replies_created_at").on(table.createdAt)],
);
