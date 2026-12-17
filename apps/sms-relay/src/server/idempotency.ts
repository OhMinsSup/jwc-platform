import { DatabaseSync } from "node:sqlite";

import { z } from "zod";

import { RelayReplyBodySchema } from "../domain/send-request";
import type { RelayReply } from "../domain/send-request";

/**
 * 같은 idempotencyKey의 발송 결과를 24시간 기억한다 (node:sqlite, 파일 하나).
 * "Solapi는 보냈는데 Worker가 응답을 못 받아 다시 보내는" 경우에 문자가 두 번 가지 않게 한다.
 * 번호·내용은 저장하지 않고 결과(상태 코드와 응답 본문)만 둔다.
 */

export const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;
const BUSY_TIMEOUT_MS = 5000;

export interface IdempotencyStore {
	close: () => void;
	lookup: (key: string, now: number) => RelayReply | null;
	/** 상태 확인: DB에 질의할 수 있으면 true */
	ping: () => boolean;
	save: (key: string, reply: RelayReply, now: number) => void;
	/** 남아 있는 기록 수 (운영 점검·시험용) */
	size: () => number;
}

const RowSchema = z.object({ status: z.number(), body: z.string() });
const CountSchema = z.object({ n: z.number() });

const SCHEMA_SQL = `
	PRAGMA journal_mode = WAL;
	PRAGMA busy_timeout = ${BUSY_TIMEOUT_MS};
	CREATE TABLE IF NOT EXISTS replies (
		key TEXT PRIMARY KEY,
		status INTEGER NOT NULL,
		body TEXT NOT NULL,
		created_at INTEGER NOT NULL
	);
	CREATE INDEX IF NOT EXISTS replies_created_at ON replies (created_at);
`;

export function openIdempotencyStore(path: string): IdempotencyStore {
	const db = new DatabaseSync(path);
	db.exec(SCHEMA_SQL);
	const select = db.prepare(
		"SELECT status, body FROM replies WHERE key = ? AND created_at > ?",
	);
	const upsert = db.prepare(
		"INSERT OR REPLACE INTO replies (key, status, body, created_at) VALUES (?, ?, ?, ?)",
	);
	const prune = db.prepare("DELETE FROM replies WHERE created_at <= ?");
	const count = db.prepare("SELECT COUNT(*) AS n FROM replies");
	return {
		lookup(key, now) {
			const row = select.get(key, now - IDEMPOTENCY_TTL_MS);
			if (!row) {
				return null;
			}
			const { status, body } = RowSchema.parse(row);
			return { status, body: RelayReplyBodySchema.parse(JSON.parse(body)) };
		},
		save(key, reply, now) {
			prune.run(now - IDEMPOTENCY_TTL_MS);
			upsert.run(key, reply.status, JSON.stringify(reply.body), now);
		},
		size() {
			return CountSchema.parse(count.get()).n;
		},
		ping() {
			try {
				count.get();
				return true;
			} catch {
				return false;
			}
		},
		close() {
			if (db.isOpen) {
				db.close();
			}
		},
	};
}
