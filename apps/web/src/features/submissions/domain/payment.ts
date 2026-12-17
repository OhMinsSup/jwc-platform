import { owesPayment } from "@jwc/form-core/payment";

import { NO_GROUP } from "./submission-table";
import type { SubmissionTable } from "./submission-table";

/**
 * 응답 목록의 납입 현황 집계(순수 함수).
 * 금액·납입·그룹 열을 단일 인덱스 패스로 훑어 전체 집계와 Uint32Array 그룹 집계를 동시에 만든다.
 */

interface PaymentGroupSummary {
	amount: number | null;
	count: number;
	label: string;
	paidCount: number;
}

export interface PaymentSummary {
	collected: number;
	exemptCount: number;
	expected: number;
	groups: PaymentGroupSummary[];
	outstanding: number;
	paidCount: number;
	total: number;
	unknownAmount: number;
	unpaidCount: number;
}

const SINGLE_GROUP = "전체";

function byAmountDesc(a: PaymentGroupSummary, b: PaymentGroupSummary): number {
	return (b.amount ?? 0) - (a.amount ?? 0) || a.label.localeCompare(b.label);
}

interface GroupBuckets {
	amount: (number | null)[];
	count: Uint32Array;
	paidCount: Uint32Array;
}

function createGroupBuckets(size: number): GroupBuckets {
	return {
		amount: Array.from({ length: size }, () => null),
		count: new Uint32Array(size),
		paidCount: new Uint32Array(size),
	};
}

function buildGroupSummaries(
	groupLabels: readonly string[],
	buckets: GroupBuckets,
): PaymentGroupSummary[] {
	const groups: PaymentGroupSummary[] = [];
	for (let slot = 0; slot < buckets.count.length; slot += 1) {
		const rows = buckets.count[slot] ?? 0;
		if (rows > 0) {
			groups.push({
				label: groupLabels[slot] ?? SINGLE_GROUP,
				amount: buckets.amount[slot] ?? null,
				count: rows,
				paidCount: buckets.paidCount[slot] ?? 0,
			});
		}
	}
	return groups.toSorted(byAmountDesc);
}

function recordGroupRow(
	buckets: GroupBuckets,
	slot: number,
	amount: number | null,
	paid: boolean,
): void {
	const seen = buckets.count[slot] ?? 0;
	if (seen === 0) {
		buckets.amount[slot] = amount;
	}
	buckets.count[slot] = seen + 1;
	if (paid) {
		buckets.paidCount[slot] = (buckets.paidCount[slot] ?? 0) + 1;
	}
}

function groupSlotOf(group: number | undefined, singleSlot: number): number {
	return group === undefined || group === NO_GROUP ? singleSlot : group;
}

export function summarizePayment(table: SubmissionTable): PaymentSummary {
	const singleSlot = table.groupLabels.length;
	const buckets = createGroupBuckets(singleSlot + 1);
	let expected = 0;
	let collected = 0;
	let paidCount = 0;
	let unpaidCount = 0;
	let exemptCount = 0;
	let unknownAmount = 0;

	for (let row = 0; row < table.ids.length; row += 1) {
		const amount = table.amount[row] ?? null;
		const slot = groupSlotOf(table.group[row], singleSlot);
		const owes = owesPayment(amount);
		const paid = owes && table.paid[row] === true;
		recordGroupRow(buckets, slot, amount, paid);
		if (!owes) {
			exemptCount += 1;
			continue;
		}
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
		groups: buildGroupSummaries(table.groupLabels, buckets),
	};
}
