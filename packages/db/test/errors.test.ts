import { describe, expect, it } from "vite-plus/test";

import {
	causeChain,
	databaseErrorCode,
	isUniqueViolation,
} from "../src/errors";

describe("SQLite/D1 오류 분류", () => {
	it("drizzle이 감싼 D1 유니크 위반을 알아본다", () => {
		const driver = new Error(
			"D1_ERROR: UNIQUE constraint failed: forms.spreadsheet_id, forms.sheet_name: SQLITE_CONSTRAINT",
		);
		expect(
			isUniqueViolation(new Error("Failed query: update …", { cause: driver })),
		).toBe(true);
		expect(databaseErrorCode(driver)).toBe("database_unique_violation");
	});

	it("다른 DB 오류나 문자열은 유니크 위반이 아니다", () => {
		const driver = new Error("D1_ERROR: no such column: spreadsheet_id");
		expect(
			isUniqueViolation(new Error("Failed query: update …", { cause: driver })),
		).toBe(false);
		expect(databaseErrorCode(driver)).toBe("database_schema_mismatch");
		expect(isUniqueViolation("UNIQUE constraint failed")).toBe(false);
		expect(databaseErrorCode(new Error("unrelated"))).toBeNull();
	});

	it("순환하는 cause에서도 최대 4단계까지만 탐색한다", () => {
		const a = new Error("a");
		const b = new Error("b", { cause: a });
		Object.assign(a, { cause: b });
		expect(causeChain(a)).toHaveLength(4);
	});
});
