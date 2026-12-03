import { describe, expect, it } from "vite-plus/test";

import { isAcceptingResponses } from "../src/definition/acceptance";
import {
	ANCHOR_ALLOWED_TYPES,
	anchorIneligibilityReason,
} from "../src/definition/anchors";

describe(isAcceptingResponses, () => {
	const definition = {
		timezone: "Asia/Seoul",
		closesAt: "2026-07-01T23:59",
	};

	it("open 상태이면서 마감 시각 이하일 때만 접수를 받는다", () => {
		// 2026-07-01 23:59 KST
		const before = Date.parse("2026-07-01T14:59:00.000Z");
		// 2026-07-02 00:00 KST
		const after = Date.parse("2026-07-01T15:00:00.000Z");
		expect(isAcceptingResponses(definition, "open", before)).toBe(true);
		expect(isAcceptingResponses(definition, "open", after)).toBe(false);
	});

	it("마감 시각이 없으면 open 상태일 때 항상 접수를 받는다", () => {
		expect(
			isAcceptingResponses({ timezone: "Asia/Seoul" }, "open", Date.now()),
		).toBe(true);
		expect(
			isAcceptingResponses({ timezone: "Asia/Seoul" }, "closed", Date.now()),
		).toBe(false);
		expect(
			isAcceptingResponses({ timezone: "Asia/Seoul" }, "draft", Date.now()),
		).toBe(false);
	});
});

describe(anchorIneligibilityReason, () => {
	it("허용 타입 표가 식별·연락처·회비 역할을 모두 정의한다", () => {
		expect(ANCHOR_ALLOWED_TYPES.identity).toContain("phone");
		expect(ANCHOR_ALLOWED_TYPES.contact).toStrictEqual(["phone"]);
		expect(ANCHOR_ALLOWED_TYPES.payment).toStrictEqual(["single_choice"]);
	});

	it("필수가 아니거나 조건이 있으면 불가 사유를 돌려준다", () => {
		expect(anchorIneligibilityReason({ required: false }, false)).toBe(
			"필수 질문이어야 합니다",
		);
		expect(
			anchorIneligibilityReason(
				{
					required: true,
					showIf: { op: "equals", fieldId: "a", value: "b" },
				},
				false,
			),
		).toBe("표시 조건이 없어야 합니다");
		expect(anchorIneligibilityReason({ required: true }, true)).toBe(
			"표시 조건이 없어야 합니다",
		);
		expect(
			anchorIneligibilityReason({ required: true }, false),
		).toBeUndefined();
	});
});
