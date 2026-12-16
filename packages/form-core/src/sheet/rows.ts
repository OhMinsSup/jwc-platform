import type { FieldDef } from "../definition/fields";
import { columnHeaderOf } from "../definition/fields";
import type { CellValueKind } from "../field-types/spec";
import {
	cellValueKindOf,
	fieldValueChecker,
	isSplitInSheet,
} from "../field-types/values";
import type { ValueChecker } from "../field-types/values";
import { CELL_CODECS, PART_CODECS } from "./cells";
import type { SheetCell } from "./cells";
import type { SheetColumn, SheetPlan } from "./columns";
import type { ParsedSheetRow, SheetRecord, SheetWriteCell } from "./record";
import { SYSTEM_CELLS } from "./system-cells";

/**
 * 레코드 ↔ 시트 행. 셀 변환은 표에서 찾는다:
 * 운영 컬럼은 SYSTEM_CELLS, 질문 전체 열은 레지스트리의 값 종류(sheet.value) → CELL_CODECS,
 * 일시를 나눈 날짜/시간 열은 PART_CODECS (읽을 때 두 열을 합쳐 하나의 답변으로 검증한다).
 */

const PART_MISSING_MESSAGE = "날짜와 시간을 모두 입력해주세요";
const NOT_SPLIT = -1;

function cellFor(
	plan: SheetPlan,
	column: SheetColumn,
	record: SheetRecord,
): SheetWriteCell {
	if (column.kind === "system") {
		return SYSTEM_CELLS[column.key].write(record, plan.definition);
	}
	const value = record.answers[column.field.id];
	if (value === undefined) {
		return "";
	}
	return column.part === "whole"
		? CELL_CODECS[cellValueKindOf(column.field)].write(column.field, value)
		: PART_CODECS[column.part].write(String(value));
}

/**
 * 레코드 → 시트 행.
 * 실제 시트의 헤더 순서에 맞춰 배치하므로 운영자가 컬럼 순서를 바꿔도 안전하다.
 * 정의에 없는 헤더 칸(과 paid가 없을 때 납입여부 칸)은 기존 값을 보존하도록 null을 넣는다.
 */
export function toSheetRow(
	plan: SheetPlan,
	sheetHeaders: readonly string[],
	record: SheetRecord,
): SheetWriteCell[] {
	return sheetHeaders.map((header) => {
		const column = plan.byHeader.get(header.trim());
		return column ? cellFor(plan, column, record) : null;
	});
}

/** 나눈 질문(일시) 하나: 필드와 검사기. 행 파서가 준비 단계에서 번호(분할 슬롯)를 매긴다 */
interface SplitField {
	check: ValueChecker;
	field: FieldDef;
}

/**
 * 한 행에서 나눈 질문 하나의 셀 모음: 날짜 열, 시간 열, 그리고 통짜 열(whole).
 * 모두 모은 뒤 한 번에 정한다: 나눈 열에 값이 있으면 그 값을 쓰고, 둘 다 비면 통짜 열을 읽는다.
 */
interface SplitCells {
	date?: SheetCell;
	time?: SheetCell;
	whole?: { cell: SheetCell; header: string; kind: CellValueKind };
}

interface ResolvedHeader {
	/** 질문 열이면 그 필드의 검사기 (나눈 열들도 같은 검사기를 쓴다) */
	check: ValueChecker | null;
	column: SheetColumn;
	header: string;
	index: number;
	/** 질문 전체 열의 값 종류 */
	kind: CellValueKind | null;
	/** 나눈 질문의 분할 슬롯. 아니면 NOT_SPLIT */
	splitSlot: number;
}

interface RowShape {
	resolved: readonly ResolvedHeader[];
	splits: readonly SplitField[];
}

/**
 * 시트 헤더를 한 번만 해석해 행 파서를 만든다 (O(M) 준비 → 행마다 O(M)).
 * 필드 검사기와 나눈 질문의 분할 슬롯은 준비 단계에서 한 번 만들고, 행마다 해시 조회 없이 배열로 모은다.
 */
