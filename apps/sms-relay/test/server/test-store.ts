import path from "node:path";

import { openRelaySqlite } from "../../src/server/db/sqlite";
import { createIdempotencyStore } from "../../src/server/idempotency";
import type { IdempotencyStore } from "../../src/server/idempotency";

export const MIGRATIONS_FOLDER = path.resolve(
	import.meta.dirname,
	"../../drizzle",
);

/** 실제 마이그레이션을 적용한 SQLite 저장소 (기본은 메모리) */
export async function openTestStore(
	file = ":memory:",
): Promise<IdempotencyStore> {
	return createIdempotencyStore(await openRelaySqlite(file, MIGRATIONS_FOLDER));
}
