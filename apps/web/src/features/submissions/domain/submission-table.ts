import type { FormDefinition } from "@jwc/form-core/definition/definition";
import { isDisplayOnly } from "@jwc/form-core/definition/fields";
import type { FieldDef } from "@jwc/form-core/definition/fields";
import { formLayout } from "@jwc/form-core/definition/layout";
import { paymentStateOf } from "@jwc/form-core/payment";
import type { PaymentState } from "@jwc/form-core/payment";

/**
 * 관리자 응답 목록(열 배열). 행 r의 값은 각 열의 r번째 칸이다.
 * 집계·필터·검색은 필요한 열만 훑고, 화면은 행 번호로 그린다.
 * 그룹 이름은 groupLabels에 한 번만 두고 행은 그 번호를 가진다.
 */
export interface SubmissionTable {
	/** 이 응답의 회비 (회비 설정이 없거나 옵션 미선택이면 null) */
	amount: (number | null)[];
	/** 미리보기 질문 열마다 행 값: cells[column][row] */
	cells: string[][];
	/** groupLabels의 번호. 그룹이 없으면 NO_GROUP */
	group: number[];
	/** 면제 이름 또는 옵션별 금액의 옵션 이름 */
	groupLabels: string[];
	ids: string[];
	/** 시트에서 해석하지 못한 값이 있는 컬럼 이름 (운영자가 시트를 잘못 고친 경우) */
	issueHeaders: string[][];
	paid: boolean[];
	submittedAt: string[];
}

export const NO_GROUP = -1;

export interface SubmissionTableRow {
	amount: number | null;
	/** 미리보기 질문 열 순서의 값 */
	cells: readonly string[];
	group: string | null;
	id: string;
	issueHeaders: string[];
	paid: boolean;
	submittedAt: string;
}

export function emptySubmissionTable(columnCount: number): SubmissionTable {
	return {
		ids: [],
		submittedAt: [],
		paid: [],
		amount: [],
		group: [],
		groupLabels: [],
		issueHeaders: [],
		cells: Array.from({ length: columnCount }, () => []),
	};
}

/** 행을 열마다 하나씩 붙인다. 그룹 이름은 처음 나온 순서로 번호를 매긴다 */
export function buildSubmissionTable(
	columnCount: number,
	rows: Iterable<SubmissionTableRow>,
): SubmissionTable {
	const table = emptySubmissionTable(columnCount);
	const groupIndex = new Map<string, number>();
	for (const row of rows) {
		table.ids.push(row.id);
		table.submittedAt.push(row.submittedAt);
		table.paid.push(row.paid);
		table.amount.push(row.amount);
		table.issueHeaders.push(row.issueHeaders);
		table.group.push(
			row.group === null ? NO_GROUP : internGroup(table, groupIndex, row.group),
		);
		for (const [column, values] of table.cells.entries()) {
			values.push(row.cells[column] ?? "");
		}
	}
	return table;
}

function internGroup(
	table: SubmissionTable,
	groupIndex: Map<string, number>,
	label: string,
): number {
	const known = groupIndex.get(label);
	if (known !== undefined) {
		return known;
	}
	const index = table.groupLabels.push(label) - 1;
	groupIndex.set(label, index);
	return index;
}

/** 행의 그룹 이름 (예: "VIP", "3박4일"). 없으면 null */
export function groupLabelOf(
	table: SubmissionTable,
	row: number,
): string | null {
	const slot = table.group[row];
	return slot === undefined || slot === NO_GROUP
		? null
		: (table.groupLabels[slot] ?? null);
}

/**
 * 관리자 응답 표의 미리보기 질문 순서.
 * 진입 질문(entry)이 있으면 첫 열(고정 열·모바일 카드 제목·납입 버튼 이름)이 "예/아니오"가 되지 않도록
 * 항상 보이는 첫 비-진입 질문(예: 이름)을 맨 앞으로 올리고, 진입·조건부 질문은 바로 뒤에 둔다.
 */
export function previewFields(
	definition: FormDefinition,
	limit: number,
): FieldDef[] {
	const fields = formLayout(definition).fields.filter(
		(field) => !isDisplayOnly(field),
	);
	const entryId = definition.entry?.fieldId;
	if (entryId !== undefined) {
		const primaryIndex = fields.findIndex(
			(field) => field.id !== entryId && field.showIf === undefined,
		);
		const primary = primaryIndex > 0 ? fields[primaryIndex] : undefined;
		if (primary) {
			return [
				primary,
				...fields.slice(0, primaryIndex),
				...fields.slice(primaryIndex + 1),
			].slice(0, limit);
		}
	}
	return fields.slice(0, limit);
}

/** 납입 필터 → 맞는 납입 상태 (null = 전체). 필터가 늘면 이 표에 한 줄 추가 */
export const PAID_FILTERS: Record<
	"all" | "unpaid" | "paid" | "exempt",
	{ label: string; state: PaymentState | null }
> = {
	all: { label: "전체", state: null },
	unpaid: { label: "미납", state: "unpaid" },
	paid: { label: "납입", state: "paid" },
	exempt: { label: "면제", state: "free" },
};
export type PaidFilter = keyof typeof PAID_FILTERS;

/** 납입·금액 열만 보는 행의 납입 상태 */
export function rowPaymentState(
	table: Pick<SubmissionTable, "amount" | "paid">,
	row: number,
): PaymentState {
	return paymentStateOf(table.amount[row] ?? null, table.paid[row] === true);
}

function rowMatchesQuery(
	table: SubmissionTable,
	row: number,
	needle: string,
): boolean {
	if (needle === "") {
		return true;
	}
	const group = groupLabelOf(table, row);
	if (group?.toLowerCase().includes(needle)) {
		return true;
	}
	for (const column of table.cells) {
		const cell = column[row];
		if (cell !== undefined && cell.toLowerCase().includes(needle)) {
			return true;
		}
	}
	return false;
}

/** 납입 필터 + 검색어에 맞는 행 번호 (셀 텍스트와 그룹 이름 모두 검색) */
export function filterSubmissionRows(
	table: SubmissionTable,
	filter: PaidFilter,
	query: string,
): number[] {
	const { state } = PAID_FILTERS[filter];
	const needle = query.trim().toLowerCase();
	const rows: number[] = [];
	for (let row = 0; row < table.ids.length; row += 1) {
		const paymentMatches =
			state === null || rowPaymentState(table, row) === state;
		if (paymentMatches && rowMatchesQuery(table, row, needle)) {
			rows.push(row);
		}
	}
	return rows;
}
