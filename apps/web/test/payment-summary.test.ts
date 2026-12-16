import { parseFormDefinition } from "@jwc/form-core/definition/definition";
import { retreat2026Definition } from "@jwc/form-core/samples/retreat-2026";
import { describe, expect, it } from "vite-plus/test";

import { summarizePayment } from "../src/features/submissions/domain/payment";
import {
	buildSubmissionTable,
	groupLabelOf,
	NO_GROUP,
	previewFields,
} from "../src/features/submissions/domain/submission-table";

interface PaymentLine {
	amount: number | null;
	group: string | null;
	paid: boolean;
}

function tableOf(lines: readonly PaymentLine[]) {
	return buildSubmissionTable(
		1,
		lines.map((line, index) => ({
			...line,
			id: `s${index}`,
			cells: [`이름${index}`],
			issueHeaders: [],
			submittedAt: "",
		})),
	);
}

const FULL = 65_000;
const DAY = 35_000;

describe(summarizePayment, () => {
	it("합계는 행에서 계산하고, 미납 금액 = 받을 금액 - 받은 금액", () => {
		const summary = summarizePayment(
			tableOf([
				{ amount: FULL, group: "3박4일", paid: true },
				{ amount: FULL, group: "3박4일", paid: false },
				{ amount: DAY, group: "무박", paid: false },
			]),
		);
		expect(summary).toMatchObject({
			total: 3,
			paidCount: 1,
			unpaidCount: 2,
			expected: FULL * 2 + DAY,
			collected: FULL,
			outstanding: FULL + DAY,
			unknownAmount: 0,
		});
	});

	it("그룹은 1인 금액이 큰 순서, 그룹마다 인원과 납입 인원", () => {
		const { groups } = summarizePayment(
			tableOf([
				{ amount: DAY, group: "무박", paid: true },
				{ amount: FULL, group: "3박4일", paid: false },
				{ amount: FULL, group: "3박4일", paid: true },
			]),
		);
		expect(groups).toStrictEqual([
			{ label: "3박4일", amount: FULL, count: 2, paidCount: 1 },
			{ label: "무박", amount: DAY, count: 1, paidCount: 1 },
		]);
	});

	it("금액을 알 수 없는 응답은 합계에서 빼고 따로 센다", () => {
		const summary = summarizePayment(
			tableOf([
				{ amount: null, group: null, paid: false },
				{ amount: FULL, group: null, paid: false },
			]),
		);
		expect(summary.expected).toBe(FULL);
		expect(summary.unknownAmount).toBe(1);
		expect(summary.groups.map((g) => g.label)).toStrictEqual(["전체"]);
	});

	it("0원(면제) 응답은 미납·납입으로 세지 않고 면제 인원과 자기 그룹으로 모인다", () => {
		const summary = summarizePayment(
			tableOf([
				{ amount: 0, group: "VIP", paid: false },
				// 시트에서 운영자가 실수로 VIP를 납입으로 고쳤어도 paidCount를 부풀리지 않는다
				{ amount: 0, group: "VIP", paid: true },
				{ amount: FULL, group: "3박4일", paid: false },
			]),
		);
		expect(summary).toMatchObject({
			total: 3,
			paidCount: 0,
			unpaidCount: 1,
			exemptCount: 2,
			expected: FULL,
			outstanding: FULL,
		});
		expect(summary.groups).toStrictEqual([
			{ label: "3박4일", amount: FULL, count: 1, paidCount: 0 },
			{ label: "VIP", amount: 0, count: 2, paidCount: 0 },
		]);
	});

	it("응답이 없으면 모두 0", () => {
		expect(summarizePayment(tableOf([]))).toMatchObject({
			total: 0,
			expected: 0,
			outstanding: 0,
			groups: [],
		});
	});
});

describe(buildSubmissionTable, () => {
	it("행을 열마다 붙이고, 같은 그룹 이름은 번호 하나로 묶는다", () => {
		const table = tableOf([
			{ amount: 0, group: "VIP", paid: false },
			{ amount: 35_000, group: null, paid: true },
			{ amount: 0, group: "VIP", paid: true },
		]);
		expect(table.groupLabels).toStrictEqual(["VIP"]);
		expect(table.group).toStrictEqual([0, NO_GROUP, 0]);
		expect(table.paid).toStrictEqual([false, true, true]);
		expect(table.cells).toStrictEqual([["이름0", "이름1", "이름2"]]);
	});

	it("groupLabelOf는 행의 그룹 이름을 돌려주고 없으면 null", () => {
		const table = tableOf([
			{ amount: 0, group: "VIP", paid: false },
			{ amount: 35_000, group: null, paid: true },
		]);
		expect(groupLabelOf(table, 0)).toBe("VIP");
		expect(groupLabelOf(table, 1)).toBeNull();
	});
});

describe(previewFields, () => {
	it("진입 질문이 있으면 첫 비-진입 기본 질문(이름)을 첫 열로 올리고 VIP·초대자를 바로 뒤에 둔다", () => {
		const parsed = parseFormDefinition(retreat2026Definition);
		if (!parsed.ok) {
			throw new Error("fixture invalid");
		}
		expect(previewFields(parsed.definition, 6).map((f) => f.id)).toStrictEqual([
			"name",
			"is_vip",
			"inviter",
			"phone",
			"gender",
			"department",
		]);
	});

	it("진입 질문이 없는 폼은 원래 표시 순서를 유지한다", () => {
		const parsed = parseFormDefinition({
			...retreat2026Definition,
			entry: undefined,
		});
		if (!parsed.ok) {
			throw new Error("fixture invalid");
		}
		expect(previewFields(parsed.definition, 4).map((f) => f.id)).toStrictEqual([
			"is_vip",
			"inviter",
			"name",
			"phone",
		]);
	});
});
