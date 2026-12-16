import type { BatchItem, BatchResponse } from "drizzle-orm/batch";
import type { BaseSQLiteDatabase } from "drizzle-orm/sqlite-core";

/**
 * 비동기 SQLite + 원자적 batch를 지원하는 Drizzle 데이터베이스 seam.
 * 운영은 Cloudflare D1(`void/db`), 테스트는 `node:sqlite` + `drizzle-orm/sqlite-proxy`(`@jwc/db/testing`)가 구현한다.
 */
export interface Database extends Pick<
	BaseSQLiteDatabase<"async", unknown>,
	"select" | "insert" | "update" | "delete"
> {
	batch: <U extends BatchItem<"sqlite">, T extends readonly [U, ...U[]]>(
		batch: T,
	) => Promise<BatchResponse<T>>;
}