export function createSheetRowParser(
	plan: SheetPlan,
	sheetHeaders: readonly string[],
): (cells: readonly SheetCell[]) => ParsedSheetRow {
	const shape = resolveRowShape(plan, sheetHeaders);
	return (cells) => parseRow(shape, cells);
}

function resolveRowShape(
	plan: SheetPlan,
	sheetHeaders: readonly string[],
): RowShape {
	const checkers = new Map<string, ValueChecker>();
	const splitSlots = new Map<string, number>();
	const splits: SplitField[] = [];
	const resolved: ResolvedHeader[] = [];
	for (const [index, header] of sheetHeaders.entries()) {
		const column = plan.byHeader.get(header.trim());
		if (!column) {
			continue;
		}
		if (column.kind === "system") {
			resolved.push({
				index,
				header,
				column,
				check: null,
				kind: null,
				splitSlot: NOT_SPLIT,
			});
			continue;
		}
		const { field } = column;
		const check = checkers.get(field.id) ?? fieldValueChecker(field);
		checkers.set(field.id, check);
		let splitSlot = NOT_SPLIT;
		if (isSplitInSheet(field)) {
			splitSlot = splitSlots.get(field.id) ?? splits.push({ field, check }) - 1;
			splitSlots.set(field.id, splitSlot);
		}
		resolved.push({
			index,
			header,
			column,
			check,
			kind: cellValueKindOf(field),
			splitSlot,
		});
	}
	return { resolved, splits };
}

function parseRow(
	shape: RowShape,
	cells: readonly SheetCell[],
): ParsedSheetRow {
	const parsed: ParsedSheetRow = {
		id: "",
		paid: false,
		answers: {},
		errors: {},
	};
	const collected: SplitCells[] = shape.splits.map(() => ({}));
	for (const target of shape.resolved) {
		const cell = cells[target.index] ?? "";
		const slotCells = collected[target.splitSlot];
		const { column } = target;
		if (!slotCells || column.kind === "system") {
			applyCell(parsed, target, cell);
		} else if (column.part === "whole") {
			slotCells.whole = {
				cell,
				header: target.header,
				kind: target.kind ?? "text",
			};
		} else {
			slotCells[column.part] = cell;
		}
	}
	for (const [slot, split] of shape.splits.entries()) {
		applySplit(parsed, split, collected[slot] ?? {});
	}
	return parsed;
}

function isBlank(cell: SheetCell | undefined): cell is undefined {
	return cell === undefined || String(cell).trim() === "";
}

function putResult(
	parsed: ParsedSheetRow,
	fieldId: string,
	header: string,
	result: ReturnType<ValueChecker>,
): void {
	if (result.ok) {
		parsed.answers[fieldId] = result.value;
	} else {
		parsed.errors[header] = result.message;
	}
}

/** 날짜 열 + 시간 열 → 일시 답변. 둘 다 비면 통짜 열(있으면), 하나만 있으면 오류 */
function applySplit(
	parsed: ParsedSheetRow,
	split: SplitField,
	cells: SplitCells,
): void {
	const { field, check } = split;
	const { date, time, whole } = cells;
	if (isBlank(date) && isBlank(time)) {
		if (whole && !isBlank(whole.cell)) {
			const result = CELL_CODECS[whole.kind].read(field, check, whole.cell);
			putResult(parsed, field.id, whole.header, result);
		}
		return;
	}
	const header = columnHeaderOf(field);
	if (isBlank(date) || isBlank(time)) {
		parsed.errors[header] = PART_MISSING_MESSAGE;
		return;
	}
	const candidate = `${PART_CODECS.date.decode(date)}T${PART_CODECS.time.decode(time)}`;
	putResult(parsed, field.id, header, check(candidate));
}

function applyCell(
	parsed: ParsedSheetRow,
	target: ResolvedHeader,
	cell: SheetCell,
): void {
	const { column, header, check, kind } = target;
	const trimmed = String(cell).trim();
	if (column.kind === "system") {
		Object.assign(parsed, SYSTEM_CELLS[column.key].read?.(trimmed));
		return;
	}
	if (trimmed === "" || !check || !kind) {
		return;
	}
	putResult(
		parsed,
		column.field.id,
		header,
		CELL_CODECS[kind].read(column.field, check, cell),
	);
}
