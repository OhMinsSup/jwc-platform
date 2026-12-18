import type { FormDefinition } from "@jwc/form-core/definition/definition";
import { columnCellOf } from "@jwc/form-core/sheet/columns";
import type { SheetColumn } from "@jwc/form-core/sheet/columns";
import { dropdownValuesOf } from "@jwc/google/sheet-info";
import type { TableColumnProperties, TableInfo } from "@jwc/google/sheet-info";

import { TABLE_COLUMN_TYPES } from "./sheet-style";
import type { TableColumnType } from "./sheet-style";

export interface TableColumnSpec {
	columnIndex: number;
	columnName: string;
	columnType: TableColumnType;
	dataValidationRule?: {
		condition: {
			type: "ONE_OF_LIST";
			values: { userEnteredValue: string }[];
		};
	};
}

function tableColumnSpec(
	column: SheetColumn | undefined,
	definition: FormDefinition,
	header: string,
	index: number,
): TableColumnSpec {
	const base = { columnIndex: index, columnName: header };
	if (!column) {
		return { ...base, columnType: "TEXT" };
	}
	const cell = columnCellOf(column, definition);
	if (cell.choices === null) {
		return { ...base, columnType: TABLE_COLUMN_TYPES[cell.value] };
	}
	return {
		...base,
		columnType: "DROPDOWN",
		dataValidationRule: {
			condition: {
				type: "ONE_OF_LIST",
				values: cell.choices.map((value) => ({ userEnteredValue: value })),
			},
		},
	};
}

export function buildTableColumns(
	columnsByHeader: ReadonlyMap<string, SheetColumn>,
	definition: FormDefinition,
	headers: readonly string[],
	from: number,
): TableColumnSpec[] {
	const specs: TableColumnSpec[] = [];
	for (let index = from; index < headers.length; index += 1) {
		const header = headers[index] ?? "";
		specs.push(
			tableColumnSpec(columnsByHeader.get(header), definition, header, index),
		);
	}
	return specs;
}

function sameChoices(
	existing: readonly string[] | undefined,
	desired: readonly { userEnteredValue: string }[] | undefined,
): boolean {
	const left = existing ?? [];
	const right = desired ?? [];
	if (left.length !== right.length) {
		return false;
	}
	return left.every((value, i) => value === right[i]?.userEnteredValue);
}

function columnSpecDiffers(
	existing: TableColumnProperties,
	desired: TableColumnSpec,
): boolean {
	const existingType = existing.columnType ?? "TEXT";
	if (existingType !== desired.columnType) {
		return true;
	}
	if (desired.columnType !== "DROPDOWN") {
		return false;
	}
	return !sameChoices(
		dropdownValuesOf(existing),
		desired.dataValidationRule?.condition.values,
	);
}

export interface SyncedTableColumns {
	/** 열 인덱스별 변경 플래그 (1 = 갱신, 0 = 유지) */
	changedFlags: Uint8Array;
	columnProperties: (TableColumnProperties | TableColumnSpec)[];
	needsUpdate: boolean;
}

/**
 * 기존 표의 열 속성을 현재 정의와 대조해, 정의가 관리하는 열 중 타입·드롭다운 선택지가 다른 것만 갱신한다.
 * 운영자가 추가한 열이나 정의와 일치하는 기존 열은 그대로 보존한다.
 */
export function syncExistingTableColumns(
	own: TableInfo,
	columnsByHeader: ReadonlyMap<string, SheetColumn>,
	definition: FormDefinition,
	headers: readonly string[],
): SyncedTableColumns {
	const end = own.range.endColumnIndex ?? 0;
	const changedFlags = new Uint8Array(headers.length);
	let changedCount = 0;
	const updatedExisting = own.columnProperties.map((existing) => {
		const index = existing.columnIndex;
		const header = headers[index];
		const column = header ? columnsByHeader.get(header) : undefined;
		if (!column || !header) {
			return existing;
		}
		const desired = tableColumnSpec(column, definition, header, index);
		if (!columnSpecDiffers(existing, desired)) {
			return existing;
		}
		if (index < changedFlags.length) {
			changedFlags[index] = 1;
		}
		changedCount += 1;
		return desired;
	});
	const added = buildTableColumns(columnsByHeader, definition, headers, end);
	return {
		changedFlags,
		columnProperties: [...updatedExisting, ...added],
		needsUpdate: added.length > 0 || changedCount > 0,
	};
}
