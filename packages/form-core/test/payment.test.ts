import { describe, expect, it } from "vite-plus/test";

import { owesPayment, paymentDueFor } from "../src/payment";
import { retreat } from "./fixtures";

const FULL = 65_000;

describe(paymentDueFor, () => {
	const paymentDueOf = paymentDueFor(retreat());

	it("VIP(면제) 응답은 0원, 그룹은 면제 이름", () => {
		const due = paymentDueOf({ is_vip: true, stay_type: "full" });
		expect(due).toStrictEqual({ amount: 0, group: "VIP" });
		expect(owesPayment(due.amount)).toBe(false);
	});

	it("일반 응답은 옵션 금액과 옵션 이름", () => {
		const due = paymentDueOf({ is_vip: false, stay_type: "full" });
		expect(due).toStrictEqual({ amount: FULL, group: "3박4일" });
		expect(owesPayment(due.amount)).toBe(true);
	});

	it("금액을 모르는 응답은 낼 돈이 있다고 본다", () => {
		expect(paymentDueOf({ is_vip: false })).toStrictEqual({
			amount: null,
			group: null,
		});
		expect(owesPayment(null)).toBe(true);
	});
});
