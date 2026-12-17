import { describe, expect, it } from "vite-plus/test";

import { pickAllowed, scrubText } from "../src/allow-list";

describe("허용 목록", () => {
	it("허용한 키만 남기고 문자열 속 전화번호를 가린다", () => {
		expect(
			pickAllowed(["kind", "count"], {
				count: 3,
				extra: "01012345678",
				kind: "연락처 010-1234-5678 오류",
			}),
		).toStrictEqual({ count: 3, kind: "연락처 [phone] 오류" });
	});

	it("긴 문자열은 500자로 자른다", () => {
		expect(scrubText("가".repeat(600))).toHaveLength(500);
	});
});
