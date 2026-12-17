import { DatabaseSync } from "node:sqlite";
import type { SQLInputValue } from "node:sqlite";

import { drizzle } from "drizzle-orm/sqlite-proxy";
import type { SqliteRemoteDatabase } from "drizzle-orm/sqlite-proxy";
import { migrate } from "drizzle-orm/sqlite-proxy/migrator";

/**
 * 중계 서버 SQLite: Node 내장 `node:sqlite` 파일 하나를 `drizzle-orm/sqlite-proxy`로 감싼다.
 * 네이티브 모듈이 없어 의존성까지 파일 하나로 묶는 빌드와 alpine 이미지를 그대로 쓴다.
 * 열 때 drizzle/ 아래 마이그레이션 중 아직 적용하지 않은 것만 트랜잭션 하나로 적용한다.
 */

const BUSY_TIMEOUT_MS = 5000;

type QueryMethod = "run" | "all" | "values" | "get";

interface ProxyResult {
	rows: unknown[];
}

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- sqlite-proxy 타입은 rows: any[]지만 get은 행이 없을 때 undefined를 기대한다
const NO_ROW = { rows: undefined } as unknown as ProxyResult;

export interface RelaySqlite {
	close: () => void;
	db: SqliteRemoteDatabase;
}

function toSqlInput(value: unknown): SQLInputValue {
	if (value === undefined || value === null) {
		return null;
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

function execute(
	sqlite: DatabaseSync,
	sqlText: string,
	params: readonly unknown[],
	method: QueryMethod,
): ProxyResult {
	const statement = sqlite.prepare(sqlText);
	const bound = params.map(toSqlInput);
	if (method === "run") {
		statement.run(...bound);
		return { rows: [] };
	}
	statement.setReturnArrays(true);
	if (method === "get") {
		const row = statement.get(...bound);
		return Array.isArray(row) ? { rows: row } : NO_ROW;
	}
	return { rows: statement.all(...bound) };
}

function inTransaction(
	sqlite: DatabaseSync,
	statements: readonly string[],
): void {
	sqlite.exec("BEGIN");
	try {
		for (const statement of statements) {
			sqlite.exec(statement);
		}
		sqlite.exec("COMMIT");
	} catch (error) {
		sqlite.exec("ROLLBACK");
		throw error;
	}
}

/** DB 파일을 열고 마이그레이션을 적용한다. 실패하면 파일을 닫고 오류를 그대로 던진다 */
export async function openRelaySqlite(
	path: string,
	migrationsFolder: string,
): Promise<RelaySqlite> {
	const sqlite = new DatabaseSync(path);
	const close = () => {
		if (sqlite.isOpen) {
			sqlite.close();
		}
	};
	try {
		sqlite.exec(
			`PRAGMA journal_mode = WAL; PRAGMA busy_timeout = ${BUSY_TIMEOUT_MS};`,
		);
		const db = drizzle((sqlText, params, method) =>
			Promise.resolve(execute(sqlite, sqlText, params, method)),
		);
		await migrate(
			db,
			(statements) => {
				inTransaction(sqlite, statements);
				return Promise.resolve();
			},
			{ migrationsFolder },
		);
		return { db, close };
	} catch (error) {
		close();
		throw error;
	}
}
