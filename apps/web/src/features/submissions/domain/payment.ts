import type { Answers } from "@jwc/form-core/answers/value";
import type { FormDefinition } from "@jwc/form-core/definition/definition";
import { formatFieldValue } from "@jwc/form-core/field-types/values";
import { computeAmount, exemptionOf } from "@jwc/form-core/messaging";

/**
 * 회비 도메인(순수 함수): 응답의 회비 파생(paymentDueFor)과 표 행들의 납입 현황 집계(summarizePayment).
 */

/** 응답 1건의 회비: 금액과, 옵션별 금액이면 그 옵션의 표시 이름 (예: "3박4일") */
export interface PaymentDue {
	amount: number | null;
	group: string | null;
}

/**
 * 정의의 payment.amount에서 파생한다 (회비 설정이 없으면 둘 다 null).
 * 면제 응답은 0원이고 그룹은 면제 이름(예: "VIP")이라 옵션 그룹과 섞이지 않는다.
 * 옵션 질문은 정의에서 한 번 찾고, 돌려준 함수를 응답마다 부른다.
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

/** 낼 돈이 있는 응답인지. 0원(면제 등)은 납입을 기다리지 않는다. 금액을 모르면 낼 돈이 있다고 본다 */
export function owesPayment(due: Pick<PaymentDue, "amount">): boolean {
	return due.amount !== 0;
}

export interface PaymentRow extends PaymentDue {
	paid: boolean;
}

interface PaymentGroupSummary {
	/** 이 그룹 1인 회비 (그룹 안에서 같다) */
	amount: number | null;
	count: number;
	label: string;
	paidCount: number;
}

export interface PaymentSummary {
	collected: number;
	expected: number;
	groups: PaymentGroupSummary[];
	outstanding: number;
	paidCount: number;
	total: number;
	/** 금액을 알 수 없는 응답 수 (옵션 미선택 등) */
	unknownAmount: number;
	/** 낼 돈이 있는데(owesPayment) 아직 납입하지 않은 응답 수. 0원 응답은 세지 않는다 */
	unpaidCount: number;
}

/** 그룹 이름이 없는 행(고정 금액)의 그룹 */
const SINGLE_GROUP = "전체";

function addToGroup(
	groups: Map<string, PaymentGroupSummary>,
	row: PaymentRow,
): void {
	const label = row.group ?? SINGLE_GROUP;
	const group = groups.get(label) ?? {
		label,
		amount: row.amount,
		count: 0,
		paidCount: 0,
	};
	group.count += 1;
	group.paidCount += row.paid ? 1 : 0;
	groups.set(label, group);
}

/** 금액이 큰 그룹부터 (같으면 이름순) */
function byAmountDesc(a: PaymentGroupSummary, b: PaymentGroupSummary): number {
	return (b.amount ?? 0) - (a.amount ?? 0) || a.label.localeCompare(b.label);
}

export function summarizePayment(rows: readonly PaymentRow[]): PaymentSummary {
	const groups = new Map<string, PaymentGroupSummary>();
	let expected = 0;
	let collected = 0;
	let paidCount = 0;
	let unpaidCount = 0;
	let unknownAmount = 0;
	for (const row of rows) {
		addToGroup(groups, row);
		paidCount += row.paid ? 1 : 0;
		unpaidCount += !row.paid && owesPayment(row) ? 1 : 0;
		if (row.amount === null) {
			unknownAmount += 1;
			continue;
		}
		expected += row.amount;
		collected += row.paid ? row.amount : 0;
	}
	return {
		total: rows.length,
		paidCount,
		unpaidCount,
		expected,
		collected,
		outstanding: expected - collected,
		unknownAmount,
		groups: [...groups.values()].toSorted(byAmountDesc),
	};
}
