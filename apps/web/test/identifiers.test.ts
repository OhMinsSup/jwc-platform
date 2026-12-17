import { randomId } from "@jwc/common/encoding";
import { describe, expect, it } from "vite-plus/test";

import {
	ID_PATTERN,
	SLUG_PATTERN,
	SLUG_SOURCE,
} from "../src/platform/identifiers";

describe("식별자 형식", () => {
	it("randomId가 만든 id를 받는다", () => {
		expect(ID_PATTERN.test(randomId())).toBe(true);
		expect(ID_PATTERN.test("short")).toBe(false);
	});

	it("폼 주소 규칙은 서버(u)와 HTML pattern 속성(v)에서 같은 답을 낸다", () => {
		const html = new RegExp(`^(?:${SLUG_SOURCE})$`, "v");
		for (const slug of ["camp-2027", "a1", "-camp", "Camp", "a"]) {
			expect(html.test(slug)).toBe(SLUG_PATTERN.test(slug));
		}
		expect(SLUG_PATTERN.test("camp-2027")).toBe(true);
	});
});
