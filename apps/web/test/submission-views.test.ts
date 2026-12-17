import { validateAnswers } from "@jwc/form-core/answers/validate";
import { parseFormDefinition } from "@jwc/form-core/definition/definition";
import { retreat2026Definition } from "@jwc/form-core/samples/retreat-2026";
import { describe, expect, it } from "vite-plus/test";

import {
	buildSubmissionTable,
	filterSubmissionRows,
} from "../src/features/submissions/domain/submission-table";
import {
	buildSubmissionView,
	maskPhone,
	paymentStateOf,
} from "../src/features/submissions/domain/submission-view";

const SUBMITTED_AT = Date.UTC(2026, 4, 1, 3, 0, 0);

function retreatDefinition() {
	const parsed = parseFormDefinition(retreat2026Definition);
	if (!parsed.ok) {
		throw new Error("fixture invalid");
	}
	return parsed.definition;
}

describe(maskPhone, () => {
	it("가운데 자리만 마스킹하고 형식이 다르면 그대로 둔다", () => {
		expect(maskPhone("010-1234-5678")).toBe("010-****-5678");
		expect(maskPhone("010-123-4567")).toBe("010-***-4567");
		expect(maskPhone("02-1234-5678")).toBe("02-1234-5678");
	});
});

describe(paymentStateOf, () => {
	it("금액 없음은 null, 0원(면제)은 free, 유료는 paid/unpaid로 나눈다", () => {
		expect(paymentStateOf({ amount: null, paid: false })).toBeNull();
		expect(paymentStateOf({ amount: 0, paid: false })).toBe("free");
		expect(paymentStateOf({ amount: 0, paid: true })).toBe("free");
		expect(paymentStateOf({ amount: 65_000, paid: true })).toBe("paid");
		expect(paymentStateOf({ amount: 65_000, paid: false })).toBe("unpaid");
	});
});

describe(buildSubmissionView, () => {
	it("전화번호를 마스킹하고 숨겨진 조건부 답변은 제외한다", () => {
		const definition = retreatDefinition();
		const validated = validateAnswers(definition, {
			is_vip: false,
			inviter: "숨겨져야 하는 값",
			name: "홍길동",
			phone: "010-1234-5678",
			gender: "male",
			department: "youth1",
			age_group: "y95",
			stay_type: "full",
			tf_team: "none",
			can_ride: false,
		});
		if (!validated.ok) {
			throw new Error(JSON.stringify(validated.errors));
		}
		const view = buildSubmissionView({
			definition,
			answers: { ...validated.answers, inviter: "누출방지" },
			paid: false,
			createdAt: SUBMITTED_AT,
			slug: "retreat",
			accepting: true,
		});
		expect(view.amount).toBe(65_000);
		expect(view.exemption).toBeNull();
		expect(view.items.find((item) => item.label === "전화번호")?.value).toBe(
			"010-****-5678",
		);
		expect(view.items.some((item) => item.label === "초대해 준 친구")).toBe(
			false,
		);
	});
});

function viewOf(accepting: boolean) {
	return buildSubmissionView({
		definition: retreatDefinition(),
		answers: {},
		paid: false,
		createdAt: SUBMITTED_AT,
		slug: "retreat",
		accepting,
	});
}

describe("buildSubmissionView 수정 진입점", () => {
	it("접수 중이면 신청서 주소(slug)를 돌려 수정하기 버튼을 보이게 한다", () => {
		expect(viewOf(true).editSlug).toBe("retreat");
	});

	it("마감·접수 전이면 수정할 수 없으므로 null", () => {
		expect(viewOf(false).editSlug).toBeNull();
	});
});

describe(filterSubmissionRows, () => {
	const table = buildSubmissionTable(2, [
		{
			id: "s1",
			submittedAt: "",
			paid: false,
			amount: 0,
			group: "VIP",
			issueHeaders: [],
			cells: ["김면제", "박친구"],
		},
		{
			id: "s2",
			submittedAt: "",
			paid: true,
			amount: 65_000,
			group: "3박4일",
			issueHeaders: [],
			cells: ["이납입", ""],
		},
		{
			id: "s3",
			submittedAt: "",
			paid: false,
			amount: 65_000,
			group: "3박4일",
			issueHeaders: [],
			cells: ["박미납", ""],
		},
	]);

	it("납입 상태 필터와 셀·그룹 이름 검색을 함께 적용한다", () => {
		expect(filterSubmissionRows(table, "exempt", "")).toStrictEqual([0]);
		expect(filterSubmissionRows(table, "paid", "")).toStrictEqual([1]);
		expect(filterSubmissionRows(table, "unpaid", "")).toStrictEqual([2]);
		expect(filterSubmissionRows(table, "all", "vip")).toStrictEqual([0]);
		expect(filterSubmissionRows(table, "all", "3박4일")).toStrictEqual([1, 2]);
	});
});
