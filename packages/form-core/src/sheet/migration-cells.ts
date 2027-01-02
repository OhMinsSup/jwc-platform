import type { SheetCell } from "./cells";
import type { SheetColumnMapping } from "./migration-rules";

/**
 * 시트 마이그레이션의 행 변환 (순수 함수).
 * 열 이름은 시작할 때 한 번만 열 번호로 바꾸고, 행마다는 번호로만 읽는다.
 */

export type MigratedCell = string | number;

/** 새 탭의 열 하나를 채우는 규칙. 원본 열은 번호로 가리키고, 원본에 없는 열은 NO_COLUMN */
type CellRule =
	| { kind: "empty" }
	| {
			kind: "copy";
			renamed: boolean;
			source: number;
			valueMap: Readonly<Record<string, string>> | undefined;
	  }
	| {
			kind: "conditional_copy";
			guard: number;
			guardValues: readonly string[];
			match: "only" | "skip";
			source: number;
	  }
	| {
			kind: "derive_choice";
			fallbackLabel: string;
			fallbacks: readonly number[];
			offer: number;
			offerLabel: string;
			offerValues: readonly string[];
	  };

interface CellResult {
	/** 원본과 값이나 열 이름이 달라졌는지 (미리보기의 변환 칸 수) */
	converted: boolean;
	value: MigratedCell;
}

const NO_COLUMN = -1;
const EMPTY_RULE: CellRule = { kind: "empty" };
const EMPTY_CELL: CellResult = { converted: false, value: "" };

/** 내용이 있는 칸의 값. 비었거나 공백뿐이면 null */
function filledCell(cell: SheetCell | undefined): MigratedCell | null {
	if (cell === undefined || (typeof cell === "string" && cell.trim() === "")) {
		return null;
	}
	return typeof cell === "boolean" ? String(cell) : cell;
}

function isOneOf(
	cell: SheetCell | undefined,
	values: readonly string[],
): boolean {
	const value = filledCell(cell);
	return value !== null && values.includes(String(value).trim());
}

function copyCell(
	cells: readonly SheetCell[],
	rule: Extract<CellRule, { kind: "copy" }>,
): CellResult {
	const value = filledCell(cells[rule.source]);
	if (value === null) {
		return EMPTY_CELL;
	}
	const text = String(value).trim();
	if (rule.valueMap && Object.hasOwn(rule.valueMap, text)) {
		const mapped = rule.valueMap[text] ?? "";
		return { converted: rule.renamed || mapped !== text, value: mapped };
	}
	return { converted: rule.renamed, value };
}

function conditionalCell(
	cells: readonly SheetCell[],
	rule: Extract<CellRule, { kind: "conditional_copy" }>,
): CellResult {
	const matched = isOneOf(cells[rule.guard], rule.guardValues);
	const value =
		matched === (rule.match === "only") ? filledCell(cells[rule.source]) : null;
	return value === null ? EMPTY_CELL : { converted: true, value };
}

function derivedCell(
	cells: readonly SheetCell[],
	rule: Extract<CellRule, { kind: "derive_choice" }>,
): CellResult {
	let value = "";
	if (isOneOf(cells[rule.offer], rule.offerValues)) {
		value = rule.offerLabel;
	} else if (
		rule.fallbacks.some((column) => filledCell(cells[column]) !== null)
	) {
		value = rule.fallbackLabel;
	}
	return { converted: value !== "", value };
}

function migrateCell(cells: readonly SheetCell[], rule: CellRule): CellResult {
	if (rule.kind === "copy") {
		return copyCell(cells, rule);
	}
	if (rule.kind === "conditional_copy") {
		return conditionalCell(cells, rule);
	}
	return rule.kind === "derive_choice" ? derivedCell(cells, rule) : EMPTY_CELL;
}

function cellRule(
	mapping: SheetColumnMapping,
	columnOf: (header: string) => number,
): CellRule {
	if (mapping.kind === "empty") {
		return EMPTY_RULE;
	}
	if (mapping.kind === "derive_choice") {
		return {
			kind: "derive_choice",
			offer: mapping.offerHeader ? columnOf(mapping.offerHeader) : NO_COLUMN,
			offerLabel: mapping.offerLabel,
			offerValues: mapping.offerValues,
			fallbackLabel: mapping.fallbackLabel,
			fallbacks: mapping.fallbackHeaders.map(columnOf),
		};
	}
	const source = columnOf(mapping.sourceHeader);
	if (mapping.kind === "conditional_copy") {
		return {
			kind: "conditional_copy",
			source,
			guard: columnOf(mapping.when.header),
			guardValues: mapping.when.values,
			match: mapping.when.match,
		};
	}
	return {
		kind: "copy",
		source,
		renamed: mapping.kind === "rename",
		valueMap: mapping.valueMap,
	};
}

/**
 * 원본 행을 새 열 순서로 바꾸는 함수를 만든다. 결과는 out에 채우고 변환된 칸 수를 돌려준다.
 * 매핑이 없는 새 열은 이름이 같은 원본 열을 그대로 옮긴다.
 */
export function createRowMigrator(
	sourceHeaders: readonly string[],
	targetHeaders: readonly string[],
	mappings: ReadonlyMap<string, SheetColumnMapping>,
): (cells: readonly SheetCell[], out: MigratedCell[]) => number {
	const columnOf = (header: string) =>
		header === "" ? NO_COLUMN : sourceHeaders.indexOf(header);
	const rules = targetHeaders.map((header) =>
		cellRule(
			mappings.get(header) ?? { kind: "same", sourceHeader: header },
			columnOf,
		),
	);
	return (cells, out) => {
		let converted = 0;
		for (const [column, rule] of rules.entries()) {
			const result = migrateCell(cells, rule);
			out[column] = result.value;
			converted += result.converted ? 1 : 0;
		}
		return converted;
	};
}
