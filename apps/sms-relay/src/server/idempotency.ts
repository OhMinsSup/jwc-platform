import { RelayReplyBodySchema } from "@jwc/sms/relay";
import type { RelayReply } from "@jwc/sms/relay";
import { and, count, eq, gt, lte, sql } from "drizzle-orm";

import { replies } from "./db/schema";
import type { RelaySqlite } from "./db/sqlite";

/**
 * 같은 idempotencyKey의 발송 결과를 24시간 기억한다 (SQLite `replies` 표, Drizzle).
 * "Solapi는 보냈는데 Worker가 응답을 못 받아 다시 보내는" 경우에 문자가 두 번 가지 않게 한다.
 * 번호·내용은 저장하지 않고 결과(상태 코드와 응답 본문)만 둔다.
 */

export const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;

export interface IdempotencyStore {
	close: () => void;
	lookup: (key: string, now: number) => Promise<RelayReply | null>;
	/** 상태 확인: DB에 질의할 수 있으면 true */
	ping: () => Promise<boolean>;
	save: (key: string, reply: RelayReply, now: number) => Promise<void>;
	/** 남아 있는 기록 수 (운영 점검·시험용) */
	size: () => Promise<number>;
}

async function findReply(
	db: RelaySqlite["db"],
	key: string,
	now: number,
): Promise<RelayReply | null> {
	const row = await db
		.select({ status: replies.status, body: replies.body })
		.from(replies)
		.where(
			and(
				eq(replies.key, key),
				gt(replies.createdAt, now - IDEMPOTENCY_TTL_MS),
			),
		)
		.get();
	if (!row) {
		return null;
	}
	const body = RelayReplyBodySchema.parse(JSON.parse(row.body));
	return { status: row.status, body };
}

export function createIdempotencyStore({
	db,
	close,
}: RelaySqlite): IdempotencyStore {
	return {
		lookup: (key, now) => findReply(db, key, now),
		async save(key, reply, now) {
			await db
				.delete(replies)
				.where(lte(replies.createdAt, now - IDEMPOTENCY_TTL_MS));
			const values = {
				status: reply.status,
				body: JSON.stringify(reply.body),
				createdAt: now,
			};
			await db
				.insert(replies)
				.values({ key, ...values })
				.onConflictDoUpdate({ target: replies.key, set: values });
		},
		async size() {
			const row = await db.select({ n: count() }).from(replies).get();
			return row?.n ?? 0;
		},
		async ping() {
			try {
				await db.run(sql`SELECT 1`);
				return true;
			} catch {
				return false;
			}
		},
		close,
	};
}
