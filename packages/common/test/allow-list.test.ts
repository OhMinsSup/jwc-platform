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

	it("이메일·권한 토큰·신청 내역 경로(/r/<id>)도 함께 가린다", () => {
		expect(
			scrubText(
				"user admin@example.org failed Bearer secret.jwt.token on /r/subToken123",
			),
		).toBe("user [email] failed [token] on /r/:id");
	});

	it("긴 문자열은 500자로 자른다", () => {
		expect(scrubText("가".repeat(600))).toHaveLength(500);
	});
});
