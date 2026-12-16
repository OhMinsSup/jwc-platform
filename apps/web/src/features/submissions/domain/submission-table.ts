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

/** 행 하나의 미리보기 값들 (검색용) */
export function rowCells(table: SubmissionTable, row: number): string[] {
	return table.cells.map((values) => values[row] ?? "");
}
