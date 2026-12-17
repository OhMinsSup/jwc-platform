import type { Answers } from "./answers/value";
import type { FormDefinition } from "./definition/definition";
import { formatFieldValue } from "./field-types/values";

/**
 * 회비 규칙(순수 함수). 정의의 payment(금액, 면제)에서 응답의 금액·면제·그룹을 파생한다.
 */

/** 면제 응답이면 면제 이름(예: "VIP"), 아니면 null. 면제 질문에 "예"로 답한 경우만 면제다 */
export function exemptionOf(
	definition: FormDefinition,
	answers: Answers,
): string | null {
	const exemption = definition.payment?.exemption;
	return exemption && answers[exemption.fieldId] === true
		? exemption.label
		: null;
}

/** 결제 금액. 결제 설정이 없거나 금액을 정할 수 없으면 null, 면제 응답이면 0 */
export function computeAmount(
	definition: FormDefinition,
	answers: Answers,
): number | null {
	const amount = definition.payment?.amount;
	if (!amount) {
		return null;
	}
	if (exemptionOf(definition, answers) !== null) {
		return 0;
	}
	if (amount.kind === "fixed") {
		return amount.value;
	}
	const selected = answers[amount.fieldId];
	return typeof selected === "string"
		? (amount.amounts[selected] ?? null)
		: null;
}

/** 응답 1건의 회비: 금액과, 면제 이름 또는 옵션별 금액의 옵션 표시 이름 (예: "3박4일") */
export interface PaymentDue {
	amount: number | null;
	group: string | null;
}

/**
 * 응답마다 부를 회비 파생 함수. 옵션 질문은 정의에서 한 번 찾는다.
 * 면제 응답은 0원이고 그룹은 면제 이름(예: "VIP")이라 옵션 그룹과 섞이지 않는다.
 */
export function paymentDueFor(
	definition: FormDefinition,
): (answers: Answers) => PaymentDue {
	const rule = definition.payment?.amount;
	const groupField =
		rule?.kind === "byOption"
			? definition.fields.find((field) => field.id === rule.fieldId)
			: undefined;
	return (answers) => {
		const amount = computeAmount(definition, answers);
		const exemption = exemptionOf(definition, answers);
		if (exemption !== null) {
			return { amount, group: exemption };
		}
		const value = groupField ? answers[groupField.id] : undefined;
		return {
			amount,
			group:
				groupField && value !== undefined
					? formatFieldValue(groupField, value)
					: null,
		};
	};
}

/** 응답의 납입 상태: 낼 돈이 없으면 free, 있으면 납입 여부로 paid / unpaid */
export type PaymentState = "paid" | "unpaid" | "free";

export function paymentStateOf(
	amount: number | null,
	paid: boolean,
): PaymentState {
	if (!owesPayment(amount)) {
		return "free";
	}
	return paid ? "paid" : "unpaid";
}

/** 낼 돈이 있는 금액인지. 0원(면제 등)은 납입을 기다리지 않는다. 금액을 모르면(null) 낼 돈이 있다고 본다 */
export function owesPayment(amount: number | null): boolean {
	return amount !== 0;
}

const AMOUNT_FORMAT = new Intl.NumberFormat("ko-KR");

/** 금액 숫자만 → "65,000" (알림 문구처럼 단위를 따로 적는 곳) */
export function formatAmount(value: number): string {
	return AMOUNT_FORMAT.format(value);
}

/** 금액 → "65,000원" */
export function formatWon(value: number): string {
	return `${formatAmount(value)}원`;
}
