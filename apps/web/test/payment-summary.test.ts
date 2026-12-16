import { parseFormDefinition } from "@jwc/form-core/definition/definition";
import { retreat2026Definition } from "@jwc/form-core/samples/retreat-2026";
import { describe, expect, it } from "vite-plus/test";

import {
	owesPayment,
	paymentDueFor,
	summarizePayment,
} from "../src/features/submissions/domain/payment";

const FULL = 65_000;
const DAY = 35_000;

describe(summarizePayment, () => {
	it("합계는 행에서 계산하고, 미납 금액 = 받을 금액 - 받은 금액", () => {
		const summary = summarizePayment([
			{ amount: FULL, group: "3박4일", paid: true },
			{ amount: FULL, group: "3박4일", paid: false },
			{ amount: DAY, group: "무박", paid: false },
		]);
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
		const { groups } = summarizePayment([
			{ amount: DAY, group: "무박", paid: true },
			{ amount: FULL, group: "3박4일", paid: false },
			{ amount: FULL, group: "3박4일", paid: true },
		]);
		expect(groups).toStrictEqual([
			{ label: "3박4일", amount: FULL, count: 2, paidCount: 1 },
			{ label: "무박", amount: DAY, count: 1, paidCount: 1 },
		]);
	});

	it("금액을 알 수 없는 응답은 합계에서 빼고 따로 센다", () => {
		const summary = summarizePayment([
			{ amount: null, group: null, paid: false },
			{ amount: FULL, group: null, paid: false },
		]);
		expect(summary.expected).toBe(FULL);
		expect(summary.unknownAmount).toBe(1);
		expect(summary.groups.map((g) => g.label)).toStrictEqual(["전체"]);
	});

	it("0원(면제) 응답은 미납으로 세지 않고 자기 그룹으로 모인다", () => {
		const summary = summarizePayment([
			{ amount: 0, group: "VIP", paid: false },
			{ amount: FULL, group: "3박4일", paid: false },
		]);
		expect(summary).toMatchObject({
			total: 2,
			paidCount: 0,
			unpaidCount: 1,
			expected: FULL,
			outstanding: FULL,
		});
		expect(summary.groups.map((g) => g.label)).toStrictEqual(["3박4일", "VIP"]);
	});

	it("응답이 없으면 모두 0", () => {
		expect(summarizePayment([])).toMatchObject({
			total: 0,
			expected: 0,
			outstanding: 0,
			groups: [],
		});
	});
});

describe(paymentDueFor, () => {
	const parsed = parseFormDefinition(retreat2026Definition);
	if (!parsed.ok) {
		throw new Error(JSON.stringify(parsed.issues));
	}
	const paymentDueOf = paymentDueFor(parsed.definition);

	it("VIP(면제) 응답은 0원, 그룹은 면제 이름", () => {
		const due = paymentDueOf({ is_vip: true, stay_type: "full" });
		expect(due).toStrictEqual({ amount: 0, group: "VIP" });
		expect(owesPayment(due)).toBe(false);
	});

	it("일반 응답은 옵션 금액과 옵션 이름", () => {
		const due = paymentDueOf({ is_vip: false, stay_type: "full" });
		expect(due).toStrictEqual({ amount: FULL, group: "3박4일" });
		expect(owesPayment(due)).toBe(true);
	});
});
