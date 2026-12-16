/** 원인 사슬을 몇 단계까지 따라갈지 (순환 cause 방지) */
const MAX_CAUSE_DEPTH = 3;

const UNIQUE_VIOLATION = "UNIQUE constraint failed";

const SAFE_DATABASE_REASONS = [
	{ text: "no such column", code: "database_schema_mismatch" },
	{ text: "no such table", code: "database_schema_mismatch" },
	{ text: UNIQUE_VIOLATION, code: "database_unique_violation" },
	{
		text: "FOREIGN KEY constraint failed",
		code: "database_foreign_key_violation",
	},
	{ text: "database is locked", code: "database_busy" },
] as const;

type DatabaseErrorCode = (typeof SAFE_DATABASE_REASONS)[number]["code"];

/** 오류 자신 + 원인 최대 MAX_CAUSE_DEPTH개 (바깥 → 안쪽) */
export function causeChain(error: unknown): unknown[] {
	const chain: unknown[] = [error];
	let current = error;
	while (current instanceof Error && current.cause !== undefined) {
		if (chain.length > MAX_CAUSE_DEPTH) {
			break;
		}
		current = current.cause;
		chain.push(current);
	}
	return chain;
}

/** 단일 오류 메시지에서 개인정보·SQL 파라미터 없이 안전한 SQLite/D1 진단 코드만 추출한다. */
export function databaseErrorCode(error: Error): DatabaseErrorCode | null {
	const matched = SAFE_DATABASE_REASONS.find((candidate) =>
		error.message.includes(candidate.text),
	);
	return matched ? matched.code : null;
}

/**
 * D1/SQLite 유니크 제약 위반 판별.
 * drizzle은 드라이버 오류를 "Failed query …"의 cause로 감싸므로 원인 사슬 전체를 본다.
 */
export function isUniqueViolation(error: unknown): boolean {
	return causeChain(error).some(
		(link) => link instanceof Error && link.message.includes(UNIQUE_VIOLATION),
	);
}
