import { describe, expect, it } from "vite-plus/test";

import {
	countByStatus,
	matchesNormalizedQuery,
	normalizeQuery,
} from "../src/platform/list-filter";

describe(matchesNormalizedQuery, () => {
	it("빈 검색어는 모든 문자열을 통과시키고 대소문자를 무시해 부분 일치한다", () => {
		expect(matchesNormalizedQuery(normalizeQuery("   "), "수련회")).toBe(true);
		expect(
			matchesNormalizedQuery(normalizeQuery("RETREAT"), "retreat-2026"),
		).toBe(true);
		expect(
			matchesNormalizedQuery(normalizeQuery("수련"), "2026 여름 수련회"),
		).toBe(true);
		expect(
			matchesNormalizedQuery(normalizeQuery("겨울"), "2026 여름 수련회"),
		).toBe(false);
	});
});

describe(countByStatus, () => {
	it("상태 순서와 같은 인덱스의 평면 배열에 개수를 센다", () => {
		const items = [
			{ status: "open" },
			{ status: "open" },
			{ status: "draft" },
		] as const;
		const result = countByStatus(items, ["draft", "open", "closed"]);
		expect(result.total).toBe(3);
		expect([...result.counts]).toStrictEqual([1, 2, 0]);
	});
});
