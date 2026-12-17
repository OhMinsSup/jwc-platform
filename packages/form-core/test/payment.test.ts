import { describe, expect, it } from "vite-plus/test";

import {
	formatAmount,
	formatWon,
	owesPayment,
	paymentDueFor,
	paymentStateOf,
} from "../src/payment";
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

describe(paymentStateOf, () => {
	it("0원(면제)은 납입 여부와 무관하게 free, 낼 돈이 있으면 납입 여부로 나눈다", () => {
		expect(paymentStateOf(0, false)).toBe("free");
		expect(paymentStateOf(0, true)).toBe("free");
		expect(paymentStateOf(65_000, true)).toBe("paid");
		expect(paymentStateOf(65_000, false)).toBe("unpaid");
		expect(paymentStateOf(null, false)).toBe("unpaid");
	});
});

describe(formatWon, () => {
	it("천 단위 쉼표에 원을 붙이고, 숫자만 따로도 낸다", () => {
		expect(formatWon(65_000)).toBe("65,000원");
		expect(formatAmount(65_000)).toBe("65,000");
	});
});
