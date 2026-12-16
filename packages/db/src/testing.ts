import { DatabaseSync } from "node:sqlite";
import type { SQLInputValue } from "node:sqlite";

import { drizzle } from "drizzle-orm/sqlite-proxy";

import type { Database } from "./client";

type QueryMethod = "run" | "all" | "values" | "get";

function toSqlInput(value: unknown): SQLInputValue {
	if (value === undefined || value === null) {
		return null;
	}
	if (typeof value === "boolean") {
		return value ? 1 : 0;
	}
	if (
		typeof value === "string" ||
		typeof value === "number" ||
		typeof value === "bigint" ||
		value instanceof Uint8Array
	) {
		return value;
	}
	throw new TypeError(`지원하지 않는 SQLite 파라미터 형식: ${typeof value}`);
}

function executeStatement(
	sqlite: DatabaseSync,
	sqlText: string,
	params: readonly unknown[],
	method: QueryMethod,
): { rows: unknown[] } {
	const statement = sqlite.prepare(sqlText);
	const bound = params.map(toSqlInput);
	if (method === "run") {
		statement.run(...bound);
		return { rows: [] };
	}
	statement.setReturnArrays(true);
	if (method === "get") {
		const row = statement.get(...bound);
		if (Array.isArray(row)) {
			return { rows: row };
		}
		// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- drizzle sqlite-proxy 타입은 rows: any[]지만 mapGetResult는 행이 없을 때 undefined를 기대한다
		return { rows: undefined as unknown as unknown[] };
	}
	return { rows: statement.all(...bound) };
}

export interface SqliteTestDb {
	close: () => void;
	db: Database;
	sqlite: DatabaseSync;
}

/**
 * Node 내장 `node:sqlite` + `drizzle-orm/sqlite-proxy` 기반 테스트 어댑터.
 * D1과 동일하게 외래 키 제약(`PRAGMA foreign_keys = ON`)과 트랜잭션 기반 `db.batch`를 제공한다.
 */
export function createSqliteTestDb(
	migrationsSql: readonly string[],
): SqliteTestDb {
	const sqlite = new DatabaseSync(":memory:");
	sqlite.exec("PRAGMA foreign_keys = ON;");
	for (const statement of migrationsSql) {
		sqlite.exec(statement);
	}
	const db = drizzle(
		(sqlText, params, method) =>
			Promise.resolve(executeStatement(sqlite, sqlText, params, method)),
		(batch) => {
			sqlite.exec("BEGIN");
			try {
				const results = batch.map((query) =>
					executeStatement(sqlite, query.sql, query.params, query.method),
				);
				sqlite.exec("COMMIT");
				return Promise.resolve(results);
			} catch (error) {
				sqlite.exec("ROLLBACK");
				return Promise.reject(
					error instanceof Error ? error : new Error(String(error)),
				);
			}
		},
	);
	return {
		db,
		sqlite,
		close: () => {
			sqlite.close();
		},
	};
}
