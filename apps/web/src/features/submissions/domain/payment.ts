import { owesPayment } from "@jwc/form-core/payment";

import { NO_GROUP } from "./submission-table";
import type { SubmissionTable } from "./submission-table";

/**
 * 응답 목록의 납입 현황 집계(순수 함수). 금액·납입·그룹 열만 훑는다. 응답 1건의 회비 파생은 form-core payment.ts.
 */

interface PaymentGroupSummary {
	/** 이 그룹 1인 회비 (그룹 안에서 같다) */
	amount: number | null;
	count: number;
	label: string;
	paidCount: number;
}

export interface PaymentSummary {
	collected: number;
	/** 낼 돈이 없는(0원, 회비 면제) 응답 수 */
	exemptCount: number;
	expected: number;
	groups: PaymentGroupSummary[];
	outstanding: number;
	/** 낼 돈이 있고 납입을 마친 응답 수 (0원 면제 응답은 세지 않는다) */
	paidCount: number;
	total: number;
	/** 금액을 알 수 없는 응답 수 (옵션 미선택 등) */
	unknownAmount: number;
	/** 낼 돈이 있는데(owesPayment) 아직 납입하지 않은 응답 수. 0원 응답은 세지 않는다 */
	unpaidCount: number;
}

/** 그룹 이름이 없는 행(고정 금액)의 그룹 */
const SINGLE_GROUP = "전체";

/** 금액이 큰 그룹부터 (같으면 이름순) */
function byAmountDesc(a: PaymentGroupSummary, b: PaymentGroupSummary): number {
	return (b.amount ?? 0) - (a.amount ?? 0) || a.label.localeCompare(b.label);
}

/** 그룹 번호로 색인한 집계 열 (마지막 칸 = 그룹 없음) */
interface GroupColumns {
	amount: (number | null)[];
	count: Uint32Array;
	paidCount: Uint32Array;
}

/** 그룹 1인 금액은 그 그룹에서 처음 나온 행의 금액이다 */
function countGroups(table: SubmissionTable): GroupColumns {
	const single = table.groupLabels.length;
	const columns: GroupColumns = {
		amount: [],
		count: new Uint32Array(single + 1),
		paidCount: new Uint32Array(single + 1),
	};
	for (const [row, group] of table.group.entries()) {
		const slot = group === NO_GROUP ? single : group;
		const rowAmount = table.amount[row] ?? null;
		const seen = columns.count[slot] ?? 0;
		if (seen === 0) {
			columns.amount[slot] = rowAmount;
		}
		columns.count[slot] = seen + 1;
		columns.paidCount[slot] =
			(columns.paidCount[slot] ?? 0) +
			(table.paid[row] === true && owesPayment(rowAmount) ? 1 : 0);
	}
	return columns;
}

/** 그룹별 인원·납입 인원 (금액이 큰 그룹부터) */
function summarizeGroups(table: SubmissionTable): PaymentGroupSummary[] {
	const { amount, count, paidCount } = countGroups(table);
	const groups: PaymentGroupSummary[] = [];
	for (const [slot, rows] of count.entries()) {
		if (rows > 0) {
			groups.push({
				label: table.groupLabels[slot] ?? SINGLE_GROUP,
				amount: amount[slot] ?? null,
				count: rows,
				paidCount: paidCount[slot] ?? 0,
			});
		}
	}
	return groups.toSorted(byAmountDesc);
}

export function summarizePayment(table: SubmissionTable): PaymentSummary {
	let expected = 0;
	let collected = 0;
	let paidCount = 0;
	let unpaidCount = 0;
	let exemptCount = 0;
	let unknownAmount = 0;
	for (const [row, amount] of table.amount.entries()) {
		if (!owesPayment(amount)) {
			exemptCount += 1;
			continue;
		}
		const paid = table.paid[row] === true;
		paidCount += paid ? 1 : 0;
		unpaidCount += paid ? 0 : 1;
		if (amount === null) {
			unknownAmount += 1;
			continue;
		}
		expected += amount;
		collected += paid ? amount : 0;
	}
	return {
		total: table.ids.length,
		paidCount,
		unpaidCount,
		exemptCount,
		expected,
		collected,
		outstanding: expected - collected,
		unknownAmount,
		groups: summarizeGroups(table),
	};
}
